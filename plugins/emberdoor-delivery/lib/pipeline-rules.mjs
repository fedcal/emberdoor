/**
 * What is wrong with a pipeline, whoever wrote it. Node standard library only. Pure functions of what an adapter read.
 *
 *   problemsIn(pipeline, { tenant, models }) -> [{ code, job, what }]
 *     queue-drops             a job that deploys, whose queue lets a newer run replace one that waits, or stop one that runs (REQ-DELIV-033)
 *     production-by-itself    a job deploys to production, no platform holds it, and more than a person's hand starts it (REQ-DELIV-042)
 *     production-hidden       a job deploys to production outside the environment that would hold it
 *   and for a pipeline that Emberdoor made, with `own: true` (ADR-0009, the fitness function):
 *     calls-model, has-schedule, production-not-held, code-with-rights
 *
 * It reads what is written in the file. A script that deploys without being named here, or an environment whose name is put together at run
 * time, is not seen: `check` says what it looked at, and never that nothing deploys by itself.
 */
const PLACE = 'EMBERDOOR_ENVIRONMENT';
const words = (text) => text.toLowerCase().split(/[^a-z0-9-]+/);
const nameOn = (e) => e.forgeEnvironment ?? e.id;

/** Whether a step runs one of the commands that deploy; `[program, ...arguments]`, looked for as it is written in a line. */
const runs = (step, command) => step.text.replace(/['"]/g, '').replace(/\s+/g, ' ').includes(command.join(' '));

/** The environment of the delivery file that a job deploys to, and whether the job is inside it: { environment, inside }, or null. */
function targetOf(job, tenant) {
  const named = tenant.environments.find((e) => nameOn(e) === job.environment);
  if (named) return { environment: named, inside: true };
  const by = tenant.environments.find((e) => e.commands?.deploy && job.steps.some((s) => runs(s, e.commands.deploy) && ({ ...job.env, ...s.env })[PLACE] === e.id));
  return by ? { environment: by, inside: false } : null;
}

function placeProblems(pipeline, job, tenant) {
  const target = targetOf(job, tenant);
  if (!target) return [];
  const { environment, inside } = target;
  const found = [];
  if (job.queue?.drops) found.push({ code: 'queue-drops', what: job.queue.drops });
  if (environment.role !== 'production') return found;
  if (!inside && environment.approval === 'platform') found.push({ code: 'production-hidden', what: environment.id });
  else if (environment.approval !== 'platform' && pipeline.starts.some((s) => s !== 'person')) found.push({ code: 'production-by-itself', what: environment.id });
  return found;
}

/** The scopes that a job may write to, or ['everything'] when the file leaves it open. */
const writesTo = ({ permissions }) => (permissions === null || permissions === 'write-all' ? ['everything']
  : typeof permissions === 'string' ? [] : Object.entries(permissions).filter(([, v]) => v === 'write').map(([k]) => k));
const secretsOf = (job) => [job.env, ...job.steps.map((s) => s.env)].flatMap((e) => Object.values(e)).filter((v) => typeof v === 'string' && /\bsecrets\./.test(v));

function ownProblems(pipeline, job, { tenant, models }) {
  const calls = job.steps.flatMap((s) => [s.text, s.uses ?? '']).flatMap(words).find((w) => models.includes(w));
  const target = targetOf(job, tenant);
  const writes = writesTo(job);
  const runsChange = job.steps.some((s) => s.code === 'change');
  return [
    ...(calls ? [{ code: 'calls-model', what: calls }] : []),
    ...(target?.environment.role === 'production' && (!target.inside || target.environment.approval !== 'platform') ? [{ code: 'production-not-held', what: target.environment.id }] : []),
    ...(runsChange && (writes.some((w) => w !== 'packages') || secretsOf(job).length) ? [{ code: 'code-with-rights', what: writes.filter((w) => w !== 'packages').join(', ') || 'a secret' }] : []),
  ];
}

export function problemsIn(pipeline, { tenant, models = [], own = false }) {
  const perJob = pipeline.jobs.flatMap((job) => [...placeProblems(pipeline, job, tenant), ...(own ? ownProblems(pipeline, job, { tenant, models }) : [])].map((p) => ({ ...p, job: job.id })));
  return own && pipeline.starts.includes('schedule') ? [{ code: 'has-schedule', job: null, what: 'schedule' }, ...perJob] : perJob;
}

/** The environments of the delivery file that these jobs deploy to by a person's hand alone, with nothing that holds them. */
export const byHand = (pipeline, tenant) => pipeline.jobs.map((job) => targetOf(job, tenant)?.environment)
  .filter((e) => e?.role === 'production' && e.approval !== 'platform' && pipeline.starts.every((s) => s === 'person'));
