/**
 * What a git command writes into the working tree, read from its words alone (security review of
 * 2026-12-17, the working-tree payloads of F3): which files, and from where.
 *
 *  - from the index: `git checkout -- PATHS`, `git restore PATHS`, `git checkout-index`;
 *  - from a commit: `git checkout REV -- PATHS`, `git restore --source REV`, `git reset --hard`,
 *    `git checkout -f BRANCH`, `git switch --discard-changes BRANCH`;
 *  - from or into a stash: `git stash` (`push`, `save`, `-u`, `-a`), `pop`, `apply`, `branch`;
 *  - deleting: `git clean -f`, `git rm`.
 *
 * Switching branches without force is not one of them: git keeps an uncommitted change across the
 * switch, and a gate that stops `git switch` gets switched off. The team file of the new branch
 * applies, as it does after a pull; it is reviewed in commits.
 *
 * What such a command would do to a configuration layer is lib/git-steps.mjs.
 * Node standard library only.
 */
import path from 'node:path';
import { foldName } from './fold-name.mjs';
import { isOption, toPosix } from './shell-tokens.mjs';

// Options that take the next word as their value, per subcommand.
export const VALUED = {
  checkout: ['-b', '-B', '--orphan', '--conflict', '--pathspec-from-file'],
  switch: ['-c', '-C', '--create', '--force-create', '--orphan', '--conflict'],
  restore: ['-s', '--source', '--conflict', '--pathspec-from-file'],
  stash: ['-m', '--message', '--pathspec-from-file'],
  clean: ['-e', '--exclude'],
  rm: ['--pathspec-from-file'],
  reset: ['--pathspec-from-file'],
  'checkout-index': ['--prefix', '--stage'],
  'read-tree': ['--prefix', '--index-output', '--exclude-per-directory'],
  add: ['--chmod', '--pathspec-from-file'],
  commit: ['-m', '--message', '-F', '--file', '-C', '--reuse-message', '-c', '--reedit-message', '-t', '--template', '--author', '--date', '--fixup', '--squash', '--cleanup', '--trailer', '--pathspec-from-file'],
};

/**
 * Flags, option values, the words before `--` and the words after it. Git accepts a long option
 * shortened to any unique beginning, and the value of a short one glued to it.
 */
export function options(args, valued = []) {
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
export function coveredBy(specs, files, cwd, topOf) {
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
