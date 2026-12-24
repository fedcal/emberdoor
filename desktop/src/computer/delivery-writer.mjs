/**
 * Writes the delivery file of a project: that one name in the project's own folder, and nothing else. The only thing
 * this app ever writes in a project.
 *
 *   read(project)                 { text, problem }; `text` is null when there is no file, `problem` is null or
 *                                 'link' | 'size' | 'text' when there is something that is not read
 *   write(project, before, next)  'written', or 'changed' when the file is not `before` any more: then nothing was done
 *
 * The new text goes into a file beside the old one, which takes its place whole. Just before that the old one is read
 * again. Between the two something else could still write: there is no lock that an editor would know. A link is
 * refused, because behind it may be a file of something else.
 */
import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { access, chmod, lstat, mkdir, open, readFile, rename, rmdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { DELIVERY_FILE } from '../core/delivery-file.mjs';

const MAX_BYTES = 256 * 1024;
const NOT_READ = (problem) => ({ text: null, problem });
const statOf = async (name) => { try { return await lstat(name); } catch (error) { if (error.code === 'ENOENT') return null; throw error; } };

/** Every byte counts: what is not UTF-8 is refused, and a mark at the start is part of the text. */
function decoded(bytes) {
  try { return { text: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes), problem: null }; } catch { return NOT_READ('text'); }
}

async function read(project) {
  const file = path.join(project, DELIVERY_FILE);
  const folder = await statOf(path.dirname(file));
  if (!folder) return NOT_READ(null);
  if (!folder.isDirectory()) return NOT_READ('link');
  const own = await statOf(file);
  if (!own) return NOT_READ(null);
  if (!own.isFile()) return NOT_READ('link');
  return own.size > MAX_BYTES ? NOT_READ('size') : decoded(await readFile(file));
}

/** The whole text on the disk under another name, with the modes of the old file, or those of any new one. */
async function besides(partial, text, mode) {
  const handle = await open(partial, 'wx');
  try { await handle.writeFile(text); await handle.sync(); } finally { await handle.close(); }
  if (mode !== null) await chmod(partial, mode & 0o777);
}

/** `beforeReplacing` is for the tests: the last moment at which something else can change the file. */
export function createDeliveryWriter({ beforeReplacing = () => {} } = {}) {
  const isStill = async (project, before) => { const now = await read(project); return now.problem === null && now.text === before; };

  async function write(project, before, next) {
    if (!await isStill(project, before)) return 'changed';
    const file = path.join(project, DELIVERY_FILE);
    const folder = path.dirname(file);
    // A new file can take the place of one that its owner closed to writing, so that is asked first.
    if (before !== null) await access(file, constants.W_OK);
    const made = await mkdir(folder).then(() => true, (error) => { if (error.code === 'EEXIST') return false; throw error; });
    const partial = `${file}.${randomUUID()}.part`;
    let done = false;
    try {
      await besides(partial, next, before === null ? null : (await lstat(file)).mode);
      await beforeReplacing();
      if (!await isStill(project, before)) return 'changed';
      await rename(partial, file);
      done = true;
      return 'written';
    } finally {
      if (!done) await unlink(partial).catch(() => {});
      if (!done && made) await rmdir(folder).catch(() => {});
    }
  }
  return Object.freeze({ read, write });
}
