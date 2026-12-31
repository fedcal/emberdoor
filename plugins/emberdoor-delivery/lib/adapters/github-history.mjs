/**
 * From GitHub's answers to a history that comes out the same at every run: pure functions, no call. Node standard library only.
 *
 *   headsOf(change, pushes)             [{ commit, at }] | null    each commit that the change had last, from the pushes of its branch
 *   commitBefore(change, pushes)        the commit that was there before the oldest entry, when the creation of the branch is not listed
 *   checksOf({ suites, workflows, runs, statuses }, commit)  { tests, history } | null   what the platform says of one commit
 *   mentionsIn(events, repository)      [number] | null             the changes of this repository that speak of the item
 *   deploymentSteps(statuses)           [{ status, at }]            what a deployment went through
 *
 * `null` is an answer that is not whole or has another shape. It is never completed by a guess.
 *
 * WHAT A CHECK SAYS. That one check passed or failed, and never how many tests ran in it. So a check is a result of its own kind,
 * and never one of `unit` or of another kind that the delivery file asks for. The pipeline of the project says those with a status
 * on the commit, `emberdoor/tests/<kind>`, whose description is `ran 120, failed 0, skipped 0`. A text in another form is no count.
 * `emberdoor/tests/<environment>/<kind>` is about what is deployed there, and not about the commit: a failure is a result, and a pass is
 * left out, because nothing here says on which digests it was. `emberdoor/runs/...` and `emberdoor/build/...` name digests, and are no result.
 *
 * THE RECEIPT. The checks on a commit are good at a moment when every run of GitHub Actions that had begun has ENDED, its latest
 * attempt as `success`, `neutral` or `skipped` with no job that is red or of a conclusion this version does not know, every other
 * check and pipeline that had begun had ended well, no commit status was pending or bad, and at least one job had passed. `neutral`
 * and `skipped` do not block, because a job with a condition ends so; they ran nothing, so they are never the pass. Jobs, runs and
 * checks are told apart by their ids only, never by name or time.
 *
 * The answer is the whole history of that, one candidate for each moment at which it changed: with a receipt when the checks became
 * good, and without one when a run, a check or a status began that had not ended well. What was once true stays true in it, so the
 * same steps are given again by every later run, and a task that was ready to merge goes back when something began after that.
 *
 * THE PIPELINE THAT EMBERDOOR PRINTS is the exception to "has ended": the job that asks runs inside it. Its finished jobs count one by one
 * (lib/adapters/github-own-run.mjs), given here as `own`, and of the run only its build is asked for. The statuses that this pipeline
 * puts on the commit are then not read: whoever can push can write one. A run of it for a release or by hand (`isAside`) says nothing of a change.
 */
import { createHash } from 'node:crypto';
import { isCommit, isId, isObject, isTime } from './github-facts.mjs';

const COUNTS = /^ran (\d{1,7}), failed (\d{1,7}), skipped (\d{1,7})$/;
// `check-`, `pipeline-` and `status-` begin the kinds that are made here: a status that could take one would hide a red check.
const TESTS = 'emberdoor/tests/';
const OWN = /^emberdoor\/tests\/(?!(?:check|pipeline|status)-)([a-z0-9][a-z0-9-]{0,62})$/;
const OF_ENVIRONMENT = /^emberdoor\/tests\/([a-z0-9][a-z0-9-]{0,62})\/([a-z0-9][a-z0-9-]{0,62})$/;
const OF_DIGEST = /^emberdoor\/(?:runs\/[a-z0-9-]{1,63}|build)\/[a-z0-9-]{1,63}$/;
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
    // The first attempt begins with the run, so that one that waits for a runner is already there.
    const from = n === 1 ? run.created_at : of?.run_started_at;
    if (!of || !isTime(from) || !isTime(of.updated_at) || (n < run.run_attempt && of.status !== 'completed')) return null;
    const mine = read.filter((j) => j.attempt === n);
    const all = [said(of), ...mine.map((j) => j.said)];
    const isEnded = of.status === 'completed' && mine.every((j) => j.to);
    if (isEnded && all.includes(undefined)) return null;
    before = [before, lastBy(mine, 'to') ?? of.updated_at].sort().at(-1);
    attempts.push({ n, from, jobs: mine, isEnded, isGood: isEnded && all.every(isHarmless), isRed: mine.length > 0 && all.some((x) => RED.includes(x)), end: before });
  }
  return { id: run.id, suite: run.check_suite_id, from: run.created_at, attempts };
}

/**
 * What one attempt of a run says as a result, or null where it had nothing to do. The kind is the run, so that only a later attempt
 * of it makes up for a red one. A run that ended red without a job ran no test: that is not known, and it gives no receipt.
 */
function attemptResult(run, { n, jobs, isGood, isRed, end }) {
  const one = { kind: `pipeline-${run.id}`, at: end, ref: `run/${run.id}/attempts/${n}`, skipped: 0 };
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
  const isDone = x.status === 'completed';
  if (isDone && !isTime(x.updated_at)) return null;
  return { id: x.id, at: x.created_at, to: isDone ? x.updated_at : null, isDone, said: x.conclusion ?? null, isPipeline: x.app?.slug === PIPELINE };
}

/* ------------------------------------------------------------------ the statuses */

function statusOf(x) {
  if (!isObject(x) || !isId(x.id) || !isTime(x.created_at) || typeof x.context !== 'string' || typeof x.state !== 'string') return null;
  const context = x.context.toLowerCase();
  const at = { id: x.id, context, isBlocking: false, isPending: x.state === 'pending', at: x.created_at };
  if (OF_DIGEST.test(context) && x.state === 'success') return { ...at, test: null };
  const [, environment, kindThere] = OF_ENVIRONMENT.exec(context) ?? [];
  if (environment) {
    const count = COUNTS.exec(x.description ?? '');
    const isBad = RED.includes(x.state) || Number(count?.[2] ?? 0) > 0;
    return { ...at, test: isBad ? { kind: kindThere, environment, status: 'fail', ran: Number(count?.[1] ?? 1), skipped: Number(count?.[3] ?? 0), at: x.created_at, ref: `status/${x.id}` } : null };
  }
  const own = OWN.exec(context)?.[1] ?? null;
  // A count under a name that is no kind of test is read as well: it is never taken for the green state of another service.
  const isUnread = !own && context.startsWith(TESTS);
  const [, ran, failed, skipped] = ((own || isUnread) && COUNTS.exec(x.description ?? '')) || [];
  const isRed = RED.includes(x.state) || Number(failed ?? 0) > 0;
  const [status, count] = isRed ? ['fail', Number(ran ?? 1)] : x.state !== 'success' || isUnread || (own && ran === undefined) ? ['could-not-measure', 0] : ['pass', Number(ran ?? 1)];
  return { ...at, isBlocking: isUnread || x.state === 'pending' || status === 'fail', test: { kind: own ?? `status-${short(context)}`, status, ran: count, skipped: Number(skipped ?? 0), at: x.created_at, ref: `status/${x.id}` } };
}

/* ------------------------------------------------------------------ the receipt */

/** The last one of each kind among those that were there at `time`. */
const lastOfEach = (list, key) => [...new Map(list.map((x) => [x[key], x])).values()];

/** The attempt of a run that was the latest one at `time`. */
const attemptAt = (workflow, time) => workflow.attempts.filter((a) => a.from <= time).at(-1);
const hasEnded = (attempt, time) => attempt.isEnded && attempt.end <= time;

/**
 * What kept the checks of the commit from being good at `time`, as `run/<id>/attempts/<n>`, `check/<id>`, `suite/<id>` or
 * `status/<id>`; null when nothing did. A suite of another app that has no check and has not ended is an installed app with nothing
 * to say.
 */
function badAt(time, suites, workflows, loose, statuses) {
  const begun = workflows.filter((w) => w.from <= time).map((w) => [w, attemptAt(w, time)]);
  const run = begun.find(([, a]) => !(hasEnded(a, time) && a.isGood));
  if (run) return `run/${run[0].id}/attempts/${run[1].n}`;
  // Not the state of its suite: that says what is true today, and one check that begins again would rewrite the past of the others.
  const check = loose.find((r) => (r.from ?? r.to) <= time && !(r.to && r.to <= time && isHarmless(r.said)));
  if (check) return `check/${check.id}`;
  const bare = suites.filter((s) => !workflows.some((w) => w.suite === s.id) && !loose.some((r) => r.suite === s.id));
  const suite = bare.find((s) => (s.isPipeline ? s.at <= time && !(s.to && s.to <= time && isHarmless(s.said)) : s.to && s.to <= time && !isHarmless(s.said)));
  if (suite) return `suite/${suite.id}`;
  const status = lastOfEach(statuses.filter((s) => s.at <= time), 'context').find((s) => s.isBlocking);
  return status ? `status/${status.id}` : null;
}

/** The job that passed last among those of the runs at `time`; null when none did. A check of an app is never the pass. */
function passAt(time, workflows) {
  const jobs = workflows.filter((w) => w.from <= time).flatMap((w) => w.attempts.filter((a) => hasEnded(a, time)).at(-1)?.jobs ?? []);
  return jobs.filter((j) => j.said === 'success').sort(byTime('to')).at(-1) ?? null;
}

/** `[{ at, receipt } | { at, unsettled }]`: each moment at which the checks became good, or stopped being so. */
function historyOf(suites, workflows, loose, statuses) {
  const times = [
    ...workflows.flatMap((w) => w.attempts.flatMap((a) => (a.isEnded ? [a.from, a.end] : [a.from]))),
    ...loose.flatMap((r) => [r.from, r.to]), ...suites.flatMap((s) => [s.at, s.to]), ...statuses.map((s) => s.at),
  ].filter(Boolean);
  const out = [];
  let isGood = false;
  for (const at of [...new Set(times)].sort()) {
    const bad = badAt(at, suites, workflows, loose, statuses);
    const last = bad ? null : passAt(at, workflows);
    if (!isGood && last) out.push({ at, receipt: { status: 'pass', ref: `check/${last.id}`, at } });
    // Before the checks were ever good, there is nothing to take back.
    else if (isGood && bad) out.push({ at, unsettled: bad });
    isGood = isGood ? !bad : Boolean(last);
  }
  return out;
}

const ownOf = ({ run, own }) => ({ id: run.id, suite: run.check_suite_id, from: run.created_at, attempts: own.attempts });
/** Every job of a run is a check of the commit as well, and is looked at once. */
const checksIn = (given) => given.workflows.flatMap((w) => w.jobs.map(jobOf)).filter(Boolean).map((j) => j.id);

export function checksOf(given, commit) {
  const owned = given.workflows.filter((w) => w.own);
  const aside = given.workflows.filter((w) => w.isAside).map((w) => w.run.check_suite_id);
  const said = given.statuses.filter((s) => !(owned.length && typeof s?.context === 'string' && s.context.toLowerCase().startsWith('emberdoor/')));
  const [runs, suites, workflows, statuses] = [
    given.runs.map(runOf), given.suites.filter((s) => !aside.includes(s?.id)).map(suiteOf),
    given.workflows.filter((w) => !w.isAside).map((w) => (w.own ? ownOf(w) : workflowOf(w))), said.map(statusOf),
  ];
  if ([runs, suites, workflows, statuses].some((list) => list.includes(null))) return null;
  const jobs = new Set(checksIn(given));
  const loose = runs.filter((r) => !jobs.has(r.id) && !aside.includes(r.suite));
  // A run or a check whose pipeline is not in the list of them came between two questions.
  if ([...loose, ...workflows].some((x) => !suites.some((s) => s.id === x.suite))) return null;
  // A check that waits and says no time could not be placed in the history, and would be left out of it.
  if (loose.some((r) => !r.from && !r.to)) return null;
  const inOrder = [...statuses].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id - b.id));
  const tests = [
    ...workflows.flatMap((w) => w.attempts.filter((a) => a.isEnded).map((a) => attemptResult(w, a)).filter(Boolean)),
    ...loose.filter((r) => r.to && !NOT_RUN.includes(r.said)).map(checkResult),
    ...inOrder.filter((s) => s.test && !s.isPending).map((s) => s.test),
    ...owned.flatMap((w) => w.own.tests),
  ];
  return { tests: tests.map((t) => ({ ...t, commit })), history: historyOf(suites, workflows, loose, inOrder) };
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
