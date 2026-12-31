/**
 * Which commits a subagent made, and whether they are still there (ROADMAP M101).
 *
 * ONE RULE. Work counts as saved only when EACH commit the agent made is found afterwards, by its id or by its
 * content, on a branch that did not hold it before the agent started. Some of them: a part. None: gone. Where any
 * step cannot be decided, the answer is "not known", never one of the others.
 *
 * MADE BY THE AGENT. Not there when it started (every branch and every HEAD is written down at SubagentStart),
 * committed while a command of the agent ran, and either named by git in the output of that command or made in the
 * worktree that is the agent's alone. A commit that was only pulled in, and one whose content stood on another branch
 * before, are not its own. What the agent itself amended counts once.
 *
 * NOT KNOWN. Another commit made at such a moment in a checkout others use, or in a repository nested in this one; an id
 * git named that this repository does not hold; no record of the start; a log of git that is not kept; the agent's
 * worktree already removed. A quiet commit in a repository elsewhere on the disk, or in a worktree the agent made and
 * removed with its branch, leaves no trace here and cannot be seen.
 */
import fs from 'node:fs';
import path from 'node:path';
import { paths } from '../emberdoor.mjs';
import { sessionDirName } from '../read-ledger.mjs';
import { runGit, runGitWhole } from '../safe-git.mjs';
import { readInside, safeWrite } from '../safe-write.mjs';
import { commonDir, movesIn, nestedCommit, realFolder } from './checkouts.mjs';
import { KEEP_COMMITS, SLUG } from './run.mjs';

const OID = /^[0-9a-f]{40,64}$/;
const MAX_TIPS = 5000;
const MAX_COMMITS = 2000;
const MAX_FILES = 500;
const MAX_LOOKS = 50_000;
const BUFFER = { timeoutMs: 5000, maxBuffer: 32 * 1024 * 1024 };
const rows = (text) => text.split('\n').filter(Boolean);
const given = (cwd, args, input) => rows(runGitWhole(cwd, args, { ...BUFFER, input }).output.toString('utf8'));

/** The commits the branches (`refs`) and every checkout stand on. Throws outside a repository. */
function tips(cwd, ...refs) {
  const branches = rows(runGit(cwd, ['for-each-ref', '--format=%(objectname)', ...refs], BUFFER));
  const checkouts = rows(runGit(cwd, ['worktree', 'list', '--porcelain'], BUFFER)).map((l) => /^HEAD ([0-9a-f]+)$/.exec(l)?.[1]);
  return [...new Set([...branches, ...checkouts])].filter((o) => OID.test(o ?? '') && !/^0+$/.test(o));
}

function fileOf(root, input) {
  const session = sessionDirName(input.session_id);
  return session && SLUG.test(input.agent_id ?? '') ? path.join(paths(root).scratch, session, `start-${input.agent_id}.json`) : null;
}

/** Keep how the repository stands as the agent starts. Started again, the first record stays. Never throws. */
export function recordStart(root, input) {
  try {
    const file = fileOf(root, input);
    if (!file || readInside(root, file) !== null) return;
    let now;
    try { now = tips(input.cwd, 'refs/heads', 'refs/remotes'); } catch { now = null; } // not a repository, or git is not there
    if (now === null || now.length <= MAX_TIPS) safeWrite(root, file, JSON.stringify({ tips: now }));
  } catch { /* with no record nothing is claimed later */ }
}

/** How the repository stood when this agent started: `{ tips }`, null in it for no repository. null: not recorded. */
export function startOf(root, input) {
  try {
    const kept = JSON.parse(readInside(root, fileOf(root, input)) ?? 'null');
    return kept && (kept.tips === null || (Array.isArray(kept.tips) && kept.tips.every((t) => OID.test(t)))) ? kept : null;
  } catch { return null; }
}

/** The commits reachable from `from` and from none of `old`: id -> time. null when there are too many. */
function added(cwd, from, old) {
  if (!from.length) return new Map();
  const input = [...from, ...old.map((t) => `^${t}`)].join('\n');
  const found = given(cwd, ['rev-list', '--stdin', '--ignore-missing', '--timestamp', `--max-count=${MAX_COMMITS + 1}`], `${input}\n`).map((l) => l.split(' '));
  return found.length > MAX_COMMITS ? null : new Map(found.map(([time, id]) => [id, Number(time) * 1000]));
}

const parentsOf = (cwd, id) => runGit(cwd, ['rev-list', '--parents', '--max-count=1', id], BUFFER).trim().split(' ').slice(1);

/**
 * File -> the version this commit gave it, zeros for one it removed. Empty for a merge. null for a file whose mode it
 * set as well: the version alone does not say that.
 */
function versionsOf(cwd, id) {
  const parts = runGit(cwd, ['diff-tree', '--root', '-r', '-z', '--raw', '--no-abbrev', '--no-commit-id', '--no-renames', '--no-ext-diff', '--no-textconv', id], BUFFER).split('\0');
  const versions = new Map();
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const [before, after, , version] = parts[i].slice(1).split(' ');
    versions.set(parts[i + 1], after === before || after === '000000' || (before === '000000' && after === '100644') ? version : null);
  }
  return versions;
}

/**
 * Do the commits of `wanted`, without those of `without` and `skip`, hold what the commit `id` changed: the same
 * version of every file, or the same patch? `yes`; `no`; `none`: none of them touches those files; `empty`: it changed
 * nothing; `unknown`: too many, or a name git cannot be given. Throws when git cannot be asked.
 */
function holds(cwd, id, wanted, without, skip = new Set()) {
  const versions = versionsOf(cwd, id);
  if (!versions.size) return 'empty';
  const files = [...versions.keys()];
  if (files.length > MAX_FILES || files.some((f) => /[\n"]/.test(f))) return 'unknown';
  if (!wanted.length) return 'none';
  const range = `${[...wanted, ...without.map((t) => `^${t}`), '--', ...files.map((f) => `:(top,literal)${f}`)].join('\n')}\n`;
  const all = given(cwd, ['rev-list', '--stdin', '--ignore-missing', '--full-history', `--max-count=${MAX_COMMITS + 1}`], range);
  const others = all.filter((c) => c !== id && !skip.has(c));
  if (!others.length) return 'none';
  if (all.length > MAX_COMMITS || others.length * files.length > MAX_LOOKS) return 'unknown';
  const found = given(cwd, ['cat-file', '--batch-check=%(objectname)'], `${others.flatMap((c) => files.map((f) => `${c}:${f}`)).join('\n')}\n`);
  const same = (at) => files.every((f, i) => { const v = versions.get(f); return v !== null && (/^0+$/.test(v) ? / missing$/.test(found[at * files.length + i]) : found[at * files.length + i] === v); });
  if (others.some((_, at) => same(at))) return 'yes';
  const patch = ['log', '-p', '--full-index', '--no-renames', '--no-ext-diff', '--no-textconv', '--format=commit %H'];
  const ids = (text) => given(cwd, ['patch-id', '--stable'], text).map((l) => l.split(' '));
  const [own] = ids(runGit(cwd, [...patch, '--no-walk', id], BUFFER));
  const theirs = ids(runGitWhole(cwd, [...patch, '--stdin', '--ignore-missing', '--full-history'], { ...BUFFER, input: range }).output);
  return own && theirs.some(([p, c]) => p === own[0] && c !== id && !skip.has(c)) ? 'yes' : 'no';
}

/** The commits of the agent and whether there may be more: see the top of this file. */
function look(run, { root, input, worktree, start, common, during }) {
  const old = start.tips ?? [];
  const mine = worktree ? realFolder(worktree) : null;
  const { complete, moves } = movesIn(common);
  const recent = moves.filter((m) => during(m.time));
  const made = recent.filter((m) => m.made);
  const named = run.commits.map((short) => { try { return runGit(root, ['rev-parse', '--verify', '--quiet', `${short}^{commit}`], BUFFER).trim(); } catch { return null; } });
  const now = tips(root, 'refs/heads');
  const [fresh, here] = [added(root, [...new Set([...named.filter(Boolean), ...made.map((m) => m.id)])], old), added(root, now, old)];
  if (!fresh || !here) return { commits: [], known: false };

  const isOthers = (where) => where !== mine && where !== null && /^agent-/.test(path.basename(where)) && path.basename(where) !== `agent-${input.agent_id}`;
  const own = new Set([
    ...named.filter((id) => id && fresh.has(id) && during(fresh.get(id))),
    ...made.filter((m) => mine && m.where === mine && fresh.has(m.id)).map((m) => m.id),
  ]);
  // Explained without this agent: made in another agent's worktree, or its own work written again by a rebase.
  const explained = new Set(recent.filter((m) => !own.has(m.id) && ((m.made && isOthers(m.where)) || (m.rebase && mine && m.where === mine))).map((m) => m.id));
  const strange = (id) => !own.has(id) && !explained.has(id);
  let known = complete && run.commits.length < KEEP_COMMITS && !named.includes(null)
    && !named.some((id) => fresh.has(id) && strange(id)) && !made.some((m) => fresh.has(m.id) && strange(m.id))
    && ![...here].some(([id, time]) => during(time) && strange(id));

  for (const m of recent) if (m.amend && own.has(m.old) && own.has(m.id)) own.delete(m.old);
  for (const id of [...own]) {
    const parents = parentsOf(root, id);
    if (parents.length > 1) continue;
    const before = holds(root, id, old, parents);
    const picked = recent.some((m) => m.id === id && m.copied) ? holds(root, id, now, parents, own) : 'no';
    if (before === 'yes' || picked === 'yes') own.delete(id);
    else if (before === 'unknown' || picked === 'unknown') known = false;
  }
  return { commits: [...own].slice(0, KEEP_COMMITS), known: known && own.size <= KEEP_COMMITS };
}

/**
 * `{ commits, known }` for a run (lib/orchestration/run.mjs). `known: false`: it may have made others, or some.
 * `worktree`: the folder the runtime made for this agent alone, if it did.
 */
export function commitsOf(run, { root, input, worktree = null }) {
  if (!run.shell.length) return { commits: [], known: true };
  const start = startOf(root, input);
  if (!start) return { commits: [], known: false };
  // The logs of git count in whole seconds.
  const during = (time) => run.shell.some(([from, to]) => (from === null || time >= from - 1000) && (to === null || time <= to + 1000));
  try {
    let common = null;
    try { common = commonDir(root); } catch { /* no repository, or none that git can read */ }
    const nested = [...new Set([root, worktree].filter(Boolean))].some((top) => nestedCommit(top, common, during));
    if (!common) return { commits: [], known: start.tips === null && !run.commits.length && !nested };
    const found = look(run, { root, input, worktree, start, common, during });
    // A worktree that was removed took its log with it.
    return nested || (worktree && !fs.existsSync(worktree)) ? { ...found, known: false } : found;
  } catch { return { commits: [], known: false }; }
}

/**
 * Where a commit of the agent is now: `there`, `gone`, `unknown`, or `empty` when it changed nothing of its own, as a
 * merge without conflicts does not. `start` is what `startOf` gave for the agent.
 */
export function stateOfCommit(cwd, id, start) {
  try {
    if (runGit(cwd, ['for-each-ref', '--count=1', '--format=%(refname)', `--contains=${id}`, 'refs/heads', 'refs/remotes'], BUFFER).trim()) return 'there';
    const parents = parentsOf(cwd, id);
    if (parents.length > 1) return runGit(cwd, ['diff-tree', '--cc', '--no-commit-id', '--no-ext-diff', '--no-textconv', id], BUFFER).trim() ? 'unknown' : 'empty';
    const found = holds(cwd, id, tips(cwd, 'refs/heads', 'refs/remotes'), [...(start?.tips ?? []), ...parents]);
    if (found === 'none') return 'gone';
    return found === 'yes' && start ? 'there' : found === 'empty' ? 'empty' : 'unknown';
  } catch { return 'unknown'; } // git took the objects away, or cannot be asked
}
