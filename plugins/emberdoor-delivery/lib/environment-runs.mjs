/**
 * What happened to an environment as a whole: rehearsals of the way back, deployments, and the end of a halt (REQ-DELIV-044, -046, -047).
 * Node standard library only. Pure functions of facts that were read from the platform in this run.
 *
 *   haltOf(runs)                 -> null | { at, ref, reason }     nothing is deployed there until a person looked at it
 *   wayBack(input)               -> { possible, rehearsal: { at, ref } | null, checks }
 *   environmentChecks(input)     -> [check]                        for lib/promotion.mjs
 *   entryOf, fileOfRun, placeOfRun, problemInRunEntry              the copy of a run in the record
 *
 * input = { tenant, to: environment, at, environments, fileOf }
 *   environments   Map of an id to { runs } or { reason }: a platform that was not read, or could not be
 *   fileOf(commit) the delivery file of a commit of the default branch (lib/past-files.mjs)
 * run = { job: rehearsal | deployment | resume, ended: good | bad, onMain, commit, by, before, asked, after, at, ref }
 *   onMain   the platform says that the pipeline of this run is the file of the default branch
 *   commit   the commit of the default branch whose files the run used
 *   before, asked, after   the digests that ran there first, the ones that were to be deployed, the ones seen last; null when nobody knows
 *
 * THE RECORD OPENS NOTHING HERE. A copy of each run is kept for people, and no rule reads it: a rehearsal or the end of a halt that
 * only the record has is as if it were not there, and a halt that was taken out of the record is found again in the failed run.
 */
import { bytesOf, hashOf } from './advance.mjs';
import { lastOf, problemIn, sameDigests } from './facts.mjs';
import { componentsOf } from './deploy-job.mjs';

const DAY = 86_400_000;
const check = (id, status, reason = null, ref = null) => ({ id, status, reason, ref });

/** Why the last deployment leaves the environment in a state that nobody can go on from, or null. */
function brokenBy(run) {
  // Nothing was allowed to be deployed, so nothing changed.
  if (!run.asked) return null;
  // A rehearsal ends where it began, or somebody has to look.
  if (run.job === 'rehearsal') return run.before && sameDigests(run.after, run.before) ? null : 'the last rehearsal did not come back to the version of before';
  if (!run.after) return 'nobody could see what runs there after the last deployment';
  if (sameDigests(run.after, run.asked)) return run.ended === 'good' ? null : 'the last deployment did not pass, and the way back did not work';
  return run.before && sameDigests(run.after, run.before) ? null : 'the last deployment left other digests than the new ones and the old ones';
}
/** A person started it on the platform, from the pipeline of the default branch, and the digests could be seen. */
const resumes = (run) => run.job === 'resume' && run.ended === 'good' && run.onMain && Boolean(run.by) && Boolean(run.after?.length);

export function haltOf(runs) {
  return [...runs].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).reduce((halt, run) => {
    if (run.job !== 'resume') {
      const reason = brokenBy(run);
      // A deployment that went well does not end a halt: only a person does.
      return reason ? { at: run.at, ref: run.ref, reason } : halt;
    }
    return resumes(run) ? null : halt;
  }, null);
}

/** What the way back depends on: the commands, and what is deployed with them. */
const definitionOf = (tenant, id) => {
  const e = tenant.environments.find((x) => x.id === id);
  return e ? JSON.stringify([e.commands ?? null, componentsOf(tenant, e).map((c) => [c.id, c.artifact])]) : null;
};

/** Why one run proves no rehearsal for `to`, or null when it does. */
function notRehearsed(run, { tenant, to, at, fileOf }, environment) {
  if (!run.onMain) return 'it did not run the pipeline of the default branch';
  if (run.ended !== 'good') return 'it did not end well';
  if (!run.asked || !run.before || !run.after || sameDigests(run.asked, run.before)) return 'it does not show that another version was deployed';
  if (!sameDigests(run.after, run.before)) return 'it did not come back to the version of before';
  if (Date.parse(at) - Date.parse(run.at) > (to.rollback.rehearsalMaxAgeDays ?? 0) * DAY) return `it is older than ${to.rollback.rehearsalMaxAgeDays} days`;
  const then = fileOf(run.commit);
  if (then.status !== 'ok') return `the delivery file it used cannot be read: ${then.reason}`;
  return [to.id, environment].every((id) => definitionOf(then.tenant, id) === definitionOf(tenant, id)) ? null : 'the way of deploying changed since';
}

/** The rehearsal that counts for this environment, or why there is none. Only another environment than production is one to rehearse in. */
function rehearsalFor(input) {
  const { tenant, environments } = input;
  const others = tenant.environments.filter((e) => e.role !== 'production');
  const unread = others.map((e) => environments.get(e.id)?.reason).find(Boolean) ?? (others.every((e) => environments.get(e.id)) ? null : 'nobody read what was rehearsed');
  const runs = others.flatMap((e) => (environments.get(e.id)?.runs ?? []).filter((r) => r.job === 'rehearsal' && r.at <= input.at).map((run) => ({ run, at: run.at, why: notRehearsed(run, input, e.id) })));
  const good = lastOf(runs, (r) => !r.why);
  if (good) return check('rehearsal', 'pass', null, good.run.ref);
  if (unread) return check('rehearsal', 'could-not-measure', unread);
  const last = lastOf(runs);
  return check('rehearsal', 'fail', last ? `the last rehearsal of the way back does not count: ${last.why}` : 'the way back was never rehearsed', last?.run.ref ?? null);
}

/** `forward-only` is an honest answer only with a way to repair; whether that way was ever tried, nothing here knows. */
export function wayBack(input) {
  const { to } = input;
  const strategy = to?.rollback?.strategy;
  if (to?.role !== 'production') return { possible: null, rehearsal: null, checks: [] };
  if (!strategy) return { possible: false, rehearsal: null, checks: [check('rollback', 'fail', `the environment ${to.id} does not say how to come back from a bad release`)] };
  if (strategy === 'forward-only') {
    return { possible: false, rehearsal: null, checks: [to.rollback.runbook ? check('rollback', 'pass', `cannot be rolled back: the way to repair is ${to.rollback.runbook}`) : check('rollback', 'fail', 'cannot be rolled back, and the delivery file names no way to repair')] };
  }
  const found = rehearsalFor(input);
  const run = found.status === 'pass' ? [...input.environments.values()].flatMap((e) => e.runs ?? []).find((r) => r.ref === found.ref && r.job === 'rehearsal') : null;
  return { possible: true, rehearsal: run ? { at: run.at, ref: run.ref } : null, checks: [found] };
}

function haltCheck({ to, environments, at }) {
  const read = environments.get(to.id);
  if (!read?.runs) return check('not-halted', 'could-not-measure', read?.reason ?? `nobody read what happened in ${to.id}`);
  const halt = haltOf(read.runs.filter((r) => r.at <= at));
  return halt ? check('not-halted', 'fail', `${to.id} is halted: ${halt.reason}. A person looks at it and starts \`resume\` on the platform`, halt.ref) : check('not-halted', 'pass');
}
export const environmentChecks = (input) => (input.to ? [haltCheck(input), ...wayBack(input).checks] : []);

const COPY = /^environments\/([a-z0-9][a-z0-9-]{0,62})\/([a-f0-9]{64})\.json$/;
const digestsIn = (list) => list?.map(({ component, digest }) => ({ component, digest })) ?? null;
/** Built field by field, so that the same run gives the same bytes whatever the order in which the platform said it. */
export const entryOf = (tenant, environment, run) => ({
  format: 1, tenant: tenant.tenant, environment,
  run: {
    job: run.job, ended: run.ended, onMain: run.onMain, commit: run.commit, by: run.by ? { provider: run.by.provider, accountId: run.by.accountId } : null,
    before: digestsIn(run.before), asked: digestsIn(run.asked), after: digestsIn(run.after), at: run.at, ref: run.ref,
  },
});
const pathOf = (entry) => `environments/${entry.environment}/${hashOf(bytesOf(entry)).slice('sha256:'.length)}.json`;
export const fileOfRun = (entry) => ({ path: pathOf(entry), bytes: Buffer.from(bytesOf(entry), 'utf8') });
export const placeOfRun = (file) => { const m = COPY.exec(file); return m ? { environment: m[1] } : null; };

/** What is wrong with the form of a copy, or null. That its run took place is never said here. */
export function problemInRunEntry(entry, file, bytes, { tenant }) {
  if (!entry || typeof entry !== 'object' || Object.keys(entry).sort().join() !== 'environment,format,run,tenant' || entry.format !== 1) return 'not the agreed form';
  if (entry.tenant !== tenant) return 'it belongs to another tenant';
  const wrong = problemIn('environment', { id: entry.environment, runs: [entry.run] });
  if (wrong) return `not the agreed form at ${wrong}`;
  return pathOf(entry) === file && bytes.equals(Buffer.from(bytesOf(entry), 'utf8')) ? null : 'its name is not the hash of what it says';
}
