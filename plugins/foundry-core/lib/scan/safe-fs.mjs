/**
 * Bounded, read-only file access that never follows a link out of the tree it was given.
 * Node standard library only. No error message is returned: it can quote the content.
 */
import fs from 'node:fs';
import path from 'node:path';
import { LIMITS } from './limits.mjs';

export const toPosix = (p) => p.split(path.sep).join('/');

export function inside(base, file) {
  const rel = path.relative(base, file);
  return rel === '' || (!rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel));
}

const realOr = (p) => { try { return fs.realpathSync(p); } catch { return p; } };

/** { status: 'ok' | 'absent' | 'cnm' | 'escapes', buffer?, reason? } */
export function readBounded(file, base, max = LIMITS.fileBytes) {
  try {
    fs.lstatSync(file);
  } catch (e) {
    return e.code === 'ENOENT' || e.code === 'ENOTDIR' ? { status: 'absent' } : { status: 'cnm', reason: `cannot be inspected (${e.code})` };
  }
  let fd = null;
  try {
    const real = fs.realpathSync(file);
    if (!inside(realOr(base), real)) return { status: 'escapes', reason: 'a link leads out of the tree; not followed' };
    const st = fs.statSync(real);
    if (!st.isFile()) return { status: 'cnm', reason: 'is not a regular file' };
    if (st.size > max) return { status: 'cnm', reason: `is larger than ${max} bytes; not read` };
    fd = fs.openSync(real, 'r');
    const buffer = Buffer.alloc(st.size);
    const read = fs.readSync(fd, buffer, 0, st.size, 0);
    return { status: 'ok', buffer: buffer.subarray(0, read), mode: st.mode };
  } catch (e) {
    return { status: 'cnm', reason: `cannot be read (${e.code || 'error'})` };
  } finally {
    if (fd !== null) fs.closeSync(fd);
  }
}

/** Every file and link under `base`, sorted. `.git` is not content; `node_modules` is reported. */
export function walk(base) {
  const files = [];
  const links = [];
  const gaps = [];
  const visit = (dir, depth) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (e) {
      gaps.push({ path: toPosix(path.relative(base, dir)) || '.', reason: `directory cannot be listed (${e.code})` });
      return;
    }
    for (const e of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const full = path.join(dir, e.name);
      const rel = toPosix(path.relative(base, full));
      if (files.length + links.length >= LIMITS.files) {
        if (!gaps.some((g) => g.cap)) gaps.push({ path: rel, reason: `more than ${LIMITS.files} files; the rest was not read`, cap: true });
        return;
      }
      if (e.isSymbolicLink()) {
        links.push({ rel, escapes: !inside(realOr(base), realOr(full)) || !fs.existsSync(full) });
      } else if (e.isDirectory()) {
        if (e.name === '.git') continue;
        if (e.name === 'node_modules') gaps.push({ path: rel, reason: 'vendored node_modules is not inspected', vendored: true });
        else if (rel.endsWith('.claude/worktrees')) gaps.push({ path: rel, reason: 'agent worktrees are copies and are not inspected', vendored: true });
        else if (depth >= LIMITS.depth) gaps.push({ path: rel, reason: `deeper than ${LIMITS.depth} directories; not read` });
        else visit(full, depth + 1);
      } else if (e.isFile()) files.push(rel);
    }
  };
  visit(base, 0);
  return { files, links, gaps };
}
