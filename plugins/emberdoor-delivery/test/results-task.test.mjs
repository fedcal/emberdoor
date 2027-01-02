// M153 · whatever happens to one result of a task, seen once: the generated table (fixtures/results-table.mjs).
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { beginningsOf } from './fixtures/beginnings.mjs';
import { cleanTemps } from './fixtures/project.mjs';
import { platform } from './fixtures/platform.mjs';
import { SUBJECTS, play, rowsFor } from './fixtures/results-table.mjs';

let p;
let root;
before(async () => { p = await platform(); root = p.clone(); });
after(async () => { await p.close(); cleanTemps(); });

describe('one result of a task', () => {
  const rows = rowsFor('task');
  let from;
  before(() => { from = beginningsOf(p, root, rows.map((row) => row.story.looks)); });
  test('the table has every combination', () => assert.equal(rows.length, 5 * 2 * 2 * 3 - 4));

  for (const { title, story, expected, ref, id } of rows) {
    test(title, async () => {
      const { report, subject, check } = await play(p, root, from, story, id);
      const said = JSON.stringify(report);
      assert.equal(report.exitCode, expected.exit, said);
      assert.equal(subject.state === SUBJECTS.task.good, expected.good, said);
      if (expected.state) assert.equal(subject.state, expected.state);
      if (expected.exit === 2) assert.ok(said.includes(ref), `the answer names ${ref}: ${said}`);
      assert.equal(check === 'success', expected.good, 'the check on the commit');
    });
  }
});
