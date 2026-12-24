/**
 * Writes the delivery file of a project: that one name in the folder that keeps its state, and nothing else. The only thing
 * this app ever writes in a project.
 *
 *   read(project)    { text, problem, folder, other }; `text` is null when there is no file, `problem` is null or 'link' |
 *                    'size' | 'text' when there is something that is not read; the folders are those of state-folder.mjs
 *   write(project, { folder, before, next })   'written', or 'changed' when the file is not `before` any more, or another
 *                    folder keeps the state of the project now: then nothing was done
 *
 * The new text goes into a file beside the old one, which takes its place whole. Just before that the old one is read
 * again, also at each new attempt when Windows says that a program holds it (replace.mjs). Between the two something
 * else could still write: there is no lock that an editor would know. A link is refused, because behind it may be a file
 * of something else.
 */
import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { access, chmod, lstat, mkdir, open, readFile, rename, rmdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { DELIVERY_NAME } from '../core/delivery-file.mjs';
import { createReplace } from './replace.mjs';
import { placeOf } from './state-folder.mjs';

const MAX_BYTES = 256 * 1024;
const NOT_READ = (problem) => ({ text: null, problem });
const statOf = async (name) => { try { return await lstat(name); } catch (error) { if (error.code === 'ENOENT') return null; throw error; } };

/** Every byte counts: what is not UTF-8 is refused, and a mark at the start is part of the text. */
function decoded(bytes) {
  try { return { text: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes), problem: null }; } catch { return NOT_READ('text'); }
}

async function textIn(file) {
  const folder = await statOf(path.dirname(file));
  if (!folder) return NOT_READ(null);
  if (!folder.isDirectory()) return NOT_READ('link');
  const own = await statOf(file);
  if (!own) return NOT_READ(null);
  if (!own.isFile()) return NOT_READ('link');
  return own.size > MAX_BYTES ? NOT_READ('size') : decoded(await readFile(file));
}

async function read(project) {
  const place = await placeOf(project);
  return { ...await textIn(path.join(project, place.folder, DELIVERY_NAME)), ...place };
}

/** The whole text on the disk under another name, with the modes of the old file, or those of any new one. */
async function besides(partial, text, mode) {
  const handle = await open(partial, 'wx');
  try { await handle.writeFile(text); await handle.sync(); } finally { await handle.close(); }
  if (mode !== null) await chmod(partial, mode & 0o777);
}

/** For the tests: `beforeReplacing` is the last moment at which something else can change the file, and `disk` stands in for the system. */
export function createDeliveryWriter({ beforeReplacing = () => {}, disk: { rename: renameFile = rename, ...system } = {} } = {}) {
  const isStill = async (project, { folder, before }) => { const now = await read(project); return now.problem === null && now.folder === folder && now.text === before; };

  async function write(project, { folder: name, before, next }) {
    const expected = { folder: name, before };
    if (!await isStill(project, expected)) return 'changed';
    const folder = path.join(project, name);
    const file = path.join(folder, DELIVERY_NAME);
    // A new file can take the place of one that its owner closed to writing, so that is asked first.
    if (before !== null) await access(file, constants.W_OK);
    const made = await mkdir(folder).then(() => true, (error) => { if (error.code === 'EEXIST') return false; throw error; });
    const partial = `${file}.${randomUUID()}.part`;
    const replace = createReplace({ ...system, rename: async (from, to) => {
      if (!await isStill(project, expected)) return 'changed';
      await renameFile(from, to);
      return 'written';
    } });
    let done = false;
    try {
      await besides(partial, next, before === null ? null : (await lstat(file)).mode);
      await beforeReplacing();
      const outcome = await replace(partial, file);
      done = outcome === 'written';
      return outcome;
    } finally {
      if (!done) await unlink(partial).catch(() => {});
      if (!done && made) await rmdir(folder).catch(() => {});
    }
  }
  return Object.freeze({ read, write });
}
