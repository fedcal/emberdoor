/**
 * Asks the platform how the open project stands, once, when a person asks for it. The person's own program makes the
 * questions with its own sign-in: the app gives it no token, asks it for none, and keeps nothing on the disk.
 *
 * Which questions exist is in core/remote-paths.mjs, and what an answer means in core/remote-answer.mjs and
 * core/remote-facts.mjs. Here are the limits: the time of one call and of all, how many go at once and in all, and that
 * nothing more is asked after the platform has said no to everything, or when nobody waits for the answer any more. No
 * question is asked twice.
 */
import { REPOSITORY } from '../core/delivery-file.mjs';
import { answerOf, endsAll } from '../core/remote-answer.mjs';
import { checksOf, deploymentsOf, itemsOf, lastOf, releaseOf, repositoryIn, resultOf, runsOf, versionsOf } from '../core/remote-facts.mjs';
import { argumentsFor, pathsOf } from '../core/remote-paths.mjs';
import { ownProgram } from './own-program.mjs';

const CALL_MS = 20_000;
const ALL_MS = 90_000;
const AT_ONCE = 4;
/** They count for the person, who has some thousands in an hour: a project must not be able to use them up. */
const MOST_CALLS = 150;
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

/**
 * `ask(path)` for one reading. `ended()` is what broke it off, or null: a state that ends everything, or `unfinished` for
 * the limits here. `until()` is when a limit of the platform ends, if it said so.
 */
function createAsker({ start, now, clock, signal }) {
  const began = clock();
  const turn = inTurns(AT_ONCE);
  const answers = new Map();
  let calls = 0;
  let ended = null;
  let until = null;
  const askOnce = (path) => turn(async () => {
    const left = Math.floor(ALL_MS - (clock() - began));
    if (left <= 0 || calls >= MOST_CALLS || signal?.aborted) ended ??= 'unfinished';
    if (ended) return NOT_ASKED;
    calls += 1;
    const answer = answerOf(await start(argumentsFor(path), { timeoutMs: Math.min(CALL_MS, left), signal }), now());
    if (endsAll(answer)) { ended ??= answer.state; until ??= answer.until; }
    return answer;
  });
  return {
    ended: () => ended,
    until: () => until,
    ask(path) {
      if (!answers.has(path)) answers.set(path, askOnce(path));
      return answers.get(path);
    },
  };
}

/** `{ state, last, later, more }` of the deployments in `list`, which are all there are. */
async function lookBack(list, { ask, paths, versionOf, now }) {
  const all = await Promise.all(list.map(async (one) => ({ sha: one.sha, result: resultOf(await ask(paths.statuses(one.id)), one) })));
  const failed = all.find(({ result }) => result.state !== 'read');
  if (failed) return { state: failed.result.state, last: null, later: null, more: false };
  const { last, later, more } = lastOf(all, now());
  const factsOf = ({ sha, result }) => ({ version: versionOf(sha), commit: sha, at: result.at });
  return { state: 'read', last: last && { ...factsOf(last), inactive: last.result.inactive }, later: later && { state: later.result.word, ...factsOf(later) }, more };
}

async function readEnvironment({ id, remoteName: name }, reading) {
  const nothing = { id, name, state: 'unreadable', more: false, last: null, later: null, checks: null };
  // The file has no good name for it, or a text that no address can hold.
  if (!name?.isWellFormed()) return nothing;
  const { state, list, cut } = deploymentsOf(await reading.ask(reading.paths.deployments(name)), name);
  // One that is not in the list may have succeeded after all of these, so their states would say nothing.
  if (state !== 'read' || cut) return { ...nothing, state, more: cut };
  const found = await lookBack(list, reading);
  return { ...nothing, ...found, checks: found.last && await checksOn(found.last.commit, reading) };
}

async function checksOn(commit, { ask, paths }) {
  return checksOf(...await Promise.all([ask(paths.checks(commit)), ask(paths.status(commit))]));
}

async function readWaiting(environments, { ask, paths, versionOf }) {
  const { state, runs, cut } = runsOf(await ask(paths.waiting));
  const idsOf = (name) => environments.filter(({ remoteName }) => remoteName === name).map(({ id }) => id);
  const found = await Promise.all(runs.map(async (run) => itemsOf(await ask(paths.pending(run.id)), run, { idsOf, versionOf })));
  return { state, more: cut || found.includes(null), items: found.filter(Boolean).flat() };
}

async function readAll(repository, environments, { ask, now }) {
  const paths = pathsOf(repository);
  const [released, tags] = await Promise.all([ask(paths.release), ask(paths.tags)]);
  const release = releaseOf(released);
  const { state: versions, versionOf } = versionsOf(tags, release);
  const reading = { ask, paths, versionOf, now };
  const [waiting, ...found] = await Promise.all([readWaiting(environments, reading), ...environments.map((one) => readEnvironment(one, reading))]);
  return { versions, release, environments: found, waiting };
}

const isSame = (one, other) => one.toLowerCase() === other.toLowerCase();

/** `describe` answers what the workbench knows of this computer; `env` is the app's own; `clock` never goes back. */
export function createRemote({ describe, env, now = () => new Date(), clock = () => performance.now() }) {
  return Object.freeze({
    /**
     * `{ repository, environments }` are those of the delivery file of the project in `folder`. The answer is in
     * test/remote.fixture.json. When `signal` is raised the calls that are going are stopped, and no other is made.
     */
    async read({ folder = null, repository = null, environments, signal }) {
      const top = (state, until = null) => ({ platform: PLATFORM, repository, asked: null, at: now().toISOString(), state, ended: null, until, versions: null, release: null, environments: [], waiting: null });
      if (repository === null) return top('no-repository');
      const start = await ownProgram('gh', { describe, env, project: folder });
      if (!start) return top('no-program');
      const { ask, ended, until } = createAsker({ start, now, clock, signal });
      // The first question alone decides whether there is a reading. A project that has moved answers with its new name.
      const first = await ask(pathsOf(repository).repository);
      if (first.state !== 'read') return top(first.state, first.until);
      const present = repositoryIn(first, REPOSITORY);
      if (!present) return top('unreadable');
      const found = await readAll(present, environments, { ask, now });
      return { ...top('read'), repository: present, asked: isSame(present, repository) ? null : repository, ...found, ended: ended(), until: until() };
    },
  });
}
