/**
 * Git commands that rewrite files of the working tree, and so can put back or remove a layer file
 * without naming it (security review of 2026-12-17, the working-tree payloads of F3):
 *
 *  - from the index: `git checkout -- PATHS`, `git restore PATHS`, `git checkout-index`;
 *  - from a commit: `git checkout REV -- PATHS`, `git restore --source REV`, `git reset --hard`,
 *    `git checkout -f BRANCH`, `git switch --discard-changes BRANCH`;
 *  - from or into a stash: `git stash` (`push`, `save`, `-u`, `-a`), `pop`, `apply`, `branch`;
 *  - deleting: `git clean -f`, `git rm`.
 *
 * Switching branches without force is not one of them: git keeps an uncommitted change across the
 * switch, and a gate that denies `git switch` gets switched off. The team file of the new branch
 * applies, as it does after a pull; it is reviewed in commits.
 *
 * A command whose pathspecs cannot cover a layer file passes without asking git. One that covers
 * one asks git what the layer would become: the blob in the index, in the commit or in the stash,
 * against the file now. It is denied only when a layer would change, so `git reset --hard` with
 * no edit to a layer passes. Anything git cannot answer, and any command where another part could
 * move HEAD, the index or a stash before this one runs, is denied once a layer is covered.
 */
import fs from 'node:fs';
import path from 'node:path';
import { repositoryOf } from './config-layers.mjs';
import { foldName } from './fold-name.mjs';
import { STATE_DIRS } from './names.mjs';
import { FILTERS, namedByProject, runGitWhole } from './safe-git.mjs';
import { GIT_EXCLUDE, isAbsolute, isOption, toPosix } from './shell-tokens.mjs';

const GIT_TIMEOUT_MS = 2000;
// Variables and options that point git at another repository, index or work tree.
const ELSEWHERE_ENV = /^GIT_(?:DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|COMMON_DIR|NAMESPACE|GRAFT_FILE|REPLACE_REF_BASE)$/;
const ELSEWHERE_OPTION = /^(?:-c|--git-dir|--work-tree|--namespace|--super-prefix|--exec-path|--config-env)(?:=|$)/;

// Options that take the next word as their value, per subcommand.
const VALUED = {
  checkout: ['-b', '-B', '--orphan', '--conflict', '--pathspec-from-file'],
  switch: ['-c', '-C', '--create', '--force-create', '--orphan', '--conflict'],
  restore: ['-s', '--source', '--conflict', '--pathspec-from-file'],
  stash: ['-m', '--message', '--pathspec-from-file'],
  clean: ['-e', '--exclude'],
  rm: ['--pathspec-from-file'],
  reset: ['--pathspec-from-file'],
  'checkout-index': ['--prefix', '--stage'],
  'read-tree': ['--prefix', '--index-output', '--exclude-per-directory'],
};

/**
 * Flags, option values, the words before `--` and the words after it. Git accepts a long option
 * shortened to any unique beginning, and the value of a short one glued to it.
 */
function options(args, valued = []) {
  const shorts = new Set();
  const longs = new Set();
  const values = new Map();
  const positional = [];
  const after = [];
  let i = 0;
  for (; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--') { after.push(...args.slice(i + 1)); break; }
    const [typed, glued] = a.startsWith('--') ? a.split(/=(.*)/s) : [a, undefined];
    const name = valued.includes(typed) || typed.length < 4 ? typed : valued.find((v) => v.startsWith('--') && v.startsWith(typed)) ?? typed;
    if (valued.includes(name)) { values.set(name, glued ?? args[i + 1] ?? ''); if (glued === undefined) i += 1; continue; }
    if (a.startsWith('--')) longs.add(name.slice(2));
    else if (isOption(a)) {
      const at = [...a].findIndex((c, k) => k > 0 && valued.includes(`-${c}`));
      for (const c of at === -1 ? a.slice(1) : a.slice(1, at)) shorts.add(c);
      if (at !== -1) { values.set(`-${a[at]}`, a.slice(at + 1) || (args[i + 1] ?? '')); if (at === a.length - 1) i += 1; }
    }
    else positional.push(a);
  }
  const has = (...names) => names.some((n) => (n.length === 1 ? shorts.has(n) : [...longs].some((l) => l && n.startsWith(l))));
  // For an option that makes a command harmless: `--no-…` later on takes it back.
  const keeps = (...names) => has(...names) && ![...longs].some((l) => /^no-./.test(l) && names.some((n) => `no-${n}`.startsWith(l)));
  const value = (...names) => names.map((n) => values.get(n)).find((v) => v !== undefined);
  return { has, keeps, value, positional, after, dashdash: i < args.length };
}

const stashRef = (word) => (word === undefined ? 'stash@{0}' : /^\d+$/.test(word) ? `stash@{${word}}` : word);

/**
 * What a git subcommand writes into the working tree: `{ source, specs, ... }`, `specs` null for
 * the whole tree, or null when it writes no file there.
 */
export function treeWrite(sub, rest) {
  const o = options(rest, VALUED[sub] ?? []);
  const paths = [...o.positional, ...o.after];
  if (o.value('--pathspec-from-file')) return { source: 'unknown', specs: null };
  switch (sub) {
    case 'checkout': {
      const force = o.has('f', 'force');
      if (o.dashdash) return o.positional.length ? { source: 'rev', rev: o.positional[0], specs: o.after, overlay: true } : { source: 'index', specs: o.after };
      const switching = ['-b', '-B', '--orphan'].some((n) => o.value(n) !== undefined) || o.has('detach');
      if (switching || !o.positional.length) return force ? { source: 'rev', rev: o.positional[0] ?? 'HEAD', specs: null, overlay: false } : null;
      // One word is a branch, or a path when it covers a layer; more are a commit and paths, or all paths.
      if (o.positional.length === 1) return { source: 'branch-or-path', word: o.positional[0], force, specs: [o.positional[0]] };
      return { source: 'rev-or-index', rev: o.positional[0], specs: o.positional, overlay: true };
    }
    case 'switch':
      return o.has('f', 'force', 'discard-changes') ? { source: 'rev', rev: o.positional[0] ?? 'HEAD', specs: null, overlay: false } : null;
    case 'restore': {
      const staged = o.keeps('S', 'staged');
      const worktree = o.has('W', 'worktree');
      if ((staged && !worktree) || !paths.length) return null;
      const rev = o.value('-s', '--source') ?? (staged ? 'HEAD' : undefined);
      return rev === undefined ? { source: 'index', specs: paths } : { source: 'rev', rev, specs: paths, overlay: o.has('overlay') };
    }
    case 'reset':
      return o.has('hard', 'merge', 'keep') ? { source: 'rev', rev: o.positional[0] ?? 'HEAD', specs: null, overlay: false } : null;
    case 'stash': {
      const verb = rest[0] !== undefined && !rest[0].startsWith('-') ? rest[0] : 'push';
      const v = rest[0] === verb ? options(rest.slice(1), VALUED.stash) : o;
      if (verb === 'push' || verb === 'save') {
        const specs = verb === 'save' ? [] : [...v.positional, ...v.after];
        return { source: 'push', specs: specs.length ? specs : null, untracked: v.has('u', 'include-untracked'), all: v.has('a', 'all'), keep: v.has('k', 'keep-index'), staged: v.has('S', 'staged') };
      }
      if (verb === 'pop' || verb === 'apply') return { source: 'stash', ref: stashRef(v.positional[0]), index: v.has('index'), specs: null };
      if (verb === 'branch') return { source: 'stash', ref: stashRef(v.positional[1]), index: true, branch: true, specs: null };
      return null;
    }
    case 'clean':
      return o.keeps('n', 'dry-run') ? null : { source: 'clean', ignored: o.has('x'), onlyIgnored: o.has('X'), specs: paths.length ? paths : null };
    case 'rm':
      return o.keeps('cached') || o.keeps('n', 'dry-run') || !paths.length ? null : { source: 'rm', specs: paths };
    case 'checkout-index':
      return o.has('stdin') ? { source: 'unknown', specs: null } : { source: 'index', specs: o.has('a', 'all') ? null : paths };
    case 'read-tree':
      return o.has('u') ? { source: 'unknown', specs: null } : null;
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ pathspecs */

/** `{ exclude, top, icase, literal, glob, unknown, pattern }` of one pathspec. */
function pathspec(spec) {
  const out = { exclude: false, top: false, icase: false, literal: false, glob: false, unknown: false, pattern: spec };
  const long = /^:\(([^)]*)\)(.*)$/s.exec(spec);
  if (long) {
    for (const m of long[1].split(',').map((x) => x.trim()).filter(Boolean)) {
      if (m === 'exclude') out.exclude = true;
      else if (m === 'top') out.top = true;
      else if (['icase', 'literal', 'glob'].includes(m)) out[m] = true;
      else out.unknown = true; // attr:…, and anything newer
    }
    out.pattern = long[2];
  } else if (spec.startsWith(':')) {
    const short = /^:([/!^]*):?(.*)$/s.exec(spec);
    out.top = short[1].includes('/');
    out.exclude = /[!^]/.test(short[1]);
    out.pattern = short[2];
  }
  return out;
}

function globRegex(pattern, star) {
  let re = '';
  for (let i = 0; i < pattern.length; i += 1) {
    const c = pattern[i];
    if (c === '*' && pattern[i + 1] === '*' && star === 'glob') { re += '.*'; i += 1; } else if (c === '*') re += star === 'glob' ? '[^/]*' : '.*';
    else if (c === '?') re += star === 'glob' ? '[^/]' : '.';
    else if (c === '[') { const end = pattern.indexOf(']', i + 2); if (end === -1) re += '\\['; else { re += `[${pattern.slice(i + 1, end).replace(/^!/, '^').replace(/\\/g, '\\\\')}]`; i = end; } } else re += c.replace(/[.+^${}()|\\/]/g, '\\$&');
  }
  return new RegExp(`^${re}$`, 's');
}

/** Does one pathspec match `rel`, the file's path from where the pathspec is read? */
function matches(p, rel) {
  if (p.unknown) return true;
  let pattern = toPosix(p.pattern).replace(/\/+$/, '');
  if (!p.top) pattern = path.posix.normalize(pattern || '.');
  if (pattern === '.' || pattern === '') return rel !== '..' && !rel.startsWith('../');
  // Git itself compares names exactly: an exclusion counts only when it does so too.
  const fold = (s) => (p.icase || !p.exclude ? foldName(s) : s);
  const [pat, name] = [fold(pattern), fold(rel)];
  if (p.literal || !/[*?[]/.test(pat)) return name === pat || name.startsWith(`${pat}/`);
  const re = globRegex(pat, p.glob ? 'glob' : 'any');
  const parts = name.split('/');
  return parts.some((_, i) => re.test(parts.slice(0, i + 1).join('/')));
}

/**
 * The layer files `specs` cover, read from `cwd`; `top` is the repository's top, asked for only
 * when a pathspec is written from it. null when that cannot be known.
 */
function coveredBy(specs, files, cwd, topOf) {
  const parsed = specs === null ? [{ pattern: '', top: true }] : specs.map(pathspec);
  const positives = parsed.filter((p) => !p.exclude);
  const excludes = parsed.filter((p) => p.exclude);
  if (!positives.length) positives.push({ pattern: '', top: true });
  const needsTop = parsed.some((p) => p.top);
  const top = needsTop ? topOf() : null;
  if (needsTop && !top) return null;
  const relFrom = (p, f) => (p.top ? path.posix.relative(top, f) : path.posix.relative(cwd, f));
  const inRepo = (p, f) => !p.top || !relFrom(p, f).startsWith('../');
  return files.filter((f) => positives.some((p) => inRepo(p, f) && matches(p, relFrom(p, f) || '.')) && !excludes.some((p) => inRepo(p, f) && matches(p, relFrom(p, f) || '.')));
}

/* ------------------------------------------------------------------ asking git */

/** One question to git, by the one way that starts no program of the project (lib/safe-git.mjs). */
function git(cwd, args, input = '') {
  try {
    return { status: 0, out: runGitWhole(cwd, args, { input, timeoutMs: GIT_TIMEOUT_MS }).output.toString('utf8') };
  } catch (err) {
    return { status: Number.isInteger(err.status) ? err.status : -1, out: '' };
  }
}

/**
 * Can the answers above differ from what the command would really put in place? They are asked with the project's
 * filters off and with objects and parents as recorded. A project that has a filter of its own, a replaced object or a
 * graft file gets no prediction: the command is refused once a layer is covered.
 */
function unpredictable(cwd) {
  if (namedByProject(cwd, FILTERS)) return true;
  const replaced = git(cwd, ['for-each-ref', '--count=1', 'refs/replace']);
  if (replaced.status !== 0 || replaced.out.trim() !== '') return true;
  const common = git(cwd, ['rev-parse', '--git-common-dir']);
  return common.status !== 0 || fs.existsSync(path.resolve(cwd, common.out.trim(), 'info', 'grafts'));
}

/** Object ids of `names` (`REV:path`, `:0:path`, `REV^{commit}`), null for each one missing; throws when git fails. */
function lookup(cwd, names) {
  if (!names.length) return [];
  const r = git(cwd, ['cat-file', '--batch-check=%(objectname)'], `${names.join('\n')}\n`);
  const lines = r.out.split('\n').slice(0, names.length);
  if (r.status !== 0 || lines.length !== names.length) throw new Error('git cat-file failed');
  return lines.map((l) => (/^[0-9a-f]{40,64}$/.test(l) ? l : null));
}

/** What git would store for each file as it is now; null when absent, '' for what is not a file. */
function hashesNow(cwd, files) {
  const kinds = files.map((f) => { try { return fs.lstatSync(f).isFile() ? 'file' : 'other'; } catch { return null; } });
  const present = files.filter((_, i) => kinds[i] === 'file');
  const r = present.length ? git(cwd, ['hash-object', '--', ...present]) : { status: 0, out: '' };
  const ids = r.out.split('\n').filter(Boolean);
  if (r.status !== 0 || ids.length !== present.length) throw new Error('git hash-object failed');
  let k = 0;
  return kinds.map((kind) => (kind === 'file' ? ids[k++] : kind === null ? null : ''));
}

function ignoredNow(cwd, files) {
  if (!files.length) return new Set();
  const r = git(cwd, ['check-ignore', '-z', '--stdin', '--no-index'], `${files.join('\0')}\0`);
  if (r.status !== 0 && r.status !== 1) throw new Error('git check-ignore failed');
  return new Set(r.out.split('\0').filter(Boolean).map((f) => path.posix.resolve(cwd, toPosix(f))));
}

const revName = (rev) => (typeof rev === 'string' && rev && !rev.startsWith('-') && !/[\s\0]/.test(rev) ? rev : null);

/** Would the planned write change any of `files` (top-relative `rels`)? Throws when git cannot say. */
function changes(plan, files, rels, cwd) {
  const now = hashesNow(cwd, files);
  const at = (prefix) => lookup(cwd, rels.map((r) => `${prefix}:${r}`));
  const index = at(':0');
  if (plan.source === 'index') return files.some((_, i) => index[i] !== null && index[i] !== now[i]);
  if (plan.source === 'rev') {
    const rev = revName(plan.rev);
    if (!rev || lookup(cwd, [`${rev}^{commit}`])[0] === null) return true;
    const target = at(rev);
    return files.some((_, i) => (target[i] !== null ? target[i] !== now[i] : !plan.overlay && index[i] !== null && now[i] !== null));
  }
  if (plan.source === 'push') {
    const head = at('HEAD');
    const ignored = ignoredNow(cwd, files.filter((_, i) => index[i] === null && head[i] === null && now[i] !== null));
    return files.some((f, i) => {
      if (plan.staged) return index[i] !== head[i];
      if (index[i] !== null || head[i] !== null) return plan.keep ? now[i] !== index[i] : now[i] !== head[i];
      return now[i] !== null && (plan.all || (plan.untracked && !ignored.has(f)));
    });
  }
  if (plan.source === 'stash') {
    const ref = revName(plan.ref);
    if (!ref || lookup(cwd, [`${ref}^{commit}`])[0] === null) return true;
    const [base, tree, staged, untracked] = [at(`${ref}^1`), at(ref), at(`${ref}^2`), at(`${ref}^3`)];
    return files.some((_, i) => tree[i] !== base[i] || untracked[i] !== null || (plan.index && staged[i] !== base[i]) || (plan.branch && now[i] !== base[i]));
  }
  if (plan.source === 'clean') {
    const loose = files.filter((_, i) => index[i] === null && now[i] !== null);
    const ignored = ignoredNow(cwd, loose);
    return loose.some((f) => (plan.onlyIgnored ? ignored.has(f) : plan.ignored || !ignored.has(f)));
  }
  if (plan.source === 'rm') return files.some((_, i) => index[i] !== null && now[i] !== null);
  return true;
}

/* ------------------------------------------------------------------ the decision */

/** The layer files of every project around: `.emberdoor/NAME` in each state folder that exists. */
function layerFiles(ctx) {
  const out = new Set();
  for (const root of new Set([...ctx.roots, ...ctx.governing.map(toPosix)])) {
    if (!isAbsolute(root)) continue;
    for (const state of STATE_DIRS) {
      let real;
      try { real = toPosix(fs.realpathSync.native(path.join(root, state))); } catch { continue; }
      for (const name of ctx.files) out.add(path.posix.join(real, name));
    }
  }
  return [...out];
}

/**
 * Does this git command rewrite or remove a layer file? `git` is gitParts() read from `dir`, `args`
 * the words after `git`, `prefix` the assignments before it, `lone` whether it is the only command
 * of the text that can run (`cd` aside), so that what git says now still holds when it runs.
 */
export function rewritesLayerTree({ git: parts, args, prefix, dir, lone, ctx }) {
  let plan = treeWrite(parts.sub, parts.rest);
  if (!plan) return false;
  const files = layerFiles(ctx);
  if (!files.length) return false;
  const cwd = parts.cwd !== null && isAbsolute(parts.cwd) ? realDir(toPosix(parts.cwd)) : null;
  if (!cwd) return true;
  const elsewhere = Object.keys(process.env).some((k) => ELSEWHERE_ENV.test(k)) || prefix.length > 0
    || args.slice(0, args.indexOf(parts.sub)).some((a) => ELSEWHERE_OPTION.test(a));
  const trusted = lone && !elsewhere && dir !== null;
  // No repository around: git fails and writes nothing. An empty `.git` directory is none, for git
  // too. Only alone: `git init` earlier in the text would make one.
  if (trusted && !repositoryOf(cwd)) return false;
  let top;
  const topOf = () => {
    if (top === undefined) { const r = git(cwd, ['rev-parse', '--show-toplevel']); top = r.status === 0 && r.out.trim() ? toPosix(r.out.trim()) : null; }
    return top;
  };
  if (plan.source === 'branch-or-path') {
    const asPath = coveredBy(plan.specs, files, cwd, topOf);
    if (asPath === null) return true;
    if (asPath.length) plan = { source: 'index', specs: plan.specs };
    else if (plan.force) plan = { source: 'rev', rev: plan.word, specs: null, overlay: false };
    else return false;
  }
  const covered = coveredBy(plan.specs, files, cwd, topOf);
  if (covered === null) return true;
  if (!covered.length) return false;
  if (!trusted || !topOf() || unpredictable(cwd)) return true;
  try {
    let decided = plan;
    let mine = covered;
    if (plan.source === 'rev-or-index') {
      const isRev = revName(plan.rev) && lookup(cwd, [`${plan.rev}^{commit}`])[0] !== null;
      decided = isRev ? { source: 'rev', rev: plan.rev, overlay: true } : { source: 'index' };
      mine = isRev ? coveredBy(plan.specs.slice(1), files, cwd, topOf) : covered;
      if (mine === null) return true;
    }
    mine = mine.filter((f) => !path.posix.relative(top, f).startsWith('../'));
    return mine.length > 0 && changes(decided, mine, mine.map((f) => path.posix.relative(top, f)), cwd);
  } catch {
    return true;
  }
}

function realDir(d) {
  try { return toPosix(fs.realpathSync.native(d)); } catch { return null; }
}

export { GIT_EXCLUDE };
