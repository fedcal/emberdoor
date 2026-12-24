/**
 * The kernel this plugin depends on, found on the disk. Node standard library only.
 *
 * The registers are read and checked by the kernel's one engine, so nothing here reads a row by itself.
 * The kernel lies beside this plugin in a checkout (plugins/<name>/) and two levels up in the cache of
 * an installation (<marketplace>/<name>/<version>/). Its name is read from this plugin's own manifest.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, '.claude-plugin', 'plugin.json'), 'utf8'));
const KERNEL = MANIFEST.dependencies[0].name;
const ENGINE = ['lib', 'registers.mjs'];

const newestFirst = (a, b) => b.localeCompare(a, 'en', { numeric: true });

/** The kernel's root folder, or null. `from` is this plugin's root; a test passes another one. */
export function kernelRoot(from = ROOT) {
  const versions = path.join(from, '..', '..', KERNEL);
  let names = [];
  try { names = fs.readdirSync(versions).sort(newestFirst); } catch { /* not the layout of a cache */ }
  const places = [path.join(from, '..', KERNEL), ...names.map((v) => path.join(versions, v))];
  return places.find((dir) => fs.existsSync(path.join(dir, ...ENGINE))) ?? null;
}

const root = kernelRoot();
const load = (name) => import(pathToFileURL(path.join(root, 'lib', name)));

/** The parts of the kernel used here, or null when it is not installed. */
export const kernel = root === null ? null : {
  name: KERNEL,
  ...(await load('foundry.mjs')),
  ...(await load('registers.mjs')),
  ...(await load('register-values.mjs')),
  ...(await load('reserved-acts.mjs')),
  ...(await load('plugins.mjs')),
};
export const KERNEL_NAME = KERNEL;
