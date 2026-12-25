/** Reads the delivery file of a project, and nothing else of it. It is never written. */
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { DELIVERY_NAME, GONE, readDelivery } from '../core/delivery-file.mjs';
import { resolveInside } from './files.mjs';
import { placeOf } from './state-folder.mjs';

const MAX_BYTES = 256 * 1024;
const UNREADABLE = '';

/** The text, null when there is no file, or an empty text when it may not be read or is not a plain file of the project. */
async function textOf(project, folder) {
  const file = path.join(project, folder, DELIVERY_NAME);
  try {
    const { size } = await stat(file);
    const real = await resolveInside(project, file);
    if (!real || size > MAX_BYTES || !(await stat(real)).isFile()) return UNREADABLE;
    return await readFile(real, 'utf8');
  } catch (error) { return error.code === 'ENOENT' ? null : UNREADABLE; }
}

const isFolder = (project) => stat(project).then((found) => found.isDirectory(), () => false);

async function read(project) {
  if (!await isFolder(project)) return GONE;
  const place = await placeOf(project);
  return { ...readDelivery(await textOf(project, place.folder)), ...place };
}

/** The file as it is, for what its reading above does not give; null when there is none that may be read. */
async function text(project) {
  const { folder } = await placeOf(project);
  return (await textOf(project, folder)) || null;
}

export const createDelivery = () => Object.freeze({ read, text });
