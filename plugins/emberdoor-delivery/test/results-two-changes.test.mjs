// M153 · the results of a task with two changes: two generated tables (fixtures/results-stories.mjs).
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { entriesOf, problemsIn } from '../lib/results.mjs';
import { beginningsOf } from './fixtures/beginnings.mjs';
import { cleanTemps } from './fixtures/project.mjs';
import { platform } from './fixtures/platform.mjs';
import { containmentRows, successes, tell, twoChangeRows } from './fixtures/results-stories.mjs';

let p;
let root;
before(async () => { p = await platform(); root = p.clone(); });
after(async () => { await p.close(); cleanTemps(); });

describe('two changes of one task, the rule alone', () => {
  const rows = containmentRows();
  test('the table has every combination', () => assert.equal(rows.length, 4 * (2 * 2 + 3) * 2 * 5));

  test('a pass on one change makes up for a result of the other only when the facts show that it holds it', () => {
    const none = (facts) => problemsIn('task', facts, entriesOf('task', facts, { tenant: 'orders', kind: 'task', id: facts.id })).length === 0;
    assert.deepEqual(rows.filter(({ facts, madeUp }) => none(facts) !== madeUp).map((r) => r.title), []);
  });
});

describe('two changes of one task', () => {
  const rows = twoChangeRows();
  let from;
  before(() => { from = beginningsOf(p, root, rows.map((row) => row.looks)); });
  test('the table has every combination', () => assert.equal(rows.length, 5 * 3 * 2 + 5 * 2));

  for (const row of rows) {
    test(row.title, async () => {
      const { report, checks } = await tell(p, root, from, row);
      const said = JSON.stringify([report, checks]);
      assert.equal(report.exitCode, row.expected.exit, said);
      assert.equal(report.subjects[0].problems.length > 0, row.expected.stands, said);
      if (row.expected.stands) assert.equal(successes(checks), 0, `no commit of the task: ${said}`);
    });
  }
});
