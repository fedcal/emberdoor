/**
 * Which files enter the graph. The tree is untrusted input: links are never followed, a file is
 * opened only after its name passed every rule, sizes are checked before reading, and anything that
 * would make the answer partial without saying so (too many files, too slow, git unable to say what
 * is ignored) is `CouldNotMeasure`, never a smaller graph.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { STATE_DIRS } from './names.mjs';
import { runGit } from './safe-git.mjs';
import { stateFiles } from './state-folders.mjs';
import { matchesAny, globMatch } from './glob.mjs';
import { redact } from './redact.mjs';
import { keptOut } from './kept-out.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LISTS = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'data', 'scope.json'), 'utf8'));
/** Never read and never counted, under every name of the state folder. */
const MACHINERY = ['.git', ...STATE_DIRS.flatMap((dir) => LISTS.stateMachinery.map((name) => `${dir}/${name}`))];

export class CouldNotMeasure extends Error {}

export const SKIP_REASONS = Object.freeze([
  'ignored', 'excluded', 'builtin-excluded', 'sensitive', 'oversize', 'outside-root',
  'symlink', 'special', 'nested-repository', 'unusable-name', 'unreadable',
]);

// Defaults and ceilings at once: the settings file belongs to the checkout, which may only lower them.
const LIMITS = { maxFileBytes: 1_000_000, maxFiles: 20_000, deadlineSeconds: 60 };
/** One name for every rule comparison: a disk may store an accented name in another form than git. */
export const nameKey = (s) => s.normalize('NFC');
const MAX_DEPTH = 64;
const BINARY_PROBE = 8192;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** One settings file: its `graph` object, or null when the file is not there. */
function rawSettings(file) {
  const name = `${path.basename(path.dirname(file))}/config.json`;
  let text;
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > 1_000_000) throw new CouldNotMeasure(`${name} is not a readable settings file`);
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err instanceof CouldNotMeasure ? err : new CouldNotMeasure(`cannot read ${name} (${err.code})`);
  }
  let raw;
  try { raw = JSON.parse(text)?.graph ?? {}; } catch { throw new CouldNotMeasure(`${name} is not valid JSON, so the scope is unknown`); }
  if (!isObject(raw)) throw new CouldNotMeasure(`graph in ${name} must be an object`);
  return raw;
}

function checked(raw) {
  const out = { artifact: raw.artifact ?? 'tracked' };
  for (const key of ['include', 'exclude']) {
    const v = raw[key] ?? [];
    if (!Array.isArray(v) || !v.every((x) => typeof x === 'string' && x.length <= 300) || v.length > 200) {
      throw new CouldNotMeasure(`graph.${key} must be a list of at most 200 globs`);
    }
    out[key] = v;
  }
  for (const [key, ceiling] of Object.entries(LIMITS)) {
    const v = raw[key] ?? ceiling;
    if (typeof v !== 'number' || !(v > 0)) throw new CouldNotMeasure(`graph.${key} must be a positive number`);
    out[key] = Math.min(v, ceiling);
  }
  if (!['tracked', 'ignored'].includes(out.artifact)) throw new CouldNotMeasure('graph.artifact must be "tracked" or "ignored"');
  const aliases = raw.aliases ?? {};
  const good = ([from, to]) => from.length > 0 && from.length <= 100 && !from.startsWith('.') && typeof to === 'string' && to.length <= 300
    && !/^(?:[/~\\]|[A-Za-z]:)|(?:^|\/)\.\.(?:\/|$)/.test(to);
  if (!isObject(aliases) || Object.keys(aliases).length > 50 || !Object.entries(aliases).every(good)) {
    throw new CouldNotMeasure('graph.aliases must map at most 50 prefixes to folders inside the project');
  }
  out.aliases = aliases;
  for (const key of ['queryBudget', 'queryDepth', 'viewNodeLimit']) {
    if (raw[key] === undefined) continue;
    if (!Number.isInteger(raw[key]) || raw[key] < 1) throw new CouldNotMeasure(`graph.${key} must be a positive whole number`);
    out[key] = raw[key];
  }
  return out;
}

/**
 * The `graph` settings of the project, clamped: a checkout cannot raise a ceiling. A project with a
 * state folder under two names is read with both, and the narrower scope wins.
 */
export function readSettings(root) {
  const all = stateFiles(root, 'config.json').map(rawSettings).filter(Boolean).map(checked);
  const [first = checked({}), ...others] = all;
  return others.reduce((a, b) => ({
    ...b, ...a,
    ...Object.fromEntries(Object.keys(LIMITS).map((k) => [k, Math.min(a[k], b[k])])),
    exclude: [...a.exclude, ...b.exclude],
    includes: [...a.includes, b.include],
    artifact: [a, b].some((x) => x.artifact === 'ignored') ? 'ignored' : 'tracked',
  }), { ...first, includes: [first.include] });
}

export function deadline(seconds) {
  const end = performance.now() + seconds * 1000; // sub-millisecond, unlike Date.now()
  return () => {
    if (performance.now() > end) throw new CouldNotMeasure(`stopped after ${seconds}s (graph.deadlineSeconds); nothing was written`);
  };
}

function insideGitTree(root) {
  for (let dir = root; ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, '.git'))) return true;
    if (path.dirname(dir) === dir) return false;
  }
}

/**
 * What the repository's own ignore rules leave out, asked to git through lib/safe-git.mjs, which starts
 * no program the checkout names. The checkout's excludes file is replaced by the user's own, and a work
 * tree that is not this project is refused.
 */
function gitOf(root, seconds) {
  const git = (args) => runGit(root, args, { timeoutMs: Math.max(1, Math.ceil(seconds * 1000)), maxBuffer: 64 * 1024 * 1024 });
  let excludes = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'git', 'ignore');
  try { excludes = git(['config', '--global', '--path', '--get', 'core.excludesFile']).trim() || excludes; } catch { /* not set: git's default */ }
  const others = (...more) => git(['-c', 'core.untrackedCache=false', '-c', `core.excludesFile=${excludes}`, 'ls-files', '-z', '--others', '--exclude-standard', ...more]).split('\0').filter(Boolean);
  return { git, others };
}

/** Files git neither tracks nor ignores: they are in this tree and in no clone of it. Empty outside a repository. */
export function untrackedByGit(root, seconds) {
  if (!insideGitTree(root)) return [];
  try { return gitOf(fs.realpathSync(root), seconds).others(); } catch { throw new CouldNotMeasure('git could not list the files it does not track'); }
}

/**
 * The files that differ between two commits, below `root`: `{ files, below }`, `below` when the repository is larger than
 * `root`. `<a>...<b>` starts where the two parted. diff-tree compares recorded trees and never opens a file on disk, which
 * `git diff` can do, and then start a filter the checkout names.
 */
export function changedBetween(root, range, seconds) {
  if (!/^[\p{L}\p{N}_@][\p{L}\p{N}_@./~^{}+#-]*$/u.test(range) || !/[^.]\.\.\.?[^.]/.test(range)) throw new CouldNotMeasure('a range is written <commit>..<commit>');
  if (!insideGitTree(root)) throw new CouldNotMeasure('this is not a git repository, so there is no range to read');
  const { git } = gitOf(fs.realpathSync(root), seconds);
  try {
    const [, a, dots, b] = /^(.*?[^.])(\.\.\.?)([^.].*)$/.exec(range);
    const [first, to] = [a, b].map((name) => git(['rev-parse', '--verify', '--quiet', '--end-of-options', `${name}^{commit}`]).trim());
    const from = dots === '...' ? git(['merge-base', first, to]).trim() : first;
    const out = git(['diff-tree', '-r', '--name-only', '-z', '--no-renames', '--no-ext-diff', '--no-textconv', '--ignore-submodules=all', '--relative', from, to, '--']);
    return { files: out.split('\0').filter(Boolean), below: git(['rev-parse', '--show-prefix']).trim() !== '' };
  } catch { throw new CouldNotMeasure(`git could not compare the range ${range}`); }
}

function ignoredByGit(root, seconds) {
  if (!insideGitTree(root)) return { rules: 'none', ignored: new Set() };
  const { git, others } = gitOf(root, seconds);
  let out;
  let top;
  try {
    top = fs.realpathSync(git(['rev-parse', '--show-toplevel']).replace(/\r?\n$/, ''));
    out = others('--ignored', '--directory');
  } catch {
    throw new CouldNotMeasure('this is a git repository and git could not list the ignored files, so the scope is unknown');
  }
  if (root !== top && !root.startsWith(top.endsWith(path.sep) ? top : top + path.sep)) {
    throw new CouldNotMeasure('the git settings of this checkout point at another work tree, so its ignore rules cannot be asked');
  }
  return { rules: 'git', ignored: new Set(out.map((p) => nameKey(p.replace(/\/$/, '')))) };
}

/** A name that could break a one-line answer, a root-relative id or the "no absolute path" rule. */
function unusable(name, atRoot) {
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f-\u009f\u2028\u2029\\\ufffd]/.test(name)) return true;
  return atRoot && (/^~/.test(name) || /^[A-Za-z]:/.test(name));
}

const isSensitiveName = (name) => {
  const low = name.toLowerCase();
  return !LISTS.templates.includes(low) && LISTS.sensitiveNames.some((p) => globMatch(p, low));
};

const inDirList = (list, rel, name) => list.some((d) => (d.includes('/') ? rel === d || rel.endsWith(`/${d}`) : name === d));

const onlyMachinery = (dir) => {
  try { return fs.readdirSync(dir).every((n) => LISTS.stateMachinery.includes(n)); } catch { return false; }
};

/** Reads a regular file without following a link; null when it grew past the cap meanwhile. */
function readCapped(file, cap) {
  const flags = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0);
  const fd = fs.openSync(file, flags);
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile()) throw Object.assign(new Error('not a regular file'), { code: 'ENOTFILE' });
    if (stat.size > cap) return null;
    const buf = Buffer.alloc(stat.size);
    let n = 0;
    while (n < buf.length) {
      const got = fs.readSync(fd, buf, n, buf.length - n, n);
      if (!got) break;
      n += got;
    }
    return { buf: buf.subarray(0, n), mtimeMs: stat.mtimeMs };
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Walks `root` and calls `onFile({ rel, sha256, bytes, mtimeMs, binary, text })` for each file in scope, in
 * code-unit order. `text` is null for a binary file and is not retained by this function.
 */
export function scan(root, settings, onFile) {
  const check = deadline(settings.deadlineSeconds);
  const realRoot = fs.realpathSync(root);
  const git = ignoredByGit(realRoot, settings.deadlineSeconds);
  const hidden = git.rules === 'none' ? keptOut(realRoot) : () => false;
  const skipped = Object.fromEntries(SKIP_REASONS.map((r) => [r, 0]));
  const shown = [];
  // Everything passed over that git would give to anybody, sensitive names included: for the build, never printed.
  const left = new Set();
  let files = 0;
  let entriesSeen = 0;
  const seen = new Set();
  const includes = settings.includes.filter((list) => list.length).map((list) => list.map(nameKey));
  const exclude = settings.exclude.map(nameKey);

  const unopened = [];
  const skip = (reason, rel, printable = reason !== 'unusable-name', dir = false) => {
    skipped[reason] += 1;
    if (reason !== 'ignored') { left.add(rel); unopened.push({ path: rel, reason, dir, printable }); }
    if (printable) shown.push({ path: rel, reason });
  };

  const walk = (dirRel, depth) => {
    check();
    let entries;
    try {
      entries = fs.readdirSync(path.join(realRoot, dirRel), { withFileTypes: true });
    } catch (err) {
      if (!dirRel) throw new CouldNotMeasure(`cannot read the project folder (${err.code})`);
      skip('unreadable', dirRel, true, true);
      return;
    }
    entriesSeen += entries.length;
    if (entriesSeen > settings.maxFiles * 5) throw new CouldNotMeasure(`more than ${settings.maxFiles * 5} entries (graph.maxFiles); set graph.exclude or raise the limit`);
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const e of entries) {
      const rel = dirRel ? `${dirRel}/${e.name}` : e.name;
      const full = path.join(realRoot, rel);
      const key = nameKey(rel);
      const name = nameKey(e.name);
      if (inDirList(MACHINERY, key, name)) continue;
      // First of all: what git ignores differs from one machine to the next, and must change nothing else.
      const sensitive = LISTS.sensitiveDirs.includes(name.toLowerCase()) || (!e.isDirectory() && isSensitiveName(name)) || redact(name).redacted;
      if (git.ignored.has(key) || hidden(key)) { skip('ignored', rel, !sensitive); continue; }
      // Two names that differ only in their Unicode form would share an id: the second is counted.
      if (unusable(e.name, !dirRel) || seen.has(key)) { skip('unusable-name', rel); continue; }
      seen.add(key);
      // A state folder holding only what is never read is passed over without a count: it ignores
      // itself, and counting it would make the first build differ from every later one.
      if (STATE_DIRS.includes(key) && e.isDirectory() && onlyMachinery(path.join(realRoot, rel))) continue;
      if (inDirList(LISTS.excludedDirs, key, name)) { skip('builtin-excluded', rel); continue; }
      if (sensitive) { skip('sensitive', rel, false, e.isDirectory()); continue; }
      if (e.isSymbolicLink()) {
        let target = null;
        try { target = fs.realpathSync(full); } catch { /* dangling or a loop: it leads nowhere we read */ }
        skip(target !== null && target !== realRoot && !target.startsWith(realRoot + path.sep) ? 'outside-root' : 'symlink', rel);
        continue;
      }
      if (matchesAny(exclude, key)) { skip('excluded', rel, true, e.isDirectory()); continue; }
      if (e.isDirectory()) {
        if (fs.existsSync(path.join(full, '.git'))) { skip('nested-repository', rel, true, true); continue; }
        if (depth >= MAX_DEPTH) throw new CouldNotMeasure(`folders nested more than ${MAX_DEPTH} deep`);
        walk(rel, depth + 1);
        continue;
      }
      if (!e.isFile()) { skip('special', rel); continue; }
      if (!includes.every((list) => matchesAny(list, key))) { skip('excluded', rel); continue; }
      let got;
      try { got = readCapped(full, settings.maxFileBytes); } catch { skip('unreadable', rel); continue; }
      if (got === null) { skip('oversize', rel); continue; }
      const { buf, mtimeMs } = got;
      files += 1;
      if (files > settings.maxFiles) throw new CouldNotMeasure(`more than ${settings.maxFiles} files (graph.maxFiles); set graph.exclude or raise the limit`);
      const binary = buf.subarray(0, BINARY_PROBE).includes(0);
      onFile({ rel, sha256: crypto.createHash('sha256').update(buf).digest('hex'), bytes: buf.length, mtimeMs, binary, text: binary ? null : buf.toString('utf8') });
      check();
    }
  };
  walk('', 0);
  const { ignored, ...others } = skipped;
  return { skipped: others, ignored, shown, left, unopened, ignoreRules: git.rules };
}

export function treeDigest(files) {
  const h = crypto.createHash('sha256');
  for (const f of files) h.update(`${f.path}\0${f.sha256}\n`);
  return h.digest('hex');
}
