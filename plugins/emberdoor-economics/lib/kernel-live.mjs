/**
 * The kernel this plugin depends on, found on the disk. Node standard library only.
 *
 * The registers are read and checked by the kernel's one engine, so nothing here reads a row by itself.
 * The kernel lies beside this plugin in a checkout (plugins/<name>/) and two levels up in the cache of an
 * installation (<marketplace>/<name>/<version>/). Its name is read from this plugin's own manifest.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, '.claude-plugin', 'plugin.json'), 'utf8'));
const KERNEL = MANIFEST.dependencies[0].name;
const newestFirst = (a, b) => b.localeCompare(a, 'en', { numeric: true });

function kernelRoot() {
  const versions = path.join(ROOT, '..', '..', KERNEL);
  let names = [];
  try { names = fs.readdirSync(versions).sort(newestFirst); } catch { /* not the layout of a cache */ }
  return [path.join(ROOT, '..', KERNEL), ...names.map((v) => path.join(versions, v))].find((dir) => fs.existsSync(path.join(dir, 'lib', 'registers.mjs'))) ?? null;
}

const PARTS = ['emberdoor.mjs', 'registers.mjs', 'register-values.mjs', 'register-rows.mjs', 'reserved-acts.mjs', 'plugins.mjs', 'state-folders.mjs', 'printable.mjs',
  'contract-rules.mjs', 'signals.mjs', 'workpaper.mjs', 'workpaper-make.mjs'];
/** What is called here, in emberdoor-economics and in emberdoor-tax: this is one file in both. A kernel without one of them would break half way, with the exit code of a finding. */
const USED = ['artifactProblems', 'brief', 'cell', 'checkRegister', 'claimsInFile', 'clean', 'config', 'cut', 'defaultPluginsDir', 'fingerprint', 'isDate',
  'isObject', 'latestWorkpaper', 'loadActs', 'loadDescriptions', 'noticesFor', 'paperId', 'paths', 'printJson', 'readRows', 'readWorkpaper', 'rowsFile',
  'signalProblems', 'stateName', 'today', 'verifyWorkpaper', 'withPaper'];

async function loadKernel() {
  const root = kernelRoot();
  if (root === null) return { problem: `${KERNEL} is not installed beside this plugin, and it reads the registers: install it` };
  try {
    const parts = Object.assign({}, ...(await Promise.all(PARTS.map((name) => import(pathToFileURL(path.join(root, 'lib', name)))))));
    const missing = USED.filter((name) => typeof parts[name] !== 'function');
    if (missing.length) throw new Error(`it has no ${missing.join(', ')}`);
    const dir = path.join(root, 'schemas');
    /** What is wrong with a contract artifact, as a list. */
    parts.contractProblems = (name, data) => parts.artifactProblems(name, { dir, schema: JSON.parse(fs.readFileSync(path.join(dir, `${name}.schema.json`), 'utf8')) }, data);
    return { parts };
  } catch (e) {
    return { problem: `${KERNEL} at ${root} does not fit this version of the plugin: update both (${e.message})` };
  }
}

const loaded = await loadKernel();
/** The parts of the kernel used here, or null with the reason in kernelProblem. */
export const kernel = loaded.parts ?? null;
export const kernelProblem = loaded.problem ?? null;
