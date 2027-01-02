/**
 * Plays a part of the table of newer-release.mjs. It is played in three files, so that they run side by side.
 *
 *   playRows(what, count, keep)   `keep` chooses rows, `count` says how many there have to be
 */
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { renderReconcile } from '../../lib/render.mjs';
import { cleanTemps } from './project.mjs';
import { platform } from './platform.mjs';
import { beginningsOf } from './beginnings.mjs';
import { look, newerRows, sourceIn } from './newer-release.mjs';

/** The titles need no real commit: the rows are made again when the repository is there. */
const NAMES = Object.fromEntries(['head', 'merge', 'later', 'repaired', 'reverted', 'inPart', 'other', 'nowhere'].map((k, i) => [k, String(i).repeat(40)]));
const taskIn = (report) => report.subjects.find((s) => s.kind === 'task');

export function playRows(what, count, keep) {
  let p;
  let root;
  let made;
  let from;
  before(async () => {
    p = await platform();
    const [commits] = sourceIn(p.remote);
    root = p.clone();
    made = newerRows(commits);
    from = beginningsOf(p, root, made.filter(({ title }) => keep(title)).map((row) => row.looks));
  });
  after(async () => { await p.close(); cleanTemps(); });
  const checksNow = () => Object.values(p.state.checks).map((c) => c.conclusion);

  describe(`a newer release, seen from a task whose release went wrong in production: ${what}`, () => {
    const rows = newerRows(NAMES).map(({ title }, n) => ({ title, n })).filter(({ title }) => keep(title));
    test('the table has every combination', () => assert.equal(rows.length, count));

    for (const { title, n } of rows) {
      test(title, async () => {
        const { id, one, two, looks, expected, exitOfFirst } = made[n];
        const report = await from.looks(looks, (l) => look(p, root, l));
        const said = JSON.stringify([report, checksNow()]);
        const task = taskIn(report);
        assert.equal(report.exitCode, expected.exit, said);
        assert.equal(task.state, expected.state, said);
        if (expected.by) assert.equal(task.cause.ref, `release/${expected.by}`, said);
        assert.deepEqual(checksNow(), [expected.success ? 'success' : expected.exit === 1 ? 'failure' : 'pending'], said);
        assert.equal(task.problems.length > 0, !expected.success, said);
        if (expected.success) {
          assert.deepEqual(task.production.map((x) => [x.release, x.problems.length > 0]), [[one, true], [two, false]], said);
          assert.match(renderReconcile(report), new RegExp(`in production: [^;]*release ${one}[^;]*; [^;]*release ${two}`));
        }
        // Looking again changes nothing and says the same.
        const again = await look(p, root, { task: id });
        assert.deepEqual([again.exitCode, taskIn(again).state, taskIn(again).added], [expected.exit, expected.state, []], JSON.stringify(again));
        // Whatever became of the task, what stands against the first release is still there when it is asked for.
        assert.equal((await look(p, root, { release: one })).exitCode, exitOfFirst);
      });
    }
  });
}
