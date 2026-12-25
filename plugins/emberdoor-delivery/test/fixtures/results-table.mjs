/**
 * The table of what may happen to one result, and what must follow, generated and not chosen by hand:
 * every kind of result x a test that the project names or not x arrived in time or late x still there,
 * deleted, or made up for by a later complete run.
 *
 *   rowsFor(subject) -> [{ title, story, expected }]
 *   play(p, root, story, id) -> { report, subject, check }   what the last of the looks says. Each story has a
 *                       subject of its own, so all of them can share one platform and one clone
 *
 * `expected` is computed here from the rule in words, and imports nothing of the code that applies it.
 */
import { reconcile } from '../../lib/reconcile.mjs';
import { at, digestsOf, releaseFacts, sha, taskFacts } from './history.mjs';

export const RESULTS = { passed: {}, failed: { status: 'fail' }, skipped: { skipped: 1 }, unmeasured: { status: 'could-not-measure' }, 'none ran': { ran: 0 } };
const FATES = ['there', 'deleted', 'made up'];
const PASS = { status: 'pass', ran: 3, skipped: 0 };

export const SUBJECTS = {
  release: {
    list: 'releases', idOf: (n) => `r-${100 + n}`, good: 'live',
    whole: releaseFacts,
    // Accepted at 120 and waiting for the approval of production.
    early: (edit) => releaseFacts((f) => {
      f.decisions = f.decisions.slice(0, 1);
      for (const list of ['deployments', 'observations']) f[list] = f[list].slice(0, 1);
      f.tests = f.tests.slice(0, 2);
      edit?.(f);
    }),
    minutes: { 'in time': 125, late: 112 },
    test: { kind: 'functional', environment: 'acceptance', digests: digestsOf('r7') },
    // What was accepted on the tests before has to be accepted again.
    makeUp: (f, result) => {
      f.tests.push({ ...result, ...PASS, at: at(126), ref: 'run/1126' });
      f.decisions.push({ ...f.decisions[0], at: at(128), ref: 'approval/128' });
    },
  },
  task: {
    list: 'tasks', idOf: (n) => `ORD-${1000 + n}`, good: 'merged',
    whole: taskFacts,
    early: (edit) => taskFacts((f) => { f.changes[0].merged = null; edit?.(f); }),
    minutes: { 'in time': 75, late: 53 },
    test: { kind: 'unit', commit: sha('two'), tree: sha('tree-two') },
    makeUp: (f, result) => { f.tests.push({ ...result, ...PASS, at: at(77), ref: 'run/1077' }); },
  },
};

export const resultOf = (kind, minutes, more = {}) => ({ ...SUBJECTS[kind].test, ...PASS, at: at(minutes), ref: `run/${1000 + minutes}`, ...more });

/** The rule in words: { exit, good, state? }. */
function expectedOf({ kind, what, named, when, fate }) {
  // Recorded and no longer there: nothing makes up for it.
  if (fate === 'deleted') return { exit: 2, good: false };
  // A red run of a test that the project names ends a release that is not in production yet.
  if (what === 'failed' && kind === 'release' && named && when === 'in time') return { exit: 0, good: false, state: 'rejected' };
  // What came late and changes what a recorded step rests on waits for a person to ask for it. A task goes
  // back for a red run of any test, so there it need not be one that is named.
  const contradicts = when === 'late' && (named ? what !== 'passed' || kind === 'task' : what === 'failed' && kind === 'task');
  if (fate === 'made up' || what === 'passed') return contradicts ? { exit: 1, good: false } : { exit: 0, good: true };
  return { exit: what === 'failed' ? 1 : 2, good: false };
}

export function rowsFor(kind) {
  const s = SUBJECTS[kind];
  const rows = [];
  for (const what of Object.keys(RESULTS)) for (const named of [true, false]) for (const when of Object.keys(s.minutes)) for (const fate of FATES) {
    if (what === 'passed' && fate === 'made up') continue;
    const result = resultOf(kind, s.minutes[when], { ...RESULTS[what], ...(named ? {} : { kind: 'lint' }) });
    const end = s.whole((f) => {
      if (fate !== 'deleted') f.tests.push(result);
      if (fate === 'made up') s.makeUp(f, result);
    });
    rows.push({
      title: `${what}, ${named ? 'a test that is named' : 'a test that nobody named'}, ${when}, ${fate}`,
      story: { kind, looks: [s.early(), s.early((f) => { f.tests.push(result); }), end] },
      expected: expectedOf({ kind, what, named, when, fate }), ref: result.ref,
    });
  }
  return rows.map((row, n) => ({ ...row, id: s.idOf(n) }));
}

/** One look for each entry of `looks`; only what the last one says is given back. */
export async function play(p, root, { kind, looks }, id) {
  // Every task has the same commits here, and a check is on a commit.
  p.state.checks = {};
  let report = null;
  for (const facts of looks) {
    p.state[SUBJECTS[kind].list][id] = { ...facts, id };
    report = await reconcile(p.ctx(root), { [kind]: id });
  }
  return { report, subject: report.subjects.find((s) => s.kind === kind), check: p.state.checks[sha('two')]?.conclusion ?? null };
}
