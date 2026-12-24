/**
 * Which folder of a project holds its state. A project keeps the one it was made with, so it can have the present name
 * or the earlier one, and works under that name for as long as it exists: this app never makes a second one.
 *
 *   placeOf(project)   { folder, other }; `other` is the second folder when it has a delivery file as well, else null
 *
 * The rule is that of the command line (lib/state-folders.mjs of the kernel plugin), and has to change with it: with
 * both, the newest that has a config.json, else the oldest, so that a folder made by accident never takes over.
 */
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { DELIVERY_NAME } from '../core/delivery-file.mjs';
import { FORMER, PRODUCT } from '../core/identity.mjs';

/** Oldest first. */
const FOLDERS = Object.freeze([FORMER.folder, PRODUCT.folder]);
const isThere = (file) => stat(file).then(() => true, () => false);

async function having(project, folders, ...name) {
  const there = await Promise.all(folders.map((folder) => isThere(path.join(project, folder, ...name))));
  return folders.filter((_, i) => there[i]);
}

export async function placeOf(project) {
  const present = await having(project, FOLDERS);
  const configured = await having(project, present, 'config.json');
  const folder = configured.at(-1) ?? present[0] ?? PRODUCT.folder;
  const [other = null] = await having(project, present.filter((one) => one !== folder), DELIVERY_NAME);
  return { folder, other };
}
