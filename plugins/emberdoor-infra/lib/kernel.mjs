// Where the shared parsers and the register engine of emberdoor-core are. A plugin is installed apart from
// the kernel, so the path differs: beside this plugin in a checkout, or cache/<marketplace>/emberdoor-core/
// <version>/ once installed. No copy is kept here, and a kernel that is not found is said, never skipped.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KERNEL = 'emberdoor-core';
const PARSERS = path.join('lib', 'parse', 'index.mjs');
const ENGINE = path.join('lib', 'registers.mjs');
const VALUES = path.join('lib', 'register-values.mjs');

const newestFirst = (a, b) => b.localeCompare(a, 'en', { numeric: true });
const folders = (dir) => {
  try { return fs.readdirSync(dir); } catch { return []; }
};

/** The root of the newest kernel that has these files, or null. */
export function findKernel(pluginRoot = PLUGIN_ROOT) {
  const installed = path.resolve(pluginRoot, '..', '..', KERNEL);
  return [
    path.resolve(pluginRoot, '..', KERNEL),
    ...folders(installed).sort(newestFirst).map((version) => path.join(installed, version)),
  ].find((root) => [PARSERS, ENGINE, VALUES].every((file) => fs.existsSync(path.join(root, file)))) ?? null;
}

/** { parsers, engine, values }: the modules of the kernel this plugin reads with. */
export async function loadKernel(pluginRoot) {
  const root = findKernel(pluginRoot);
  if (!root) throw new Error('emberdoor-core was not found beside this plugin: install or update it');
  const load = (file) => import(pathToFileURL(path.join(root, file)).href);
  return { parsers: await load(PARSERS), engine: await load(ENGINE), values: await load(VALUES) };
}
