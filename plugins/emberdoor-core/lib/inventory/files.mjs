/**
 * Which files a repository has, for everything that needs the list (ROADMAP M137).
 *
 * In a git repository git gives the list, so that it is the one its user knows. Without git the
 * file system is walked by the kernel's only walker (lib/scan/safe-fs.mjs). A list that would be
 * short without saying so is `CouldNotMeasure`, never a smaller list. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { STATE_DIRS } from '../names.mjs';
import { walk } from '../scan/safe-fs.mjs';

export class CouldNotMeasure extends Error {}

const HERE = path.dirname(fileURLToPath(import.meta.url));
const GIT_TIMEOUT_MS = 60_000;
const SUBMODULE = '160000';
const ENVIRONMENT_FILES = [':(glob)**/.env', ':(glob)**/.env.*', ':(glob)**/*.env', ':(glob)**/.envrc', ':(exclude,glob)**/node_modules/**'];
/** State this program writes for itself; without git there are no ignore rules to leave it out. */
const OWN_STATE = STATE_DIRS.flatMap((state) => ['inventory', 'scratch', 'metrics', 'blackboard'].map((d) => `${state}/${d}/`));
/** Whether a listed path lies in a folder this command writes to, under any name of the state folder. */
export const isOutput = (rel) => STATE_DIRS.some((state) => rel.startsWith(`${state}/inventory/`));

/** The folder that holds `.git`, at or above `root`, or null. */
function gitTop(root) {
  for (let dir = root; ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, '.git'))) return dir;
    if (path.dirname(dir) === dir) return null;
  }
}

/**
 * One read-only git listing. The repository's own configuration is untrusted: the settings that
 * make `ls-files` run a program are forced off, `core.worktree` cannot make git list another folder,
 * the variables that point git elsewhere are dropped, and git starts in this folder so that Windows
 * cannot pick a `git.exe` out of the project. Ignore rules, `core.excludesFile` included, are the
 * user's: what they hide is still printed in the list of ignored paths.
 */
function gitList(root, args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
  try {
    return execFileSync('git', ['-C', root, `--work-tree=${gitTop(root)}`, '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', '-c', 'core.untrackedCache=false', 'ls-files', '-z', ...args], {
      cwd: HERE, env: { ...env, GIT_OPTIONAL_LOCKS: '0' }, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, timeout: GIT_TIMEOUT_MS, stdio: ['ignore', 'pipe', 'ignore'],
    }).split('\0').filter(Boolean);
  } catch {
    throw new CouldNotMeasure('this is a git repository and git could not list its files');
  }
}

const byCode = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function fromGit(root) {
  const kinds = new Map();
  for (const row of gitList(root, ['--cached', '--stage'])) {
    const tab = row.indexOf('\t');
    kinds.set(row.slice(tab + 1), row.startsWith(SUBMODULE) ? 'submodule' : 'file');
  }
  // Git ends the name of another repository with a slash and does not look inside it.
  for (const rel of gitList(root, ['--others', '--exclude-standard'])) kinds.set(rel, rel.endsWith('/') ? 'nested-repository' : 'file');
  for (const rel of gitList(root, ['--others', '--ignored', '--exclude-standard', '--', ...ENVIRONMENT_FILES])) {
    if (!rel.endsWith('/')) kinds.set(rel, 'ignored-environment');
  }
  const files = [...kinds].map(([rel, kind]) => ({ path: rel, kind })).sort((a, b) => byCode(a.path, b.path));
  const listed = new Set(kinds.keys());
  // Git can print a folder and a folder inside it; the outer line covers both.
  const ignored = gitList(root, ['--others', '--ignored', '--exclude-standard', '--directory']).filter((p) => !listed.has(p)).sort(byCode)
    .reduce((kept, p) => (kept.length && kept.at(-1).endsWith('/') && p.startsWith(kept.at(-1)) ? kept : [...kept, p]), []);
  return { basis: 'git', files, ignored, unreadable: [] };
}

function fromFileSystem(root) {
  const { files, links, gaps } = walk(root);
  const cap = gaps.find((g) => g.cap);
  if (cap) throw new CouldNotMeasure(`without git, ${cap.reason}`);
  const rows = [
    ...files.map((rel) => ({ path: rel, kind: 'file' })),
    ...links.map((l) => ({ path: l.rel, kind: 'file' })), // a link is recognised as one when it is inspected
    ...gaps.filter((g) => /not a regular file|loops back/.test(g.reason)).map((g) => ({ path: g.path, kind: 'file' })),
  ].filter((f) => !OWN_STATE.some((dir) => `${f.path}/`.startsWith(dir)));
  return {
    basis: 'file system',
    files: rows.sort((a, b) => byCode(a.path, b.path)),
    ignored: gaps.filter((g) => g.vendored).map((g) => `${g.path}/`).sort(byCode),
    unreadable: gaps.filter((g) => /cannot be listed|deeper than/.test(g.reason)).map((g) => ({ path: g.path, reason: g.reason })),
  };
}

/**
 * `{ basis, files: [{ path, kind }], ignored: [path], unreadable: [{ path, reason }] }`, sorted by
 * code unit. `kind` is `file`, `submodule`, `nested-repository` or `ignored-environment`; a
 * directory in `ignored` is one line that ends with a slash.
 */
export function listFiles(root) {
  const at = path.resolve(root);
  return gitTop(at) ? fromGit(at) : fromFileSystem(at);
}
