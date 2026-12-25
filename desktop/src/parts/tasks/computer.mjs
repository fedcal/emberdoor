import { randomInt } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { CommandError } from '../../core/command-error.mjs';
import { limited } from '../../core/limit.mjs';
import { inOrder, rowOf } from '../../core/tasks/order.mjs';
import { stepOf } from '../../core/tasks/step-of.mjs';
import { isLocalKey } from '../../core/tasks/task.mjs';
import { NewerFormat } from '../../services/records.mjs';
import { isDraft, localTask } from './new-task.mjs';

/** Those of the key of a local task (interface 1.1): no vowel, so that they form no word, and none that looks like another one. */
const CHARACTERS = '23456789bcdfghjkmnpqrstvwxz';
const LENGTH = 5;
const drawn = () => Array.from({ length: LENGTH }, () => CHARACTERS[randomInt(CHARACTERS.length)]).join('');
/** With so many keys two in a row are taken by chance almost never. More than this is a mistake, and not bad luck. */
const MOST_DRAWS = 20;
/** More than a person writes, and too few for a page that asks without end to fill the disk. */
const SELDOM = { most: 30, within: 60_000 };
/** Each reads files, and a system lets a program have only some of them open. */
const AT_ONCE = 16;

/** The folders in docs/tasks: an analysis of another computer of the group can have a key that this one does not know. */
async function namesIn(folder) {
  try { return await readdir(path.join(folder, 'docs', 'tasks')); } catch (error) { if (['ENOENT', 'ENOTDIR'].includes(error.code)) return []; throw error; }
}

/** `act` on each, a few at a time, with the answers in the order of `all`. */
async function each(all, act) {
  const answers = [];
  let next = 0;
  const work = async () => { while (next < all.length) { const i = next; next += 1; answers[i] = await act(all[i]); } };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  return answers;
}

export function commands({ project, tasks, draw = drawn }) {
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

  async function freeKey(folder) {
    const [{ tasks: own }, names] = await Promise.all([tasks.store.entries(), namesIn(folder)]);
    const taken = new Set([...own.map(({ key }) => key), ...names].map((name) => name.toLowerCase()));
    for (let i = 0; i < MOST_DRAWS; i += 1) {
      const key = `LOCAL-t${draw()}`;
      if (isLocalKey(key) && !taken.has(key.toLowerCase())) return key;
    }
    throw new Error('no free key for a task of this computer');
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
      const key = await freeKey(folder);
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
