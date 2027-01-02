// M153 · a change of the task that is merged after the newer release went live: the task is not delivered until a
// release that has nothing against it holds that change too. A generated table, with real commits.
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { renderReconcile } from '../lib/render.mjs';
import { cleanTemps } from './fixtures/project.mjs';
import { platform } from './fixtures/platform.mjs';
import { releaseFacts, sha } from './fixtures/history.mjs';
import { resultOf } from './fixtures/results-table.mjs';
import { beginningsOf } from './fixtures/beginnings.mjs';
import { lateChangesIn, look, newerFacts, shifted, sourceIn, taskOf, withChange } from './fixtures/newer-release.mjs';

const FIRST = { 'a test failed': { more: { status: 'fail' }, exit: 1 }, 'a result was deleted': { more: {}, exit: 2, deleted: true } };
/** What there is of the late change. Without an `exit` nothing answers, and the first release decides. */
const LATE = {
  'is in no release': { merged: 390, missing: 'r-2' },
  'was merged after the cut, and before that release was live': { merged: 380, missing: 'r-2' },
  'is a commit that this clone has not': { merged: 390, absent: true, exit: 2, missing: 'r-2' },
  'is in a third release with nothing against it': { merged: 390, third: {}, exit: 0 },
  'is in a third release that failed too': { merged: 390, third: { status: 'fail' }, exit: 1 },
  'is not in the third release either': { merged: 390, third: {}, without: true, missing: 'r-3' },
};
const LOOKS = ['looked at only after it', 'delivered before it'];
// A look after the newer release was live sees every change that was merged before that.
const canBe = ({ late, looked }) => looked === LOOKS[0] || LATE[late].merged > 385;
const rows = Object.keys(FIRST).flatMap((first) => Object.keys(LATE).flatMap((late) => LOOKS.map((looked) => ({ first, late, looked })))).filter(canBe);

let p;
let root;
let commits;
let made;
let from;
before(async () => {
  p = await platform();
  commits = sourceIn(p.remote, 1);
  made = lateChangesIn(p.remote, commits);
  root = p.clone();
  from = beginningsOf(p, root);
});
after(async () => { await p.close(); cleanTemps(); });

const taskIn = (report) => report.subjects.find((s) => s.kind === 'task');
const checksNow = () => Object.values(p.state.checks).map((c) => c.conclusion);
const production = (more) => resultOf('release', 200, { kind: 'verify', environment: 'production', ...more });

describe('a change of the task that is merged after the newer release', () => {
  for (const { first, late, looked } of rows) {
    test(`it ${late}; in the first release ${first}; the task was ${looked}`, async () => {
      const [source, second] = [commits[1], made[1]];
      const [how, was, delivered] = [LATE[late], FIRST[first], looked === LOOKS[1]];
      const id = 'ORD-7000';
      const name = (r) => `${r}-7000`;
      const old = (edit) => ({ ...releaseFacts(edit), id: name('r-1'), ref: `release/${name('r-1')}`, items: [id], commit: source.merge });
      const facts = { ...taskOf(source), id };
      // All before the late change is the same for each of them: it is played once (fixtures/beginnings.mjs).
      await from.key(`${first}, ${looked}`, async () => {
        await look(p, root, { release: name('r-1'), facts: old() });
        await look(p, root, { release: name('r-1'), facts: old((f) => { f.tests.push(production(was.more)); }) });
        if (was.deleted) await look(p, root, { release: name('r-1'), facts: old() });
        await look(p, root, { release: name('r-2'), facts: newerFacts({ id: name('r-2'), commit: source.later }) });
        if (delivered) assert.deepEqual([(await look(p, root, { task: id, facts })).exitCode, checksNow()], [0, ['success']]);
      });
      const third = (edit) => shifted(newerFacts({ id: name('r-3'), commit: how.without ? source.later : second, edit }), 200);
      if (how.third) await look(p, root, { release: name('r-3'), facts: third() });
      if (how.third?.status) await look(p, root, { release: name('r-3'), facts: third((f) => { f.tests.push(production(how.third)); }) });

      const now = withChange(facts, how.absent ? sha('absent') : second, how.merged);
      for (const _ of [1, 2]) {
        const report = await look(p, root, { task: id, facts: now });
        const task = taskIn(report);
        const said = JSON.stringify([report, p.state.checks]);
        const exit = how.exit ?? was.exit;
        assert.equal(report.exitCode, exit, said);
        assert.equal(task.state, delivered || exit === 0 ? 'delivered' : 'in_release', said);
        // Nobody tested the late change, so its commit is never green, also when the task is delivered.
        assert.equal(p.state.checks[sha(`second-${id}`)].conclusion, ['pending', 'failure', 'pending'][exit], said);
        // The commit of the tested change keeps its `success` only while that is proven.
        assert.equal(p.state.checks[source.head]?.conclusion === 'success', delivered && exit === 0, said);
        assert.deepEqual(task.missing, how.missing ? [{ change: 'change/400', release: name(how.missing) }] : [], said);
        // One line names both: what is missing there, or why it cannot be told.
        const both = `missing: change/400 .*release ${name(how.missing)}|problem: release ${name(how.missing)} .*cannot be told whether it still holds change/400 `;
        if (how.missing) assert.match(renderReconcile(report), new RegExp(both));
      }
    });
  }
});

test('the first release is asked in the same way: it went live before the change was merged, so it does not deliver it', async () => {
  const [source, second] = [commits[0], made[0]];
  const id = 'ORD-7999';
  const facts = withChange({ ...taskOf(source), id }, second, 390);
  await look(p, root, { release: 'r-7999', facts: { ...releaseFacts(), id: 'r-7999', ref: 'release/r-7999', items: [id], commit: source.merge } });
  const waiting = await look(p, root, { task: id, facts });
  // Nothing went wrong: the task waits for its next release, as it did for the first one.
  assert.deepEqual([waiting.exitCode, taskIn(waiting).state, taskIn(waiting).missing], [0, 'in_release', [{ change: 'change/400', release: 'r-7999' }]], JSON.stringify(waiting));
  await look(p, root, { release: 'r-8000', facts: shifted(newerFacts({ id: 'r-8000', commit: second }), 200) });
  const done = await look(p, root, { task: id });
  assert.deepEqual([done.exitCode, taskIn(done).state, taskIn(done).cause.ref, taskIn(done).missing], [0, 'delivered', 'release/r-8000', []], JSON.stringify(done));
});
