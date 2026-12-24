/**
 * `foundry delivery reconcile [--task <key>] [--release <id>]` (REQ-DELIV-007, -012, -013, -017 to -020).
 *
 * Reads the platforms, computes the steps, adds them to the record and sets the check on the commit.
 * It starts nothing, moves no task and sends no message. It does not know how it reached the place
 * where it runs: a pipeline's job, a schedule and a person start the same command.
 *
 * It may be started twice, late, out of order, or be killed: it always reads the present facts, and
 * its two writes (the record, then the check) are made only when they are not there yet.
 *
 * Every result it reads is recorded, also when the steps are refused (lib/results.mjs). When the record
 * cannot be written, no check gets better, and one that said `success` and is not proven now loses it.
 *
 * Exit: 0 written or nothing to write; 1 refused, or a test is red (the command itself worked, and one
 * open task with a red test is enough when it looks at everything); 2 could not measure, also when a
 * result proves nothing, or was recorded and is not there any more. A subject whose facts could not be
 * read adds nothing to the record. Exit 0 is never the permission to go to production: it is also the
 * answer for a release that is `rejected`.
 */
import { TENANT_FILE, parseTenant } from './tenant.mjs';
import { createGit } from './git.mjs';
import { RECORD_BRANCH, openRecord } from './record-git.mjs';
import { fileOf, readLedger, resultFileOf } from './ledger.mjs';
import { openAdapter } from './adapters/index.mjs';
import { isFinal, waitsFor } from './states.mjs';
import { lastOf, problemIn } from './facts.mjs';
import { caseTwin, isItemKey } from './ids.mjs';
import { utcSeconds } from './text.mjs';
import { settle } from './settle.mjs';
import { cannotPromote, decisionsIn, weakestOf } from './decisions.mjs';
import { counting } from './history.mjs';
import { pastFiles } from './past-files.mjs';
import { isSuccess, standing } from './results.mjs';

const PUSHES = 5;
const EXIT = { ok: 0, refused: 1, findings: 1, 'could-not-measure': 2, unsupported: 2 };
/** What is known to be wrong wins over what could not be measured, and both over ok. */
const worst = (outcomes) => ['refused', 'findings', 'could-not-measure', 'unsupported'].find((o) => outcomes.includes(o)) ?? 'ok';

/** What the problems mean for the run: a red test is known to be wrong, the others prove nothing. */
const problemOutcomes = (subjects) => subjects.flatMap((s) => s.problems).map((p) => (p.code === 'failed' ? 'findings' : 'could-not-measure'));

/** The tenant file of the default branch on the remote: a change under review does not judge itself. */
function tenantOfRemote(record, kernel) {
  const head = record.fetchHead();
  if (head.status !== 'ok') return { outcome: 'could-not-measure', reason: head.reason };
  const bytes = record.fileAt(head.commit, TENANT_FILE);
  if (!bytes) return { outcome: 'could-not-measure', reason: `${TENANT_FILE} is not on the default branch of the remote` };
  const { tenant, problems } = parseTenant(bytes.toString('utf8'), kernel);
  return tenant ? { outcome: 'ok', tenant, commit: head.commit } : { outcome: 'refused', reason: `${TENANT_FILE} on the default branch has ${problems.length} problem(s): run foundry delivery check` };
}

/** The facts of one subject, read once in a run, and refused unless they have the agreed shape. */
function factReader(adapter, tenant) {
  const kept = new Map();
  const read = async (kind, id) => {
    const answer = await (kind === 'task' ? adapter.readTask(id) : adapter.readRelease(id));
    if (answer.status === 'not-found') return { outcome: 'refused', reason: `the platform has no ${kind} ${id}, or this credential may not see it` };
    if (answer.status !== 'ok') return { outcome: 'could-not-measure', reason: answer.reason };
    const bad = problemIn(kind, answer.facts);
    if (bad) return { outcome: 'could-not-measure', reason: `the answer of the platform has not the expected shape at ${bad}` };
    if (answer.facts.id !== id) return { outcome: 'could-not-measure', reason: `the platform answered about another ${kind}` };
    if (kind === 'task' && answer.facts.project !== (tenant.tracker?.project ?? null)) {
      return { outcome: 'refused', reason: `${id} belongs to another project than the one of this tenant` };
    }
    return { outcome: 'ok', facts: answer.facts };
  };
  return async (kind, id) => {
    const key = `${kind}/${id}`;
    if (!kept.has(key)) kept.set(key, await read(kind, id));
    return kept.get(key);
  };
}

const carries = (steps, id) => steps[0]?.evidence.some((e) => e.kind === 'item' && e.ref === `item/${id}`);

/** Everything the record holds something about: a result can be there before the first step. */
const recordedIds = (ledger, kind) => [...new Set([...ledger.subjects[kind].keys(), ...ledger.results[kind].keys()])];

/** A key that is another one in other capitals: two folders on one system, one on another. */
function twinOf(ledger, kind, id) {
  const twin = caseTwin(id, recordedIds(ledger, kind));
  return twin ? { outcome: 'refused', reason: `${id} differs from ${twin} only by capital letters` } : null;
}

/** Settle the releases first, then the tasks they carry. */
async function plan({ wanted, ledger, tenant, fileOf, readFacts, seams, actor }) {
  const stopped = ({ outcome, reason }, steps) => ({ outcome, reason, added: [], steps, unconfirmed: [], canReconcile: null });
  const nothing = (r, steps) => ({ ...stopped(r, steps), results: [], problems: [], facts: null, trusted: false });
  /**
   * Facts that were read always go through `standing`, whatever the steps are worth: it records the results.
   * `trusted` says that the steps are what the platforms give, also when a result stands against the end.
   */
  const judge = (kind, id, facts, steps, { releases = [], doubt = null } = {}) => {
    const settled = doubt ? stopped(doubt, steps) : settle({ kind, id, tenant, fileOf, facts, steps, releases, seams, actor });
    return { facts, trusted: settled.outcome === 'ok', ...standing({ kind, id, tenant, facts, kept: ledger.results[kind].get(id) ?? [], steps, releases }, settled) };
  };
  const releases = new Map();
  const release = async (id) => {
    if (!releases.has(id)) {
      const read = twinOf(ledger, 'release', id) ?? await readFacts('release', id);
      const steps = ledger.subjects.release.get(id) ?? [];
      const r = read.outcome === 'ok' ? judge('release', id, read.facts, steps) : nothing(read, steps);
      releases.set(id, { kind: 'release', id, ...r });
    }
    return releases.get(id);
  };
  const task = async (id) => {
    const steps = ledger.subjects.task.get(id) ?? [];
    const read = twinOf(ledger, 'task', id) ?? await readFacts('task', id);
    if (read.outcome !== 'ok') return { kind: 'task', id, ...nothing(read, steps) };
    const carriers = [];
    for (const [rid, s] of ledger.subjects.release) if (carries(s, id)) carriers.push(await release(rid));
    for (const r of releases.values()) if (!carriers.includes(r) && carries(r.steps, id)) carriers.push(r);
    // Without its steps nobody knows where the task is. What its results say is for the one rule.
    const doubtful = carriers.find((r) => !r.trusted);
    const doubt = doubtful ? { outcome: doubtful.outcome, reason: `release ${doubtful.id}: ${doubtful.reason}` } : null;
    return { kind: 'task', id, ...judge('task', id, read.facts, steps, { doubt, releases: carriers.map((r) => ({ id: r.id, steps: r.steps, problems: r.problems })) }) };
  };
  for (const id of wanted.release) await release(id);
  const tasks = [];
  for (const id of wanted.task) tasks.push(await task(id));
  return [...releases.values(), ...tasks];
}

/** What runs in production as far as the record says: the release that went live last. */
function liveNow(releases) {
  const live = [...releases].filter(([, s]) => s.at(-1)?.to === 'live').map(([id, s]) => ({ id, at: counting(s).at(-1).at }));
  return live.reduce((last, r) => (!last || r.at >= last.at ? r : last), null);
}

/** Everything that was asked, or every subject of the record that has not ended, and the release in production. */
function chosen({ task, release }, ledger) {
  if (task || release) return { task: task ? [task] : [], release: release ? [release] : [] };
  const open = (kind) => recordedIds(ledger, kind).filter((id) => !isFinal(kind, ledger.subjects[kind].get(id)?.at(-1)?.to));
  const live = liveNow(ledger.subjects.release);
  return { task: open('task'), release: [...open('release'), ...(live ? [live.id] : [])] };
}

const PUSH_REASON = {
  denied: 'the remote refused the push: a rule covers the branch of the record, or this credential may not write to the repository',
  unknown: 'the remote did not say whether the push arrived',
  moved: `another run kept moving ${RECORD_BRANCH}`,
};

/** The record as it is at one tip, and why nothing may be added to it. A file that was taken out shows only in the history. */
function readRecord(record, tip, tenant, kernel) {
  const ledger = readLedger(record.files(tip), { tenant: tenant.tenant, kernel });
  const history = tip ? record.history(tip) : { complete: true, problems: [] };
  const problems = [...ledger.problems, ...history.problems];
  if (problems.length) return { ledger, stop: { outcome: 'refused', reason: 'the record has problems: run foundry delivery verify-ledger', problems } };
  if (!history.complete) return { ledger, stop: { outcome: 'could-not-measure', reason: 'this clone holds only a part of the history of the record: fetch the branch in full', problems } };
  return { ledger, stop: null };
}

/** Compute and push; when another run was faster, read again and compute again. Never merge. */
async function writeRecord({ record, tenant, fileOf: tenantAt, kernel, options, readFacts, seams, actor, now }, firstTip) {
  let tip = firstTip;
  let pushes = 0;
  for (;;) {
    const { ledger, stop } = readRecord(record, tip, tenant, kernel);
    if (stop) return { ...stop, results: [], tip, pushes, unusable: ledger };
    const results = await plan({ wanted: chosen(options, ledger), ledger, tenant, fileOf: tenantAt, readFacts, seams, actor });
    const files = results.flatMap((r) => [...r.added.map(fileOf), ...r.results.map(resultFileOf)]);
    const done = (outcome, reason, at = tip) => ({ outcome, reason, problems: [], results, tip: at, pushes });
    if (!files.length) return done('ok', null);
    const commit = record.commit(tip, files);
    pushes += 1;
    const pushed = record.push(commit);
    if (pushed === 'denied' || (pushed !== 'pushed' && pushes >= PUSHES)) return done('could-not-measure', PUSH_REASON[pushed]);
    const after = record.refresh(now);
    if (pushed === 'pushed') return done('ok', null, commit);
    if (after.status !== 'ok') return done('could-not-measure', PUSH_REASON.unknown);
    if (after.rewritten) return done('refused', REWRITTEN);
    tip = after.tip;
  }
}
const REWRITTEN = 'the branch of the record was rewritten or removed since this clone last read it: run foundry delivery verify-ledger';

const EMPTY = { subjects: { task: new Map(), release: new Map() }, results: { task: new Map(), release: new Map() } };
/** The record could not be fetched, or is not the one this clone knew: what `writeRecord` gives when it stops. Null when all is well. */
function unusableTip({ status, reason, tip = null, rewritten }, read) {
  if (status === 'ok' && !rewritten) return null;
  const stop = status === 'ok' ? { outcome: 'refused', reason: REWRITTEN } : { outcome: 'could-not-measure', reason };
  return { ...stop, problems: [], results: [], tip: null, pushes: 0, unusable: tip ? read(tip) : EMPTY };
}

/**
 * What the check on the last commit of a task says: its state, and what it waits for. It is never
 * `success` when this run could not say so again: another run may have written that before.
 */
export function checkFor({ steps, outcome = 'ok', problems = [] }) {
  const { to, cause } = counting(steps).at(-1);
  if (isSuccess('task', to) && (outcome !== 'ok' || problems.length)) {
    const red = problems.some((p) => p.code === 'failed');
    return { conclusion: red ? 'failure' : 'pending', summary: `${to} in the record, and not proven now${problems.length ? `: see ${problems[0].ref}` : ''}` };
  }
  const failed = to === 'in_development' && ['test', 'deployment', 'release'].includes(cause.kind);
  const conclusion = failed ? 'failure' : isSuccess('task', to) ? 'success' : 'pending';
  const waits = waitsFor('task', to);
  return { conclusion, summary: waits ? `${to}: waits for ${waits.needs}` : to };
}

/** Make the check on one commit say `wanted`. With `onlyLower` it does nothing but take a `success` away. */
async function setCheck(adapter, commit, wanted, onlyLower) {
  const present = await adapter.readCheck(commit);
  if (present.status !== 'ok') return { status: 'could-not-measure', reason: present.reason ?? 'the check on the commit was not found' };
  if (onlyLower && (present.check?.conclusion !== 'success' || wanted.conclusion === 'success')) return { status: 'none' };
  if (present.check?.conclusion === wanted.conclusion && present.check?.summary === wanted.summary) return { status: 'unchanged' };
  const written = await adapter.writeCheck(commit, wanted);
  return written.status === 'ok' ? { status: 'written' } : { status: 'could-not-measure', reason: written.reason ?? 'the check could not be written' };
}

const NOT_RECORDED = 'not proven now: the last run could not write the record';

/**
 * The checks on the commits of a task. The one on its last commit says what the record says, so it is
 * written only when the record is. A `success` is taken away also without the record, and from the last
 * commit of the other changes of the task too: each of them can be merged on its own.
 */
async function writeChecks(adapter, r, recorded) {
  if (!r.facts || (recorded && !r.steps.length)) return { status: 'none' };
  const last = lastOf(r.facts.changes);
  const wanted = r.steps.length ? checkFor(r) : { conclusion: 'pending', summary: NOT_RECORDED };
  const said = recorded ? wanted : { ...wanted, summary: NOT_RECORDED };
  const good = r.outcome === 'ok' && !r.problems.length;
  const head = last && lastOf(last.heads);
  const others = good ? [] : r.facts.changes.filter((c) => c !== last).map((c) => lastOf(c.heads)).filter((h) => h && h.commit !== head?.commit);
  const done = head ? [await setCheck(adapter, head.commit, said, !recorded)] : [];
  for (const commit of new Set(others.map((h) => h.commit))) done.push(await setCheck(adapter, commit, said, true));
  return ['could-not-measure', 'written', 'unchanged'].map((s) => done.find((d) => d.status === s)).find(Boolean) ?? { status: 'none' };
}

/** A record that nothing may be added to proves nothing either: no task that can still be merged keeps its `success`. */
async function withoutRecord(adapter, readFacts, { outcome, reason }, ids) {
  const found = [];
  for (const id of ids) {
    const { facts = null } = await readFacts('task', id);
    const r = { kind: 'task', id, outcome, reason, facts, steps: [], added: [], results: [], problems: [], unconfirmed: [], canReconcile: null };
    const check = await writeChecks(adapter, r, false);
    if (check.status !== 'none') found.push([r, check]);
  }
  return found;
}

function shown(r, check, tenant) {
  const last = r.steps.at(-1) ?? null;
  const outcome = r.outcome === 'ok' && check.status === 'could-not-measure' ? 'could-not-measure' : r.outcome;
  const decisions = decisionsIn(counting(r.steps), tenant);
  return {
    kind: r.kind, id: r.id, outcome, reason: r.reason ?? check.reason ?? null, state: last?.to ?? null, cause: last?.cause ?? null,
    ...(r.kind === 'release' ? { enforcement: weakestOf(decisions), cannotPromote: cannotPromote(last?.to, decisions) } : {}),
    added: r.added.map(({ seq, from, to, at, cause }) => ({ seq, from, to, at, cause })),
    newResults: r.results.length, unconfirmed: r.unconfirmed, canReconcile: r.canReconcile, problems: r.problems, waitsFor: last ? waitsFor(r.kind, last.to) : null, check: check.status,
  };
}

export async function reconcile(ctx, options = {}) {
  const base = { command: 'reconcile', format: 1, tenant: null, record: { branch: RECORD_BRANCH, tip: null }, problems: [], subjects: [], calls: [] };
  const end = (outcome, reason, more = {}) => ({ ...base, ...more, verdict: outcome, exitCode: EXIT[outcome], reason });
  for (const key of ['task', 'release']) if (options[key] && !isItemKey(options[key])) return end('refused', `that is not a key a ${key} can have`);

  const now = utcSeconds(ctx.now?.());
  const record = openRecord({ git: createGit({ root: ctx.root, env: ctx.env, spawn: ctx.spawn }), remote: options.remote });
  const from = tenantOfRemote(record, ctx.kernel);
  if (from.outcome !== 'ok') return end(from.outcome, from.reason);
  const { tenant } = from;
  const opened = openAdapter('facts', tenant, ctx);
  if (!opened.adapter) return end(opened.status, opened.reason, { tenant: tenant.tenant });
  const readFacts = factReader(opened.adapter, tenant);
  const first = record.refresh(now);
  const run = opened.adapter.runRef?.(ctx.env) ?? null;
  const actor = { kind: 'engine', ...(run ? { run } : {}), tenantFileCommit: from.commit };
  const tenantAt = pastFiles({ record, head: from.commit, kernel: ctx.kernel });
  const w = unusableTip(first, (tip) => readRecord(record, tip, tenant, ctx.kernel).ledger)
    ?? await writeRecord({ record, tenant, fileOf: tenantAt, kernel: ctx.kernel, options, readFacts, seams: ctx.seams, actor, now }, first.tip);
  const recorded = w.outcome === 'ok';
  const subjects = [];
  for (const r of w.results) {
    const check = r.kind === 'task' ? await writeChecks(opened.adapter, r, recorded) : { status: 'none' };
    // What was not written is not shown as the state of the record.
    subjects.push(shown(recorded ? r : { ...r, steps: r.steps.slice(0, r.steps.length - r.added.length), added: [], results: [] }, check, tenant));
  }
  if (w.unusable) for (const [r, check] of await withoutRecord(opened.adapter, readFacts, w, chosen(options, w.unusable).task)) subjects.push(shown(r, check, tenant));
  const push = w.pushes ? [{ operation: 'record.push', host: null, method: 'git push', path: `refs/heads/${RECORD_BRANCH}`, attempts: w.pushes, outcome: w.outcome }] : [];
  return end(worst([w.outcome, ...subjects.map((s) => s.outcome), ...problemOutcomes(subjects)]), w.reason, {
    tenant: tenant.tenant, record: { branch: RECORD_BRANCH, tip: w.tip }, problems: w.problems, subjects, calls: [...opened.client.log(), ...push],
  });
}
