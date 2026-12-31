/**
 * Which commits a subagent made, and whether they are still there (ROADMAP M101).
 *
 * MADE. A commit is the agent's only when it was not there when the agent started: every branch and every checkout's
 * HEAD is written down at SubagentStart and compared at the end. The words of a command prove nothing. Of what
 * is new, the agent's are the commits git named in the results of its own commands, and in a worktree of its own
 * those of its branch made while a command of the agent ran. Another commit made in such a moment may be
 * the agent's or anybody's: then `known` is false, and nothing is said either way.
 *
 * THERE. A commit on a branch is there. One that is not may have been amended, squashed or rebased, so its
 * content is looked for: the same version of every file it changed, or the same patch (`git patch-id`). When none is
 * found, it is gone if no commit since touches those files, and not known otherwise.
 */
import path from 'node:path';
import { paths } from '../emberdoor.mjs';
import { sessionDirName } from '../read-ledger.mjs';
import { runGit, runGitWhole } from '../safe-git.mjs';
import { readInside, safeWrite } from '../safe-write.mjs';
import { SLUG } from './run.mjs';

const OID = /^[0-9a-f]{40,64}$/;
const MAX_TIPS = 5000;
const MAX_COMMITS = 2000;
const MAX_FILES = 500;
const BUFFER = { timeoutMs: 5000, maxBuffer: 32 * 1024 * 1024 };
const rows = (text) => text.split('\n').filter(Boolean);
const given = (cwd, args, input) => rows(runGitWhole(cwd, args, { ...BUFFER, input }).output.toString('utf8'));

/** The commits every branch and every checkout stand on. Throws outside a repository. */
function tips(cwd) {
  const branches = rows(runGit(cwd, ['for-each-ref', '--format=%(objectname)', 'refs/heads'], BUFFER));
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
    try { now = tips(input.cwd); } catch { now = null; } // not a repository, or git is not there
    if (now === null || now.length <= MAX_TIPS) safeWrite(root, file, JSON.stringify({ tips: now }));
  } catch { /* with no record nothing is claimed later */ }
}

function startOf(root, input) {
  try {
    const kept = JSON.parse(readInside(root, fileOf(root, input)) ?? 'null');
    return kept && (kept.tips === null || (Array.isArray(kept.tips) && kept.tips.every((t) => OID.test(t)))) ? kept : null;
  } catch { return null; }
}

/** `[{ id, time }]`: the commits reachable from `from` and from none of `old`. */
function added(cwd, from, old) {
  const input = [...from, ...old.map((t) => `^${t}`)].join('\n');
  return given(cwd, ['rev-list', '--stdin', '--ignore-missing', '--timestamp', `--max-count=${MAX_COMMITS + 1}`], `${input}\n`)
    .map((l) => l.split(' ')).map(([time, id]) => ({ id, time: Number(time) * 1000 }));
}

/**
 * `{ commits, known }` for a run (lib/orchestration/run.mjs). `known: false`: it may have made others, or some.
 * `worktree`: the folder the runtime made for this agent alone, if it did.
 */
export function commitsOf(run, { root, input, worktree = null }) {
  if (!run.shell.length) return { commits: [], known: true };
  const start = startOf(root, input);
  if (!start) return { commits: [], known: false };
  const during = ({ time }) => run.shell.some(([from, to]) => (from === null || time >= from - 1000) && (to === null || time <= to + 1000));
  const look = (cwd) => {
    const old = start.tips ?? [];
    const now = tips(cwd);
    const fresh = now.length ? added(cwd, now, old) : [];
    if (fresh.length > MAX_COMMITS) return null;
    // An id git named may be on no branch any more: it is asked about by itself.
    const named = run.commits.flatMap((short) => {
      try {
        const id = runGit(cwd, ['rev-parse', '--verify', '--quiet', `${short}^{commit}`], BUFFER).trim();
        return added(cwd, [id], old).slice(0, 1).filter((c) => c.id === id).map((c) => c.id);
      } catch { return []; }
    });
    const alone = worktree ? added(cwd, [runGit(cwd, ['rev-parse', '--verify', 'HEAD'], BUFFER).trim()], old).filter(during).map((c) => c.id) : [];
    const own = [...new Set([...named, ...alone])];
    return { commits: own.slice(0, 8), known: own.length > 0 || !fresh.some(during) };
  };
  for (const cwd of [worktree, root].filter(Boolean)) {
    try { return look(cwd) ?? { commits: [], known: false }; } catch { /* the worktree was removed, or this is no repository */ }
  }
  return { commits: [], known: start.tips === null };
}

const DIFF = ['-r', '--no-commit-id', '--no-renames', '--no-ext-diff', '--no-textconv'];
const patchIds = (cwd, patch) => given(cwd, ['patch-id', '--stable'], patch).map((l) => l.split(' ')[0]);

/** Is the content of these commits, which are on no branch, in one that is? `there`, `gone` or `unknown`. */
function contentOf(cwd, ids) {
  const versions = new Map(); // file -> the last version the agent gave it
  for (const id of ids) {
    for (const row of given(cwd, ['diff-tree', '--root', '--raw', '--no-abbrev', '-z', ...DIFF, id]).join('\n').split('\0:').flatMap((x) => x.split(/^:/))) {
      const m = /^\S+ \S+ \S+ ([0-9a-f]+) [A-Z]\0([^\0]+)/.exec(row);
      if (m) versions.set(m[2], m[1]);
    }
  }
  if (!versions.size || versions.size > MAX_FILES) return 'unknown';
  const parents = ids.flatMap((id) => runGit(cwd, ['rev-list', '--parents', '--max-count=1', id], BUFFER).trim().split(' ').slice(1));
  const older = parents.filter((p) => !ids.includes(p));
  const range = ['--branches', ...older.map((p) => `^${p}`), '--', ...[...versions.keys()].map((f) => `:(top,literal)${f}`)];
  const later = rows(runGit(cwd, ['rev-list', `--max-count=${MAX_COMMITS + 1}`, ...range], BUFFER));
  if (!later.length) return 'gone';
  if (later.length > MAX_COMMITS) return 'unknown';
  const same = later.some((id) => {
    const tree = new Map(runGit(cwd, ['ls-tree', '-r', '-z', id, '--', ...versions.keys()], BUFFER).split('\0').filter(Boolean).map((l) => { const [about, file] = l.split('\t'); return [file, about.split(' ')[2]]; }));
    return [...versions].every(([file, blob]) => (/^0+$/.test(blob) ? !tree.has(file) : tree.get(file) === blob));
  });
  if (same) return 'there';
  const own = new Set(patchIds(cwd, runGit(cwd, ['log', '-p', '--no-walk', '--no-renames', '--no-ext-diff', '--no-textconv', '--format=commit %H', ...ids], BUFFER)));
  const theirs = patchIds(cwd, runGit(cwd, ['log', '-p', '--no-renames', '--no-ext-diff', '--no-textconv', '--format=commit %H', ...range], BUFFER));
  return theirs.some((p) => own.has(p)) ? 'there' : 'unknown';
}

/** Where the work of these commits is now: `there`, `gone` or `unknown`. */
export function stateOfCommits(cwd, ids) {
  try {
    const onBranch = (id) => { try { return runGit(cwd, ['for-each-ref', '--count=1', '--format=%(refname)', `--contains=${id}`, 'refs/heads', 'refs/remotes'], BUFFER).trim() !== ''; } catch { return false; } };
    return ids.some(onBranch) ? 'there' : contentOf(cwd, ids);
  } catch { return 'unknown'; } // git took the objects away, or cannot be asked
}
