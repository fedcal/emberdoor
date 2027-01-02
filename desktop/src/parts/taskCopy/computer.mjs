/**
 * Deletes the copy of the tasks of the open project (T27): the records and the history of each. The question names what cannot
 * be had again. After the yes everything is read again, so what appeared meanwhile is not lost without a name.
 */
import { CommandError } from '../../core/command-error.mjs';
import { each } from '../../core/tasks/each.mjs';
import { isNamedIn, lossOf, questionOf } from '../../core/tasks/copy.mjs';
import { NewerFormat } from '../../services/records.mjs';

export function commands({ project, tasks, askToConfirm, tell }) {
  async function readTask({ id, key }) {
    try { return { id, key, task: await tasks.store.read(id) }; } catch (error) {
      if (error instanceof CommandError || error instanceof NewerFormat) return { id, key, task: null };
      throw error;
    }
  }

  /** The tasks that may still be on their way: their history keeps the app from sending twice. When nobody can say which, all of them. */
  async function heldIn(entries) {
    const { state, writes } = await tasks.writes.open();
    const open = new Set(writes?.map(({ task }) => task));
    return new Set(entries.map(({ id }) => id).filter((id) => state !== 'ok' || open.has(id)));
  }

  async function look() {
    const { tasks: entries, whole } = await tasks.store.entries();
    return { entries, whole, loss: lossOf(await each(entries, readTask)), held: await heldIn(entries) };
  }

  /** The history first: without the names of the tasks nobody could find it again. */
  async function remove(folder, { entries, held }) {
    const elsewhere = new Set((await tasks.store.folders()).filter((one) => one.folder !== folder).flatMap((one) => one.tasks.map(({ id }) => id)));
    await each(entries.filter(({ id }) => !held.has(id) && !elsewhere.has(id)), ({ id }) => tasks.history.forget(id));
    // The store deletes in the project that is open.
    project.seen({ project: folder });
    await tasks.store.forget();
  }

  return {
    'taskCopy.forget': project.changing(async (request) => {
      const folder = project.seen(request);
      const before = await look();
      if (before.entries.length === 0 && before.whole) return { outcome: 'nothing' };
      if (!await askToConfirm(questionOf(project.describe().name, before.loss, { whole: before.whole, held: before.held.size }))) return { outcome: 'cancelled' };
      project.seen(request);
      const now = await look();
      if (!isNamedIn(before.loss, now.loss)) throw new CommandError('task-copy-changed');
      try { await remove(folder, now); } catch (error) {
        if (error instanceof CommandError) throw error;
        throw new CommandError('task-copy-not-deleted', { cause: error });
      } finally { for (const name of ['tasks', 'task']) tell(name); }
      return { outcome: 'deleted', kept: now.held.size };
    }),
  };
}
