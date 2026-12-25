import { freeKeys } from '../../computer/tasks/local-key.mjs';
import { CommandError } from '../../core/command-error.mjs';
import { limited } from '../../core/limit.mjs';
import { inOrder, rowOf } from '../../core/tasks/order.mjs';
import { stepOf } from '../../core/tasks/step-of.mjs';
import { NewerFormat } from '../../services/records.mjs';
import { isDraft, localTask } from './new-task.mjs';

/** More than a person writes, and too few for a page that asks without end to fill the disk. */
const SELDOM = { most: 30, within: 60_000 };
/** Each reads files, and a system lets a program have only some of them open. */
const AT_ONCE = 16;

/** `act` on each, a few at a time, with the answers in the order of `all`. */
async function each(all, act) {
  const answers = [];
  let next = 0;
  const work = async () => { while (next < all.length) { const i = next; next += 1; answers[i] = await act(all[i]); } };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  return answers;
}

export function commands({ project, tasks, draw }) {
  /** One that cannot be read hides only itself, and is named. */
  async function readRow({ id, key }) {
    try {
      const found = await tasks.facts.read(id);
      return found ? { row: rowOf(found, stepOf(found)) } : { broken: { key, newer: false } };
    } catch (error) {
      if (error instanceof CommandError || error instanceof NewerFormat) return { broken: { key, newer: error instanceof NewerFormat } };
      throw error;
    }
  }

  return {
    'tasks.read': async (request) => {
      project.seen(request);
      const left = project.left();
      const { tasks: entries, whole } = await tasks.store.entries();
      const read = await each(entries, (entry) => { if (left.aborted) throw new CommandError('other-project'); return readRow(entry); });
      return { rows: inOrder(read.flatMap(({ row }) => row ?? [])), broken: read.flatMap(({ broken }) => broken ?? []), whole };
    },
    /** Nothing leaves this computer: the record goes to the app's own data. */
    'tasks.create': project.changing(limited(async (request) => {
      const folder = project.seen(request);
      if (!isDraft(request.draft)) throw new CommandError('unexpected');
      const [key] = await freeKeys(folder, tasks.store, { draw });
      // Another one may have been opened meanwhile, and the store writes in the one that is open.
      project.seen(request);
      try {
        const { refused } = await tasks.store.save([localTask(key, request.draft)]);
        if (refused.length > 0) throw new Error(`not the record of a task: ${refused[0].problems.join(', ')}`);
      } catch (error) {
        if (error instanceof CommandError || error instanceof NewerFormat) throw error;
        throw new CommandError('task-not-written', { cause: error });
      }
      return { key };
    }, SELDOM)),
  };
}
