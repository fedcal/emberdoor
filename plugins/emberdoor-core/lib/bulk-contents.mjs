/**
 * What a copy, a link, an archive or a patch would put in place, read from the disk before it
 * runs (ROADMAP M95, security review of 2026-12-17, finding F3): `cp -R evil/. .`,
 * `rsync -a evil/ ./`, `tar xf e.tar` and `git apply add.patch` can all write a configuration
 * layer file without naming it.
 *
 * Each function answers "would `place` be written?" for the absolute places the caller lists. It
 * reads source directories with one lstat per place, and archives and patches as bytes: tar and
 * zip keep member names in clear, so a name found anywhere in the file counts. What cannot be
 * read here answers no, and is said so in the gate pages: a source that does not exist yet, a
 * remote one, standard input, bzip2, xz and 7z archives, an archive over MAX_ARCHIVE_BYTES. For
 * those the session record (lib/layer-session.mjs) is what holds.
 *
 * Node standard library only. Reads; never writes.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { comparable } from './config-layers.mjs';
import { foldName, plainLetters } from './fold-name.mjs';
import { optionValues, tarFile, targetFolders, toPosix } from './shell-tokens.mjs';

export const MAX_ARCHIVE_BYTES = 16 * 1024 * 1024;
const MAX_UNPACKED_BYTES = 64 * 1024 * 1024;
const MAX_PATCH_BYTES = 8 * 1024 * 1024;

const there = (p) => { try { fs.lstatSync(p); return true; } catch { return false; } };

/** `place` relative to directory `dir`, or null when it is not below it. */
function below(dir, place) {
  const d = comparable(dir);
  const p = comparable(place);
  return p.startsWith(d === '' ? '/' : `${d}/`) ? toPosix(place).slice(d.length + 1) : null;
}

/** Would copying, moving or linking `source` to `dest` put something at `place`? */
export function copyPlaces(source, dest, place) {
  const rel = below(dest, place);
  if (rel === null) return false;
  if (there(path.posix.join(source, rel))) return true; // the contents of source land in dest
  const base = path.posix.basename(source);
  return comparable(rel).startsWith(`${comparable(base)}/`) && there(path.posix.join(source, rel.slice(base.length + 1)));
}

function readCapped(file, cap) {
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > cap) return null;
    return fs.readFileSync(file);
  } catch { return null; }
}

/** Does the tar or zip archive `file` name a member that lands at `place` when unpacked in `dest`? */
export function archivePlaces(file, dest, places) {
  const wanted = places.map((p) => below(dest, p)).filter((rel) => rel !== null);
  if (!wanted.length) return false;
  let bytes = readCapped(file, MAX_ARCHIVE_BYTES);
  if (!bytes) return false;
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    try { bytes = zlib.gunzipSync(bytes, { maxOutputLength: MAX_UNPACKED_BYTES }); } catch { return false; }
  }
  // As bytes, and as text in which a look-alike letter reads as the plain one.
  const texts = [bytes.toString('latin1').toLowerCase(), plainLetters(bytes.toString('utf8')).toLowerCase()];
  return wanted.some((rel) => texts.some((text) => text.includes(rel.toLowerCase())));
}

const PATCH_PATH = /^(?:\+\+\+|rename to|copy to) "?([^"\t\r\n]+)/gm;

/** Does the patch `file`, applied in `dest` with `strip` leading components removed, write one of `places`? */
export function patchPlaces(file, dest, places, strip) {
  const bytes = readCapped(file, MAX_PATCH_BYTES);
  if (!bytes) return false;
  const wanted = places.map((p) => below(dest, p)).filter((rel) => rel !== null).map(foldName);
  for (const m of bytes.toString('utf8').matchAll(PATCH_PATH)) {
    const raw = foldName(m[1].trim());
    const named = strip === null ? raw : raw.split('/').slice(m[0].startsWith('+++') ? strip : Math.max(0, strip - 1)).join('/');
    if (wanted.some((rel) => named === rel || (strip === null && raw.endsWith(`/${rel}`)))) return true;
  }
  return false;
}

/* ------------------------------------------------------------------ the commands */

const COPIES = new Set(['cp', 'gcp', 'rsync', 'ditto', 'mv', 'gmv', 'ln', 'gln', 'install', 'copy-item', 'cpi', 'copy', 'move-item', 'mi', 'move']);
const TARS = new Set(['tar', 'gtar', 'bsdtar']);

/**
 * What a command copies or unpacks: `{ kind: "copy", sources, dest }`, `{ kind: "archive", file,
 * dest }` or `{ kind: "patch", file, dest, strip }`, in the words of the command, or null. A
 * missing `dest` is the working directory.
 */
export function bulkOf({ name, args, operands, inputs, pwsh }, git) {
  // `ditto -x` unpacks its first operand instead of copying it.
  if (name === 'ditto' && args.some((a) => /^-[A-Za-z]*x/.test(a))) return operands.length ? { kind: 'archive', file: operands[0], dest: operands[1] } : null;
  if (COPIES.has(name)) {
    const into = targetFolders({ name, args, pwsh }).concat(optionValues(args, ['-Destination', '-destination']));
    const dest = into.length ? into[into.length - 1] : operands[operands.length - 1];
    const sources = into.length ? operands.filter((o) => !into.includes(o)) : operands.slice(0, -1);
    return dest !== undefined && sources.length ? { kind: 'copy', sources, dest } : null;
  }
  if (TARS.has(name) || name === 'jar') {
    const extracts = args.some((a, i) => (i === 0 && /^[A-Za-z]*x[A-Za-z]*$/.test(a)) || /^-[A-Za-eg-z]*x/.test(a) || /^--(?:extr|ge)/.test(a));
    if (!extracts) return null;
    // Without a file, or with `-`, the archive is standard input: readable when it is a file on disk.
    const named = tarFile(args);
    const file = named === undefined || named === '-' ? inputs[0] : named;
    return file === undefined ? null : { kind: 'archive', file, dest: optionValues(args, ['-C', '--directory']).pop() };
  }
  if (name === 'unzip') {
    if (args.some((a) => /^-[A-Za-z]*[lptvZcz]/.test(a)) || !operands.length) return null;
    return { kind: 'archive', file: operands[0], dest: optionValues(args, ['-d'])[0] };
  }
  if (name === 'expand-archive') {
    const dest = optionValues(args, ['-DestinationPath', '-destinationpath'])[0];
    const file = optionValues(args, ['-Path', '-path', '-LiteralPath', '-literalpath'])[0] ?? operands.find((o) => o !== dest);
    return file === undefined ? null : { kind: 'archive', file, dest };
  }
  const strip = (list) => { const p = list.map((a) => /^-p(\d+)$/.exec(a)).find(Boolean); return p ? Number(p[1]) : null; };
  if (name === 'patch') {
    if (args.some((a) => a === '--dry-run' || a === '-C' || a === '--check')) return null;
    const file = optionValues(args, ['-i', '--input'])[0] ?? operands[1] ?? inputs[0];
    return file === undefined ? null : { kind: 'patch', files: [file], dest: optionValues(args, ['-d', '--directory'])[0], strip: strip(args) };
  }
  if (name === 'git' && git && ['apply', 'am'].includes(git.sub)) {
    if (git.rest.some((a) => /^--(?:check|stat|numstat|summary)$/.test(a)) && !git.rest.includes('--apply')) return null;
    const moved = git.rest.some((a) => a.startsWith('--directory'));
    return { kind: 'patch', files: [...git.operands, ...inputs], cwd: git.cwd, strip: moved ? null : strip(git.rest) ?? 1, moved };
  }
  return null;
}
