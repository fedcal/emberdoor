/**
 * Files that several plugins carry as a copy, because a plugin installs alone (scripts/sync-shared.mjs).
 *
 * scripts/data/shared-files.json names each shared file once, by its source. The copies are not listed:
 * every other file of the same name is one, unless `namesakes` says it does another job. So a copy that
 * a new plugin brings is compared from its first day, with nothing to add by hand. A copy that a file imports
 * and that is not there is reported too; one that is only loaded by a path made at run time is not seen.
 *
 *   readList(root)               { list } or { error }
 *   sourceFiles(root)            path -> text of every script of the plugins, scripts/ and site/scripts/
 *   sharedProblems(files, list)  [{ file, message, source?, drifted? }], empty when every copy is equal
 */
import fs from 'node:fs';
import path from 'node:path';

import { pluginFolders } from '../../plugins/emberdoor-core/lib/plugins.mjs';
import { readModule, targetOf } from './module-imports.mjs';

export const LIST = 'scripts/data/shared-files.json';
const SCRIPT = /\.(mjs|cjs|js|sh|py)$/;
const LEFT_OUT = new Set(['node_modules', 'test', 'tests', 'fixtures']);
/** From this share of equal lines on, two files of one name are one file that was copied and changed. */
const ONE_FILE = 0.6;
const SHORT = 5;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function readList(root) {
  let list;
  try { list = JSON.parse(fs.readFileSync(path.join(root, LIST), 'utf8')); } catch (e) {
    return { error: `${LIST} ${e.code === 'ENOENT' ? 'does not exist' : 'cannot be read'}` };
  }
  return isObject(list?.sources) && isObject(list.namesakes) ? { list } : { error: `${LIST} needs "sources" and "namesakes"` };
}

function walk(root, rel, out) {
  if (!fs.existsSync(path.join(root, rel))) return out;
  for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
    const at = `${rel}/${e.name}`;
    if (e.isDirectory()) { if (!LEFT_OUT.has(e.name)) walk(root, at, out); } else if (e.isFile() && SCRIPT.test(e.name)) out.set(at, fs.readFileSync(path.join(root, at), 'utf8'));
  }
  return out;
}

export function sourceFiles(root) {
  const out = new Map();
  for (const name of pluginFolders(path.join(root, 'plugins'))) walk(root, `plugins/${name}`, out);
  for (const dir of ['scripts', 'site/scripts']) walk(root, dir, out);
  return out;
}

const linesOf = (text) => text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 3);

/** Are these two texts one file, copied and then changed? */
function oneFile(a, b) {
  const [x, y] = [linesOf(a), linesOf(b)];
  if (Math.min(x.length, y.length) < SHORT) return a === b;
  const left = new Map();
  for (const l of x) left.set(l, (left.get(l) ?? 0) + 1);
  const shared = y.filter((l) => { const n = left.get(l) ?? 0; left.set(l, n - 1); return n > 0; }).length;
  return shared / Math.max(x.length, y.length) >= ONE_FILE;
}

const nameOf = (file) => path.posix.basename(file);

function copyProblem(source, file, files) {
  if (files.get(file) === files.get(source)) return [];
  if (!oneFile(files.get(source), files.get(file))) return [{ file, message: `has the name of ${source} and another text: give it its own name, or say under "namesakes" in ${LIST} what it does` }];
  return [{ file, source, drifted: true, message: `differs from ${source}: change that one, then run node scripts/sync-shared.mjs` }];
}

/** Files of one name and nearly one text that the list does not know. One problem per pair with the first. */
function unlisted(group, files) {
  for (let i = 0; i < group.length; i += 1) {
    const twin = group.slice(i + 1).find((f) => oneFile(files.get(group[i]), files.get(f)));
    if (twin) return [{ file: twin, message: `is a copy of ${group[i]} that nobody compares: name one of them under "sources" in ${LIST}` }];
  }
  return [];
}

/** The imports of a text, read once: the same files are compared again for every change that is tried. */
const importsRead = new Map();
function importsOf(text) {
  if (!importsRead.has(text)) importsRead.set(text, readModule(text).imports ?? []);
  return importsRead.get(text);
}

/** The copies that a file imports and that are not there. */
function missingCopies(files, sourceOf, namesakes) {
  const missing = new Map();
  for (const [file, text] of files) {
    if (!file.endsWith('.mjs')) continue;
    for (const { from } of importsOf(text)) {
      const target = targetOf(file, from);
      const source = /^\.\.?\//.test(from) && !files.has(target) && !Object.hasOwn(namesakes, target) ? sourceOf.get(nameOf(target)) : undefined;
      if (source && source !== target && !missing.has(target)) missing.set(target, { file: target, source, drifted: true, message: `is missing, and ${file} imports it: run node scripts/sync-shared.mjs to copy ${source}` });
    }
  }
  return [...missing.values()];
}

export function sharedProblems(files, { sources, namesakes }) {
  const problems = [...Object.keys(sources), ...Object.keys(namesakes)].filter((f) => !files.has(f))
    .map((file) => ({ file, message: `is in ${LIST} and does not exist` }));
  const byName = Map.groupBy([...files.keys()].filter((f) => !Object.hasOwn(namesakes, f)), nameOf);
  const sourceOf = new Map();
  for (const source of Object.keys(sources).filter((f) => files.has(f))) {
    if (sourceOf.has(nameOf(source))) problems.push({ file: source, message: `${nameOf(source)} has two sources in ${LIST}` });
    else sourceOf.set(nameOf(source), source);
  }
  problems.push(...missingCopies(files, sourceOf, namesakes));
  for (const [name, group] of byName) {
    const source = sourceOf.get(name);
    if (source) problems.push(...group.filter((f) => f !== source).flatMap((f) => copyProblem(source, f, files)));
    else problems.push(...unlisted(group, files));
  }
  return problems;
}
