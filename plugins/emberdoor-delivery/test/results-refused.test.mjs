// M153 · a result of a task when the push of the record is refused: a generated table (fixtures/results-stories.mjs).
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { beginningsOf } from './fixtures/beginnings.mjs';
import { cleanTemps } from './fixtures/project.mjs';
import { platform } from './fixtures/platform.mjs';
import { refusedRows, successes, tell } from './fixtures/results-stories.mjs';

let p;
let root;
before(async () => { p = await platform(); root = p.clone(); });
after(async () => { await p.close(); cleanTemps(); });

describe('the push of the record is refused', () => {
  const rows = refusedRows();
  let from;
  before(() => { from = beginningsOf(p, root, rows.map((row) => row.looks)); });
  test('the table has every combination', () => assert.equal(rows.length, 5 * 2 + 5 * 3 - 1));

  for (const row of rows) {
    test(row.title, async () => {
      const { report, checks } = await tell(p, root, from, row);
      const said = JSON.stringify([report, checks]);
      assert.equal(report.exitCode, row.expected.exit, said);
      assert.equal(successes(checks), row.expected.success ? 1 : 0, said);
    });
  }
});
