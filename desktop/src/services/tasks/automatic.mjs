/**
 * What happens by itself in the project that is open, by the rules of the group and the choices of this person (T39).
 *
 *   read()              what counts now: `{ state, wasRead, branch, problems, group, mine, mineRead, how, stopped }`. It asks the
 *                       remote for the main branch, so a page asks for it once and does not wait for it to draw
 *   choose(name, how)   the person asks to be asked (`ask`), or does as the group (null). There is no way to say more than the group
 *
 * It gives the one path for writing its answer, once, when it is made (`writes.giveRules`): so what a part says in `because` is
 * only the name of a rule, and never a yes. The rules and the matching of the states are fetched at each change, and an older copy
 * never takes their place. Before a card is moved, who has the task is read on the platform too.
 *
 * Nothing is kept to be done later: it answers when a write asks, and does nothing when the app is opened. That a change goes
 * by itself is on the disk before it is sent, as a task that asks again, and is taken away only when it is done. So a crash, a
 * refusal and an answer that is not clear all leave a task that asks. When anything here cannot be read or written, it asks.
 */
import { CommandError } from '../../core/command-error.mjs';
import { ASK, asksHere, howOf, isKept, NAMES, NOTHING_KEPT, strictest, STRICT, withAgreed, withMine, withoutStopped, withStopped } from '../../core/tasks/automatic.mjs';
import { RULES_NAME, taskRulesOf, TRACKER_NAME } from '../../core/tasks/rules.mjs';
import { mapsOf, providerIn } from '../../core/tasks/state-map.mjs';
import { providerOf } from '../../core/tasks/write-rules.mjs';
import { createRecords } from '../records.mjs';

export const COLLECTION = 'task-automatic';
const ASKS = Object.freeze({ how: ASK, ended: async () => {} });

/** What this computer keeps for each folder. `change` is one after the other, and gives what `act` makes of it: `{ next, answer }`. */
function createKept(dataStore) {
  const records = createRecords(dataStore, { collection: COLLECTION, format: 1 });
  let last = Promise.resolve();
  const inTurn = (act) => { const done = last.then(act); last = done.catch(() => {}); return done; };
  async function load(folder) {
    const { state, value, aside } = await records.load(folder);
    if (state === 'absent') return NOTHING_KEPT;
    return state === 'found' && !aside && isKept(value) ? value : null;
  }
  return {
    read: (folder) => inTurn(() => load(folder).catch(() => null)),
    change: (folder, act) => inTurn(async () => {
      const { next, answer } = act(await load(folder));
      if (next) await records.save(folder, next);
      return answer;
    }),
  };
}

const stopsOf = (kept) => Object.entries(kept?.stopped ?? {}).flatMap(([name, tasks]) => Object.entries(tasks).map(([task, one]) => ({ name, task, ...one })));

/** The rules and the states of the group, both out of one fetch. The delivery file is that of this computer and not the group's, so it is not asked. */
async function groupNow(mainBranchFile, folder, place) {
  const { [RULES_NAME]: rules, [TRACKER_NAME]: tracker } = await mainBranchFile.latest(folder, [RULES_NAME, TRACKER_NAME]);
  // A map of another platform, or of nobody knows which, matches nothing here, whatever its states are called.
  const isOfHere = providerIn(tracker.text) === providerOf(place);
  return { rules: taskRulesOf(rules), maps: mapsOf({ found: isOfHere ? tracker : { state: 'absent' }, delivery: null }) };
}

/** Who has the task on the platform, or null when it did not say. */
async function peopleNow(githubRead, task) {
  const answer = await githubRead.read(task);
  return answer.state === 'ok' ? answer.value.fields.assignees?.read ?? null : null;
}

export function createAutomatic({ dataStore, project, mainBranchFile, githubRead, tasks: { writes }, now = () => new Date() }) {
  const { changing = (act) => act } = project;
  const kept = createKept(dataStore);
  const time = () => now().toISOString().replace(/\.\d{3}Z$/, 'Z');

  /** How it ended. When this cannot be written, what is on the disk already asks. */
  const endOf = (folder, { change: { because: name, kind, place }, task, account }, how) => async (outcome) => {
    if (outcome === 'cancelled') return;
    const at = time();
    await kept.change(folder, (now) => {
      if (!now) return {};
      if (outcome !== 'done') return { next: withStopped(now, name, task, { at, outcome }) };
      if (how === 'alone') return { next: withoutStopped(now, name, task) };
      // While the question was there, the person may have asked to be asked each time.
      return { next: now.mine[name] === ASK ? null : withAgreed(now, name, kind, { account, place, at }) };
    }).catch(() => {});
  };

  /** `{ how: 'alone' | 'first' | 'ask', ended(outcome) }` for a change that is about to be sent. */
  async function judge(asked) {
    const folder = project.folder();
    // Who is asked anyway does not wait for the remote.
    if (!folder || asksHere(await kept.read(folder), asked.change.because, asked.task)) return ASKS;
    const { change: { because, kind, target, place }, task } = asked;
    const { rules, maps } = await groupNow(mainBranchFile, folder, place);
    // The platform is not asked for a rule that nobody switched on.
    if (strictest(rules, NOTHING_KEPT)[because] === ASK) return ASKS;
    const people = kind === 'state' ? await peopleNow(githubRead, target) : null;
    // The rules of one project say nothing of another, which may have been opened meanwhile.
    if (project.folder() !== folder) return ASKS;
    const how = await kept.change(folder, (now) => {
      const answer = howOf({ rules, maps, people, kept: now, ...asked });
      return { answer, next: answer === 'alone' ? withStopped(now, because, task, { at: time(), outcome: null }) : null };
    });
    return how === ASK ? ASKS : { how, ended: endOf(folder, asked, how) };
  }
  writes.giveRules((asked) => changing(judge)(asked).catch(() => ASKS));

  return Object.freeze({
    async read() {
      const folder = project.need();
      const [{ state, wasRead, branch, problems, automatic }, mine] = [taskRulesOf(await mainBranchFile.read(folder, RULES_NAME)), await kept.read(folder)];
      return { state, wasRead, branch, problems, group: automatic, mine: mine?.mine ?? {}, mineRead: mine !== null, how: strictest({ automatic }, mine), stopped: stopsOf(mine) };
    },
    async choose(name, how) {
      if (!NAMES.includes(name) || ![ASK, null].includes(how)) throw new CommandError('unexpected');
      await kept.change(project.need(), (now) => ({ next: withMine(now ?? STRICT, name, how) }));
    },
  });
}
