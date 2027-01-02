// M153 · a result of a release that is live, seen from the task it carries: a generated table (fixtures/results-stories.mjs).
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { beginningsOf } from './fixtures/beginnings.mjs';
import { cleanTemps } from './fixtures/project.mjs';
import { platform } from './fixtures/platform.mjs';
import { fromTaskRows, successes, tell } from './fixtures/results-stories.mjs';

let p;
let root;
before(async () => { p = await platform(); root = p.clone(); });
after(async () => { await p.close(); cleanTemps(); });

describe('a result of a release that is live, seen from its task', () => {
  const rows = fromTaskRows();
  let from;
  before(() => { from = beginningsOf(p, root, rows.map((row) => row.looks)); });
  test('the table has every combination', () => assert.equal(rows.length, (5 * 3 - 1) * 3));

  for (const row of rows) {
    test(row.title, async () => {
      const { report, checks } = await tell(p, root, from, row);
      const said = JSON.stringify([report, checks]);
      const task = report.subjects.find((s) => s.kind === 'task');
      assert.equal(report.exitCode, row.expected.exit, said);
      assert.equal(task.state, row.expected.state, said);
      assert.deepEqual(task.problems.map((x) => x.release), row.expected.stands ? [row.release] : [], said);
      assert.equal(successes(checks), row.expected.stands ? 0 : 1, said);
    });
  }
});
