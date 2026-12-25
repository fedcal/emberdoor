/**
 * Which task a handoff belongs to, and what is kept of a task (slice K4 of docs/requirements/app-tasks-plan.md;
 * REQ-DESK-251, 257, 258, 269). Node standard library only. It starts no program and waits for nothing.
 *   taskOfWork(dir, { ordered })             the task of the work in progress in `dir`, or why it is not known.
 *   taskPlace(dir, key)                      the one folder of that task, for every worktree of the repository.
 *   writeHandoff(dir, handoff, { ordered, run })  a handoff.v3 with its task, run and round, in a file of its own.
 *   noteStop(dir, { gate, what })            one line for each time a gate stopped something in this task.
 *   readTrace(dir, key)                      the handoffs of a task, what was stopped, and the counts.
 *
 * THE KEY is a fact of the work, never a guess: a whole part of the name of the branch (between slashes) that is also
 * the name of a folder in `docs/tasks/`. Neither is enough alone: `main` has the form of a key too. `ordered` is the
 * key given by whoever started the work, for a draft, which has no branch. When the two differ, or neither is there,
 * the answer is `key: null` with a reason. What an agent typed into its handoff is not a source.
 *
 * THE PLACE is `<state folder>/blackboard/tasks/<key>/` of the main checkout. `init` has git ignore that folder, so no
 * branch gets a file and a worktree that must not change does not. `0001.json`, `0002.json`, ... are the handoffs in the
 * order they came, never written over; `stops.jsonl` holds what was stopped, the rejected handoffs too. A project with two
 * state folders (state-folders.mjs) is written in one and read in both.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { contractProblems } from './contract-rules.mjs';
import { config, emberdoorInitialised, gatePolicy, idText, loadSchema, projectRoot, recordMetric, validate } from './emberdoor.mjs';
import { BUILT_IN_GATES } from './gates-report.mjs';
import { clean, cut } from './printable.mjs';
import { REFUSED, checkWritable, readPlain, safeAppend, safeWrite } from './safe-write.mjs';
import { stateFiles } from './state-folders.mjs';
import { findSecret, secretIn, secretReason } from './write-rules.mjs';

const WRITES = 'handoff.v3';
const READS = Object.freeze(['handoff.v1', 'handoff.v2', WRITES]);
const FILE = /^\d{4,9}\.json$/i; // some disks take .JSON for the same name
const MAX_SIZE = 1_000_000; // bytes; well below what readPlain() accepts
const STOPS = 'stops.jsonl';
const CONTRACT_GATE = 'handoff-contract';
const LINK_GATE = 'handoff-link';
const GATES = new Set([...BUILT_IN_GATES, CONTRACT_GATE, LINK_GATE]);
const TRIES = 200; // other writers can take a number first; each try is a new number
/** What a disk, or a network folder, answers when it has no hard links. */
const NO_HARD_LINKS = new Set(['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS', 'EINVAL', 'EMLINK', 'EISDIR', 'UNKNOWN']);
const MAX_WHY = 20;
const MAX_TEXT = 300;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const unknown = (reason, say) => ({ key: null, reason, say });
const KEY = new RegExp(loadSchema(WRITES).schema.properties.task.pattern);
const isKey = (v) => typeof v === 'string' && KEY.test(v);
const notAKey = (key) => unknown('not-a-key', `"${cut(clean(key), 80)}" cannot be the key of a task.`);

/* ------------------------------------------------------------ the checkout */

/** The folder a `.git` file points at, or null. `p` is the path module of the system that wrote it. */
export function linkedGitDir(text, dir, p = path) {
  const target = /^gitdir: *(.+?)[ \r]*$/m.exec(text)?.[1];
  return target ? p.resolve(dir, target) : null;
}

/** The main checkout of the worktree whose git folder is `own`; null when it has none that can be told. */
export function mainCheckoutOf(own, commonText, p = path) {
  const common = p.resolve(own, commonText.trim());
  const holds = p.relative(p.join(common, 'worktrees'), p.dirname(own)) === '';
  return holds && p.basename(common) === '.git' ? p.dirname(common) : null;
}

const textOf = (file) => { try { return readPlain(file); } catch { return null; } };
const realOf = (at) => { try { return fs.realpathSync.native(at); } catch { return null; } };
const statOf = (at) => { try { return fs.statSync(at); } catch { return null; } };

/** `{ git, main }` of a checkout whose `.git` is a file. git keeps the way back too: without it anybody could point here. */
function linkedCheckout(top) {
  const own = linkedGitDir(textOf(path.join(top, '.git')) ?? '', top);
  if (own === null || !statOf(own)?.isDirectory()) return null;
  const common = textOf(path.join(own, 'commondir'));
  if (common === null) return { git: own, main: top }; // a submodule, or a git folder kept elsewhere: no worktree
  const back = textOf(path.join(own, 'gitdir'));
  if (back === null || realOf(path.resolve(own, back.trim())) !== realOf(path.join(top, '.git'))) return null;
  const main = mainCheckoutOf(realOf(own), common);
  return main === null ? null : { git: own, main };
}

/** `{ top, git, main }`: the checkout that holds `dir`, its git folder and the main checkout. Or a reason. */
function checkoutOf(dir) {
  const start = realOf(dir) ?? path.resolve(dir);
  for (let top = start; ; top = path.dirname(top)) {
    const at = path.join(top, '.git');
    const found = statOf(at);
    if (found?.isDirectory()) return { top, git: at, main: top };
    if (found) {
      const linked = linkedCheckout(top);
      return linked ? { top, ...linked } : unknown('checkout-not-known', 'The main checkout of this worktree cannot be told. `git worktree repair` mends a worktree that was moved.');
    }
    if (path.dirname(top) === top) return unknown('no-repository', 'This folder is in no git repository, so no branch says which task this is.');
  }
}

/* ----------------------------------------------------------------- the key */

/** The names of the folders in `docs/tasks`, spelled as the disk has them. Null when it is there and cannot be read. */
function taskFolders(top) {
  try { return fs.readdirSync(path.join(top, 'docs', 'tasks'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch (err) { return ['ENOENT', 'ENOTDIR'].includes(err.code) ? [] : null; }
}

function keyOfBranch({ top, git }) {
  const branch = /^ref: refs\/heads\/(.+?)\s*$/.exec(textOf(path.join(git, 'HEAD')) ?? '')?.[1];
  if (!branch) return unknown('no-branch', 'No branch is checked out here, so nothing says which task this is.');
  const folders = taskFolders(top);
  if (folders === null) return unknown('tasks-not-read', 'The folder docs/tasks cannot be read, so nothing says which task the branch is for.');
  const keys = [...new Set(branch.split('/'))].filter((part) => isKey(part) && folders.includes(part));
  const shown = cut(clean(branch), 120);
  if (keys.length > 1) return unknown('two-tasks', `The branch "${shown}" names more than one task: ${keys.join(', ')}.`);
  if (!keys.length) return unknown('no-task-on-branch', `The branch "${shown}" does not name a task that has a folder in docs/tasks.`);
  return { key: keys[0], from: 'branch' };
}

/** `{ key, from }`, or `{ key: null, reason, say }`. */
export function taskOfWork(dir, { ordered = null } = {}) {
  if (ordered !== null && !isKey(ordered)) return notAKey(String(ordered));
  const checkout = checkoutOf(dir);
  if (checkout.reason) return checkout;
  const branch = keyOfBranch(checkout);
  if (ordered === null) return branch;
  if (branch.key !== null && branch.key !== ordered) {
    return unknown('order-and-branch-differ', `The work was ordered for ${ordered}, and the branch is that of ${branch.key}.`);
  }
  return ['two-tasks', 'tasks-not-read'].includes(branch.reason) ? branch : { key: ordered, from: 'order' };
}

/* --------------------------------------------------------------- the place */

const namesIn = (dir) => { try { return fs.readdirSync(dir); } catch (err) { if (err.code === 'ENOENT') return []; throw err; } };
const shownFrom = (project, at) => path.relative(project, at).split(path.sep).join('/');

/** `blackboard/tasks` in every state folder of the project, the one to write in first. Two names of one folder count once. */
function tasksFolders(project) {
  const bases = stateFiles(project);
  const reals = bases.map(realOf);
  return bases.filter((_, i) => reals.indexOf(reals[i]) === i).map((base) => path.join(base, 'blackboard', 'tasks'));
}

/**
 * `{ project, folder, others }`: the folder of the task to write in, there or not yet, the project it is in, and where else
 * the project may have kept the same task, only to read. Or a reason. Creates nothing.
 */
export function taskPlace(dir, key) {
  if (!isKey(key)) return notAKey(String(key));
  const checkout = checkoutOf(dir);
  if (checkout.reason) return checkout;
  const project = path.join(checkout.main, path.relative(checkout.top, realOf(projectRoot(realOf(dir) ?? dir)) ?? checkout.top));
  if (!emberdoorInitialised(project)) return unknown('not-initialised', 'The main checkout has no Emberdoor folder. Run `emberdoor init` there first.');
  const tasks = tasksFolders(project);
  try {
    const other = tasks.flatMap(namesIn).find((name) => name !== key && name.toLowerCase() === key.toLowerCase());
    if (other) return unknown('other-spelling', `There is already a task spelled "${cut(clean(other), 80)}". On some disks "${key}" would be the same folder.`);
  } catch { return unknown('place-not-read', 'The folder of the tasks cannot be read.'); }
  const [folder, ...others] = tasks.map((at) => path.join(at, key));
  return { project, folder, others };
}

/* ----------------------------------------------------------------- reading */

/**
 * One file of the folder: `{ file, valid, readable, why, handoff }`. Valid only as a plain file, reached through no link. The
 * text of one that is not valid is not given; `readable` says whether it is at least an object in JSON. One that holds a
 * credential is not valid either: writeHandoff() lets none in, so somebody put it there by hand.
 */
function readHandoff(project, folder, name) {
  const at = path.join(folder, name);
  const answer = (why, doc = null) => ({ file: shownFrom(project, at), valid: why.length === 0, readable: isObject(doc), why, handoff: why.length ? null : doc });
  let doc;
  try {
    checkWritable(project, at); // it creates nothing, and names a link
    doc = JSON.parse(readPlain(at));
  } catch (err) { return answer([err.code === REFUSED ? err.message : 'it cannot be read as JSON']); }
  if (!isObject(doc) || !READS.includes(doc.schema)) return answer(['it is not a handoff'], doc);
  const secret = secretInDocument(project, doc);
  return answer([...strayTask(doc, path.basename(folder)), ...problemsOf(doc.schema, doc), ...(secret ? [secretHeld(secret)] : [])], doc);
}

const secretHeld = ({ label }) => `it holds what looks like a credential (${label})`;

/** A handoff.v3 says the task of the folder it is in. v1 and v2 are from before the tasks and name none. */
function strayTask(doc, key) {
  if (doc.schema !== WRITES || doc.task === key) return [];
  return [`#/task: ${doc.task === undefined ? 'missing' : 'another task'}, in the folder of ${key}`];
}

const problemsOf = (id, doc) => {
  const { schema, dir } = loadSchema(id);
  return tidy([...validate(schema, doc, { schemaDir: dir }), ...contractProblems(id, doc)]);
};
const tidy = (why) => why.slice(0, MAX_WHY).map((text) => (findSecret(text) ? 'not shown: it has the form of a credential' : cut(clean(text), MAX_TEXT)));
const numberOf = (name) => Number(name.slice(0, -'.json'.length));
const handoffsIn = (project, folder) => namesIn(folder).filter((name) => FILE.test(name)).sort((a, b) => numberOf(a) - numberOf(b)).map((name) => readHandoff(project, folder, name));

const gateName = (gate) => (GATES.has(gate) ? gate : 'other');
/** A name as the metrics keep it. One that holds a credential is no name, whatever its form. */
const nameOr = (value) => (typeof value !== 'string' ? 'none' : findSecret(value) ? 'other' : idText(value));

/** One line of the record, taken as text from outside; null when it is not one. */
function stopFrom(line) {
  let entry;
  try { entry = JSON.parse(line); } catch { return null; }
  if (!isObject(entry) || typeof entry.gate !== 'string') return null;
  const why = Array.isArray(entry.why) ? tidy(entry.why.map(String)) : [];
  return {
    at: /^[\dTZ:-]{1,20}$/.test(entry.at) ? entry.at : '', gate: gateName(entry.gate), what: nameOr(entry.what),
    ...(entry.what === 'handoff' ? { by: nameOr(entry.by), wave: nameOr(entry.wave), why } : {}),
  };
}

function countsOf(stops) {
  const times = new Map();
  for (const { gate, what } of stops) times.set(`${gate} ${what}`, (times.get(`${gate} ${what}`) ?? 0) + 1);
  return [...times.keys()].sort().map((id) => ({ gate: id.split(' ')[0], what: id.split(' ')[1], times: times.get(id) }));
}

/** What one folder of a task holds; a line that is not a stop is null. Throws when something is in the way of the folder. */
function readFolder(project, folder) {
  const file = path.join(folder, STOPS);
  checkWritable(project, file);
  const lines = fs.existsSync(file) ? readPlain(file).split('\n').filter((line) => line.trim() !== '') : [];
  return { handoffs: handoffsIn(project, folder), lines: lines.map(stopFrom) };
}

/**
 * What is kept of a task. `state: 'not-read'` with a reason when it could not be looked at: never an empty list, nor a part.
 * `folder` is the one that is written, and its handoffs are the last ones of the list; each `file` says where it is.
 */
export function readTrace(dir, key) {
  const place = taskPlace(dir, key);
  if (place.reason) return { state: 'not-read', reason: place.reason, say: place.say };
  try {
    const read = [...place.others, place.folder].map((folder) => readFolder(place.project, folder));
    const lines = read.flatMap((r) => r.lines);
    const stops = lines.filter(Boolean);
    return { state: 'read', folder: shownFrom(place.project, place.folder), handoffs: read.flatMap((r) => r.handoffs), stops, counts: countsOf(stops), unreadLines: lines.length - stops.length };
  } catch (err) {
    return { state: 'not-read', reason: 'place-not-read', say: err.code === REFUSED ? err.message : 'The folder of the task cannot be read.' };
  }
}

/* ----------------------------------------------------------------- writing */

/** Append one line. False when a link or the disk refused it: the caller says so. */
function appendStop({ project, folder }, entry) {
  try {
    safeAppend(project, path.join(folder, STOPS), `${JSON.stringify(entry)}\n`);
    return true;
  } catch { return false; }
}
const secondsOf = (now) => now.toISOString().replace(/\.\d+Z$/, 'Z');

/**
 * A gate stopped `what` (the name of a tool) in the work in `dir`. Only the two names are kept: no path, no command.
 * `{ state: 'noted' | 'not-noted', task }`, or `not-known` with a reason, and then nothing is counted under any task.
 */
export function noteStop(dir, { gate, what }, { ordered = null, now = new Date() } = {}) {
  const found = located(dir, ordered);
  if (found.reason) return { state: 'not-known', reason: found.reason, say: found.say };
  const noted = appendStop(found.place, { at: secondsOf(now), gate: gateName(gate), what: nameOr(what) });
  return { state: noted ? 'noted' : 'not-noted', task: found.key };
}

function located(dir, ordered) {
  const task = taskOfWork(dir, { ordered });
  if (task.key === null) return task;
  const place = taskPlace(dir, task.key);
  return place.reason ? place : { key: task.key, place };
}

/**
 * The detector that matches the texts of the document one after the other, the same with the names of the fields, or the
 * JSON it is stored as. The number of an item in a list is no name.
 */
function secretInDocument(project, doc) {
  const texts = [];
  const named = [];
  const json = JSON.stringify(doc, function look(name, v) {
    if (!Array.isArray(this)) named.push(name);
    if (typeof v === 'string') { texts.push(v); named.push(v); }
    return v;
  }, 2) ?? '';
  return secretIn(gatePolicy(project)?.cfg ?? config(project), [...texts, ...named, json].join('\n'));
}

/** Put a rejected handoff on record: who, why and what is next, never its text. */
function reject({ key, place }, doc, { gate, why, next, now }) {
  const by = isObject(doc) ? doc : {};
  const recorded = appendStop(place, { at: secondsOf(now), gate, what: 'handoff', by: nameOr(by.producedBy), wave: nameOr(by.wave), why });
  return { state: 'rejected', task: key, gate, why, next, recorded };
}

/**
 * Why this document cannot be kept: `{ gate, why, next }`, or null. A credential first: the errors of a contract quote what
 * they refuse, and the notes quote what was `typed` and replaced.
 */
function refusalOf(project, doc, typed) {
  const secret = secretInDocument(project, [doc, typed]);
  if (secret) {
    recordMetric(project, { kind: 'gate_blocked', gate: `secret:${secret.id}`, tool: 'task_handoff' });
    return { gate: `secret:${secret.id}`, why: tidy([secretReason(secret, 'this handoff')]), next: 'Take the credential out, name where it is kept instead, and hand the work over again.' };
  }
  const large = Buffer.byteLength(JSON.stringify(doc, null, 2) ?? '') > MAX_SIZE;
  const why = large ? [`#: larger than ${MAX_SIZE} bytes`] : isObject(doc) ? problemsOf(WRITES, { ...doc, schema: WRITES }) : ['#: expected object'];
  if (!why.length) return null;
  recordMetric(project, { kind: 'contract_violation', schema: WRITES, count: why.length });
  return { gate: CONTRACT_GATE, why, next: `Correct what is named here and hand the work over again. The contract is ${WRITES}.` };
}

const sameWork = (a, b) => a.producedBy === b.producedBy && a.wave === b.wave
  && JSON.stringify([...new Set(a.to)].sort()) === JSON.stringify([...new Set(b.to)].sort());

/** The handoffs of this task in the other state folder, or null when it cannot be read: then no round can be told. */
function handoffsElsewhere({ project, others }) {
  try { return others.flatMap((folder) => readFolder(project, folder).handoffs); } catch { return null; }
}

/** Which time this work goes to these addressees, or null with a note when the earlier files do not tell. */
function roundOf(elsewhere, here, doc) {
  if (elsewhere === null) return { round: null, note: 'The round is not known and was left out: the other state folder of this project cannot be read.' };
  const handoffs = [...elsewhere, ...here];
  const broken = handoffs.find((h) => !h.valid);
  if (broken) return { round: null, note: `The round is not known and was left out: ${broken.file} is not a valid handoff.` };
  const earlier = handoffs.map((h) => h.handoff).filter((h) => Array.isArray(h.to) && sameWork(h, doc));
  if (earlier.some((h) => !Number.isInteger(h.round))) return { round: null, note: 'The round is not known and was left out: an earlier handoff of this work has none.' };
  return { round: 1 + earlier.reduce((max, h) => Math.max(max, h.round), 0), note: null };
}

/**
 * Create `at` with `text`, whole from the first moment: another writer, or the app, may look at any time. The text goes to
 * a draft beside it, which then gets the number as its name; a number that is taken gives EEXIST. A disk without hard
 * links creates the file and fills it, and only there can somebody see it half written.
 */
function createWhole(project, at, text) {
  const draft = path.join(path.dirname(at), `.${crypto.randomUUID()}.draft`);
  safeWrite(project, draft, text);
  try { fs.linkSync(draft, at); } catch (err) {
    if (!NO_HARD_LINKS.has(err.code)) throw err;
    safeWrite(project, at, text, { exclusive: true });
  } finally {
    try { fs.unlinkSync(draft); } catch { /* it has no number, so nobody reads it */ }
  }
}

/** Write `doc` under the next free number. A number is taken by creating its file, so nobody writes over anybody. */
function keep(place, doc) {
  const elsewhere = handoffsElsewhere(place);
  for (let left = TRIES; ; left -= 1) {
    const here = handoffsIn(place.project, place.folder);
    const last = here.length ? numberOf(path.posix.basename(here.at(-1).file)) : 0;
    const { round, note } = roundOf(elsewhere, here, doc);
    const full = { ...doc, ...(round === null ? {} : { round }) };
    const name = `${String(last + 1).padStart(4, '0')}.json`;
    if (!FILE.test(name)) throw new Error(`There is no number left after ${here.at(-1).file}. Take that file out of the folder if it was put there by hand.`);
    const at = path.join(place.folder, name);
    try {
      createWhole(place.project, at, `${JSON.stringify(full, null, 2)}\n`);
      return { file: shownFrom(place.project, at), round, note, handoff: full };
    } catch (err) { if (err.code !== 'EEXIST' || left <= 1) throw err; }
  }
}

/** What the writer typed about the task, the run and the round, where the work says something else. */
function typedNotes(handoff, key, run, round) {
  const instead = run === null ? 'the work was started without one, and none was written' : `the work in progress is run ${cut(clean(run), 80)}, and that was written`;
  return [
    ...(handoff.task !== undefined && handoff.task !== key ? [`The handoff said task "${cut(clean(handoff.task), 80)}"; the work in progress is ${key}, and that was written.`] : []),
    ...(handoff.run !== undefined && handoff.run !== run ? [`The handoff said run "${cut(clean(handoff.run), 80)}"; ${instead}.`] : []),
    ...(handoff.round !== undefined && round !== null && handoff.round !== round ? [`The handoff said round ${cut(clean(handoff.round), 20)}; it is round ${round}, and that was written.`] : []),
  ];
}

/**
 * Keep a handoff with its task. `handoff` is the document without `schema`, `task`, `run` and `round`, which are set here.
 * `run` is the id given by whoever started the work, as `ordered` is; without it the handoff names no run.
 *   { state: 'written', task, round, file, notes, handoff }         `file` is relative to the project (taskPlace); `handoff` is
 *                                                                   the document as it was kept
 *   { state: 'rejected', task, gate, why, next, recorded }          nothing was delivered; `why` is on record
 *   { state: 'not-known', reason, say, next }                       no task is known, or the run is no id: nothing was written
 * An error of the disk is thrown, as by every other write of the kernel.
 */
export function writeHandoff(dir, handoff, { ordered = null, run = null, now = new Date() } = {}) {
  if (run !== null && (typeof run !== 'string' || run === '')) {
    return { state: 'not-known', reason: 'not-a-run', say: 'The run that was given with the order is not an id.', next: 'Start the work again from the app, which gives the order.' };
  }
  const found = located(dir, ordered);
  if (found.reason) {
    return { state: 'not-known', reason: found.reason, say: found.say, next: 'Work on the branch of the task, or have the order name it. Work that belongs to no task goes on with handoff.v2 and blackboard_write.' };
  }
  const { key, place } = found;
  const own = isObject(handoff) ? Object.fromEntries(Object.entries(handoff).filter(([k]) => k !== 'run' && k !== 'round')) : null;
  const doc = own ? { ...own, schema: WRITES, task: key, ...(run === null ? {} : { run }) } : handoff;
  const refusal = refusalOf(place.project, doc, handoff);
  if (refusal) return reject(found, doc, { ...refusal, now });
  try {
    const { file, round, note, handoff: kept } = keep(place, doc);
    recordMetric(place.project, { kind: 'blackboard_write', wave: doc.wave, agent: doc.producedBy, schema: WRITES, items: 1 });
    return { state: 'written', task: key, round, file, notes: [...typedNotes(handoff, key, run, round), ...(note ? [note] : [])], handoff: kept };
  } catch (err) {
    if (err.code !== REFUSED) throw err;
    return reject(found, doc, { gate: LINK_GATE, why: tidy([err.message]), next: 'Put a real folder in the place of the link, then hand the work over again.', now });
  }
}
