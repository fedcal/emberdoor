// The files of a project. What is there is either read or named with the reason it was not.
// Links are not followed. Node standard library only.
import fs from 'node:fs';
import path from 'node:path';
import { unmeasured } from './report.mjs';

export const MAX_BYTES = 2 * 1024 * 1024;
export const MAX_FILES = 50_000;
const SKIP = new Set(['.git', 'node_modules', 'build', '.gradle', 'Pods', 'DerivedData', '.dart_tool', '.symlinks']);

/** Relative paths with forward slashes, sorted. `report` receives what could not be listed. */
export function listFiles(report, root) {
  const files = [];
  const walk = (dir, rel) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (files.length > MAX_FILES) return;
      const name = rel ? `${rel}/${e.name}` : e.name;
      if (e.isSymbolicLink()) unmeasured(report, 'files', name, 'is a link: it was not followed');
      else if (e.isDirectory()) { if (!SKIP.has(e.name)) walk(path.join(dir, e.name), name); }
      else if (e.isFile()) files.push(name);
    }
  };
  walk(root, '');
  if (files.length > MAX_FILES) unmeasured(report, 'files', root, `more than ${MAX_FILES} files: not all were listed`);
  return files;
}

/** The bytes of a regular file of a bounded size, or null with the reason reported under `row`. */
export function readBytes(report, row, root, name) {
  try {
    const file = path.join(root, name);
    const stat = fs.lstatSync(file);
    if (!stat.isFile()) return void unmeasured(report, row, name, 'is not a plain file: it was not read') ?? null;
    if (stat.size > MAX_BYTES) return void unmeasured(report, row, name, 'is too large to read') ?? null;
    return fs.readFileSync(file);
  } catch (err) {
    unmeasured(report, row, name, `could not be read (${err.code ?? 'error'})`);
    return null;
  }
}

/** Text without a byte order mark, with LF line ends; null when it could not be read. */
export function readText(report, row, root, name) {
  const bytes = readBytes(report, row, root, name);
  return bytes === null ? null : bytes.toString('utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
}

/** Comments of C-like sources removed, strings kept. */
export const stripComments = (text) => text.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (_, kept) => kept ?? ' ');
