/** Reads the delivery file of a project, and nothing else of it. It is never written. */
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { DELIVERY_FILE, readDelivery } from '../core/delivery-file.mjs';
import { resolveInside } from './files.mjs';

const MAX_BYTES = 256 * 1024;
const UNREADABLE = '';

/** The text, null when there is no file, or an empty text when it may not be read or is not a plain file of the project. */
async function textOf(project) {
  const file = path.join(project, DELIVERY_FILE);
  try {
    const { size } = await stat(file);
    const real = await resolveInside(project, file);
    if (!real || size > MAX_BYTES || !(await stat(real)).isFile()) return UNREADABLE;
    return await readFile(real, 'utf8');
  } catch (error) { return error.code === 'ENOENT' ? null : UNREADABLE; }
}

export const createDelivery = () => Object.freeze({ read: async (project) => readDelivery(await textOf(project)) });
