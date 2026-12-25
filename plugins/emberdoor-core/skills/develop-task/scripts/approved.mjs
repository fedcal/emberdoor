/**
 * Is the analysis of a task approved, as it is now? Read from what git stores, never from the files on the disk, where the
 * ends of the lines can differ and an agent can write (interfaces 1.2 and 1.3 of docs/requirements/app-tasks-interfaces.md).
 *   approvedAnalysis(root, key, { now })   `{ state: 'approved' | 'stopped' | 'not-judged', why, analysis, approval, choice }`
 *   rulesOnMain(root)                      `{ state, rules }`: who may approve, from the main branch as this clone knows it.
 *   placeOf(key)                           `{ key, root }`: of the order of the app when there is one, else of the caller.
 *   isOnMain(root)                         is the main branch open here?
 *   waveOf(key, phase)                     a folder of the blackboard that no earlier run has used.
 *
 * It fetches nothing, and it does not know the text of the task on its platform or who worked on the task. The app looks at
 * those three before it starts a run. Each `why` is `{ id, text }`, and nothing in it repeats the words of a document.
 */
import { createHash } from 'node:crypto';

import { contractProblems } from '../../../lib/contract-rules.mjs';
import { loadSchema, validate } from '../../../lib/emberdoor.mjs';
import { STATE_DIRS } from '../../../lib/names.mjs';
import { runGit, runGitWhole } from '../../../lib/safe-git.mjs';
import { FILES, readAnalysis } from '../../../lib/task-analysis.mjs';
import { order } from '../../../lib/task-order.mjs';

const CLOCKS_MS = 5 * 60_000;
const PLAIN_FILE = /^100(?:644|755)$/;
const MAX_FILE = 2 * 1024 * 1024;

const WHY = {
  'no-analysis': 'There is no analysis of this task on the branch that is open here.',
  'two-languages': 'The analysis is there in two languages, and nobody could say which one was approved.',
  'other-name': 'The analysis has a name with other capital letters than it should have.',
  'not-a-plain-file': 'The analysis, an answer or the team of this task is a link, not a file.',
  'analysis-not-text': 'The analysis is not text in UTF-8.',
  'analysis-not-whole': 'The analysis lacks something, or has an open question, so nobody could approve it.',
  'analysis-changed': 'The analysis is not the version that was approved: the approval has lapsed.',
  'no-approval': 'Nobody who may approve has said yes to this analysis.',
  refused: 'The last answer to this analysis is a no.',
  withdrawn: 'The approval was taken back.',
  'answers-differ': 'Two copies of the answers have another text under the same number, so the last one is not known.',
  'nobody-may-approve': 'The main branch has no list of who approves an analysis, or an empty one. That means nobody.',
  'no-main-branch': 'This clone does not say which branch of "origin" is the main one, so who may approve cannot be read. "git remote set-head origin --auto" asks the platform.',
  'history-not-read': 'This clone has only a part of the history, so the number of this version is not known. "git fetch --unshallow" brings the rest.',
  'rules-damaged': 'The file with who may approve does not follow task-rules.v1, so it gives no right to anybody.',
};
const because = (id) => ({ id, text: WHY[id] });
const stopped = (id, more = {}) => ({ state: 'stopped', why: [because(id)], ...more });
const notJudged = (id) => ({ state: 'not-judged', why: [because(id)] });

const isTaskKey = (text) => typeof text === 'string' && new RegExp(loadSchema('approval.v1').schema.properties.subject.properties.id.pattern).test(text);

/** The key and the folder: of the order when there is one, and then of nothing else. */
export function placeOf(given) {
  if (order.state === 'unreadable') throw new Error('The order of the app cannot be read, so the task is not known.');
  if (order.state === 'read') {
    if (given !== undefined && given !== order.task) throw new Error('The order of the app names another task than the one given here. Leave the key out.');
    return { key: order.task, root: order.folder };
  }
  if (!isTaskKey(given)) throw new Error('Give the key of the task, for example PRE-70.');
  return { key: given, root: process.cwd() };
}

export const waveOf = (key, phase, now = new Date()) => `${key}-${phase}-${now.toISOString().replace(/[-:]|\.\d+/g, '')}`;
/** The contract of the handoff that ends a phase. Only work of the app belongs to a task. */
export const handoffKind = () => (order.state === 'read' ? 'handoff.v3' : 'handoff.v2');

/* ------------------------------------------------------------------ git, by the id of each object */

const git = (root, ...args) => runGitWhole(root, args, { maxBuffer: MAX_FILE }).output;
const line = (root, ...args) => git(root, ...args).toString('utf8').trim();

/** The answer of a git command that ends with 1 for "no", or null. Any other failure is thrown. */
function orNull(ask) {
  try { return ask(); } catch (e) { if (e.status === 1) return null; throw e; }
}
const commitOf = (root, ref) => orNull(() => line(root, 'rev-parse', '--verify', '-q', `${ref}^{commit}`));
const isBefore = (root, one, other) => orNull(() => git(root, 'merge-base', '--is-ancestor', one, other)) !== null;

/** Nobody works on the main branch. False when no branch is open, as in a worktree at a commit. */
export function isOnMain(root) {
  const nameOf = (ref) => { try { return runGit(root, ['symbolic-ref', '-q', ref]).trim(); } catch { return null; } };
  const main = nameOf('refs/remotes/origin/HEAD')?.replace('refs/remotes/origin/', '');
  return Boolean(main) && nameOf('HEAD') === `refs/heads/${main}`;
}

/** `[{ mode, id, file }]` below `folder` of the project, in a commit. */
function filesAt(root, commit, folder) {
  const listed = git(root, 'ls-tree', '-r', '-z', commit, '--', folder).toString('utf8').split('\0').filter(Boolean);
  return listed.map((row) => { const [, mode, id, file] = /^(\d{6}) \w+ ([0-9a-f]+)\t([^]+)$/.exec(row); return { mode, id, file }; });
}
const bytesOf = (root, { id }) => git(root, 'cat-file', 'blob', id);

/* ------------------------------------------------------------------ who may approve */

/** A JSON text in UTF-8, or undefined. A name that is there twice is refused: another reader could take the other value. */
function strictJson(bytes) {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    let kept = 0;
    const value = JSON.parse(text, function count(key, of) { if (!Array.isArray(this) && key !== '') kept += 1; return of; });
    const written = [...text.matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?/g)].filter(([, colon]) => colon).length;
    return written === kept ? value : undefined;
  } catch { return undefined; }
}
const follows = (schema, value) => value !== undefined && validate(loadSchema(schema).schema, value).length === 0 && contractProblems(schema, value).length === 0;

export function rulesOnMain(root) {
  const main = commitOf(root, 'refs/remotes/origin/HEAD');
  if (!main) return { state: 'no-main-branch', rules: null };
  const files = STATE_DIRS.flatMap((dir) => filesAt(root, main, `${dir}/`));
  const has = (file) => files.find((one) => one.file === file);
  const present = STATE_DIRS.filter((dir) => files.some(({ file }) => file.startsWith(`${dir}/`)));
  const folder = present.findLast((dir) => has(`${dir}/config.json`)) ?? present[0];
  const file = folder && has(`${folder}/tasks.json`);
  if (!file) return { state: 'nobody-may-approve', rules: null };
  const rules = PLAIN_FILE.test(file.mode) ? strictJson(bytesOf(root, file)) : undefined;
  if (!follows('task-rules.v1', rules)) return { state: 'rules-damaged', rules: null };
  return { state: rules.approvers.analysis.length > 0 ? 'found' : 'nobody-may-approve', rules };
}

const isSame = (one, other) => one?.provider === other?.provider && one?.accountId === other?.accountId;

/** May this answer count? Own work counts only when the lists hold one account; who else worked is not known here. */
function mayAnswer({ answer, by, ownWork, at }, { members, approvers: { analysis } }, now) {
  const isAlone = [...members, ...analysis].every((one) => isSame(one, by));
  return analysis.some((one) => isSame(one, by)) && (!ownWork || isAlone) && (answer !== 'yes' || Date.parse(at) <= now + CLOCKS_MS);
}

/**
 * The answer that stands: the last one, by the number of its file, that counts. One that breaks a rule moves nothing, but who
 * said yes can always take it back.
 */
function standing(files, { key, rules, now }) {
  return files.reduce((last, { n, value }) => {
    if (value?.subject?.kind !== 'analysis' || value.subject.id !== key) return last;
    const counts = follows('approval.v1', value) && mayAnswer(value, rules, now);
    const takesBack = value.answer === 'withdrawn' && last?.value.answer === 'yes' && value.subject.version === last.value.subject.version && isSame(value.by, last.value.by);
    return counts || takesBack ? { n, value } : last;
  }, null);
}

/* ------------------------------------------------------------------ the files of the task */

/**
 * The commits that can hold them: the one that is open here, and the branch of the analysis, here and as it was fetched last,
 * when it has gone on since. A withdrawal is written there after the development has begun.
 */
function commitsOf(root, key) {
  const here = commitOf(root, 'HEAD');
  const others = [`refs/heads/analysis/${key}`, `refs/remotes/origin/analysis/${key}`].map((ref) => commitOf(root, ref)).filter((one) => one && !isBefore(root, one, here));
  const ahead = [...new Set(others)];
  return [here, ...ahead.filter((one) => !ahead.some((other) => other !== one && isBefore(root, one, other)))];
}

/**
 * The number of the version: how many commits changed the document (desktop/docs/tasks/analysis.md). They are counted on the branch of
 * the analysis, or here when it is gone. Null when a part of the history is not in this clone.
 */
function versionOf(root, key, { here, folder }) {
  if (line(root, 'rev-parse', '--is-shallow-repository') !== 'false') return null;
  const [mine, theirs] = [`refs/heads/analysis/${key}`, `refs/remotes/origin/analysis/${key}`].map((ref) => commitOf(root, ref));
  const tip = (mine && theirs && isBefore(root, mine, theirs) ? theirs : mine ?? theirs) ?? here;
  const main = commitOf(root, 'refs/remotes/origin/HEAD');
  const isMerged = !main || main === tip || !analysisIn(filesAt(root, main, folder), folder).problem;
  const log = git(root, 'log', '-m', '--first-parent', '--raw', '--no-abbrev', '--no-renames', '--format=', tip, ...(isMerged ? [] : [`^${main}`]), '--', ...Object.values(FILES).map((name) => folder + name));
  return log.toString('utf8').split('\n').filter((row) => row.startsWith(':') && !/^0+$/.test(row.split(' ')[3])).length;
}

/** The analysis among the files, or why there is none to read. */
function analysisIn(files, folder) {
  const names = Object.values(FILES);
  const found = files.filter(({ file }) => names.some((name) => file.toLowerCase() === `${folder}${name}`.toLowerCase()));
  if (found.length !== 1) return { problem: found.length ? 'two-languages' : 'no-analysis' };
  const language = Object.keys(FILES).find((one) => found[0].file === `${folder}${FILES[one]}`);
  if (!language) return { problem: 'other-name' };
  return PLAIN_FILE.test(found[0].mode) ? { problem: null, language, ...found[0] } : { problem: 'not-a-plain-file' };
}

/** The answers of every commit under their numbers, or null when one number has two texts. */
function answersIn(root, places, folder) {
  const byNumber = new Map();
  for (const { mode, id, file } of places.flat()) {
    const n = /^approvals\/([1-9][0-9]*)\.json$/.exec(file.slice(folder.length))?.[1];
    if (!n) continue;
    if (byNumber.has(n) && byNumber.get(n).id !== id) return null;
    byNumber.set(n, { id, mode });
  }
  return [...byNumber].map(([n, { id, mode }]) => ({ n: Number(n), value: PLAIN_FILE.test(mode) ? strictJson(bytesOf(root, { id })) : undefined })).sort((a, b) => a.n - b.n);
}

function textOf(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); } catch { return null; }
}

function judged(root, key, { places, folder, analysis, now, here }) {
  const { state, rules } = rulesOnMain(root);
  if (state === 'no-main-branch') return notJudged(state);
  if (state !== 'found') return stopped(state, { analysis });
  const answers = answersIn(root, places, folder);
  if (!answers) return stopped('answers-differ', { analysis });
  const last = standing(answers, { key, rules, now });
  if (!last) return stopped('no-approval', { analysis });
  if (last.value.answer === 'withdrawn') return stopped('withdrawn', { analysis });
  if (last.value.answer === 'no') return stopped(last.value.subject.document === analysis.document ? 'refused' : 'no-approval', { analysis });
  if (last.value.subject.document !== analysis.document) return stopped('analysis-changed', { analysis });
  const version = versionOf(root, key, { here, folder });
  if (version === null) return notJudged('history-not-read');
  if (version !== last.value.subject.version) return stopped('analysis-changed', { analysis });
  const { by, at, ownWork } = last.value;
  return { state: 'approved', why: [], analysis, approval: { file: `${folder}approvals/${last.n}.json`, version, by, at, ownWork } };
}

/** Throws when git cannot read the project: nobody can judge then. */
export function approvedAnalysis(root, key, { now = Date.now() } = {}) {
  const folder = `docs/tasks/${key}/`;
  const commits = commitsOf(root, key);
  const places = commits.map((commit) => filesAt(root, commit, folder));
  const found = places.map((files) => analysisIn(files, folder));
  const [here, ...elsewhere] = found;
  if (here.problem) return stopped(here.problem);
  const bytes = bytesOf(root, here);
  const text = textOf(bytes);
  if (text === null) return stopped('analysis-not-text');
  const analysis = { path: here.file, language: here.language, document: `sha256:${createHash('sha256').update(bytes).digest('hex')}`, text };
  if (elsewhere.some(({ problem, id }) => problem !== 'no-analysis' && id !== here.id)) return stopped('analysis-changed', { analysis });
  const { missing, open } = readAnalysis(text, { language: here.language });
  if (missing.length > 0 || open.length > 0) return stopped('analysis-not-whole', { analysis, lacks: [...missing, ...(open.length > 0 ? [`open-question:${open.length}`] : [])] });
  const answer = judged(root, key, { places, folder, analysis, now, here: commits[0] });
  if (answer.state !== 'approved') return answer;
  const saved = [...places.slice(1), places[0]].map((files) => files.find(({ file }) => file === `${folder}team.json`)).find(Boolean);
  if (!saved) return { ...answer, choice: null };
  return PLAIN_FILE.test(saved.mode) ? { ...answer, choice: { value: strictJson(bytesOf(root, saved)) } } : stopped('not-a-plain-file', { analysis });
}
