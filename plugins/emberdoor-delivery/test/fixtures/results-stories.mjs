/**
 * Three more generated tables of what may happen to a result (the first one is results-table.mjs):
 *   containmentRows()  a task with two changes, on the rule alone: which pass on one makes up for the other
 *   twoChangeRows()    the same through the command: what it answers and what the checks on the commits say
 *   fromTaskRows()     a result of a release that is live, seen from the task that the release carries
 *   refusedRows()      a result of a task, when the remote refuses the push of the record
 *   tell(p, root, from, row) -> { report, checks }   one look after another; `checks` are { commit: conclusion }, and
 *                      `from` plays what several rows begin with once (beginnings.mjs)
 *
 * What is expected is computed here from the rule in words, and imports nothing of the code that applies it.
 */
import { reconcile } from '../../lib/reconcile.mjs';
import { at, digestsOf, releaseFacts, sha, taskFacts } from './history.mjs';
import { RESULTS, SUBJECTS, resultOf } from './results-table.mjs';

const KINDS = Object.keys(RESULTS);
const BAD = KINDS.filter((k) => k !== 'passed');
const product = (...lists) => lists.reduce((rows, list) => rows.flatMap((r) => list.map((x) => [...r, x])), [[]]);

/** The exit code while a result stands against success. */
const exitFor = (what, fate) => (fate !== 'deleted' && what === 'failed' ? 1 : 2);

// --- Two changes of one task -------------------------------------------------------------------------------

/** When the first change ends, and when the second gets a new source tree and is merged. */
const ENDS = 80;
const TREE_AFTER = 85;
const SECOND_MERGED = 100;
const FIRST_ENDS = {
  'is still open': {},
  'was merged': { merged: { commit: sha('merge'), at: at(ENDS) } },
  'was closed without a merge': { closed: { at: at(ENDS) } },
};
/** On what the pass of the second change ran. `treeOf` is the minute from which its change had that tree. */
const RAN_ON = {
  'its commit, and no source tree is known': () => ({ commit: sha('b1') }),
  'the first source tree of its change': () => ({ commit: sha('b1'), tree: sha('tree-b1') }),
  'the source tree of after the first change ended': () => ({ commit: sha('b1'), tree: sha('tree-b2') }),
  'a deployed candidate of that source tree': () => ({ digests: digestsOf('b2') }),
  'the merge of its own change': () => ({ commit: sha('merge-b') }),
};

/** The rule in words: does what the pass ran on hold the first change, as far as the facts show? */
function holdsFirst(end, begun, ranOn) {
  // Nothing of a closed change goes on, so any later commit will do.
  if (end === 'was closed without a merge') return true;
  if (end === 'is still open') return false;
  if (ranOn === 'its commit, and no source tree is known') return false;
  return ranOn === 'the first source tree of its change' ? begun > ENDS : true;
}

function secondChange(begun, ranOn, opened = begun) {
  const merged = ranOn === 'the merge of its own change' ? { commit: sha('merge-b'), at: at(SECOND_MERGED) } : null;
  return {
    at: at(opened), ref: 'change/300', closed: null, merged, heads: [{ commit: sha('b1'), at: at(begun) }],
    bases: [{ tree: sha('tree-b1'), at: at(begun) }, { tree: sha('tree-b2'), at: at(Math.max(begun, TREE_AFTER) + 1) }],
  };
}
const candidateOfSecond = { commit: sha('b1'), tree: sha('tree-b2'), digests: digestsOf('b2'), at: at(105), ref: 'run/1105' };

export function containmentRows() {
  const about = { 'its last commit': sha('two'), 'its merge': sha('merge'), 'a commit that nobody knows': sha('unknown') };
  return product(BAD, Object.keys(FIRST_ENDS), Object.keys(about), [60, 90], Object.keys(RAN_ON))
    .filter(([, end, commit]) => commit !== 'its merge' || end === 'was merged')
    .map(([what, end, commit, begun, ranOn]) => ({
      title: `${what} on ${commit}, the first change ${end}, the second begun ${begun < ENDS ? 'before' : 'after'} that and passed on ${ranOn}`,
      facts: taskFacts((f) => {
        f.changes = [{ ...f.changes[0], merged: null, ...FIRST_ENDS[end] }, secondChange(begun, ranOn)];
        f.candidates.push(candidateOfSecond);
        f.tests = [resultOf('task', 82, { ...RESULTS[what], commit: about[commit], tree: null }), { ...resultOf('task', 110), commit: null, tree: null, ...RAN_ON[ranOn]() }];
      }),
      madeUp: holdsFirst(end, begun, ranOn),
    }));
}

export function twoChangeRows() {
  const tree = 'the source tree of after the first change ended';
  const none = 'its commit, and no source tree is known';
  // The task follows the change that was opened last. At 72 the first one had its `success` already.
  const rows = [...product(KINDS, Object.keys(FIRST_ENDS), [none, tree], [15]), ...product(KINDS, ['is still open', 'was merged'], [none], [72])];
  return rows.map(([what, end, ranOn, opened]) => {
    const facts = (edit) => taskFacts((f) => {
      f.changes[0].merged = null;
      f.changes.push(secondChange(Math.max(opened, 65), ranOn, opened));
      edit?.(f);
    });
    const result = resultOf('task', 75, { ...RESULTS[what], kind: 'lint' });
    const last = facts((f) => {
      Object.assign(f.changes[0], FIRST_ENDS[end]);
      f.tests.push(result, { ...result, status: 'pass', ran: 3, skipped: 0, at: at(110), ref: 'run/1110', tree: null, ...RAN_ON[ranOn]() });
    });
    const stands = what !== 'passed' && !holdsFirst(end, 65, ranOn);
    return {
      id: 'ORD-2000',
      title: `${what} on the first change, which ${end}, and passed on the second, opened ${opened < 20 ? 'before' : 'after'} it: ${ranOn}`,
      // The first look is at the first change alone, which gets its `success`.
      looks: [SUBJECTS.task.early(), facts((f) => { f.tests.push(result); }), last].map((x) => ({ tasks: x })),
      expected: { exit: stands ? exitFor(what) : 0, stands },
    };
  });
}

// --- A release that is live, seen from its task ------------------------------------------------------------

const PRODUCTION = { kind: 'verify', environment: 'production' };
const FATES = ['there', 'deleted', 'made up'];

export function fromTaskRows() {
  return product(KINDS, FATES, ['merged', 'in_release', 'delivered']).filter(([what, fate]) => what !== 'passed' || fate !== 'made up')
    .map(([what, fate, before]) => {
      const [id, release] = ['ORD-3000', 'r-300'];
      const live = (edit) => releaseFacts((f) => { Object.assign(f, { items: [id], ref: `release/${release}` }); edit?.(f); });
      const result = resultOf('release', 200, { ...RESULTS[what], ...PRODUCTION });
      const end = live((f) => {
        if (fate !== 'deleted') f.tests.push(result);
        if (fate === 'made up') f.tests.push(resultOf('release', 210, PRODUCTION));
      });
      const waiting = { ...SUBJECTS.release.early(), items: [id], ref: `release/${release}` };
      const stands = fate === 'deleted' || (what !== 'passed' && fate === 'there');
      return {
        id, release, title: `${what}, ${fate}, when the task was ${before}`,
        looks: [
          { tasks: taskFacts(), ask: 'task' },
          { releases: waiting, ask: 'release' },
          { ask: before === 'in_release' ? 'task' : null },
          { releases: live(), ask: 'release' },
          { ask: before === 'delivered' ? 'task' : null },
          { releases: live((f) => { f.tests.push(result); }), ask: 'release' },
          { releases: end, ask: 'task' },
        ],
        // The release went live before: that stays. What stands against it holds the task before the last step.
        expected: { exit: stands ? exitFor(what, fate) : 0, state: stands && before !== 'delivered' ? 'in_release' : 'delivered', stands },
      };
    });
}

// --- The push of the record is refused ---------------------------------------------------------------------

export function refusedRows() {
  const { early } = SUBJECTS.task;
  const lookAt = (tests, more) => ({ tasks: early((f) => { f.tests.push(...tests); }), ...more });
  const seen = product(KINDS, [true, false]).map(([what, named]) => {
    const result = resultOf('task', 75, { ...RESULTS[what], ...(named ? {} : { kind: 'lint' }) });
    return {
      title: `${what}, ${named ? 'a test that is named' : 'a test that nobody named'}, seen for the first time when the push is refused`,
      looks: [lookAt([]), lookAt([result], { refused: true })],
      // It could not be written, so that is never exit 0; a `success` of before stays only when all is still good.
      expected: { exit: what === 'failed' ? 1 : 2, success: what === 'passed' },
    };
  });
  const later = product(KINDS, FATES).filter(([what, fate]) => what !== 'passed' || fate !== 'made up').map(([what, fate]) => {
    const result = resultOf('task', 75, RESULTS[what]);
    const left = { there: [result], deleted: [], 'made up': [result, resultOf('task', 77)] }[fate];
    const good = what === 'passed' && fate === 'there';
    return {
      title: `${what}, recorded before, and ${fate} when the push is refused`,
      looks: [lookAt([]), lookAt([result]), lookAt(left, { refused: true })],
      // With nothing new there is nothing to push. A pass that is not in the record gives no `success`.
      expected: { exit: good ? 0 : fate === 'made up' ? 2 : exitFor(what, fate), success: good },
    };
  });
  return [...seen, ...later].map((row) => ({ ...row, id: 'ORD-4000' }));
}

// --- To play them ------------------------------------------------------------------------------------------

/** How many commits of the task have a check that says `success`. */
export const successes = (checks) => Object.values(checks).filter((c) => c === 'success').length;

/** Every look asks for the task unless it says otherwise; a look that asks for nothing is left out. */
export async function tell(p, root, from, { id, release, looks }) {
  const report = await from.looks(looks, ({ tasks, releases, ask = 'task', refused = false }) => {
    if (tasks) p.state.tasks[id] = { ...tasks, id };
    if (releases) p.state.releases[release] = { ...releases, id: release };
    if (!ask) return null;
    p.refusePushes(refused);
    return reconcile(p.ctx(root), { [ask]: ask === 'task' ? id : release });
  });
  return { report, checks: Object.fromEntries(Object.entries(p.state.checks).map(([commit, c]) => [commit, c.conclusion])) };
}
