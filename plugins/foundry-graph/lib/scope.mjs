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
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { matchesAny, globMatch } from './glob.mjs';
import { redact } from './redact.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LISTS = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'data', 'scope.json'), 'utf8'));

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

/** Settings of `.foundry/config.json` under `graph`, clamped: a checkout cannot raise a ceiling. */
export function readSettings(root) {
  let raw = {};
  const file = path.join(root, '.foundry', 'config.json');
  let text = null;
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > 1_000_000) throw new CouldNotMeasure('.foundry/config.json is not a readable settings file');
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code !== 'ENOENT') throw err instanceof CouldNotMeasure ? err : new CouldNotMeasure(`cannot read .foundry/config.json (${err.code})`);
  }
  if (text !== null) {
    try { raw = JSON.parse(text)?.graph ?? {}; } catch { throw new CouldNotMeasure('.foundry/config.json is not valid JSON, so the scope is unknown'); }
  }
  const out = {};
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
  if (typeof raw.queryBudget === 'number' && raw.queryBudget > 0) out.queryBudget = raw.queryBudget;
  return out;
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
 * What the repository's own ignore rules leave out, asked to git. The checkout's git configuration
 * is hostile too: the settings that make `ls-files` run a program are forced off, its excludes file
 * is replaced by the user's own, a work tree that is not this project is refused, and git is started
 * from this plugin's folder so that Windows cannot pick a `git.exe` out of the project.
 */
function ignoredByGit(root, seconds) {
  if (!insideGitTree(root)) return { rules: 'none', ignored: new Set() };
  const env = { ...process.env, GIT_OPTIONAL_LOCKS: '0' };
  for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR']) delete env[k];
  const git = (args) => execFileSync('git', args,
    { cwd: HERE, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: seconds * 1000, stdio: ['ignore', 'pipe', 'ignore'] });
  let excludes = path.join(env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'git', 'ignore');
  try { excludes = git(['config', '--global', '--path', '--get', 'core.excludesFile']).trim() || excludes; } catch { /* not set: git's default */ }
  const at = ['-C', root, '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null',
    '-c', 'core.untrackedCache=false', '-c', `core.excludesFile=${excludes}`];
  let out;
  let top;
  try {
    top = fs.realpathSync(git([...at, 'rev-parse', '--show-toplevel']).replace(/\r?\n$/, ''));
    out = git([...at, 'ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--directory']);
  } catch {
    throw new CouldNotMeasure('this is a git repository and git could not list the ignored files, so the scope is unknown');
  }
  if (root !== top && !root.startsWith(top.endsWith(path.sep) ? top : top + path.sep)) {
    throw new CouldNotMeasure('the git settings of this checkout point at another work tree, so its ignore rules cannot be asked');
  }
  return { rules: 'git', ignored: new Set(out.split('\0').filter(Boolean).map((p) => nameKey(p.replace(/\/$/, '')))) };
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
  try { return fs.readdirSync(dir).every((n) => LISTS.machinery.includes(`.foundry/${n}`)); } catch { return false; }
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
    return buf.subarray(0, n);
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Walks `root` and calls `onFile({ rel, sha256, bytes, binary, text })` for each file in scope, in
 * code-unit order. `text` is null for a binary file and is not retained by this function.
 */
export function scan(root, settings, onFile) {
  const check = deadline(settings.deadlineSeconds);
  const realRoot = fs.realpathSync(root);
  const git = ignoredByGit(realRoot, settings.deadlineSeconds);
  const skipped = Object.fromEntries(SKIP_REASONS.map((r) => [r, 0]));
  const shown = [];
  let files = 0;
  let entriesSeen = 0;
  const seen = new Set();
  const include = settings.include.map(nameKey);
  const exclude = settings.exclude.map(nameKey);

  const skip = (reason, rel) => {
    skipped[reason] += 1;
    if (reason !== 'sensitive' && reason !== 'unusable-name') shown.push({ path: rel, reason });
  };

  const walk = (dirRel, depth) => {
    check();
    let entries;
    try {
      entries = fs.readdirSync(path.join(realRoot, dirRel), { withFileTypes: true });
    } catch (err) {
      if (!dirRel) throw new CouldNotMeasure(`cannot read the project folder (${err.code})`);
      skip('unreadable', dirRel);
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
      if (inDirList(LISTS.machinery, key, name)) continue;
      // Two names that differ only in their Unicode form would share an id: the second is counted.
      if (unusable(e.name, !dirRel) || seen.has(key)) { skip('unusable-name', rel); continue; }
      seen.add(key);
      // A `.foundry` holding only what is never read is passed over without a count: it ignores
      // itself, and counting it would make the first build differ from every later one.
      if (key === '.foundry' && e.isDirectory() && onlyMachinery(path.join(realRoot, rel))) continue;
      if (inDirList(LISTS.excludedDirs, key, name)) { skip('builtin-excluded', rel); continue; }
      if (LISTS.sensitiveDirs.includes(name.toLowerCase()) || (!e.isDirectory() && isSensitiveName(name)) || redact(name).redacted) {
        skip('sensitive', rel);
        continue;
      }
      if (e.isSymbolicLink()) {
        let target = null;
        try { target = fs.realpathSync(full); } catch { /* dangling or a loop: it leads nowhere we read */ }
        skip(target !== null && target !== realRoot && !target.startsWith(realRoot + path.sep) ? 'outside-root' : 'symlink', rel);
        continue;
      }
      if (git.ignored.has(key)) { skip('ignored', rel); continue; }
      if (matchesAny(exclude, key)) { skip('excluded', rel); continue; }
      if (e.isDirectory()) {
        if (fs.existsSync(path.join(full, '.git'))) { skip('nested-repository', rel); continue; }
        if (depth >= MAX_DEPTH) throw new CouldNotMeasure(`folders nested more than ${MAX_DEPTH} deep`);
        walk(rel, depth + 1);
        continue;
      }
      if (!e.isFile()) { skip('special', rel); continue; }
      if (include.length && !matchesAny(include, key)) { skip('excluded', rel); continue; }
      let buf;
      try { buf = readCapped(full, settings.maxFileBytes); } catch { skip('unreadable', rel); continue; }
      if (buf === null) { skip('oversize', rel); continue; }
      files += 1;
      if (files > settings.maxFiles) throw new CouldNotMeasure(`more than ${settings.maxFiles} files (graph.maxFiles); set graph.exclude or raise the limit`);
      const binary = buf.subarray(0, BINARY_PROBE).includes(0);
      onFile({ rel, sha256: crypto.createHash('sha256').update(buf).digest('hex'), bytes: buf.length, binary, text: binary ? null : buf.toString('utf8') });
      check();
    }
  };
  walk('', 0);
  return { skipped, shown, ignoreRules: git.rules };
}

export function treeDigest(files) {
  const h = crypto.createHash('sha256');
  for (const f of files) h.update(`${f.path}\0${f.sha256}\n`);
  return h.digest('hex');
}
