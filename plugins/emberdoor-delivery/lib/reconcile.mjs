/**
 * `emberdoor delivery reconcile [--task <key>] [--release <id>]` (REQ-DELIV-007, -012, -013, -017 to -020).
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
import { TENANT_FILE, forgeHere, readTenant } from './tenant.mjs';
import { mapIn, tenantIn } from './tenant-in-git.mjs';
import { TRACKER_NAME } from './group-files.mjs';
import { countsFor, saysWhere } from './order.mjs';
import { loadPlatforms } from './data.mjs';
import { repositoryOf } from './repository.mjs';
import { createGit } from './git.mjs';
import { RECORD_BRANCH, openRecord } from './record-git.mjs';
import { fileOf, readLedger, resultFileOf } from './ledger.mjs';
import { openAdapter } from './adapters/index.mjs';
import { isFinal, waitsFor } from './states.mjs';
import { lastOf, problemIn } from './facts.mjs';
import { isItemKey } from './ids.mjs';
import { utcSeconds } from './text.mjs';
import { askedOfNobody, cannotPromote, decisionsIn, weakestOf } from './decisions.mjs';
import { counting } from './history.mjs';
import { pastFiles } from './past-files.mjs';
import { createLook } from './contains.mjs';
import { createTouched } from './touched.mjs';
import { recordedIn, stateWords } from './confirmations.mjs';
import { REVIEW_SAYS, createReview } from './review.mjs';
import { plan, recordedIds } from './plan.mjs';
import { deliveredBy } from './production.mjs';
import { releaseRef } from './late.mjs';
import { isSuccess } from './results.mjs';
import { sentenceOf } from './messages.mjs';

const PUSHES = 5;
const EXIT = { ok: 0, refused: 1, findings: 1, 'could-not-measure': 2, unsupported: 2 };
/** What is known to be wrong wins over what could not be measured, and both over ok. */
const worst = (outcomes) => ['refused', 'findings', 'could-not-measure', 'unsupported'].find((o) => outcomes.includes(o)) ?? 'ok';

/** What the problems mean for the run: a red test is known to be wrong, the others prove nothing. */
const problemOutcomes = (subjects) => subjects.flatMap((s) => s.problems).map((p) => (p.code === 'failed' ? 'findings' : 'could-not-measure'));

/**
 * The tenant file of the default branch on the remote: a change under review does not judge itself. `here` is the
 * repository that the file of this clone names, and the remote is that one (lib/record-git.mjs). The file that is
 * read there has to name it too, or two repositories would each be called the one of this project.
 */
function tenantOfRemote(record, here, kernel) {
  const head = record.fetchHead();
  if (head.status !== 'ok') return { outcome: 'could-not-measure', reason: head.reason };
  const { tenant, why, files, file, at, count } = tenantIn(record, head.commit, kernel);
  if (tenant && repositoryOf(tenant.forge, loadPlatforms())?.key !== here.key) return { outcome: 'could-not-measure', reason: `${file} on the default branch names another repository than ${here.name}, so nobody can say which one holds the record` };
  if (tenant) {
    const joined = mapIn(record, head.commit, tenant);
    if (joined.unreadable) return { outcome: 'could-not-measure', reason: `${TRACKER_NAME} on the default branch cannot be read, so nobody can say which step each state of the tracker is` };
    if (joined.differ) return { outcome: 'refused', reason: `${TRACKER_NAME} and ${file} on the default branch say different things of ${joined.differ.length} state(s) of the tracker: run emberdoor delivery check` };
    return { outcome: 'ok', tenant: joined.tenant, commit: head.commit, file };
  }
  if (why === 'missing') return { outcome: 'could-not-measure', reason: `${TENANT_FILE} is not on the default branch of the remote` };
  if (why === 'unreadable') return { outcome: 'could-not-measure', reason: `git could not read ${file} on the default branch, or a folder that it is in` };
  if (why === 'two') return { outcome: 'could-not-measure', reason: `the default branch has ${files.join(' and ')}, and they differ: keep one` };
  if (why === 'approvers') return { outcome: 'could-not-measure', reason: `${at} in ${file} on the default branch cannot be read, so nobody may approve or confirm: run emberdoor delivery check` };
  return { outcome: 'refused', reason: `${file} on the default branch has ${count} problem(s): run emberdoor delivery check` };
}

const WITHOUT_WORK = ['planned', 'in_analysis', 'analysis_ready', 'assigned'];
/** Why nobody may approve the analysis of a task that has not begun; null when somebody may, or the project asks for none. */
function nobodyForAnalysis(state, { taskRules: rules }) {
  if (!rules || !WITHOUT_WORK.includes(state)) return null;
  if (rules.state !== 'read') return 'tasks.json on the default branch cannot be read, so nobody may approve an analysis';
  return state === 'analysis_ready' && !rules.approvers.length ? 'tasks.json lists nobody under approvers.analysis, so nobody may approve an analysis' : null;
}

/**
 * Why nobody may say the yes that a subject waits for, or that somebody already said; null when somebody may.
 * What was recorded stays: a deployment by hand happened, and it is still no approval.
 */
function nobodyMay(r, decisions, tenant) {
  if (r.kind === 'task') {
    const code = r.unproven?.lapsed?.code;
    return code === 'nobody' ? 'the delivery file lists nobody under approvers of production, so nobody may confirm' : REVIEW_SAYS[code] ?? nobodyForAnalysis(r.steps.at(-1)?.to, tenant);
  }
  const ids = askedOfNobody(r.steps.at(-1)?.to, decisions, tenant);
  return ids.length ? `the delivery file lists nobody under approvers of ${ids.join(' and ')}, so nobody may approve there` : null;
}

/**
 * A task that a release delivered rests on the yes of that release. Where nobody may give it, the recorded step
 * stays and is not proven: the task says so itself, also when it is the only one asked for.
 */
function carriedByNobody(r, results, tenant) {
  if (r.kind !== 'task' || r.outcome !== 'ok') return r;
  const refs = deliveredBy(counting(r.steps));
  const reason = results.filter((x) => x.kind === 'release' && refs.has(releaseRef(x.id)))
    .map((x) => nobodyMay(x, decisionsIn(counting(x.steps), tenant), tenant)).find(Boolean);
  return reason ? { ...r, outcome: 'could-not-measure', reason: `its release was not approved: ${reason}` } : r;
}

/** The facts of one subject, read once in a run, and refused unless they have the agreed shape. */
function factReader(adapter, tenant) {
  const kept = new Map();
  const read = async (kind, id) => {
    const answer = await (kind === 'task' ? adapter.readTask(id) : adapter.readRelease(id));
    if (answer.status === 'not-found') return { outcome: 'refused', reason: `the platform has no ${kind} ${id}, or this credential may not see it` };
    if (answer.status !== 'ok') return { outcome: 'could-not-measure', reason: sentenceOf(answer.reason) };
    const bad = problemIn(kind, answer.facts);
    if (bad) return { outcome: 'could-not-measure', reason: `the answer of the platform has not the expected shape at ${bad}` };
    if (answer.facts.id !== id) return { outcome: 'could-not-measure', reason: `the platform answered about another ${kind}` };
    if (kind === 'task' && answer.facts.project !== (tenant.tracker?.project ?? null)) {
      return { outcome: 'refused', reason: `${id} belongs to another project than the one of this tenant` };
    }
    if (kind === 'task' && tenant.taskRules && ['analyses', 'texts', 'approvals'].some((list) => !answer.facts[list])) {
      return { outcome: 'could-not-measure', reason: 'the project has tasks.json, and nobody read the analysis of the task, its text and the answers to it' };
    }
    const lost = kind === 'task' ? answer.facts.changes.find((c) => !saysWhere(tenant, c)) : null;
    if (lost) return { outcome: 'could-not-measure', reason: `the platform does not say which branch ${lost.ref} goes into, and the delivery file names a development branch` };
    return { outcome: 'ok', facts: answer.facts };
  };
  return async (kind, id) => {
    const key = `${kind}/${id}`;
    if (!kept.has(key)) kept.set(key, await read(kind, id));
    return kept.get(key);
  };
}

/** What runs in production as far as the record says: the release that went live last. */
function liveNow(releases) {
  const live = [...releases].filter(([, s]) => s.at(-1)?.to === 'live').map(([id, s]) => ({ id, at: counting(s).at(-1).at }));
  return live.reduce((last, r) => (!last || r.at >= last.at ? r : last), null);
}

/** Everything that was asked, or every subject of the record that has not ended, and the release in production. What else is looked at: `onlyOnWords`. */
function chosen({ task, release }, ledger) {
  if (task || release) return { task: task ? [task] : [], release: release ? [release] : [] };
  const open = (kind) => recordedIds(ledger, kind).filter((id) => !isFinal(kind, ledger.subjects[kind].get(id)?.at(-1)?.to));
  const live = liveNow(ledger.subjects.release);
  return { task: open('task'), release: [...open('release'), ...(live ? [live.id] : [])] };
}

/**
 * The finished tasks that rest on what a person said, while the platform is not seen to ask for a review of those words.
 * Nobody has to name them: their `success` is not proven any more. The words are in a step, or only in the delivery file
 * when an earlier release had delivered the task. The rule is asked for only when there is such a task.
 */
async function onlyOnWords(ledger, tenant, review) {
  const inFile = new Set((tenant.confirmations ?? []).map((c) => c.task));
  const said = [...ledger.subjects.task].map(([id, steps]) => [id, counting(steps)])
    .filter(([id, steps]) => isFinal('task', steps.at(-1)?.to) && isSuccess('task', steps.at(-1).to) && (inFile.has(id) || steps.some(recordedIn))).map(([id]) => id);
  return said.length && await review() ? said : [];
}

/** What one run looks at. */
async function wantedIn(options, ledger, tenant, review) {
  const wanted = chosen(options, ledger);
  return options.task || options.release ? wanted : { ...wanted, task: [...wanted.task, ...await onlyOnWords(ledger, tenant, review)] };
}

const PUSH_REASON = {
  denied: 'the remote refused the push: a rule covers the branch of the record, or this credential may not write to the repository',
  'not-sent': 'the git settings or the address of the remote changed while this ran, so nothing was sent',
  unknown: 'the remote did not say whether the push arrived',
  moved: `another run kept moving ${RECORD_BRANCH}`,
};

/** The record as it is at one tip, and why nothing may be added to it. A file that was taken out shows only in the history. */
function readRecord(record, tip, tenant, kernel) {
  const { files, history } = record.whole(tip);
  const ledger = readLedger(files, { tenant: tenant.tenant, kernel });
  const problems = [...ledger.problems, ...history.problems];
  if (problems.length) return { ledger, stop: { outcome: 'refused', reason: 'the record has problems: run emberdoor delivery verify-ledger', problems } };
  if (!history.complete) return { ledger, stop: { outcome: 'could-not-measure', reason: 'this clone holds only a part of the history of the record: fetch the branch in full', problems } };
  return { ledger, stop: null };
}

/** The commits whose delivery file a recorded step was written with (lib/past-files.mjs). */
const tenantCommitsIn = (ledger) => new Set(Object.values(ledger.subjects).flatMap((m) => [...m.values()].flat()).map((s) => s.actor.tenantFileCommit));

/**
 * Compute and push; when another run was faster, read again and compute again. Never merge. `written` is whether what this
 * run adds is on the remote: null when nobody can say. It can be there also when the outcome is not ok.
 */
async function writeRecord({ record, tenant, fileOf: tenantAt, kernel, options, readFacts, review, seams, actor, look, touched, now }, firstTip) {
  let tip = firstTip;
  let pushes = 0;
  /** Whether a push got no answer: then nobody can say that nothing was written. */
  let isUnsure = false;
  for (;;) {
    const { ledger, stop } = readRecord(record, tip, tenant, kernel);
    if (stop) return { ...stop, results: [], tip, pushes, unusable: ledger };
    record.expect(tenantCommitsIn(ledger));
    const results = await plan({ wanted: await wantedIn(options, ledger, tenant, review), ledger, tenant, fileOf: tenantAt, readFacts, review, seams, actor, look, touched, now });
    const files = results.flatMap((r) => [...r.added.map(fileOf), ...r.results.map(resultFileOf)]);
    const done = (outcome, reason, { at = tip, written = false } = {}) => ({ outcome, reason, problems: [], results, tip: at, pushes, written });
    if (!files.length) return done('ok', null, { written: true });
    const made = record.commit(tip, files);
    if (made.status !== 'ok') return done(made.status, made.reason);
    const pushed = record.push(made.id);
    if (pushed !== 'not-sent') pushes += 1;
    isUnsure ||= pushed === 'unknown';
    if (['denied', 'not-sent'].includes(pushed) || (pushed !== 'pushed' && pushes >= PUSHES)) return done('could-not-measure', PUSH_REASON[pushed], { written: wasWritten(pushed) });
    if (pushed === 'pushed') {
      const noted = record.pushed(made.id, now);
      return done(noted.status, noted.reason ?? null, { at: made.id, written: true });
    }
    const after = record.refresh(now);
    if (after.status !== 'ok') {
      const why = isUnsure ? after.reason : ofAnother(after);
      return done('could-not-measure', after.named || pushed === 'moved' ? why : PUSH_REASON.unknown, { written: wasWritten(pushed) });
    }
    if (after.rewritten) return done('refused', REWRITTEN);
    tip = after.tip;
  }
}
/** Why the record could not be read or noted, for a run that wrote nothing: a record that is on the remote is not its own. */
const ofAnother = ({ reason, isNotNoted }) => (isNotNoted ? `nothing of this run was written: ${reason}` : reason);
/** After a push that did not go through: false when git said so, null when it said nothing. */
const wasWritten = (pushed) => (pushed === 'unknown' ? null : false);
const REWRITTEN = 'the branch of the record was rewritten or removed since this clone last read it: run emberdoor delivery verify-ledger';

const EMPTY = { subjects: { task: new Map(), release: new Map() }, results: { task: new Map(), release: new Map() }, answers: new Map() };
/** The record could not be fetched, or is not the one this clone knew: what `writeRecord` gives when it stops. Null when all is well. */
function unusableTip({ status, reason, isNotNoted, tip = null, rewritten }, read) {
  if (status === 'ok' && !rewritten) return null;
  const stop = status === 'ok' ? { outcome: 'refused', reason: REWRITTEN } : { outcome: 'could-not-measure', reason: ofAnother({ reason, isNotNoted }) };
  return { ...stop, problems: [], results: [], tip: null, pushes: 0, unusable: tip ? read(tip) : EMPTY };
}

/** The commits that the recorded steps say were tested: the ones with which the task could be merged. */
const testedIn = (steps) => new Set(counting(steps).filter((s) => s.to === 'mergeable').flatMap((s) => s.evidence).filter((e) => e.kind === 'candidate').map((e) => e.commit));

/**
 * What the check on the last commit of one change of a task says: the state of the task, and what it waits for. It is
 * never `success` when this run could not say so again: another run may have written that before.
 * The state belongs to the change that was tested. Another commit, of a new change or on top of a merged one, is
 * `pending` whatever the state is, or a platform that asks for this check would let it be merged.
 * A task whose lines another one replaced is `neutral`, also when a person confirmed it, and also when an
 * earlier release had delivered it: what it did is not in production in its own form. `neutral` satisfies a rule of
 * the platform just as `success` does, so it is given to what was tested or is merged already, and to nothing else.
 */
export function checkFor({ steps, outcome = 'ok', problems = [], confirmed = null }, { commit, merged = false }) {
  const { to, cause } = counting(steps).at(-1);
  if (isSuccess('task', to) && (outcome !== 'ok' || problems.length)) {
    const red = problems.some((p) => p.code === 'failed');
    return { conclusion: red ? 'failure' : 'pending', summary: `${to} in the record, and not proven now${problems.length ? `: see ${problems[0].ref}` : ''}` };
  }
  const failed = to === 'in_development' && ['test', 'deployment', 'release'].includes(cause.kind);
  const replaced = to === 'replaced' || confirmed?.meaning === 'replaced';
  if (isSuccess('task', to) && !testedIn(steps).has(commit) && !(replaced && merged)) {
    return { conclusion: 'pending', summary: `this commit was not tested for the task: ${stateWords(to, confirmed)} belongs to another one` };
  }
  const conclusion = failed ? 'failure' : isSuccess('task', to) ? (replaced ? 'neutral' : 'success') : 'pending';
  const waits = waitsFor('task', to);
  return { conclusion, summary: waits ? `${to}: waits for ${waits.needs}` : stateWords(to, confirmed) };
}

/** The conclusions with which a platform lets a commit be merged. */
const LETS_MERGE = ['success', 'neutral'];
/** Make the check on one commit say `wanted`. With `onlyLower` it does nothing but take away one that lets it be merged. */
async function setCheck(adapter, commit, wanted, onlyLower) {
  const present = await adapter.readCheck(commit);
  if (present.status !== 'ok') return { status: 'could-not-measure', reason: sentenceOf(present.reason) ?? 'the check on the commit was not found' };
  const said = present.check?.conclusion;
  if (onlyLower && (!LETS_MERGE.includes(said) || [said, 'success'].includes(wanted.conclusion))) return { status: 'none' };
  if (said === wanted.conclusion && present.check?.summary === wanted.summary) return { status: 'unchanged' };
  const written = await adapter.writeCheck(commit, wanted);
  return written.status === 'ok' ? { status: 'written' } : { status: 'could-not-measure', reason: sentenceOf(written.reason) ?? 'the check could not be written' };
}

/** What a check says when the run did not end well, by what is known of its push. */
const notProven = (written) => `not proven now: ${{ true: 'the last run wrote the record and could not note it', false: 'the last run could not write the record', null: 'nobody can say whether the last run wrote the record' }[written]}`;

/**
 * The checks on the last commit of every change of a task. The one on the newest change says what the record says,
 * so it is written only when the record is. On the others `success` is never written, and is taken away when it is not
 * proven: each of them can be merged on its own. Once the task was replaced, every one of them says so.
 * When the record was written and the run still did not end well, no check gets better, and each says what the record says.
 */
async function writeChecks(adapter, r, { recorded, written = false }, tenant) {
  if (!r.facts || (recorded && !r.steps.length)) return { status: 'none' };
  // A change into another branch is not the work of the task, so it never gets the word of the record.
  const last = lastOf(r.facts.changes, (c) => countsFor(tenant, c));
  const saidOf = (change, head) => {
    const wanted = r.steps.length ? checkFor(r, { commit: head.commit, merged: Boolean(change.merged && head.at <= change.merged.at) }) : { conclusion: 'pending' };
    return recorded || (written && r.steps.length) ? wanted : { ...wanted, summary: notProven(written) };
  };
  const done = [];
  const seen = new Set();
  for (const change of [last, ...r.facts.changes.filter((c) => c !== last)].filter(Boolean)) {
    const head = lastOf(change.heads);
    if (!head || seen.has(head.commit)) continue;
    seen.add(head.commit);
    const wanted = saidOf(change, head);
    done.push(await setCheck(adapter, head.commit, wanted, !recorded || (change !== last && wanted.conclusion !== 'neutral')));
  }
  return ['could-not-measure', 'written', 'unchanged'].map((s) => done.find((d) => d.status === s)).find(Boolean) ?? { status: 'none' };
}

/** A record that nothing may be added to proves nothing either: no task that can still be merged keeps its `success`. */
async function withoutRecord(adapter, readFacts, { outcome, reason }, ids, tenant) {
  const found = [];
  for (const id of ids) {
    const { facts = null } = await readFacts('task', id);
    const r = { kind: 'task', id, outcome, reason, facts, steps: [], added: [], results: [], problems: [], unconfirmed: [], canReconcile: null };
    const check = await writeChecks(adapter, r, { recorded: false }, tenant);
    if (check.status !== 'none') found.push([r, check]);
  }
  return found;
}

/**
 * The remote is not the right one, or could not be read. No evidence is there, so what is on the platform now is not
 * proven: the tasks that were asked for, or that this clone last saw open, lose a `success` and get no other word. The
 * file of this clone says only whom to ask.
 */
async function withoutRemote(ctx, options, record, why) {
  const { tenant } = readTenant(ctx.root, ctx.kernel);
  const opened = tenant ? openAdapter('facts', tenant, ctx) : {};
  if (!opened.adapter) return {};
  const { tip } = options.task ? { tip: null } : record.lastSeen();
  const ledger = tip ? readLedger(record.files(tip), { tenant: tenant.tenant, kernel: ctx.kernel }) : EMPTY;
  const found = await withoutRecord(opened.adapter, factReader(opened.adapter, tenant), why, chosen(options, ledger).task, tenant);
  return { tenant: tenant.tenant, subjects: found.map(([r, check]) => shown(r, check, tenant)), calls: opened.client.log() };
}

function shown(r, check, tenant) {
  const last = r.steps.at(-1) ?? null;
  const decisions = decisionsIn(counting(r.steps), tenant);
  const nobody = nobodyMay(r, decisions, tenant);
  const outcome = r.outcome === 'ok' && (nobody || check.status === 'could-not-measure') ? 'could-not-measure' : r.outcome;
  return {
    kind: r.kind, id: r.id, asked: r.asked ?? true, outcome, reason: r.reason ?? nobody ?? check.reason ?? null, state: last?.to ?? null, cause: last?.cause ?? null,
    ...(r.kind === 'release' ? { enforcement: weakestOf(decisions), cannotPromote: cannotPromote(last?.to, decisions), answersNotCounted: r.notCounted ?? [] }
      : { confirmed: r.confirmed ?? null, production: r.production ?? [], missing: r.missing ?? [], unproven: r.unproven ?? null }),
    added: r.added.map(({ seq, from, to, at, cause }) => ({ seq, from, to, at, cause })),
    newResults: r.results.length, unconfirmed: r.unconfirmed, canReconcile: r.canReconcile, problems: r.problems, waitsFor: last ? waitsFor(r.kind, last.to) : null, check: check.status,
  };
}

export async function reconcile(ctx, options = {}) {
  const base = { command: 'reconcile', format: 1, tenant: null, record: { branch: RECORD_BRANCH, tip: null }, problems: [], subjects: [], calls: [] };
  const end = (outcome, reason, more = {}) => ({ ...base, ...more, verdict: outcome, exitCode: EXIT[outcome], reason });
  for (const key of ['task', 'release']) if (options[key] && !isItemKey(options[key])) return end('refused', `that is not a key a ${key} can have`);

  const now = utcSeconds(ctx.now?.());
  const git = createGit({ root: ctx.root, kernel: ctx.kernel, env: ctx.env, spawn: ctx.spawn });
  const here = repositoryOf(forgeHere(ctx.root, ctx.kernel), loadPlatforms());
  const record = openRecord({ git, remote: options.remote, repository: here });
  const from = tenantOfRemote(record, here, ctx.kernel);
  if (from.outcome !== 'ok') return end(from.outcome, from.reason, await withoutRemote(ctx, options, record, from));
  const { tenant } = from;
  const opened = openAdapter('facts', tenant, ctx);
  if (!opened.adapter) return end(opened.status, sentenceOf(opened.reason), { tenant: tenant.tenant });
  const readFacts = factReader(opened.adapter, tenant);
  const first = record.refresh(now);
  const run = opened.adapter.runRef?.(ctx.env) ?? null;
  const actor = { kind: 'engine', ...(run ? { run } : {}), tenantFileCommit: from.commit };
  const tenantAt = pastFiles({ record, head: from.commit, kernel: ctx.kernel });
  const look = createLook(git);
  const w = unusableTip(first, (tip) => readRecord(record, tip, tenant, ctx.kernel).ledger)
    ?? await writeRecord({ record, tenant, fileOf: tenantAt, kernel: ctx.kernel, options, readFacts, review: createReview({ adapter: opened.adapter, tenant, file: from.file }), seams: ctx.seams, actor, look, touched: createTouched(look), now }, first.tip);
  const recorded = w.outcome === 'ok';
  const subjects = [];
  for (const r of w.results.map((x) => carriedByNobody(x, w.results, tenant))) {
    const check = r.kind === 'task' ? await writeChecks(opened.adapter, r, { recorded, written: w.written }, tenant) : { status: 'none' };
    // What was not written is not shown as the state of the record.
    subjects.push(shown(w.written ? r : { ...r, steps: r.steps.slice(0, r.steps.length - r.added.length), added: [], results: [], confirmed: null, production: [], missing: [] }, check, tenant));
  }
  if (w.unusable) for (const [r, check] of await withoutRecord(opened.adapter, readFacts, w, chosen(options, w.unusable).task, tenant)) subjects.push(shown(r, check, tenant));
  // What was sent, and what came of it: a note that this clone could not write afterwards is no failure of the push.
  const push = w.pushes ? [{ operation: 'record.push', host: null, method: 'git push', path: `refs/heads/${RECORD_BRANCH}`, attempts: w.pushes, outcome: w.written ? 'ok' : w.outcome }] : [];
  // A release that was only read for a task counts through that task, as far as the one rule says so.
  const asked = subjects.filter((s) => s.asked);
  return end(worst([w.outcome, ...asked.map((s) => s.outcome), ...problemOutcomes(asked)]), w.reason, {
    tenant: tenant.tenant, record: { branch: RECORD_BRANCH, tip: w.tip }, problems: w.problems, subjects, calls: [...opened.client.log(), ...push],
  });
}
