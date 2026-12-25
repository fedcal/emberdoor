/** The keys of the tasks that are only on this computer (interface 1.1), drawn at random so that two computers of a group do not meet. */
import { randomInt } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { isLocalKey } from '../../core/tasks/task.mjs';

/** Those of a key: no vowel, so that they form no word, and none that looks like another one. */
const CHARACTERS = '23456789bcdfghjkmnpqrstvwxz';
const LENGTH = 5;
const drawn = () => Array.from({ length: LENGTH }, () => CHARACTERS[randomInt(CHARACTERS.length)]).join('');
/** With so many keys two in a row are taken by chance almost never. More than this is a mistake, and not bad luck. */
const MOST_DRAWS = 20;

/** The folders in docs/tasks: an analysis of another computer of the group can have a key that this one does not know. */
async function namesIn(folder) {
  try { return await readdir(path.join(folder, 'docs', 'tasks')); } catch (error) { if (['ENOENT', 'ENOTDIR'].includes(error.code)) return []; throw error; }
}

/** `count` keys that no task of the project in `folder` has. Nothing is written: a key is taken when its task is saved. */
export async function freeKeys(folder, store, { count = 1, draw = drawn } = {}) {
  const [{ tasks: own }, names] = await Promise.all([store.entries(), namesIn(folder)]);
  const taken = new Set([...own.map(({ key }) => key), ...names].map((name) => name.toLowerCase()));
  const keys = [];
  for (let i = 0; i < MOST_DRAWS * count && keys.length < count; i += 1) {
    const key = `LOCAL-t${draw()}`;
    if (!isLocalKey(key) || taken.has(key.toLowerCase())) continue;
    taken.add(key.toLowerCase());
    keys.push(key);
  }
  if (keys.length < count) throw new Error('no free key for a task of this computer');
  return keys;
}
