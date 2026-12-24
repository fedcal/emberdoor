import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { access, copyFile, mkdir, open, readFile, realpath, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { parseJson } from '../core/parse-json.mjs';
import { createReplace } from './replace.mjs';

export async function isFile(file) {
  try {
    await access(file, constants.X_OK);
    return (await stat(file)).isFile();
  } catch { return false; }
}

/** The parsed file, or null when it is missing or does not parse. */
export async function readJson(file) {
  try { return parseJson(await readFile(file, 'utf8')); } catch { return null; }
}

/** The real path of `file` when it exists inside `directory`, links followed; otherwise null. */
export async function resolveInside(directory, file) {
  try {
    const [root, target] = await Promise.all([realpath(directory), realpath(file)]);
    const relative = path.relative(root, target);
    return relative && !relative.startsWith('..') && !path.isAbsolute(relative) ? target : null;
  } catch { return null; }
}

/** Where a path leads, links followed; for what is not there, the path as it is written. */
const placeOf = (file) => realpath(file).catch(() => path.resolve(file));

/** Whether two paths are the same place, links followed. */
export async function samePlace(one, other) {
  const [a, b] = await Promise.all([one, other].map(placeOf));
  return a === b;
}

/** Whether `file` is `directory` itself or something in it, links followed. */
export async function isWithin(directory, file) {
  const relative = path.relative(...await Promise.all([directory, file].map(placeOf)));
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

const DISK = Object.freeze({ copyFile, rename: createReplace() });

/** On the disk, and not only in the system's memory, before anything takes the place of the old one. */
async function writeWhole(file, text) {
  const opened = await open(file, 'wx', 0o600);
  try { await opened.writeFile(text); await opened.sync(); } finally { await opened.close(); }
}

/** A copy of `file`, so that there is a document at every moment. One that may not be read can still be moved: then `true`. */
async function setAside(file, beside, disk) {
  try { await disk.copyFile(file, beside); return false; } catch (error) {
    if (error.code === 'ENOENT') return false;
    if (!['EACCES', 'EPERM'].includes(error.code)) throw error;
  }
  await disk.rename(file, beside);
  return true;
}

/**
 * Readable by this person only, and never half written: a new file that replaces the old one. With `beside`, the
 * old one stays there. When anything fails, the old one is where it was and nothing else is left.
 */
export async function writeJson(file, value, { beside = null, disk = DISK } = {}) {
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const partial = `${file}.${randomUUID()}.part`;
  let moved = false;
  try {
    await writeWhole(partial, `${JSON.stringify(value, null, 2)}\n`);
    if (beside) moved = await setAside(file, beside, disk);
    await disk.rename(partial, file);
  } catch (error) {
    await unlink(partial).catch(() => {});
    if (moved) await disk.rename(beside, file).catch(() => {});
    else if (beside) await unlink(beside).catch(() => {});
    throw error;
  }
}
