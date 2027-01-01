/**
 * Reading a project that is not trusted. Node standard library only.
 *
 *   findFiles(root, wanted, { exclude })   { files, links, problems }: no link is followed; links are named.
 *   readText(file)                         { text } or { problem }.
 *   clean(text, max?)                      text safe to print: one line, no control or direction codes.
 */

import fs from 'node:fs';
import path from 'node:path';

const MAX_BYTES = 8 * 1024 * 1024;
/** Well above the depth of a Java package tree; MAX_ENTRIES is what bounds the work. */
export const MAX_DEPTH = 40;
export const MAX_ENTRIES = 50_000;

/** Installed packages, build output and caches: other people's manifests, not this project's. */
export const SKIPPED = new Set([
  'node_modules', 'bower_components', 'vendor', 'Pods', 'Carthage', 'dist', 'build', 'out', 'target', 'bin', 'obj',
  'coverage', 'venv', 'site-packages', '__pycache__',
]);
export const isSkipped = (name) => SKIPPED.has(name) || (name.startsWith('.') && !['.mvn', '.github'].includes(name));

const UNSAFE = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0\ufff9-\uffff]/g;

export function clean(text, max = 120) {
  const s = String(text).slice(0, max + 1).replace(UNSAFE, '?');
  return s.length > max ? `${s.slice(0, max)}...` : s;
}

export function findFiles(root, wanted, { exclude = [] } = {}) {
  const files = [];
  const links = [];
  const problems = [];
  const tooDeep = [];
  const isDir = (full) => { try { return fs.statSync(full).isDirectory(); } catch { return false; } };
  const queue = [{ dir: root, rel: '', depth: 0 }];
  let seen = 0;
  while (queue.length) {
    const { dir, rel, depth } = queue.shift();
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) {
      problems.push(`${rel || '.'} cannot be listed (${e.code ?? 'error'})`);
      continue;
    }
    seen += entries.length;
    if (seen > MAX_ENTRIES) return { files, links, problems: [...problems, `the project has more than ${MAX_ENTRIES} entries and was not read whole`] };
    for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const at = rel ? `${rel}/${entry.name}` : entry.name;
      if (exclude.includes(at)) continue;
      if (entry.isDirectory()) {
        if (isSkipped(entry.name)) continue;
        if (depth === MAX_DEPTH) tooDeep.push(at);
        else queue.push({ dir: path.join(dir, entry.name), rel: at, depth: depth + 1 });
      } else if (wanted(entry.name, at)) files.push({ rel: at, full: path.join(dir, entry.name) });
      else if (entry.isSymbolicLink() && !isSkipped(entry.name) && isDir(path.join(dir, entry.name))) links.push(at);
    }
  }
  if (tooDeep.length) problems.push(`${tooDeep.length} ${tooDeep.length === 1 ? 'directory is' : 'directories are'} deeper than ${MAX_DEPTH} levels and not read, the first ${tooDeep[0]}`);
  return { files, links, problems };
}

export function readText(file) {
  let fd;
  try {
    const st = fs.lstatSync(file);
    if (st.isSymbolicLink()) return { problem: 'is a symbolic link, which is not followed' };
    if (!st.isFile()) return { problem: 'is not a regular file' };
    fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0));
    const size = fs.fstatSync(fd).size;
    if (size > MAX_BYTES) return { problem: `is larger than ${MAX_BYTES / 1024 / 1024} MB` };
    const text = new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(fd));
    return text.includes('\0') ? { problem: 'holds NUL bytes' } : { text: text.replace(/\r\n?/g, '\n') };
  } catch (e) {
    return { problem: e instanceof TypeError ? 'is not UTF-8 text' : `cannot be read (${e.code ?? 'error'})` };
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}
