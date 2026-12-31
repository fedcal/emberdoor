/**
 * The files of the record as steps, and what is wrong with them. Pure functions of the files.
 *
 *   readLedger(files, { tenant, kernel }) -> { subjects, results, problems }
 *       subjects = { task: Map, release: Map } of steps, results = the same of entries (lib/results.mjs)
 *       and evidence = Map of a commit to its reduced receipt (lib/receipt-evidence.mjs)
 *       and newer = the number of a format that this version does not know, or null: then nothing else was read (lib/record-format.mjs)
 *       and formatWritten, size = whether the format of this version is in it, and how many files it has
 *       and runs = [{ environment, run }], copies of what happened to an environment, which open nothing
 *       and reads = [entry], when the tracker answered and when it did not (lib/tracker-reads.mjs)
 *   fileOf(step), resultFileOf(entry) -> { path, bytes }
 *
 * Layout: tasks/<item>/<seq>.json and releases/<id>/<seq>.json, one step a file. Beside them, in
 * results/<hash>.json, every result that was seen, one a file, named after what it says.
 *
 * What this proves is little, and `verify-ledger` says so: the steps are well formed, in order, and
 * chained. Whoever may write to the branch can add a step that passes every rule here. So a step is
 * never evidence by itself: `reconcile` derives the state again from the platforms before it goes on.
 */
import { BEFORE_MERGE, allowed } from './states.mjs';
import { bytesOf, hashOf } from './advance.mjs';
import { counting, isHeld, isReassigned, isReconciled, keptBy } from './history.mjs';
import { entryBytes, entryId, problemInEntry } from './results.mjs';
import { placeOfEvidence, problemInEvidence } from './receipt-evidence.mjs';
import { placeOfRun, problemInRunEntry } from './environment-runs.mjs';
import { isReadFile, problemInRead } from './tracker-reads.mjs';
import { formatIn, isFormatFile } from './record-format.mjs';
import { caseTwin, isItemKey } from './ids.mjs';
import { clean } from './text.mjs';

const FOLDERS = { tasks: 'task', releases: 'release' };
const FOLDER_OF = { task: 'tasks', release: 'releases' };
const MAX_BYTES = 256 * 1024;

export const fileOf = (step) => ({ path: `${FOLDER_OF[step.subject.kind]}/${step.subject.id}/${step.seq}.json`, bytes: Buffer.from(bytesOf(step), 'utf8') });

export const resultFileOf = (entry) => ({ path: `${FOLDER_OF[entry.subject.kind]}/${entry.subject.id}/results/${entryId(entry)}.json`, bytes: Buffer.from(entryBytes(entry), 'utf8') });

function placeOf(file) {
  const m = /^(tasks|releases)\/([^/]+)\/(?:([1-9]\d{0,5})|results\/([a-f0-9]{64}))\.json$/.exec(file);
  if (!m || !isItemKey(m[2])) return null;
  return { kind: FOLDERS[m[1]], id: m[2], ...(m[3] ? { seq: Number(m[3]) } : { result: m[4] }) };
}

/** One file as what it holds, or the reason why it is none. */
function readJson({ mode, bytes }) {
  if (mode !== '100644' || bytes.length > MAX_BYTES) return { problem: 'not an ordinary file of a normal size' };
  try { return { value: JSON.parse(bytes.toString('utf8')) }; } catch { return { problem: 'not JSON' }; }
}

/** One file as a result. Its name is the hash of its bytes, so nobody can write another one in its place. */
function readResult(place, content, { tenant }) {
  const { value: entry, problem } = readJson(content);
  if (problem) return { problem };
  const wrong = problemInEntry(entry);
  if (wrong) return { problem: `not a result: ${clean(wrong, 200)}` };
  if (entry.tenant !== tenant) return { problem: 'it belongs to another tenant' };
  if (entry.subject?.kind !== place.kind || entry.subject.id !== place.id) return { problem: 'it says it is about something else than its place' };
  const same = entryId(entry) === place.result && content.bytes.equals(Buffer.from(entryBytes(entry), 'utf8'));
  return same ? { entry } : { problem: 'its name is not the hash of what it says' };
}

/** One file as a reduced receipt. */
function readEvidence(place, content, about) {
  const { value: entry, problem } = readJson(content);
  if (problem) return { problem };
  const wrong = problemInEvidence(entry, place, about);
  return wrong ? { problem: `not a receipt: ${wrong}` } : { entry };
}

/** One file as a step, or the reason why it is not one. */
function readStep(place, content, { tenant, kernel, contract }) {
  const { value: step, problem } = readJson(content);
  if (problem) return { problem };
  const wrong = kernel.validate(contract.schema, step, { schemaDir: contract.dir });
  if (wrong.length) return { problem: `not a delivery-step.v1: ${clean(wrong[0], 200)}` };
  if (step.subject.kind !== place.kind || step.subject.id !== place.id || step.seq !== place.seq) return { problem: 'it says it is another step than its place' };
  if (step.tenant !== tenant) return { problem: 'it belongs to another tenant' };
  return { step };
}

const HOLDS = ['cut', 'in_acceptance', 'accepted', 'awaiting_approval', 'approval_expired', 'deploying', 'verifying'];
/** The old form of a hold, which nothing writes any more: a release stayed where it was because of a result. */
const isOldHold = (step) => isHeld(step) && step.subject.kind === 'release' && HOLDS.includes(step.from) && [step.cause, ...step.evidence].every((e) => e.kind === 'test');

/** The rules between a step and the one before it. */
function linkProblem(step, i, steps, hashes) {
  if (step.seq !== i + 1) return `step ${i + 1} is missing`;
  if (step.previous !== (i ? hashes[i - 1] : null)) return 'its hash of the step before does not match: one of the two was changed';
  if (step.from !== (steps[i - 1]?.to ?? null)) return 'it does not start from the state the step before reached';
  // The steps that a reconciled one left behind no longer count, so the rules look at the last that does.
  const counted = counting(steps.slice(0, i));
  if (isReconciled(step)) return counted.some((s) => s.seq === keptBy(step) && s.to === step.to && s.at <= step.at) ? null : 'it does not start again from an earlier step that counts';
  const last = counted.at(-1);
  const rightMove = isOldHold(step) || (isReassigned(step) && BEFORE_MERGE.includes(step.from));
  if (!rightMove && !allowed(step.subject.kind, step.from, step.to, { before: last?.from ?? null })) return `the move from ${step.from} to ${step.to} is not in the table`;
  return last && step.at < last.at ? 'it is earlier than the step before' : null;
}

function chain(entries, where) {
  const sorted = [...entries].sort((a, b) => a.step.seq - b.step.seq);
  const steps = sorted.map((e) => e.step);
  const hashes = sorted.map((e) => hashOf(e.bytes));
  const bad = steps.findIndex((s, i) => linkProblem(s, i, steps, hashes));
  return { steps, problems: bad < 0 ? [] : [{ path: `${where}/${steps[bad].seq}.json`, message: linkProblem(steps[bad], bad, steps, hashes) }] };
}

export function readLedger(files, { tenant, kernel }) {
  const format = formatIn(files);
  const about = { newer: format.newer, formatWritten: format.written, size: files.size };
  if (format.newer) return { ...about, subjects: { task: new Map(), release: new Map() }, results: { task: new Map(), release: new Map() }, evidence: new Map(), runs: [], reads: [], problems: [] };
  const { schema, dir } = kernel.loadSchema('delivery-step.v1');
  const problems = [...format.problems];
  const found = { task: new Map(), release: new Map() };
  const results = { task: new Map(), release: new Map() };
  const evidence = new Map();
  const runs = [];
  const reads = [];
  for (const [file, content] of files) {
    if (isFormatFile(file)) continue;
    const proof = placeOfEvidence(file);
    if (proof) {
      const { entry, problem } = readEvidence(proof, content, { tenant });
      if (problem) problems.push({ path: file, message: problem }); else evidence.set(proof.commit, entry);
      continue;
    }
    if (placeOfRun(file)) {
      const { value: entry, problem } = readJson(content);
      const wrong = problem ?? problemInRunEntry(entry, file, content.bytes, { tenant });
      if (wrong) problems.push({ path: file, message: wrong }); else runs.push({ path: file, ...entry });
      continue;
    }
    if (isReadFile(file)) {
      const { value: entry, problem } = readJson(content);
      const wrong = problem ?? problemInRead(entry, file, content.bytes, { tenant });
      if (wrong) problems.push({ path: file, message: wrong }); else reads.push(entry);
      continue;
    }
    const place = placeOf(file);
    const read = !place ? { problem: 'not a place of the record' }
      : place.result ? readResult(place, content, { tenant }) : readStep(place, content, { tenant, kernel, contract: { schema, dir } });
    if (read.problem) { problems.push({ path: file, message: read.problem }); continue; }
    const [of, item] = place.result ? [results[place.kind], read.entry] : [found[place.kind], { step: read.step, bytes: content.bytes }];
    of.set(place.id, [...(of.get(place.id) ?? []), item]);
  }
  const subjects = { task: new Map(), release: new Map() };
  for (const kind of ['task', 'release']) {
    const ids = [...new Set([...found[kind].keys(), ...results[kind].keys()])];
    for (const id of ids) {
      const twin = caseTwin(id, ids);
      if (twin) problems.push({ path: `${FOLDER_OF[kind]}/${id}`, message: `differs from ${twin} only by capital letters` });
    }
    for (const [id, entries] of found[kind]) {
      const c = chain(entries, `${FOLDER_OF[kind]}/${id}`);
      problems.push(...c.problems);
      subjects[kind].set(id, c.steps);
    }
  }
  return { ...about, subjects, results, evidence, runs, reads, problems: [...problems].sort((a, b) => (a.path < b.path ? -1 : 1)) };
}
