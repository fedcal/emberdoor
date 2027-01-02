/**
 * Which files a repository has, for everything that needs the list (ROADMAP M137).
 *
 * In a git repository git gives the list, so that it is the one its user knows. Without git the
 * file system is walked by the kernel's only walker (lib/scan/safe-fs.mjs). A list that would be
 * short without saying so is `CouldNotMeasure`, never a smaller list. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { STATE_DIRS } from '../names.mjs';
import { runGitWhole } from '../safe-git.mjs';
import { walk } from '../scan/safe-fs.mjs';
import { classOf } from './classes.mjs';

export class CouldNotMeasure extends Error {}

const GIT_TIMEOUT_MS = 60_000;
const SUBMODULE = '160000';
/** Wider than the class `environment` of the rules, which then decides; a test holds the two together. */
const ENVIRONMENT_FILES = [...['*.env*', '.env*/*', 'env*', '.flaskenv*', '.dev.vars*'].map((name) => `:(glob,icase)**/${name}`), ':(exclude,glob)**/node_modules/**'];
/** State this program writes for itself; without git there are no ignore rules to leave it out. */
const OWN_STATE = STATE_DIRS.flatMap((state) => ['inventory', 'scratch', 'metrics', 'blackboard'].map((d) => `${state}/${d}/`));
/** Whether a listed path lies in a folder this command writes to, under any name of the state folder. */
export const isOutput = (rel) => STATE_DIRS.some((state) => rel.startsWith(`${state}/inventory/`));

/** The folder that holds `.git`, at or above `root`, or null. */
export function gitTop(root) {
  for (let dir = root; ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, '.git'))) return dir;
    if (path.dirname(dir) === dir) return null;
  }
}

/**
 * One read-only git listing, through the kernel's only way to run git (lib/safe-git.mjs). Beyond what
 * it forces off, `core.worktree` cannot make git list another folder and the untracked cache is not
 * used. git runs from the folder that holds `.git`, so that no program inside the project is taken for
 * git. Ignore rules, `core.excludesFile` included, are the user's: what they hide is still printed in
 * the list of ignored paths. Rows are bytes, one letter for each; `gaps` gets what git warned about.
 */
function gitList(root, gaps, args) {
  const top = gitTop(root);
  let listed;
  try {
    listed = runGitWhole(top, ['-C', root, `--work-tree=${top}`, '-c', 'core.untrackedCache=false', 'ls-files', '-z', ...args], { timeoutMs: GIT_TIMEOUT_MS, maxBuffer: 256 * 1024 * 1024 });
  } catch {
    throw new CouldNotMeasure('this is a git repository and git could not list its files');
  }
  for (const line of listed.warnings) {
    const folder = /^warning: could not open directory '(.*)': /.exec(line)?.[1];
    gaps.set(folder ?? '', folder === undefined ? { path: '.', reason: 'git gave a warning while it listed the files, so the list may be short' } : { path: folder, reason: 'is a folder git could not open' });
  }
  return listed.output.toString('latin1').split('\0').filter(Boolean);
}

const ROW = /^(\d{6}) ([0-9a-f]{40,64}) (\d)\t([^]+)$/;
/** What git keeps of each file, written before the row of the next one. */
const RECORD = /^ {2}ctime: (\d+):(\d+)\n {2}mtime: (\d+):(\d+)\n {2}dev: \d+\tino: (\d+)\n {2}uid: \d+\tgid: \d+\n {2}size: (\d+)\tflags: [0-9a-f]+\n/;

/**
 * The files of git's own list: `{ mode, id, name, record }`. The form of the record is git's to
 * change: with any other form there is no record, and the files are compared by their bytes. A file
 * with a merge conflict has more than one id, so it gets none.
 */
function tracked(root, gaps) {
  const rows = [];
  const parts = gitList(root, gaps, ['--cached', '--stage', '--debug']);
  for (const part of parts) {
    const m = RECORD.exec(part);
    if (m && rows.length) rows.at(-1).record = { ctime: [m[1], m[2]], mtime: [m[3], m[4]], ino: m[5], size: m[6] };
    const rest = m ? part.slice(m[0].length) : part;
    if (rest === '') continue;
    const row = ROW.exec(rest);
    if (!row) return gitList(root, gaps, ['--cached', '--stage']).map((r) => ROW.exec(r)).filter(Boolean).map(([, mode, id, stage, name]) => ({ mode, id: stage === '0' ? id : null, name, record: null }));
    rows.push({ mode: row[1], id: row[3] === '0' ? row[2] : null, name: row[4], record: null });
  }
  return rows;
}

/** What the last commit holds, by name: `<mode> <id>`. Empty when nothing was committed yet. */
function committed(root) {
  const top = gitTop(root);
  const ask = (...args) => runGitWhole(top, ['--no-replace-objects', '-C', root, `--work-tree=${top}`, ...args], { timeoutMs: GIT_TIMEOUT_MS, maxBuffer: 256 * 1024 * 1024 }).output.toString('latin1');
  // git answers 1 when there is no commit. Any other end, such as a time limit, says nothing about the files.
  try { ask('rev-parse', '--verify', '--quiet', 'HEAD'); } catch (e) {
    if (e.status === 1) return new Map();
    throw new CouldNotMeasure('git could not list the files of the last commit');
  }
  try {
    return new Map(ask('ls-tree', '-r', '-z', 'HEAD').split('\0').map((row) => /^(\d{6}) \w+ ([0-9a-f]{40,64})\t([^]+)$/.exec(row)).filter(Boolean).map(([, mode, id, name]) => [name, `${mode} ${id}`]));
  } catch {
    throw new CouldNotMeasure('git could not list the files of the last commit');
  }
}

/** `{ path, usable }`: a name that is not UTF-8 is written with its bytes spelled out, so that two stay two. */
function nameOf(raw) {
  const bytes = Buffer.from(raw, 'latin1');
  const text = bytes.toString('utf8');
  if (Buffer.from(text, 'utf8').equals(bytes)) return { path: text, usable: true };
  return { path: raw.replace(/[\x80-\xff]/g, (c) => `\\x${c.charCodeAt(0).toString(16)}`), usable: false };
}

const byCode = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function fromGit(root) {
  const files = new Map();
  const gaps = new Map();
  const add = (raw, kind, more = {}) => { const { path: rel, usable } = nameOf(raw); files.set(raw, { path: rel, kind: usable ? kind : 'unusable-name', ...more }); };
  const held = committed(root);
  for (const row of tracked(root, gaps)) {
    const git = { mode: row.mode, id: row.id, record: row.record, committed: held.get(row.name) === `${row.mode} ${row.id}` };
    add(row.name, row.mode === SUBMODULE ? 'submodule' : 'file', { git });
  }
  // Git ends the name of another repository with a slash and does not look inside it.
  for (const raw of gitList(root, gaps, ['--others', '--exclude-standard'])) add(raw, raw.endsWith('/') ? 'nested-repository' : 'file');
  for (const raw of gitList(root, gaps, ['--others', '--ignored', '--exclude-standard', '--', ...ENVIRONMENT_FILES])) {
    if (!raw.endsWith('/') && classOf(nameOf(raw).path) === 'environment') add(raw, 'ignored-environment');
  }
  // Git can print a folder and a folder inside it; the outer line covers both.
  const ignored = [];
  for (const raw of gitList(root, gaps, ['--others', '--ignored', '--exclude-standard', '--directory']).filter((p) => !files.has(p)).sort(byCode)) {
    if (!(ignored.at(-1)?.endsWith('/') && raw.startsWith(ignored.at(-1)))) ignored.push(raw);
  }
  return {
    basis: 'git', files: [...files.values()].sort((a, b) => byCode(a.path, b.path)),
    ignored: ignored.map((raw) => nameOf(raw).path), unreadable: [...gaps.values()],
  };
}

function fromFileSystem(root) {
  const { files, links, gaps } = walk(root);
  const cap = gaps.find((g) => g.cap);
  if (cap) throw new CouldNotMeasure(`without git, ${cap.reason}`);
  const rows = [
    // Node replaces the bytes of a name it cannot read, and the name no longer opens the file.
    ...files.map((rel) => ({ path: rel, kind: rel.includes('\uFFFD') ? 'unusable-name' : 'file' })),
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
 * code unit. `kind` is `file`, `submodule`, `nested-repository`, `ignored-environment` or
 * `unusable-name`; what git tracks has `git: { mode, id, record, committed }`, the last one true when
 * the last commit holds the same. A directory in `ignored` is one line that ends with a slash. `unreadable` is not empty when the list may be short.
 */
export function listFiles(root) {
  const at = path.resolve(root);
  return gitTop(at) ? fromGit(at) : fromFileSystem(at);
}
