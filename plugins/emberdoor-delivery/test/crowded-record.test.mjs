// M153 · many tasks and releases in one record. The rows of the tables are each alone in theirs (fixtures/beginnings.mjs), so
// here one part of a table is played again with every row in the same record and the same clone: what stands for one of
// them never becomes the answer for another one, whether it is asked for alone or with all the others.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { verifyLedger } from '../lib/verify-ledger.mjs';
import { platform } from './fixtures/platform.mjs';
import { cleanTemps } from './fixtures/project.mjs';
import { look, newerRows, sourceIn } from './fixtures/newer-release.mjs';

const STORIES = 16;
/** Its release could hold the changes of every task, so it is played after the others. */
const NOWHERE = 'was built from a commit that is not there';
const PART = (title) => title.startsWith('a test failed') && title.endsWith('the task was in_release') && !title.includes('lists the task');

describe('sixteen stories in one record: a red release, and for each one but the first another newer release', () => {
  let p;
  let root;
  let rows;
  let last;
  before(async () => {
    p = await platform();
    const [first, ...copies] = sourceIn(p.remote, STORIES);
    root = p.clone();
    const chosen = newerRows(first).map(({ title }, i) => ({ title, i })).filter(({ title }) => PART(title));
    assert.equal(chosen.length, STORIES);
    const all = chosen.map(({ i }, n) => newerRows(copies[n], n)[i]);
    [rows, last] = [all.filter((r) => !r.title.includes(NOWHERE)), all.find((r) => r.title.includes(NOWHERE))];
    // One look of each story at a time, so that what belongs to one of them stands between the looks of the others.
    for (let n = 0; n < Math.max(...rows.map((r) => r.looks.length)); n += 1) {
      for (const { looks } of rows) if (looks[n]) await look(p, root, looks[n]);
    }
  });
  after(async () => { await p.close(); cleanTemps(); });

  const taskIn = (report, id) => report.subjects.find((s) => s.kind === 'task' && s.id === id);
  const checkOf = (task) => p.state.checks[p.state.tasks[task].changes[0].heads.at(-1).commit]?.conclusion;

  test('asked for alone, each task has the answer that it has in a record of its own', async () => {
    for (const { id, one, two, title, expected } of rows) {
      const report = await look(p, root, { task: id });
      const task = taskIn(report, id);
      const said = `${title}: ${JSON.stringify(report)}`;
      assert.deepEqual([report.exitCode, task.state, task.added], [expected.exit, expected.state, []], said);
      assert.equal(checkOf(id), expected.success ? 'success' : expected.exit === 1 ? 'failure' : 'pending', said);
      assert.equal(task.problems.length > 0, !expected.success, said);
      if (expected.by) assert.equal(task.cause.ref, `release/${expected.by}`, said);
      assert.ok(task.production.every((x) => [one, two].includes(x.release)), said);
    }
  });

  test('all of them at once: the same state for each, and one red story takes nothing from the others', async () => {
    const open = rows.filter(({ expected }) => !expected.success);
    const report = await look(p, root, {});
    assert.equal(report.exitCode, 1);
    assert.deepEqual(report.subjects.filter((s) => s.kind === 'task').map((s) => s.id).sort(), open.map((r) => r.id).sort());
    for (const { id, title, expected } of open) {
      const { state, added, problems } = taskIn(report, id);
      assert.deepEqual([state, added, problems.length > 0], [expected.state, [], true], `${title}: ${JSON.stringify(taskIn(report, id))}`);
    }
    for (const { id, expected } of rows) assert.equal(checkOf(id) === 'success', expected.success, id);
  });

  test('the record holds them all, and is as it was written', () => {
    const r = verifyLedger(p.ctx(root), { fetch: true });
    assert.equal(r.verdict, 'intact', JSON.stringify(r.problems));
    const subjects = new Set(Object.keys(p.record()).map((f) => f.split('/').slice(0, 2).join('/')));
    assert.equal(subjects.size, rows.length + rows.reduce((n, { looks }) => n + new Set(looks.map((l) => l.release).filter(Boolean)).size, 0));
  });

  test('then a release of a commit that this clone has not: nobody can say that it does not hold the others, and what was delivered stays', async () => {
    for (const l of last.looks) await look(p, root, l);
    for (const { id, title, expected } of rows) {
      const report = await look(p, root, { task: id });
      assert.deepEqual([report.exitCode, taskIn(report, id).state], expected.success ? [0, 'delivered'] : [2, 'in_release'], `${title}: ${JSON.stringify(report)}`);
      assert.equal(checkOf(id) === 'success', expected.success, title);
    }
  });
});
