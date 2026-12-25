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

/** A UNC or protocol-relative path: merely inspecting one can contact its host on Windows. */
export const isNetworkPath = (p) => /^(\\\\|\/\/)/.test(String(p)) && !/^\\\\\?\\[A-Za-z]:/.test(String(p));

/** Where a link points, read without following it. */
const linkTarget = (p) => { try { return fs.readlinkSync(p); } catch { return ''; } };

/** UTF-8, or UTF-16 by its byte-order mark or the pattern of its zero bytes. */
export function decode(buffer) {
  if (buffer[0] === 0xff && buffer[1] === 0xfe) return buffer.subarray(2).toString('utf16le');
  if (buffer[0] === 0xfe && buffer[1] === 0xff) return Buffer.from(buffer.subarray(2, buffer.length - (buffer.length % 2))).swap16().toString('utf16le');
  const sample = buffer.subarray(0, 4_000);
  let even = 0;
  let odd = 0;
  for (let i = 0; i < sample.length; i += 1) if (sample[i] === 0) { if (i % 2) odd += 1; else even += 1; }
  if (odd > sample.length * 0.3 && even < sample.length * 0.02) return buffer.toString('utf16le');
  return buffer.toString('utf8').replace(/^\uFEFF/, '');
}

/** { status: 'ok' | 'absent' | 'cnm' | 'escapes', buffer?, reason? } */
export function readBounded(file, base, max = LIMITS.fileBytes) {
  if (!inside(base, file) && !inside(realOr(base), file)) return { status: 'escapes', reason: 'is outside the tree; not read' };
  if (isNetworkPath(linkTarget(file))) return { status: 'escapes', reason: 'a link leads to a network path; not followed' };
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
    // One byte more than expected: a file that grew or changed while being read was not read.
    const buffer = Buffer.alloc(st.size + 1);
    let read = 0;
    for (let n = 1; n > 0 && read < buffer.length; read += n) n = fs.readSync(fd, buffer, read, buffer.length - read, read);
    const after = fs.fstatSync(fd);
    if (read !== st.size || after.size !== st.size || after.mtimeMs !== st.mtimeMs) return { status: 'cnm', reason: 'changed while it was being read' };
    return { status: 'ok', buffer: buffer.subarray(0, read) };
  } catch (e) {
    return { status: 'cnm', reason: `cannot be read (${e.code || 'error'})` };
  } finally {
    if (fd !== null) fs.closeSync(fd);
  }
}

/**
 * Every file under `root`, sorted, reading links that stay inside `within` under the link's own
 * name. `.git` is not content; `node_modules` is reported. `links` are those not followed.
 */
export function walk(root, within = root) {
  const files = [];
  const links = [];
  const gaps = [];
  const limit = realOr(within);
  let folders = 0;
  const full_ = () => {
    const over = files.length + links.length >= LIMITS.files ? `${LIMITS.files} files` : folders > LIMITS.folders ? `${LIMITS.folders} folders` : null;
    if (over && !gaps.some((g) => g.cap)) gaps.push({ path: '.', reason: `more than ${over}; the rest was not read`, cap: true });
    return over !== null;
  };
  const visit = (dir, depth, stack) => {
    folders += 1;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (e) {
      gaps.push({ path: toPosix(path.relative(root, dir)) || '.', reason: `directory cannot be listed (${e.code})` });
      return;
    }
    const here = [...stack, realOr(dir)];
    for (const e of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const full = path.join(dir, e.name);
      const rel = toPosix(path.relative(root, full));
      if (full_()) return;
      let isDir = e.isDirectory();
      let isFile = e.isFile();
      if (e.isSymbolicLink()) {
        const real = isNetworkPath(linkTarget(full)) ? null : realOr(full);
        let st = null;
        try { if (real && inside(limit, real)) st = fs.statSync(real); } catch { /* broken */ }
        if (!st) { links.push({ rel, escapes: true }); continue; }
        isDir = st.isDirectory();
        isFile = st.isFile();
        if (isDir && here.some((s) => inside(real, s))) { gaps.push({ path: rel, reason: 'a link loops back into its own tree; not expanded' }); continue; }
      }
      const name = e.name.toLowerCase();
      if (isDir) {
        if (name === '.git') continue;
        if (name === 'node_modules') gaps.push({ path: rel, reason: 'vendored node_modules is not inspected', vendored: true });
        else if (/\.claude\/worktrees$/i.test(rel)) gaps.push({ path: rel, reason: 'agent worktrees are copies and are not inspected', vendored: true });
        else if (depth >= LIMITS.depth) gaps.push({ path: rel, reason: `deeper than ${LIMITS.depth} directories; not read` });
        else visit(full, depth + 1, here);
      } else if (isFile) files.push(rel);
      else gaps.push({ path: rel, reason: 'is not a regular file; not read' });
    }
  };
  visit(root, 0, []);
  return { files, links, gaps };
}
