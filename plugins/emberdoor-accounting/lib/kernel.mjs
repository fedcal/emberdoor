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

const PARTS = ['emberdoor.mjs', 'registers.mjs', 'register-values.mjs', 'register-rows.mjs', 'reserved-acts.mjs', 'plugins.mjs',
  'names.mjs', 'pack-coverage.mjs', 'packs.mjs', 'state-folders.mjs', 'read-whole.mjs', 'safe-write.mjs', 'printable.mjs',
  'parse/csv.mjs', 'workpaper.mjs', 'workpaper-make.mjs'];
/** What is called here. A kernel without one of them would break half way, with the exit code of a finding. */
const USED = ['agentNames', 'brief', 'cell', 'checkRegister', 'checkRows', 'clean', 'config', 'coverage', 'cut', 'defaultPluginsDir', 'isDate', 'isFilled', 'isObject',
  'keptRegisters', 'loadDescriptions', 'loadPacks', 'normal', 'noticesFor', 'parseCsv', 'paths', 'printJson', 'latestWorkpaper', 'paperId', 'readRows', 'resolvePack', 'rowsFile', 'safeWrite', 'show',
  'stateBase', 'stateBases', 'stateName', 'today', 'valueProblems', 'verifyWorkpaper', 'withPaper'];

async function loadKernel() {
  if (root === null) return { problem: `${KERNEL} is not installed beside this plugin, and it reads the registers: install it` };
  try {
    const parts = Object.assign({}, ...(await Promise.all(PARTS.map(load))));
    const missing = USED.filter((name) => typeof parts[name] !== 'function');
    if (missing.length) throw new Error(`it has no ${missing.join(', ')}`);
    return { parts };
  } catch (e) {
    return { problem: `${KERNEL} at ${root} does not fit this version of the plugin: update both (${e.message})` };
  }
}

const loaded = await loadKernel();
/** The parts of the kernel used here, or null with the reason in kernelProblem. */
export const kernel = loaded.parts ?? null;
export const kernelProblem = loaded.problem ?? null;
