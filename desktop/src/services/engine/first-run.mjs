/**
 * What the person is asked before the first run in a project: whether agents may work there, with their account and at their
 * cost. Nothing that the project brings for Claude Code is used (computer/engine/claude/options.mjs), so there is nothing of
 * it to agree to, and the dialog says so.
 *
 *   before(folder)    null when a run may start, else `declined`
 */
import { createRecords } from '../records.mjs';

const PROJECTS = 'engine-projects';
const FIRST = Object.freeze({ title: ['confirm.engine.first.title'], lines: [['confirm.engine.first.account'], ['confirm.engine.first.left-out'], ['confirm.engine.first.conventions']], button: ['confirm.engine.first.button'] });

/** `mainOf(folder)` is the main checkout of the project that the worktree of a task belongs to. */
export function createFirstRun({ mainOf, dataStore, askToConfirm }) {
  const projects = createRecords(dataStore, { collection: PROJECTS, format: 1 });
  return Object.freeze({
    async before(folder) {
      const main = await mainOf(folder);
      if ((await projects.load(main)).value?.agreed === true) return null;
      if (!await askToConfirm(FIRST)) return 'declined';
      await projects.save(main, { agreed: true });
      return null;
    },
  });
}
