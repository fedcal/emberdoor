/**
 * Does this git command print the content of a declared file it does not name (ROADMAP M132, REQ-CONS-IND-011)?
 * `git show`, `git log -p`, `git diff HEAD~1`: the files are in the commit, not in the command. Node standard library only.
 *
 *   gitPrints(args, cwd, declaredOf)   what `declaredOf(file)` answers for the first such file, or null
 *
 * git itself is asked for the names, with the plumbing commands that read no file of the working tree: diff-tree between
 * commits, diff-index and diff-files by dates and sizes. So no filter of the project starts (lib/safe-git.mjs).
 */
import fs from 'node:fs';
import path from 'node:path';

import { stepDisk } from './judge-budget.mjs';
import { runGit } from './safe-git.mjs';

const TIMEOUT_MS = 2000;
/** A start of git counts as this many questions to the disk; the clock is asked before each. */
const GIT_READS = 50;
/** With one of these the command prints names or counts. */
const NAMES_ONLY = /^(?:--(?:stat|name-only|name-status|shortstat|numstat|dirstat|summary|raw|no-patch|quiet|check)(?:=.*)?|-s)$/;
const PATCH = /^(?:-p|-u|--patch|--patch-with-stat|-c|--cc|-U\d+|--unified(?:=.*)?|-G.*|-L.*)$/;
const REVISION = /^[\w@][\w./^~@{}+-]*$/;
const COUNT = /^(?:-\d+|--max-count=\d+)$/;

const names = (out) => out.split('\0').map((n) => n.trim()).filter(Boolean);
/** The files whose content the command would print, as git names them from the top of the repository, or null. */
function printed(git, verb, revisions, args) {
  const log = (...a) => names(git(['log', '--name-only', '--format=', '-m', '-z', ...a]));
  const count = args.filter((a) => COUNT.test(a));
  if (verb === 'show') return (revisions.length ? revisions : ['HEAD']).flatMap((r) => log(...(r.includes('..') ? [] : ['-1']), r));
  if (verb === 'log' || verb === 'reflog' || verb === 'whatchanged' || verb === 'format-patch') {
    const range = verb === 'format-patch' && !count.length ? revisions.map((r) => (r.includes('..') ? r : `${r}..HEAD`)) : revisions;
    return log(...count, ...(args.includes('--all') ? ['--all'] : []), ...range);
  }
  if (verb === 'archive') return names(git(['ls-files', '-z']));
  const between = (a, b) => names(git(['diff-tree', '-r', '--name-only', '-z', a, b]));
  if (verb === 'stash') return between(`${revisions[1] ?? 'stash@{0}'}^1`, revisions[1] ?? 'stash@{0}');
  if (verb !== 'diff') return null;
  const range = /^(.*?)(\.{2,3})(.*)$/.exec(revisions[0] ?? '');
  const [from, to] = range ? [range[1] || 'HEAD', range[3] || 'HEAD'] : revisions;
  if (to) return between(range?.[2] === '...' ? git(['merge-base', from, to]).trim() : from, to);
  if (args.some((a) => a === '--cached' || a === '--staged')) return names(git(['diff-index', '--cached', '--name-only', '-z', revisions[0] ?? 'HEAD']));
  return names(git(revisions.length ? ['diff-index', '--name-only', '-z', revisions[0]] : ['diff-files', '--name-only', '-z']));
}

const VERBS = new Set(['show', 'log', 'reflog', 'whatchanged', 'format-patch', 'archive', 'stash', 'diff']);
const under = (file, folder) => { const rel = path.relative(folder, file); return !rel.startsWith('..') && !path.isAbsolute(rel); };

export function gitPrints(all, cwd, declaredOf) {
  const [verb, ...args] = all;
  if (!VERBS.has(verb) || args.some((a) => NAMES_ONLY.test(a))) return null;
  if (['log', 'reflog', 'stash'].includes(verb) && !args.some((a) => PATCH.test(a))) return null;
  const end = args.indexOf('--');
  const words = (end === -1 ? args : args.slice(0, end)).filter((a) => !a.startsWith('-') && !a.startsWith(':'));
  const isPath = (w) => fs.existsSync(path.resolve(cwd, w));
  const outOf = [...args].filter((a) => /^:(?:!|\^|\(exclude\))/.test(a)).map((a) => path.resolve(cwd, a.replace(/^:(?:!|\^|\(exclude\))/, '').replace(/\/?\*\*$/, '')));
  const only = [...words.filter(isPath), ...(end === -1 ? [] : args.slice(end + 1).filter((a) => !a.startsWith(':')))].map((p) => path.resolve(cwd, p));
  // `show HEAD:file` names its file, and the caller judged it by that name.
  const revisions = words.filter((w) => !isPath(w) && !w.includes(':'));
  if (!revisions.length && words.some((w) => w.includes(':'))) return null;
  const git = (a) => { stepDisk(GIT_READS); return runGit(cwd, a, { timeoutMs: TIMEOUT_MS, maxBuffer: 20_000_000 }); };
  let files;
  let top;
  try {
    top = git(['rev-parse', '--show-toplevel']).trim();
    files = printed(git, verb, revisions.filter((r) => REVISION.test(r)), args);
  } catch (e) {
    // Too slow, or too much to list: ask git only whether it keeps a declared file at all. Any other failure is one of the
    // command itself: no repository, no such commit.
    if (!top || (e.code !== 'ETIMEDOUT' && e.code !== 'ENOBUFS')) return null;
    try { files = names(git(['ls-files', '-z'])); } catch { return null; }
  }
  const real = (p) => { try { return fs.realpathSync(p); } catch { return p; } };
  const at = (list) => list.map(real);
  const [kept, dropped] = [at(only), at(outOf)];
  for (const f of files ?? []) {
    const file = path.join(real(top), f);
    if ((kept.length && !kept.some((k) => under(file, k))) || dropped.some((d) => under(file, d))) continue;
    const hit = declaredOf(file);
    if (hit) return hit;
  }
  return null;
}
