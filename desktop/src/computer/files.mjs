import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { access, mkdir, readFile, realpath, rename, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

export async function isFile(file) {
  try {
    await access(file, constants.X_OK);
    return (await stat(file)).isFile();
  } catch { return false; }
}

/** The parsed file, or null when it is missing or does not parse. */
export async function readJson(file) {
  try { return JSON.parse(await readFile(file, 'utf8')); } catch { return null; }
}

/** The real path of `file` when it exists inside `directory`, links followed; otherwise null. */
export async function resolveInside(directory, file) {
  try {
    const [root, target] = await Promise.all([realpath(directory), realpath(file)]);
    const relative = path.relative(root, target);
    return relative && !relative.startsWith('..') && !path.isAbsolute(relative) ? target : null;
  } catch { return null; }
}

/** Whether two paths are the same place, links followed. */
export async function samePlace(one, other) {
  const [a, b] = await Promise.all([one, other].map((file) => realpath(file).catch(() => path.resolve(file))));
  return a === b;
}

/** Readable by this person only, and never half written: a new file that replaces the old one. */
export async function writeJson(file, value) {
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const partial = `${file}.${randomUUID()}.part`;
  try {
    await writeFile(partial, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
    await rename(partial, file);
  } catch (error) {
    await unlink(partial).catch(() => {});
    throw error;
  }
}
