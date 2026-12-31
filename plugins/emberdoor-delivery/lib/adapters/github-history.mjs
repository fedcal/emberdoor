/**
 * From GitHub's answers to a history that comes out the same at every run: pure functions, no call. Node standard library only.
 *
 *   headsOf(change, pushes)             [{ commit, at }] | null    each commit that the change had last, from the pushes of its branch
 *   commitBefore(change, pushes)        the commit that was there before the oldest entry, when the creation of the branch is not listed
 *   checksOf({ suites, workflows, runs, statuses }, commit)  { tests, receipt } | null   what the platform says of one commit
 *   mentionsIn(events, repository)      [number] | null             the changes of this repository that speak of the item
 *   deploymentSteps(statuses)           [{ status, at }]            what a deployment went through
 *
 * `null` is an answer that is not whole or has another shape. It is never completed by a guess.
 *
 * WHAT A CHECK SAYS. That one check passed or failed, and never how many tests ran in it. So a check is a result of its own kind,
 * and never one of `unit` or of another kind that the delivery file asks for. The pipeline of the project says those with a status
 * on the commit, `emberdoor/tests/<kind>`, whose description is `ran 120, failed 0, skipped 0`. A text in another form is no count.
 *
 * THE RECEIPT. One rule: every pipeline on the commit has ENDED, its latest attempt as `success`, `neutral` or `skipped`, and no job of
 * that attempt is red, not ended or of a conclusion this version does not know, and no commit status is still pending. At least one job
 * of a run of GitHub Actions passed. `neutral` and
 * `skipped` do not block, because a job or a workflow with a condition ends so on most projects and the platform merges over it;
 * they ran nothing, so they are never the pass. Jobs, runs and checks are told apart by their ids only, never by name or time.
 * The receipt is dated at the first moment at which that was so, and a run made again later does not move it. Where the last
 * attempt of a run is red, an earlier good one keeps its date, and the red attempt is a result after it, which sends the task back.
 * A last attempt that ended in any other way, such as cancelled, gives no receipt.
 */
import { createHash } from 'node:crypto';
import { isCommit, isId, isObject, isTime } from './github-facts.mjs';

const COUNTS = /^ran (\d{1,7}), failed (\d{1,7}), skipped (\d{1,7})$/;
// `check-`, `pipeline-` and `status-` begin the kinds that are made here: a status that could take one would hide a red check.
const TESTS = 'emberdoor/tests/';
const OWN = /^emberdoor\/tests\/(?!(?:check|pipeline|status)-)([a-z0-9][a-z0-9-]{0,62})$/;
const PIPELINE = 'github-actions';
const RED = ['failure', 'timed_out', 'startup_failure', 'error'];
/** These did not run. The platform lets a change be merged with them, and they prove nothing either way. */
const NOT_RUN = ['skipped', 'neutral'];
const isHarmless = (said) => said === 'success' || NOT_RUN.includes(said);

const short = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16);
const byTime = (time) => (a, b) => (a[time] < b[time] ? -1 : a[time] > b[time] ? 1 : a.id - b.id);

/* ------------------------------------------------------------------ the pushes */

const isEntry = (p) => isObject(p) && isId(p.id) && isTime(p.timestamp) && typeof p.after === 'string' && typeof p.before === 'string';
const isNothing = (id) => /^0+$/.test(id);

/** The platform does not list the creation of some branches, such as one that a tool made. A page that is full says nothing of what is behind it. */
export function commitBefore({ createdAt }, pushes, size) {
  if (!pushes.length || pushes.length >= size || !pushes.every(isEntry)) return null;
  const [oldest] = [...pushes].sort(byTime('timestamp'));
  return oldest.timestamp > createdAt && isCommit(oldest.before) && !isNothing(oldest.before) ? oldest.before : null;
}

export function headsOf({ createdAt, head, merged, closed }, pushes) {
  const entries = pushes.every(isEntry) ? [...pushes].sort(byTime('timestamp')) : [];
  // Each entry begins where the one before it ended. Where it does not, one is missing.
  if (!entries.length || !entries.every((p, i) => i === 0 || p.before === entries[i - 1].after)) return null;
  const end = (merged ?? closed)?.at ?? null;
  // A branch that was deleted has only zeros after it.
  const all = entries.filter((p) => isCommit(p.after) && !isNothing(p.after) && (!end || p.timestamp <= end));
  const first = all.findLastIndex((p) => p.timestamp <= createdAt);
  if (first < 0 || all.at(-1).after !== head) return null;
  return all.slice(first).map((p, i) => ({ commit: p.after, at: i === 0 ? createdAt : p.timestamp }));
}

/* ------------------------------------------------------------------ the checks */

const lastBy = (list, time) => list.map((x) => x[time]).filter(Boolean).sort().at(-1) ?? null;
const said = (x) => (x.status === 'completed' ? (typeof x.conclusion === 'string' ? x.conclusion : undefined) : null);

/** A check or a job: `said` is its conclusion, null while it has not ended. */
function runOf(x) {
  if (!isObject(x) || !isId(x.id) || typeof x.status !== 'string' || !isId(x.check_suite?.id)) return null;
  const done = x.status === 'completed';
  if (done && !(isTime(x.completed_at) && typeof x.conclusion === 'string')) return null;
  return { id: x.id, suite: x.check_suite.id, from: isTime(x.started_at) ? x.started_at : null, to: done ? x.completed_at : null, said: said(x) };
}

/** A job names the check that shows it: that id is the one that ties the two. */
function jobOf(x) {
  const check = /\/check-runs\/([1-9]\d{0,15})$/.exec(x?.check_run_url ?? '')?.[1];
  if (!check || !isObject(x) || !isId(x.run_attempt) || typeof x.status !== 'string') return null;
  const done = x.status === 'completed';
  if (done && !(isTime(x.completed_at) && typeof x.conclusion === 'string')) return null;
  return { id: Number(check), attempt: x.run_attempt, to: done ? x.completed_at : null, said: said(x) };
}

/**
 * One run of a workflow with every attempt: its conclusion and its jobs. An attempt is good when it ended, its own conclusion and
 * that of each of its jobs do not block. `end` never goes back from one attempt to the next.
 */
function workflowOf({ run, jobs, earlier }) {
  if (!isObject(run) || !isId(run.id) || !isId(run.check_suite_id) || !isId(run.run_attempt) || !isTime(run.created_at) || !isTime(run.updated_at) || typeof run.status !== 'string') return null;
  const read = jobs.map(jobOf);
  if (read.includes(null) || read.some((j) => j.attempt > run.run_attempt)) return null;
  let before = run.created_at;
  const attempts = [];
  for (let n = 1; n <= run.run_attempt; n += 1) {
    const of = n === run.run_attempt ? run : earlier.find((x) => x?.run_attempt === n && x.id === run.id);
    if (!of || !isTime(of.updated_at) || (n < run.run_attempt && of.status !== 'completed')) return null;
    const mine = read.filter((j) => j.attempt === n);
    const all = [said(of), ...mine.map((j) => j.said)];
    const isEnded = of.status === 'completed' && mine.every((j) => j.to);
    if (isEnded && all.includes(undefined)) return null;
    before = [before, lastBy(mine, 'to') ?? of.updated_at].sort().at(-1);
    attempts.push({ n, jobs: mine, isEnded, isGood: isEnded && all.every(isHarmless), isRed: mine.length > 0 && all.some((x) => RED.includes(x)), end: before });
  }
  return { id: run.id, suite: run.check_suite_id, from: run.created_at, attempts };
}

/**
 * What one attempt of a run says as a result, or null where it had nothing to do. The kind is the run, so that only a later attempt
 * of it makes up for a red one. A run that ended red without a job ran no test: that is not known, and it gives no receipt.
 */
function attemptResult(run, { n, jobs, isGood, isRed, end }) {
  const one = { kind: `pipeline-${run.id}`, at: end, ref: `run/${run.id}/${n}`, skipped: 0 };
  if (isRed) return { ...one, status: 'fail', ran: 1 };
  if (!isGood) return { ...one, status: 'could-not-measure', ran: 0 };
  return jobs.some((j) => j.said === 'success') ? { ...one, status: 'pass', ran: 1 } : null;
}

/** A check that is no job of a run, such as one of another app. It has no attempts, so a red one stays red. */
function checkResult({ id, to, said: conclusion }) {
  const one = { kind: `check-${id}`, at: to, ref: `check/${id}`, skipped: 0 };
  if (conclusion === 'success') return { ...one, status: 'pass', ran: 1 };
  return RED.includes(conclusion) ? { ...one, status: 'fail', ran: 1 } : { ...one, status: 'could-not-measure', ran: 0 };
}

function suiteOf(x) {
  if (!isObject(x) || !isId(x.id) || !isTime(x.created_at)) return null;
  return { id: x.id, at: x.created_at, isDone: x.status === 'completed', said: x.conclusion ?? null, isPipeline: x.app?.slug === PIPELINE };
}

/* ------------------------------------------------------------------ the statuses */

function statusOf(x) {
  if (!isObject(x) || !isId(x.id) || !isTime(x.created_at) || typeof x.context !== 'string' || typeof x.state !== 'string') return null;
  const context = x.context.toLowerCase();
  const own = OWN.exec(context)?.[1] ?? null;
  // A count under a name that is no kind of test is read as well: it is never taken for the green state of another service.
  const isUnread = !own && context.startsWith(TESTS);
  const [, ran, failed, skipped] = ((own || isUnread) && COUNTS.exec(x.description ?? '')) || [];
  const isRed = RED.includes(x.state) || Number(failed ?? 0) > 0;
  const [status, count] = isRed ? ['fail', Number(ran ?? 1)] : x.state !== 'success' || isUnread || (own && ran === undefined) ? ['could-not-measure', 0] : ['pass', Number(ran ?? 1)];
  return { id: x.id, context, isBlocking: isUnread || x.state === 'pending' || status === 'fail', isPending: x.state === 'pending', test: { kind: own ?? `status-${short(context)}`, status, ran: count, skipped: Number(skipped ?? 0), at: x.created_at, ref: `status/${x.id}` } };
}

/* ------------------------------------------------------------------ the receipt */

/** The last one of each kind among those that were there at `time`. */
const lastOfEach = (list, key) => [...new Map(list.map((x) => [x[key], x])).values()];

/**
 * Whether no pipeline forbids a receipt now. A suite without a run or a check of an app that is not the pipeline, and that has not
 * ended, is an installed app with nothing to say. A suite without a run whose conclusion blocks has to hold a red check, which then
 * stands as a result.
 */
function isAllEnded(suites, workflows, loose) {
  const isFine = (s) => {
    if (workflows.some((w) => w.suite === s.id)) return s.isDone && workflows.filter((w) => w.suite === s.id).every((w) => w.attempts.at(-1).isEnded);
    const mine = loose.filter((r) => r.suite === s.id);
    if (!mine.length && !s.isPipeline && !s.isDone) return true;
    return s.isDone && mine.every((r) => r.to) && (isHarmless(s.said) || mine.some((r) => RED.includes(r.said)));
  };
  return suites.every(isFine) && loose.every((r) => r.to && suites.some((s) => s.id === r.suite)) && workflows.every((w) => suites.some((s) => s.id === w.suite));
}

function receiptOf(suites, workflows, loose, statuses) {
  if (!isAllEnded(suites, workflows, loose) || lastOfEach(statuses, 'context').some((s) => s.isPending)) return null;
  // The latest attempt decides. A red one keeps the earlier receipt only so that its result, which comes after, sends the task back.
  if (!workflows.every((w) => w.attempts.at(-1).isGood || w.attempts.at(-1).isRed)) return null;
  // The pipeline ran only when its last attempt is good, or a red one is there to send the task back after an earlier good one.
  const isGood = (time) => {
    const runs = workflows.filter((w) => w.from <= time).map((w) => w.attempts.filter((a) => a.isEnded && a.end <= time).at(-1));
    const others = loose.filter((r) => (r.from ?? r.to) <= time);
    // Only a job of the pipeline is a pass: a check of an app, such as one that looks at licences, can forbid and never proves.
    return runs.every((a) => a?.isGood) && others.every((r) => r.to <= time && isHarmless(r.said)) && runs.some((a) => a.jobs.some((j) => j.said === 'success'))
      && lastOfEach(statuses.filter((s) => s.test.at <= time), 'context').every((s) => !s.isBlocking);
  };
  const ends = [...workflows.flatMap((w) => w.attempts.filter((a) => a.isEnded).map((a) => a.end)), ...loose.map((r) => r.to), ...statuses.map((s) => s.test.at)];
  const at = [...new Set(ends)].sort().find(isGood);
  if (!at) return null;
  const jobs = workflows.flatMap((w) => w.attempts.filter((a) => a.isEnded && a.end <= at).at(-1)?.jobs ?? []);
  const last = jobs.filter((r) => r.said === 'success').sort(byTime('to')).at(-1);
  return { status: 'pass', ref: `check/${last.id}`, at };
}

export function checksOf(given, commit) {
  const [runs, suites, workflows, statuses] = [given.runs.map(runOf), given.suites.map(suiteOf), given.workflows.map(workflowOf), given.statuses.map(statusOf)];
  if ([runs, suites, workflows, statuses].some((list) => list.includes(null))) return null;
  const jobs = new Set(workflows.flatMap((w) => w.attempts.flatMap((a) => a.jobs.map((j) => j.id))));
  const loose = runs.filter((r) => !jobs.has(r.id));
  const inOrder = [...statuses].sort((a, b) => (a.test.at < b.test.at ? -1 : a.test.at > b.test.at ? 1 : a.id - b.id));
  const tests = [
    ...workflows.flatMap((w) => w.attempts.filter((a) => a.isEnded).map((a) => attemptResult(w, a)).filter(Boolean)),
    ...loose.filter((r) => r.to && !NOT_RUN.includes(r.said)).map(checkResult),
    ...inOrder.filter((s) => !s.isPending).map((s) => s.test),
  ];
  return { tests: tests.map((t) => ({ ...t, commit })), receipt: receiptOf(suites, workflows, loose, inOrder) };
}

/* ------------------------------------------------------------------ the item and the deployments */

export function mentionsIn(events, repository) {
  const found = events.filter((e) => e?.event === 'cross-referenced').map(({ source }) => {
    const { number, repository: of, repository_url: url, pull_request: pull } = source?.issue ?? {};
    const name = of?.full_name ?? (typeof url === 'string' ? url.split('/').slice(-2).join('/') : null);
    if (!isId(number) || typeof name !== 'string') return null;
    return { number, isMine: Boolean(pull) && name.toLowerCase() === repository.toLowerCase() };
  });
  return found.includes(null) ? null : [...new Set(found.filter((m) => m.isMine).map((m) => m.number))];
}

const STEPS = { in_progress: 'started', success: 'succeeded', failure: 'failed', error: 'failed' };
export const deploymentSteps = (statuses) => statuses.filter((s) => isObject(s) && isTime(s.created_at) && Object.hasOwn(STEPS, s.state)).map((s) => ({ status: STEPS[s.state], at: s.created_at }));
