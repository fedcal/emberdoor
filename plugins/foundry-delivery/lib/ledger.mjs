/**
 * The files of the record as steps, and what is wrong with them. Pure functions of the files.
 *
 *   readLedger(files, { tenant, kernel }) -> { subjects: { task: Map, release: Map }, problems }
 *   fileOf(step) -> { path, bytes }
 *
 * Layout: tasks/<item>/<seq>.json and releases/<id>/<seq>.json, one step a file.
 *
 * What this proves is little, and `verify-ledger` says so: the steps are well formed, in order, and
 * chained. Whoever may write to the branch can add a step that passes every rule here. So a step is
 * never evidence by itself: `reconcile` derives the state again from the platforms before it goes on.
 */
import { allowed } from './states.mjs';
import { bytesOf, hashOf } from './advance.mjs';
import { counting, isReconciled, keptBy } from './history.mjs';
import { caseTwin, isItemKey } from './ids.mjs';
import { clean } from './text.mjs';

const FOLDERS = { tasks: 'task', releases: 'release' };
const FOLDER_OF = { task: 'tasks', release: 'releases' };
const MAX_BYTES = 256 * 1024;

export const fileOf = (step) => ({ path: `${FOLDER_OF[step.subject.kind]}/${step.subject.id}/${step.seq}.json`, bytes: Buffer.from(bytesOf(step), 'utf8') });

function placeOf(file) {
  const m = /^(tasks|releases)\/([^/]+)\/([1-9]\d{0,5})\.json$/.exec(file);
  return m && isItemKey(m[2]) ? { kind: FOLDERS[m[1]], id: m[2], seq: Number(m[3]) } : null;
}

/** One file as a step, or the reason why it is not one. */
function readStep(place, { mode, bytes }, { tenant, kernel, contract }) {
  if (mode !== '100644' || bytes.length > MAX_BYTES) return { problem: 'not an ordinary file of a normal size' };
  let step;
  try { step = JSON.parse(bytes.toString('utf8')); } catch { return { problem: 'not JSON' }; }
  const wrong = kernel.validate(contract.schema, step, { schemaDir: contract.dir });
  if (wrong.length) return { problem: `not a delivery-step.v1: ${clean(wrong[0], 200)}` };
  if (step.subject.kind !== place.kind || step.subject.id !== place.id || step.seq !== place.seq) return { problem: 'it says it is another step than its place' };
  if (step.tenant !== tenant) return { problem: 'it belongs to another tenant' };
  return { step };
}

/** The rules between a step and the one before it. */
function linkProblem(step, i, steps, hashes) {
  if (step.seq !== i + 1) return `step ${i + 1} is missing`;
  if (step.previous !== (i ? hashes[i - 1] : null)) return 'its hash of the step before does not match: one of the two was changed';
  if (step.from !== (steps[i - 1]?.to ?? null)) return 'it does not start from the state the step before reached';
  // The steps that a reconciled one left behind no longer count, so the rules look at the last that does.
  const counted = counting(steps.slice(0, i));
  if (isReconciled(step)) return counted.some((s) => s.seq === keptBy(step) && s.to === step.to && s.at <= step.at) ? null : 'it does not start again from an earlier step that counts';
  const last = counted.at(-1);
  if (!allowed(step.subject.kind, step.from, step.to, { before: last?.from ?? null })) return `the move from ${step.from} to ${step.to} is not in the table`;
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
  const { schema, dir } = kernel.loadSchema('delivery-step.v1');
  const problems = [];
  const found = { task: new Map(), release: new Map() };
  for (const [file, content] of files) {
    const place = placeOf(file);
    const read = place ? readStep(place, content, { tenant, kernel, contract: { schema, dir } }) : { problem: 'not a place of the record' };
    if (read.problem) { problems.push({ path: file, message: read.problem }); continue; }
    const of = found[place.kind];
    of.set(place.id, [...(of.get(place.id) ?? []), { step: read.step, bytes: content.bytes }]);
  }
  const subjects = { task: new Map(), release: new Map() };
  for (const kind of ['task', 'release']) {
    for (const [id, entries] of found[kind]) {
      const twin = caseTwin(id, [...found[kind].keys()]);
      if (twin) problems.push({ path: `${FOLDER_OF[kind]}/${id}`, message: `differs from ${twin} only by capital letters` });
      const c = chain(entries, `${FOLDER_OF[kind]}/${id}`);
      problems.push(...c.problems);
      subjects[kind].set(id, c.steps);
    }
  }
  return { subjects, problems: [...problems].sort((a, b) => (a.path < b.path ? -1 : 1)) };
}
