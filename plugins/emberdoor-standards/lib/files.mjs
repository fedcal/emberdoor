/**
 * The files of a project, and their text. One rule: whatever is there is either read or named with
 * the reason it was not, so that "nothing found" can be told from "nothing read".
 *
 * Nothing outside the project's real folder is opened: a link, or a name in git's list, can lead out.
 * Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { runGit } from './safe-git.mjs';

export const MAX_BYTES = 16 * 1024 * 1024;
const TOO_BIG = `is larger than ${MAX_BYTES / 1024 / 1024} MB`;
const ALL = '.';

/** Is `file` the folder `root` or below it? Both are real, absolute paths. `p` is path.win32 or path.posix. */
export function inside(root, file, p = path) {
  const rel = p.relative(root, file);
  return !p.isAbsolute(rel) && rel.split(p.sep)[0] !== '..';
}

/** A path as a person gives it, in the form git uses, or null when it is not in the project. */
export function nameInProject(root, given, p = path) {
  const full = p.resolve(root, given);
  return inside(root, full, p) ? p.relative(root, full).split(p.sep).join('/') || ALL : null;
}

const because = (e) => e?.code ?? 'unknown error';

/* ------------------------------------------------------------------ text */

/** Text for certain: UTF-8, or UTF-16 with its mark, with no zero byte. A PDF or an RTF file can look like it. */
function decoded(bytes) {
  const mark = bytes.length > 1 ? bytes.readUInt16BE(0) : 0;
  try {
    let text;
    if (mark === 0xfffe) text = new TextDecoder('utf-16le', { fatal: true }).decode(bytes);
    else if (mark === 0xfeff) text = new TextDecoder('utf-16le', { fatal: true }).decode(Buffer.from(bytes).swap16());
    else text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return text.includes('\0') || /^\s*(?:%PDF-|\{\\rtf)/.test(text) ? null : text;
  } catch { return null; }
}

const at = (bytes, offset, words) => bytes.toString('latin1', offset, offset + words.length) === words;
/** How each kind of image begins. Two marks are short, so the size or the fields after them must fit as well. */
const IMAGE = [
  (b) => at(b, 0, '\x89PNG\r\n\x1a\n') && at(b, 12, 'IHDR'),
  (b) => at(b, 0, '\xff\xd8\xff'),
  (b) => at(b, 0, 'GIF87a') || at(b, 0, 'GIF89a'),
  (b) => at(b, 0, 'RIFF') && at(b, 8, 'WEBP'),
  (b) => at(b, 0, 'II*\0') || at(b, 0, 'MM\0*'),
  (b) => at(b, 4, 'ftyp') && /^(?:avi[fs]|hei[cx]|mif1)$/.test(b.toString('latin1', 8, 12)),
  (b) => at(b, 0, 'BM') && b.length >= 26 && b.readUInt32LE(2) === b.length,
  (b) => at(b, 0, 'icns') && b.length >= 8 && b.readUInt32BE(4) === b.length,
  (b) => (at(b, 0, '\0\0\x01\0') || at(b, 0, '\0\0\x02\0')) && b.length >= 10 && b.readUInt16LE(4) > 0 && b[9] === 0,
];
/** An image by its content, whatever its name. With a packed file or a PDF inside it is more than an image. */
const isImage = (bytes) => IMAGE.some((begins) => begins(bytes)) && !bytes.includes('PK\x03\x04', 0, 'latin1') && !bytes.includes('%PDF-', 0, 'latin1');

/** The bytes of a regular file, or why not. The size is checked while reading too: a file can grow. */
function bytesOf(file) {
  if (!fs.statSync(file).isFile()) return { why: 'is not a regular file' };
  // A pipe put there in the meantime must not stop the search. Windows has neither flag.
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK ?? 0) | (fs.constants.O_NOFOLLOW ?? 0));
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile()) return { why: 'is not a regular file' };
    if (stat.size > MAX_BYTES) return { why: TOO_BIG };
    const parts = [];
    let size = 0;
    for (;;) {
      const part = Buffer.allocUnsafe(Math.max(stat.size - size, 0) + 1);
      const n = fs.readSync(fd, part, 0, part.length, null);
      if (n === 0) return { bytes: Buffer.concat(parts, size) };
      size += n;
      if (size > MAX_BYTES) return { why: TOO_BIG };
      parts.push(part.subarray(0, n));
    }
  } finally { fs.closeSync(fd); }
}

/**
 * { text, why, image } of one file. `why` says that it cannot count as read. A file that is not text for
 * certain has both: what can be found in it is worth showing, and finding nothing proves nothing.
 */
export function textOf(file) {
  try {
    const { bytes, why } = bytesOf(file);
    if (why) return { text: '', why };
    const text = decoded(bytes);
    if (text !== null) return { text };
    const image = isImage(bytes);
    return { text: bytes.toString('latin1'), image, why: image ? 'is an image. Look at it, then accept images with --allow images' : 'is not plain text in UTF-8 or UTF-16' };
  } catch (e) { return { text: '', why: `cannot be read (${because(e)})` }; }
}

/** The real path of a name in git's list, or why it is not opened. */
export function realPathOf(root, name) {
  let file;
  try { file = fs.realpathSync.native(path.join(root, name)); } catch (e) {
    return { why: because(e) === 'ENOENT' ? 'is in the list of git and not in the folder' : `cannot be read (${because(e)})` };
  }
  if (!inside(root, file)) return { why: 'leads outside the project, so it was not opened' };
  try {
    if (fs.statSync(file).isDirectory()) return { why: 'is a folder git does not look into: another repository, or a link. Search it on its own' };
  } catch (e) { return { why: `cannot be read (${because(e)})` }; }
  return { file };
}

/* ------------------------------------------------------------------ list */

const same = (name) => name.replace(/\/$/, '').normalize('NFC');
const fileId = (file) => { const s = fs.lstatSync(file, { bigint: true }); return s.ino ? `${s.dev}:${s.ino}` : null; };

/** What is in the folder and in neither list: git is silent about pipes, and about folders it cannot open. */
function missedByGit(root, from, files, ignored) {
  const known = new Set([...files, ...ignored].map(same));
  let ids = null;
  const listedOtherwise = (name) => { // the same file under another spelling, where capitals do not matter
    ids ??= new Set(files.flatMap((f) => { try { return [fileId(path.join(root, f))]; } catch { return []; } }));
    try { const id = fileId(path.join(root, name)); return id !== null && ids.has(id); } catch { return false; }
  };
  const problems = [];
  const folders = [from];
  while (folders.length) {
    const folder = folders.pop();
    let entries;
    try { entries = fs.readdirSync(path.join(root, folder), { withFileTypes: true }); } catch (e) {
      problems.push(`${folder} cannot be opened (${because(e)})`);
      continue;
    }
    for (const entry of entries) {
      const name = folder === ALL ? entry.name : `${folder}/${entry.name}`;
      if (name === '.git' || known.has(same(name))) continue; // the first is git's own data
      if (entry.isDirectory() && entry.name !== '.git') folders.push(name);
      else if (!listedOtherwise(name)) problems.push(`${name} is there and git does not list it`);
    }
  }
  return problems;
}

/** Does the project have a folder of this name, reached without a link? Only then is it walked. */
function isPlainFolder(root, name) {
  const full = path.join(root, name);
  try { return fs.lstatSync(full).isDirectory() && inside(root, fs.realpathSync.native(full)); } catch { return false; }
}

const names = (out) => out.split('\0').filter(Boolean);
const list = (root, name, ...options) => names(runGit(root, ['--literal-pathspecs', 'ls-files', '-z', ...options, '--', name], { maxBuffer: 1 << 28 }));

/**
 * { files, ignored, problems } under the real folder `root`. With no path the scope is the project as
 * git sees it, and `ignored` says what that leaves out. A path that was given is taken whole, also what git ignores in it.
 */
export function listFiles(root, given) {
  const files = new Set();
  const problems = [];
  let ignored = [];
  for (const one of given.length ? given : [ALL]) {
    const name = nameInProject(root, one);
    if (name === null) { problems.push(`${one} is not in the project`); continue; }
    try {
      const listed = list(root, name, '--cached', '--others', ...(given.length ? [] : ['--exclude-standard']));
      if (!given.length) ignored = list(root, name, '--others', '--ignored', '--exclude-standard', '--directory').map((n) => n.replace(/\/$/, ''));
      if (!listed.length) problems.push(`git lists no file in ${given.length ? one : 'the project'}`);
      for (const f of listed) files.add(f);
      if (listed.length && isPlainFolder(root, name)) problems.push(...missedByGit(root, name, listed, ignored));
    } catch (e) { problems.push(`git could not list the files of ${given.length ? one : root} (${because(e)})`); }
  }
  return { files: [...files], ignored, problems: [...new Set(problems)] };
}
