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
 * Exit: 0 written or nothing to write; 1 refused, or a release in production or on its way there has
 * tests that are red after a pass; 2 could not measure, also when the last result after a pass proves
 * nothing. A task whose facts could not be read adds nothing to the record. Exit 0 is never the
 * permission to go to production: it is also the answer for a release that is `rejected`.
 */
import { TENANT_FILE, parseTenant } from './tenant.mjs';
import { createGit } from './git.mjs';
import { RECORD_BRANCH, openRecord } from './record-git.mjs';
import { fileOf, readLedger } from './ledger.mjs';
import { openAdapter } from './adapters/index.mjs';
import { isFinal, waitsFor } from './states.mjs';
import { lastOf, problemIn } from './facts.mjs';
import { caseTwin, isItemKey } from './ids.mjs';
import { utcSeconds } from './text.mjs';
import { settle } from './settle.mjs';
import { cannotPromote, decisionsIn, weakestOf } from './decisions.mjs';
import { counting, entries } from './history.mjs';
import { pastFiles } from './past-files.mjs';
import { ON_ITS_WAY, problemsAfterPass } from './release-rules.mjs';

const PUSHES = 5;
const EXIT = { ok: 0, refused: 1, findings: 1, 'could-not-measure': 2, unsupported: 2 };
/** What is known to be wrong wins over what could not be measured, and both over ok. */
const worst = (outcomes) => ['refused', 'findings', 'could-not-measure', 'unsupported'].find((o) => outcomes.includes(o)) ?? 'ok';

/** What the problems of the releases mean for the run: a red test is known to be wrong, the others prove nothing. */
const problemOutcomes = (subjects) => subjects.flatMap((s) => s.problems).map((p) => (p.code === 'red-after-pass' ? 'findings' : 'could-not-measure'));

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

/** A key that is another one in other capitals: two folders on one system, one on another. */
function twinOf(ledger, kind, id) {
  const twin = caseTwin(id, [...ledger.subjects[kind].keys()]);
  return twin ? { outcome: 'refused', reason: `${id} differs from ${twin} only by capital letters` } : null;
}

/** Settle the releases first, then the tasks they carry. */
async function plan({ wanted, ledger, tenant, fileOf, readFacts, seams, actor }) {
  const judge = (kind, id, facts, steps, releases = []) => settle({ kind, id, tenant, fileOf, facts, steps, releases, seams, actor });
  const nothing = ({ outcome, reason }, steps) => ({ outcome, reason, added: [], steps, unconfirmed: [], canReconcile: null, facts: null });
  const releases = new Map();
  const release = async (id) => {
    if (!releases.has(id)) {
      const read = twinOf(ledger, 'release', id) ?? await readFacts('release', id);
      const steps = ledger.subjects.release.get(id) ?? [];
      const r = read.outcome === 'ok' ? { facts: read.facts, ...judge('release', id, read.facts, steps) } : nothing(read, steps);
      releases.set(id, { kind: 'release', id, ...r });
    }
    return releases.get(id);
  };
  const task = async (id) => {
    const steps = ledger.subjects.task.get(id) ?? [];
    const none = (r) => ({ kind: 'task', id, ...nothing(r, steps) });
    const read = twinOf(ledger, 'task', id) ?? await readFacts('task', id);
    if (read.outcome !== 'ok') return none(read);
    const carriers = [];
    for (const [rid, s] of ledger.subjects.release) if (carries(s, id)) carriers.push(await release(rid));
    for (const r of releases.values()) if (!carriers.includes(r) && carries(r.steps, id)) carriers.push(r);
    const doubtful = carriers.find((r) => r.outcome !== 'ok');
    if (doubtful) return none({ outcome: doubtful.outcome, reason: `release ${doubtful.id}: ${doubtful.reason}` });
    return { kind: 'task', id, facts: read.facts, ...judge('task', id, read.facts, steps, carriers.map((r) => ({ id: r.id, steps: r.steps }))) };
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
  const open = (kind) => [...ledger.subjects[kind]].filter(([, s]) => !isFinal(kind, s.at(-1)?.to)).map(([id]) => id);
  const live = liveNow(ledger.subjects.release);
  return { task: open('task'), release: [...open('release'), ...(live ? [live.id] : [])] };
}

const PUSH_REASON = {
  denied: 'the remote refused the push: a rule covers the branch of the record, or this credential may not write to the repository',
  unknown: 'the remote did not say whether the push arrived',
  moved: `another run kept moving ${RECORD_BRANCH}`,
};

/** Compute and push; when another run was faster, read again and compute again. Never merge. */
async function writeRecord({ record, tenant, fileOf: tenantAt, kernel, options, readFacts, seams, actor, now }, firstTip) {
  let tip = firstTip;
  let pushes = 0;
  for (;;) {
    const ledger = readLedger(record.files(tip), { tenant: tenant.tenant, kernel });
    if (ledger.problems.length) return { outcome: 'refused', reason: 'the record has problems: run foundry delivery verify-ledger', problems: ledger.problems, results: [], tip, pushes };
    const results = await plan({ wanted: chosen(options, ledger), ledger, tenant, fileOf: tenantAt, readFacts, seams, actor });
    const files = results.flatMap((r) => r.added).map(fileOf);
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

/** What the check on the last commit of a task says: its state, and what it waits for. */
export function checkFor(steps) {
  const { to, cause } = counting(steps).at(-1);
  const failed = to === 'in_development' && ['test', 'deployment', 'release'].includes(cause.kind);
  const passed = ['mergeable', 'merged', 'in_release', 'delivered'].includes(to);
  const conclusion = failed ? 'failure' : passed ? 'success' : 'pending';
  const waits = waitsFor('task', to);
  return { conclusion, summary: waits ? `${to}: waits for ${waits.needs}` : to };
}

/** Set the check on the last commit of a task, only when it does not say so already. */
async function writeCheck(adapter, r) {
  const change = r.facts && r.outcome === 'ok' && r.steps.length ? lastOf(r.facts.changes) : null;
  const head = change && lastOf(change.heads);
  if (!head) return { status: 'none' };
  const wanted = checkFor(r.steps);
  const present = await adapter.readCheck(head.commit);
  if (present.status !== 'ok') return { status: 'could-not-measure', reason: present.reason ?? 'the check on the commit was not found' };
  if (present.check?.conclusion === wanted.conclusion && present.check?.summary === wanted.summary) return { status: 'unchanged' };
  const written = await adapter.writeCheck(head.commit, wanted);
  return written.status === 'ok' ? { status: 'written' } : { status: 'could-not-measure', reason: written.reason ?? 'the check could not be written' };
}

/** What a person has to know of a release that is on its way to production, or runs there. */
function problemsOf(r, tenant) {
  const counted = counting(r.steps);
  if (r.kind !== 'release' || !r.facts || !(counted.at(-1)?.to === 'live' || ON_ITS_WAY.includes(counted.at(-1)?.to))) return [];
  return problemsAfterPass(r.facts, tenant, entries(counted).findLast((s) => s.to === 'cut')?.at ?? '');
}

function shown(r, check, tenant) {
  const last = r.steps.at(-1) ?? null;
  const outcome = r.outcome === 'ok' && check.status === 'could-not-measure' ? 'could-not-measure' : r.outcome;
  const decisions = decisionsIn(counting(r.steps), tenant);
  return {
    kind: r.kind, id: r.id, outcome, reason: r.reason ?? check.reason ?? null, state: last?.to ?? null, cause: last?.cause ?? null,
    ...(r.kind === 'release' ? { enforcement: weakestOf(decisions), cannotPromote: cannotPromote(last?.to, decisions) } : {}),
    added: r.added.map(({ seq, from, to, at, cause }) => ({ seq, from, to, at, cause })),
    unconfirmed: r.unconfirmed, canReconcile: r.canReconcile, problems: problemsOf(r, tenant), waitsFor: last ? waitsFor(r.kind, last.to) : null, check: check.status,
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
  const first = record.refresh(now);
  if (first.status !== 'ok') return end('could-not-measure', first.reason, { tenant: tenant.tenant });
  if (first.rewritten) return end('refused', REWRITTEN, { tenant: tenant.tenant });

  const run = opened.adapter.runRef?.(ctx.env) ?? null;
  const actor = { kind: 'engine', ...(run ? { run } : {}), tenantFileCommit: from.commit };
  const tenantAt = pastFiles({ record, head: from.commit, kernel: ctx.kernel });
  const w = await writeRecord({ record, tenant, fileOf: tenantAt, kernel: ctx.kernel, options, readFacts: factReader(opened.adapter, tenant), seams: ctx.seams, actor, now }, first.tip);
  const subjects = [];
  for (const r of w.results) {
    // Without the record, no check: the check never says more than the record does.
    const check = w.outcome === 'ok' && r.kind === 'task' ? await writeCheck(opened.adapter, r) : { status: 'none' };
    subjects.push(shown(w.outcome === 'ok' ? r : { ...r, added: [] }, check, tenant));
  }
  const push = w.pushes ? [{ operation: 'record.push', host: null, method: 'git push', path: `refs/heads/${RECORD_BRANCH}`, attempts: w.pushes, outcome: w.outcome }] : [];
  return end(worst([w.outcome, ...subjects.map((s) => s.outcome), ...problemOutcomes(subjects)]), w.reason, {
    tenant: tenant.tenant, record: { branch: RECORD_BRANCH, tip: w.tip }, problems: w.problems, subjects, calls: [...opened.client.log(), ...push],
  });
}
