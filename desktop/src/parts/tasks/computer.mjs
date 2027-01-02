import { diskOf, isGone } from '../../computer/tasks/folder-identity.mjs';
import { freeKeys } from '../../computer/tasks/local-key.mjs';
import { CommandError } from '../../core/command-error.mjs';
import { each } from '../../core/tasks/each.mjs';
import { limited } from '../../core/limit.mjs';
import { inOrder, rowOf } from '../../core/tasks/order.mjs';
import { stepOf } from '../../core/tasks/step-of.mjs';
import { NewerFormat } from '../../services/records.mjs';
import { createFormer } from '../../services/tasks/former.mjs';
import { isDraft, localTask } from './new-task.mjs';

/** More than a person writes, and too few for a page that asks without end to fill the disk. */
const SELDOM = { most: 30, within: 60_000 };

const lineIf = (count, key) => (count > 0 ? [[key, { count }]] : []);
/** Both questions say the folder of before by its whole path: two folders can have the same name. */
const QUESTIONS = {
  bring: ({ folder, count, local, own, both }, now) => ({
    title: ['confirm.tasks.bring.title', {}],
    lines: [
      ['confirm.tasks.bring.before', { folder }], ['confirm.tasks.bring.now', { folder: now }], ['confirm.tasks.bring.count', { count }],
      ...lineIf(local, 'confirm.tasks.bring.local'), ...lineIf(own, 'confirm.tasks.bring.own'), ...lineIf(both, 'confirm.tasks.bring.both'), ['confirm.tasks.bring.disk', {}],
    ],
    button: ['confirm.tasks.bring.button', {}],
  }),
  refuse: ({ folder }) => ({ title: ['confirm.tasks.refuse.title', {}], lines: [['confirm.tasks.refuse.stay', { folder }], ['confirm.tasks.refuse.back', {}]], button: ['confirm.tasks.refuse.button', {}] }),
};

/** A project whose folder was renamed or moved. The window names the folder it was told of; what it names is only compared. */
function formerCommands({ project, dataStore, delivery, askToConfirm, tell, tasks }) {
  let made = null;
  const former = () => (made ??= createFormer({ dataStore, store: tasks.store, drafts: tasks.drafts, diskOf, isGone, repositoryOf: async (folder) => (await delivery.read(folder)).repository ?? null }));
  async function offered(folder, before) {
    const found = await former().look(folder);
    if (found?.folder !== before) throw new CommandError('tasks-former-changed');
    return found;
  }
  /** Looked at again after the answer: the folder of before may be there again. */
  const answered = (question, act) => project.changing(async (request) => {
    const folder = project.seen(request);
    const found = await offered(folder, request.from);
    if (!await askToConfirm(QUESTIONS[question](found, folder))) return { outcome: 'cancelled' };
    project.seen(request);
    await offered(folder, request.from);
    return act(folder, request.from);
  });
  return {
    'tasks.former': async (request) => former().look(project.seen(request)),
    'tasks.bring': answered('bring', async (folder, before) => {
      try { return { outcome: 'brought', ...await former().bring(folder, before) }; } catch (error) {
        throw error instanceof NewerFormat ? error : new CommandError('tasks-not-brought', { cause: error });
      } finally { for (const name of ['tasks', 'task']) tell(name); }
    }),
    'tasks.refuse': answered('refuse', async (folder, before) => { await former().refuse(folder, before); return { outcome: 'refused' }; }),
  };
}

export function commands({ project, tasks, draw, ...given }) {
  /** One that cannot be read hides only itself, and is named. */
  async function readRow({ id, key }, made) {
    try {
      const found = await tasks.facts.read(id);
      return found ? { row: rowOf(found, stepOf(found), made) } : { broken: { key, newer: false } };
    } catch (error) {
      if (error instanceof CommandError || error instanceof NewerFormat) return { broken: { key, newer: error instanceof NewerFormat } };
      throw error;
    }
  }

  return {
    ...formerCommands({ project, tasks, ...given }),
    'tasks.read': async (request) => {
      project.seen(request);
      const left = project.left();
      const { tasks: entries, whole } = await tasks.store.entries();
      const read = await each(entries, (entry, i) => { if (left.aborted) throw new CommandError('other-project'); return readRow(entry, i); });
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
