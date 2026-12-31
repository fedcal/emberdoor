/**
 * From GitHub's answers to a history that comes out the same at every run: pure functions, no call. Node standard library only.
 *
 *   headsOf(change, pushes)             [{ commit, at }] | null    each commit that the change had last, from the pushes of its branch
 *   commitBefore(change, pushes)        the commit that was there before the oldest entry, when the creation of the branch is not listed
 *   checksOf({ runs, suites, statuses }, commit)  { tests, receipt } | null   what the platform says of one commit
 *   mentionsIn(events, repository)      [number] | null             the changes of this repository that speak of the item
 *   deploymentSteps(statuses)           [{ status, at }]            what a deployment went through
 *
 * `null` is an answer that is not whole or has another shape. It is never completed by a guess.
 *
 * WHAT A CHECK SAYS. That one check passed or failed, and never how many tests ran in it. So a check is a result of its own kind,
 * and never one of `unit` or of another kind that the delivery file asks for. The pipeline of the project says those with a status
 * on the commit, `emberdoor/tests/<kind>`, whose description is `ran 120, failed 0, skipped 0`. A text in another form is no count.
 *
 * THE RECEIPT. The first moment at which every pipeline that had begun was at its end, nothing had failed or was still to come, and
 * at least one check had passed. What begins after that moment does not move it: it is a result like the others.
 */
import { createHash } from 'node:crypto';
import { isCommit, isId, isObject, isTime } from './github-facts.mjs';

const COUNTS = /^ran (\d{1,7}), failed (\d{1,7}), skipped (\d{1,7})$/;
// `check-` and `status-` begin the kinds that are made here: a status that could take one would hide a red check.
const OWN = /^emberdoor\/tests\/(?!(?:check|status)-)([a-z0-9][a-z0-9-]{0,62})$/;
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

function runOf(x) {
  if (!isObject(x) || !isId(x.id) || typeof x.name !== 'string' || typeof x.status !== 'string' || !isId(x.check_suite?.id)) return null;
  const done = x.status === 'completed';
  if (done && !(isTime(x.started_at) && isTime(x.completed_at) && typeof x.conclusion === 'string')) return null;
  return { id: x.id, name: `${x.app?.id ?? 0} ${x.name}`, suite: x.check_suite.id, from: isTime(x.started_at) ? x.started_at : null, to: done ? x.completed_at : null, said: done ? x.conclusion : null };
}

function suiteOf(x) {
  if (!isObject(x) || !isId(x.id) || !isTime(x.created_at)) return null;
  return { id: x.id, at: x.created_at, isDone: x.status === 'completed', said: x.conclusion ?? null, isPipeline: x.app?.slug === PIPELINE };
}

/**
 * A job that was not run again is listed once more: a new id, the same pipeline, name, times and conclusion. It is one check, and
 * the first id is kept. A run that has not ended is never taken for another.
 */
function once(runs) {
  const seen = new Map();
  for (const run of [...runs].sort((a, b) => a.id - b.id)) {
    const key = run.to ? JSON.stringify([run.suite, run.name, run.from, run.to, run.said]) : run.id;
    if (!seen.has(key)) seen.set(key, run);
  }
  return [...seen.values()];
}

/**
 * Each run with its place among those of the same name. A run takes the place of an earlier one only when it is another attempt:
 * the same pipeline, begun after the earlier one was over. Two that ran side by side are two checks, and both have to be good.
 */
function placed(runs) {
  const places = new Map();
  return [...runs].sort((a, b) => ((a.from ?? '~') < (b.from ?? '~') ? -1 : (a.from ?? '~') > (b.from ?? '~') ? 1 : a.id - b.id)).map((run) => {
    const same = places.get(run.name) ?? [];
    const found = same.findIndex((last) => last.suite === run.suite && last.to && run.from && last.to <= run.from);
    const place = found < 0 ? same.length : found;
    places.set(run.name, same.toSpliced(place, 1, run));
    return { ...run, kind: `check-${short(run.name)}${place ? `-${place + 1}` : ''}` };
  });
}

function resultOf({ kind, id, to, said }) {
  const one = { kind, at: to, ref: `check/${id}`, skipped: 0 };
  if (said === 'success') return { ...one, status: 'pass', ran: 1 };
  return RED.includes(said) ? { ...one, status: 'fail', ran: 1 } : { ...one, status: 'could-not-measure', ran: 0 };
}

/* ------------------------------------------------------------------ the statuses */

function statusOf(x) {
  if (!isObject(x) || !isId(x.id) || !isTime(x.created_at) || typeof x.context !== 'string' || typeof x.state !== 'string') return null;
  const context = x.context.toLowerCase();
  const own = OWN.exec(context)?.[1] ?? null;
  const [, ran, failed, skipped] = (own && COUNTS.exec(x.description ?? '')) || [];
  const isRed = RED.includes(x.state) || Number(failed ?? 0) > 0;
  const [status, count] = isRed ? ['fail', Number(ran ?? 1)] : x.state !== 'success' || (own && ran === undefined) ? ['could-not-measure', 0] : ['pass', Number(ran ?? 1)];
  return { id: x.id, context, isPending: x.state === 'pending', test: { kind: own ?? `status-${short(context)}`, status, ran: count, skipped: Number(skipped ?? 0), at: x.created_at, ref: `status/${x.id}` } };
}

/* ------------------------------------------------------------------ the receipt */

/** The attempts of each job of one pipeline, the earliest first. */
function attemptsIn(runs) {
  const jobs = new Map();
  for (const run of runs) jobs.set(run.kind, [...(jobs.get(run.kind) ?? []), run]);
  return [...jobs.values()];
}

/**
 * When a pipeline came to its end, or null while that is not shown. Between two jobs every check that is there has ended, and only
 * the pipeline says that no more will come. When it works again, an end is shown only if the first attempt of each job was good:
 * then it had ended, and that time stays. After a red one, the jobs that waited for it are not all there until the pipeline says so.
 */
function endOf(suite, runs) {
  const jobs = attemptsIn(runs.filter((r) => r.suite === suite.id));
  if (!jobs.length) return null;
  const isFirstGood = jobs.every(([first]) => first.to && isHarmless(first.said));
  if (!suite.isDone && !(isFirstGood && jobs.some((attempts) => attempts.length > 1))) return null;
  // The end of each job: its first attempt that passed, so that a run made later does not move it, or one that did not have to run.
  const ends = jobs.map((attempts) => {
    if (isFirstGood) return attempts[0].to;
    const last = attempts.at(-1);
    return (attempts.find((r) => r.said === 'success') ?? (isHarmless(last.said) ? last : null))?.to ?? null;
  });
  return ends.includes(null) ? null : ends.sort().at(-1);
}

/** The last one of each kind among those that were there at `time`. */
const lastOfEach = (list, key) => [...new Map(list.map((x) => [x[key], x])).values()];

function receiptOf(runs, suites, statuses) {
  if (!runs.every((r) => suites.some((s) => s.id === r.suite))) return null;
  // An app that is installed and has nothing to say keeps an empty suite for ever. A pipeline without a job has just begun, never
  // started or waits for an approval: only one that says that all went well, or that it had nothing to do, is left out.
  const pipelines = suites.filter((s) => runs.some((r) => r.suite === s.id) || (s.isPipeline && !(s.isDone && isHarmless(s.said)))).map((s) => ({ ...s, end: endOf(s, runs) }));
  const isGood = (time) => {
    const begun = runs.filter((r) => !r.from || r.from <= time);
    const now = lastOfEach(begun, 'kind');
    return pipelines.every((s) => s.at > time || (s.end && s.end <= time))
      && begun.every((r) => (r.from ? r.to && r.to <= time : !pipelines.some((s) => s.id === r.suite && s.at <= time)))
      && now.some((r) => r.said === 'success') && now.every((r) => r.said === 'success' || NOT_RUN.includes(r.said))
      && lastOfEach(statuses.filter((s) => s.test.at <= time), 'context').every((s) => !s.isPending && s.test.status !== 'fail');
  };
  const at = [...new Set([...runs.map((r) => r.to), ...statuses.map((s) => s.test.at)].filter(Boolean))].sort().find(isGood);
  if (!at) return null;
  const last = runs.filter((r) => r.to && r.to <= at).sort(byTime('to')).at(-1);
  return { status: 'pass', ref: `check/${last.id}`, at };
}

export function checksOf(given, commit) {
  const [read, suites, statuses] = [given.runs.map(runOf), given.suites.map(suiteOf), given.statuses.map(statusOf)];
  if ([read, suites, statuses].some((list) => list.includes(null))) return null;
  const runs = placed(once(read));
  const said = [...statuses].sort((a, b) => (a.test.at < b.test.at ? -1 : a.test.at > b.test.at ? 1 : a.id - b.id));
  const tests = [...runs.filter((r) => r.to && !NOT_RUN.includes(r.said)).map(resultOf), ...said.filter((s) => !s.isPending).map((s) => s.test)];
  return { tests: tests.map((t) => ({ ...t, commit })), receipt: receiptOf(runs, suites, said) };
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
