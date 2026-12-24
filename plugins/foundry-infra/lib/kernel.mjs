// Where the shared parsers of foundry-core are. A plugin is installed apart from the kernel, so the
// path differs: beside this plugin in a checkout, or cache/<marketplace>/foundry-core/<version>/ once
// installed. No copy of a parser is kept here, and a kernel that is not found is said, never skipped.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KERNEL = 'foundry-core';
const PARSERS = path.join('lib', 'parse', 'index.mjs');

const newestFirst = (a, b) => b.localeCompare(a, 'en', { numeric: true });
const folders = (dir) => {
  try { return fs.readdirSync(dir); } catch { return []; }
};

/** The parser file to load, or null. */
export function findParsers(pluginRoot = PLUGIN_ROOT) {
  const installed = path.resolve(pluginRoot, '..', '..', KERNEL);
  return [
    path.resolve(pluginRoot, '..', KERNEL),
    ...folders(installed).sort(newestFirst).map((version) => path.join(installed, version)),
  ].map((root) => path.join(root, PARSERS)).find((file) => fs.existsSync(file)) ?? null;
}

export async function loadParsers(pluginRoot) {
  const file = findParsers(pluginRoot);
  if (!file) throw new Error('foundry-core was not found beside this plugin: install or update it');
  return import(pathToFileURL(file).href);
}
