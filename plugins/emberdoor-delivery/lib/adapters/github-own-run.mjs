/**
 * What the finished jobs of the pipeline that Emberdoor prints say, also while their run goes on. Pure. Node standard library only.
 *
 *   isOwn(run)                      it is a run of the printed file
 *   isOfChange(run)                 ... for a change
 *   partsOf(own, tenant)            [{ job, artifact }] | null   the jobs that count and have ended, each with the archive it kept or null
 *   factsOf(own, parts, tenant)     { attempts, digests, tests, deployments, observations } | null
 *     own = { run, jobs, artifacts }, with the jobs of every attempt; each part has `files`, the texts of its archive
 *
 * The job that writes the record, and the one that asks whether a version may be deployed, run inside the same run. So a run that has not
 * ended is the normal case, and waiting for its end would be to wait for oneself. A finished job is a fact, because the platform does not
 * change it any more; one that has not ended says nothing; and nothing here is ever taken from the run as a whole. So the same facts come
 * out while it goes on and after it.
 *
 * A run counts by the path of its file and its event, and a job by its exact printed name. The job that writes the record is none of them:
 * what becomes of it says nothing about the change. A job of an earlier attempt that did not run again is listed again with its old times:
 * it is one job, of the attempt in which it ran.
 *
 * The list of jobs says how each ended, and holds no digest: those are in the files that the job kept. An archive belongs to the job in whose
 * time it was made. The digests of the build come from the job `build` alone. What runs in an environment is what `observe` saw there.
 */
import { isObject, isTime } from './github-facts.mjs';
import { PIPELINE_FILE } from './github-pipeline.mjs';

const DIGEST = /^sha256:[a-f0-9]{64}$/;
const COUNT = (n) => Number.isSafeInteger(n) && n >= 0 && n < 10_000_000;
const RED = ['failure', 'timed_out'];
const BUILD = 'build';

/** The platform may write the branch after the path. */
export const isOwn = (run) => typeof run?.path === 'string' && run.path.replace(/@.*$/, '') === PIPELINE_FILE;
export const isOfChange = (run) => run.event === 'pull_request';

const developmentOf = (tenant) => tenant.environments.filter((e) => e.role === 'development');
const namesOf = (tenant) => [BUILD, 'end-to-end', ...developmentOf(tenant).flatMap((e) => [`deploy-${e.id}`, ...(e.functional ? [`functional-${e.id}`, `look-${e.id}`] : [])])];

/** Each time that a job ran: one that is listed again by a later attempt is the same one. Null: the list has another shape. */
function ranOf(jobs) {
  const ran = new Map();
  for (const j of [...jobs].sort((a, b) => a.run_attempt - b.run_attempt)) {
    if (!isObject(j) || typeof j.name !== 'string' || (j.status === 'completed' && !(isTime(j.completed_at) && typeof j.conclusion === 'string'))) return null;
    const key = `${j.name} ${j.status === 'completed' && isTime(j.started_at) ? `${j.started_at} ${j.completed_at}` : j.id}`;
    if (!ran.has(key)) ran.set(key, { name: j.name, attempt: j.run_attempt, check: j.check_run_url, from: j.started_at, to: j.status === 'completed' ? j.completed_at : null, said: j.conclusion ?? null });
  }
  return [...ran.values()];
}

/** The one archive with the name of the job that was made while the job ran: { archive }, or { archive: null } when none or more than one is. */
function archiveOf(job, artifacts) {
  const mine = artifacts.filter((a) => a?.name === job.name && isTime(a.created_at) && a.created_at >= job.from && a.created_at <= job.to);
  return mine.length === 1 && mine[0].expired === false && DIGEST.test(mine[0].digest ?? '') ? mine[0] : null;
}

export function partsOf({ jobs, artifacts }, tenant) {
  const ran = ranOf(jobs);
  const names = namesOf(tenant);
  return ran && ran.filter((j) => j.to && names.includes(j.name) && (j.said === 'success' || RED.includes(j.said))).map((job) => ({ job, artifact: archiveOf(job, artifacts) }));
}

function answerIn(files, name, command) {
  try {
    const data = JSON.parse(files?.get(name) ?? 'null');
    return data?.command === command ? data : null;
  } catch { return null; }
}

/** The digests of an answer, one for each component, or null. `observe` gives the targets of each. */
function digestsOf(components) {
  if (!Array.isArray(components) || !components.length) return null;
  const all = components.map((c) => ({ component: c?.id, digest: Array.isArray(c?.targets) ? (new Set(c.targets).size === 1 ? c.targets[0] : null) : c?.digest }));
  return all.every((c) => typeof c.component === 'string' && DIGEST.test(c.digest ?? '')) && new Set(all.map((c) => c.component)).size === all.length ? all : null;
}

/** The answer of `results`, about the kind that this job has to say. */
function resultOf(files, kind) {
  const answer = answerIn(files, `emberdoor-results-${kind}.json`, 'results');
  const e = answer?.kind === kind ? answer.evidence : null;
  return e && ['pass', 'fail', 'could-not-measure'].includes(e.status) && COUNT(e.ran) && COUNT(e.skipped) ? { kind, status: e.status, ran: e.ran, skipped: e.skipped } : null;
}

/** Whether an address of an environment is inside what was built: one answer for each component, and the worst one counts. */
function oneBuildOf(files) {
  const answers = [...(files?.keys() ?? [])].filter((n) => n.startsWith('emberdoor-one-build-')).map((n) => answerIn(files, n, 'one-build'));
  if (!answers.length) return null;
  const status = answers.some((a) => a?.verdict === 'found') ? 'fail' : answers.every((a) => a?.verdict === 'none' && COUNT(a.files)) ? 'pass' : 'could-not-measure';
  return { kind: 'one-build', status, ran: status === 'pass' ? answers.reduce((n, a) => n + a.files, 0) : 1, skipped: 0 };
}

const kindsOf = (tenant) => [...new Set(tenant.components.flatMap((c) => (c.results ?? []).map((r) => r.kind)))];

function buildFacts(run, part, tenant) {
  const at = placeOf(run, part.job);
  const made = tenant.components.filter((c) => c.artifact).map((c) => answerIn(part.files, `emberdoor-build-${c.id}.json`, 'build')?.components);
  const digests = made.length && made.every((c) => c?.length === 1) ? digestsOf(made.flat()) : null;
  const results = kindsOf(tenant).map((k) => resultOf(part.files, k));
  const tests = [...results, oneBuildOf(part.files)].filter(Boolean).map((t) => ({ ...t, ...at }));
  // A good job wrote down what it made. When nobody can read that, it is not known which build this is.
  return part.job.said === 'success' && (!digests || results.includes(null)) ? null : { tests, digests };
}

const placeOf = (run, job) => ({ at: job.to, ref: `run/${run.id}/attempts/${job.attempt}` });

/** What the job that deploys saw: the digests that run there at its end, and whether they are the ones that were asked for. */
function deployFacts(run, { job, files }, environment) {
  const at = { environment: environment.id, ...placeOf(run, job) };
  const asked = digestsOf(answerIn(files, 'emberdoor-promotion.json', 'promote')?.promotion?.components);
  const settled = answerIn(files, 'emberdoor-after.json', 'observe');
  const last = files?.has('emberdoor-returned.json') ? answerIn(files, 'emberdoor-returned.json', 'observe') : settled;
  const seen = digestsOf(last?.components);
  const isThere = job.said === 'success' && settled?.verdict === 'deployed' && last === settled && Boolean(asked && seen);
  if (job.said === 'success' && !isThere) return null;
  return {
    deployments: asked && settled ? [{ ...at, status: isThere ? 'succeeded' : 'failed', digests: asked }] : [],
    observations: seen ? [{ ...at, digests: seen }] : [],
    // The project's own test of the environment is a step of this job, which does not end well without it.
    tests: isThere && environment.commands?.verify ? [{ kind: 'verify', status: 'pass', ran: 1, skipped: 0, digests: seen, ...at }] : [],
    seen: isThere ? seen : null, attempt: job.attempt, to: job.to,
  };
}

/** The tests from outside count as passed when the same digests were there after them as well: the job `look` says that. */
function functionalFacts(run, { job, files }, environment, { looks, deploys }) {
  const result = resultOf(files, 'functional');
  const digests = deploys.filter((d) => d.seen && d.to <= job.from).at(-1)?.seen ?? null;
  if (job.said === 'success' && (!result || !digests)) return null;
  if (!result || !digests) return [];
  const one = (more) => ({ ...result, environment: environment.id, digests, ...more });
  if (result.status !== 'pass' || job.said !== 'success') return [one({ ...placeOf(run, job), status: result.status === 'pass' ? 'fail' : result.status })];
  const look = looks.find((l) => l.job.from >= job.to);
  if (!look) return [];
  const still = answerIn(look.files, 'emberdoor-still.json', 'observe');
  const isSame = look.job.said === 'success' && still?.verdict === 'deployed';
  return look.job.said === 'success' && !isSame ? null : [one({ ...placeOf(run, look.job), status: isSame ? 'pass' : 'could-not-measure' })];
}

/** The attempts in which the build ran, in the form in which lib/adapters/github-history.mjs reads a run: only the build is asked for. */
function attemptsOf({ run, jobs, earlier }) {
  // An attempt after the first that does not list the build yet: it may run again, or stand as it was.
  if (run.status !== 'completed' && run.run_attempt > 1 && !jobs.some((j) => j.name === BUILD && j.run_attempt === run.run_attempt)) return null;
  const builds = ranOf(jobs).filter((j) => j.name === BUILD);
  const startOf = (n) => (n === 1 ? run.created_at : (n === run.run_attempt ? run : earlier.find((x) => x?.run_attempt === n))?.run_started_at);
  const listed = builds.map((b) => ({ n: b.attempt, from: startOf(b.attempt), jobs: [{ id: Number(/\/(\d{1,16})$/.exec(b.check ?? '')?.[1]), said: b.said, to: b.to }], isEnded: Boolean(b.to), isGood: b.said === 'success', isRed: RED.includes(b.said), end: b.to }));
  if (!listed.every((a) => isTime(a.from) && a.jobs[0].id > 0)) return null;
  // A run that shows no build yet has begun, and nothing of it is good. One that ended without a build had nothing to do.
  const isDone = run.status === 'completed';
  return listed.length ? listed : [{ n: 1, from: run.created_at, jobs: [], isEnded: isDone, isGood: isDone, isRed: false, end: isDone ? run.updated_at : null }];
}

export function factsOf(own, parts, tenant) {
  const { run } = own;
  const attempts = attemptsOf(own);
  const of = (name) => parts.filter((p) => p.job.name === name).sort((a, b) => (a.job.to < b.job.to ? -1 : 1));
  const builds = of(BUILD).map((p) => ({ at: p.job.to, ...(buildFacts(run, p, tenant) ?? { isUnread: true }) }));
  const endToEnd = of('end-to-end').map((p) => { const r = resultOf(p.files, 'end-to-end'); return r ? { ...r, ...placeOf(run, p.job) } : p.job.said === 'success' ? null : undefined; });
  const environments = developmentOf(tenant).map((e) => {
    const deploys = of(`deploy-${e.id}`).map((p) => deployFacts(run, p, e));
    const known = deploys.filter(Boolean);
    return { deploys, functional: of(`functional-${e.id}`).map((p) => functionalFacts(run, p, e, { looks: of(`look-${e.id}`), deploys: known })) };
  });
  if (!attempts || builds.some((b) => b.isUnread) || endToEnd.includes(null) || environments.some((e) => e.deploys.includes(null) || e.functional.includes(null))) return null;
  const deploys = environments.flatMap((e) => e.deploys);
  // The end of each job is a result of its own, so that a red one without a file is not lost. A later one with the same name makes up for it.
  const ends = parts.filter((p) => p.job.name !== BUILD).map(({ job }) => ({ kind: `job-${job.name}`.slice(0, 63), status: job.said === 'success' ? 'pass' : 'fail', ran: 1, skipped: 0, ...placeOf(run, job) }));
  return {
    attempts, builds: builds.filter((b) => b.digests).map(({ at, digests }) => ({ at, digests })),
    tests: [...builds.flatMap((b) => b.tests), ...endToEnd.filter(Boolean), ...ends, ...deploys.flatMap((d) => d.tests), ...environments.flatMap((e) => e.functional.flat())],
    deployments: deploys.flatMap((d) => d.deployments), observations: deploys.flatMap((d) => d.observations),
  };
}
