/**
 * Asks the platform how the open project stands, once, when a person asks for it. The person's own program makes the
 * questions with its own sign-in: the app gives it no token, asks it for none, and keeps nothing on the disk.
 *
 * Which questions exist is in core/remote-paths.mjs, and what an answer means in core/remote-answer.mjs and
 * core/remote-facts.mjs. Here are the limits: the time of one call and of all, how many go at once, and that nothing
 * more is asked after the platform has said no to everything. No question is asked twice.
 */
import { REPOSITORY } from '../core/delivery-file.mjs';
import { answerOf, endsAll, partState } from '../core/remote-answer.mjs';
import { checksOf, deploymentsOf, itemsOf, releaseOf, repositoryIn, resultOf, runsOf, versionsOf } from '../core/remote-facts.mjs';
import { argumentsFor, pathsOf } from '../core/remote-paths.mjs';
import { ownProgram } from './own-program.mjs';

const CALL_MS = 20_000;
const ALL_MS = 90_000;
const AT_ONCE = 4;
const PLATFORM = 'GitHub';
const NOT_ASKED = Object.freeze({ state: 'unfinished', body: null, until: null });

/** Lets `most` go on at once; the others wait for their turn. */
function inTurns(most) {
  const waiting = [];
  let free = most;
  return async (act) => {
    if (free > 0) free -= 1;
    else await new Promise((resolve) => { waiting.push(resolve); });
    try { return await act(); } finally {
      const next = waiting.shift();
      if (next) next(); else free += 1;
    }
  };
}

/** `ask(path)` for one reading. `until()` is when a limit ends, if one was met and the platform said so. */
function createAsker({ start, now, clock }) {
  const began = clock();
  const turn = inTurns(AT_ONCE);
  let ended = false;
  let until = null;
  return {
    until: () => until,
    ask: (path) => turn(async () => {
      const left = Math.floor(ALL_MS - (clock() - began));
      if (ended || left <= 0) return NOT_ASKED;
      const answer = answerOf(await start(argumentsFor(path), Math.min(CALL_MS, left)), now());
      if (endsAll(answer)) { ended = true; until ??= answer.until; }
      return answer;
    }),
  };
}

/** Goes back from the newest to the last one that succeeded. */
async function lookBack(list, { ask, paths, versionOf }) {
  let later = null;
  let unclear = false;
  for (const one of list) {
    const result = resultOf(await ask(paths.statuses(one.id)), one);
    if (result.state !== 'read') return { state: result.state, last: null, later, unclear };
    const facts = { version: versionOf(one.sha), commit: one.sha, at: result.at };
    if (result.kind === 'succeeded') return { state: 'read', last: { ...facts, inactive: result.inactive }, later, unclear };
    if (result.kind === 'unclear') unclear = true;
    else later ??= { state: result.word, ...facts };
  }
  return { state: 'read', last: null, later, unclear };
}

async function readEnvironment({ id, remoteName: name }, reading) {
  const nothing = { id, name, state: 'unreadable', more: false, last: null, later: null, checks: null };
  // A text that no address can hold.
  if (!name.isWellFormed()) return nothing;
  const { state, list, cut } = deploymentsOf(await reading.ask(reading.paths.deployments(name)), name);
  if (state !== 'read') return { ...nothing, state, more: cut };
  const { last, later, unclear, state: found } = await lookBack(list, reading);
  const more = unclear || (cut && last === null);
  return { ...nothing, state: found, more, last, later, checks: last && await reading.checksOn(last.commit) };
}

async function readWaiting(environments, { ask, paths, versionOf }) {
  const { state, runs, cut } = runsOf(await ask(paths.waiting));
  const idOf = (name) => environments.find(({ remoteName }) => remoteName === name)?.id ?? null;
  const found = await Promise.all(runs.map(async (run) => itemsOf(await ask(paths.pending(run.id)), run, { idOf, versionOf })));
  return { state, more: cut || found.includes(null), items: found.filter(Boolean).flat() };
}

/** Each commit once, also when several environments have it. */
function checksOnce({ ask, paths }) {
  const known = new Map();
  return (commit) => {
    if (!known.has(commit)) known.set(commit, Promise.all([ask(paths.checks(commit)), ask(paths.status(commit))]).then(([runs, combined]) => checksOf(runs, combined)));
    return known.get(commit);
  };
}

async function readAll(repository, environments, asker) {
  const { ask } = asker;
  const paths = pathsOf(repository);
  const [released, tags] = await Promise.all([ask(paths.release), ask(paths.tags)]);
  const release = releaseOf(released);
  const reading = { ask, paths, versionOf: versionsOf(tags, release), checksOn: checksOnce({ ask, paths }) };
  const [waiting, ...found] = await Promise.all([readWaiting(environments, reading), ...environments.map((one) => readEnvironment(one, reading))]);
  return { repository, state: 'read', until: asker.until(), release, environments: found, waiting };
}

/** `describe` answers what the workbench knows of this computer; `env` is the app's own; `clock` never goes back. */
export function createRemote({ describe, env, now = () => new Date(), clock = () => performance.now() }) {
  return Object.freeze({
    /** `{ repository, environments }` are those of the project's delivery file. The answer is in test/remote.fixture.json. */
    async read({ repository = null, environments }) {
      const top = (state, until = null) => ({ platform: PLATFORM, repository, at: now().toISOString(), state, until, release: null, environments: [], waiting: null });
      if (repository === null) return top('no-repository');
      const start = await ownProgram('gh', { describe, env });
      if (!start) return top('no-program');
      const asker = createAsker({ start, now, clock });
      // The first question alone decides whether there is a reading. A project that has moved answers with its new name.
      const first = await asker.ask(pathsOf(repository).repository);
      if (first.state !== 'read') return top(first.state, first.until);
      const present = repositoryIn(first, REPOSITORY);
      if (!present) return top('unreadable');
      return { ...top('read'), ...await readAll(present, environments, asker) };
    },
  });
}
