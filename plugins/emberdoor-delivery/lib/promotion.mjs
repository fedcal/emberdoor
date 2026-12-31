/**
 * May these digests go to this environment? (REQ-DELIV-004, -035, -039, -040) Node standard library only.
 *
 *   judgeRelease(input) -> [check]     judgeTask(input) -> [check]     verdictOf(checks) -> allowed | refused | could-not-measure
 *   check = { id, status, reason, ref }     status is pass, fail or could-not-measure
 *
 * Pure functions of facts that were read from their own platforms in this run; `candidates` (lib/candidate.mjs) asks git. No
 * entry of the record is a reason to say yes, with one exception that is said each time: the receipt, which has no other owner.
 *
 * Every check is made, also after one failed, so a person sees everything that is in the way at once. What nobody
 * could read is could-not-measure, and never a pass. A test that did not run on this source tree is not there.
 *
 * input = { tenant, to: environment, candidates, at, cutAt, skipDevelopment, extra: [check] }
 *         with `release` and `tasks` (Map of a key to its facts or null), or with `task` and `commit`
 */
import { requiredKinds } from './advance.mjs';
import { opens } from './decisions.mjs';
import { failed, lastOf, outcomeOf, passed, sameDigests } from './facts.mjs';
import { testedSince } from './release-rules.mjs';
import { kindsIn } from './tenant.mjs';

/** The result of `emberdoor delivery one-build`, which the pipeline records like a test. */
export const ONE_BUILD = 'one-build';
export const UNCONFIRMED = 'no platform confirms a receipt: it is what a developer\'s machine says of itself';

const check = (id, status, reason = null, ref = null) => ({ id, status, reason, ref });
const withRole = (tenant, role) => tenant.environments.filter((e) => e.role === role);

/** An environment that is absent, or that says too little, is not one anything is deployed to. */
function configured(tenant, to, name) {
  if (!to) return check('environment', 'fail', `the delivery file has no environment ${name}: nothing deploys to it`);
  const missing = ['deploy', 'observe'].filter((c) => !to.commands?.[c]).map((c) => `commands.${c}`);
  if (to.role !== 'development' && to.role !== 'other' && !kindsIn(to).length) missing.push('functional or commands.verify');
  return missing.length ? check('environment', 'fail', `the environment ${to.id} is not whole in the delivery file: ${missing.join(', ')}`) : check('environment', 'pass');
}

/** The last result of one kind, as a check. `none` is what the absence of a result means. */
function resultCheck(id, test, none, red) {
  if (!test) return check(id, ...none);
  if (passed(test)) return check(id, 'pass', null, test.ref);
  if (failed(test)) return check(id, 'fail', red, test.ref);
  if (test.status === 'pass' && test.ran === 0) return check(id, 'fail', 'no test ran', test.ref);
  return check(id, 'could-not-measure', test.skipped ? `${test.skipped} tests were skipped, so it does not prove that all passed` : 'its result could not be measured', test.ref);
}

/** The tests of the build: on this source tree and against no environment. */
function buildChecks(tenant, tests, onTree, unread = null) {
  const last = (kind) => lastOf(tests, (t) => t.kind === kind && !t.environment && onTree(t));
  const skip = tenant.endToEnd?.skip === true ? [check('end-to-end', 'pass', `skipped by the delivery file: ${tenant.endToEnd.reason}`)] : [];
  return [
    ...requiredKinds(tenant).map((kind) => resultCheck(kind, last(kind), unread ? ['could-not-measure', `the item ${unread} could not be read, so nobody can say whether a ${kind} test ran`] : ['fail', `no ${kind} test ran on this source tree`], `the last ${kind} run on this source tree is red`)),
    ...skip,
    resultCheck(ONE_BUILD, last(ONE_BUILD), ['could-not-measure', 'nobody looked whether the address of an environment is inside the artefact'], 'the address of an environment is inside the artefact, so it cannot serve another one'),
  ];
}

const receiptCheck = (id, r) => check(id, r.status, [r.reason, UNCONFIRMED].filter(Boolean).join('; '), r.ref ?? null);

/** The commit of a task that was tested, with its digests: the last head of its last change. */
function candidateOf(task) {
  const head = lastOf(lastOf(task.changes, (c) => !(c.closed && !c.merged))?.heads ?? []);
  return head ? lastOf(task.candidates, (c) => c.commit === head.commit) : null;
}

function receiptChecks({ release, tasks, candidates, at }) {
  return release.items.map((id) => {
    const task = tasks.get(id);
    if (!task) return check(`receipt:${id}`, 'could-not-measure', `the item ${id} could not be read`);
    const candidate = candidateOf(task);
    return candidate ? receiptCheck(`receipt:${id}`, candidates.receipt(candidate, at)) : check(`receipt:${id}`, 'fail', `nothing was built from the last commit of ${id}`);
  });
}

/** The commit says it has this source tree, and whatever built these digests built them from it. */
function treeCheck({ release, tasks, candidates }) {
  const kept = candidates.keeps({ tree: release.tree }, release.commit);
  if (kept.status !== 'pass') return check('same-tree', kept.status, kept.reason);
  const builder = [...tasks.values()].filter(Boolean).flatMap((t) => t.candidates).filter((c) => sameDigests(c.digests, release.digests));
  const other = builder.find((c) => c.tree !== release.tree);
  return other ? check('same-tree', 'fail', 'these digests were built from another source tree than the one of the release', other.ref) : check('same-tree', 'pass');
}

/** The tests against one environment, on exactly these digests. */
function environmentCheck(environment, tests, digests) {
  const kinds = kindsIn(environment);
  const id = `tests:${environment.id}`;
  if (!kinds.length) return check(id, 'fail', `the environment ${environment.id} names no test, so nothing is tested there`);
  const mine = tests.filter((t) => t.environment === environment.id && sameDigests(t.digests, digests));
  const { failure, passes } = outcomeOf(mine, kinds);
  if (failure) return check(id, 'fail', `the last ${failure.kind} run in ${environment.id} is red`, failure.ref);
  if (passes) return check(id, 'pass', null, passes[0].ref);
  // Not there yet is no refusal: the tests of an environment come after the deployment to it.
  const missing = kinds.filter((k) => !mine.some((t) => t.kind === k));
  return missing.length ? check(id, 'could-not-measure', `no ${missing.join(' and no ')} test ran in ${environment.id} on these digests yet`) : check(id, 'could-not-measure', `the tests in ${environment.id} skipped something or could not be measured`);
}

/** Only an acceptance that a platform enforced opens production, given after the tests that it is about were good. */
function acceptanceCheck({ release, cutAt }, environment) {
  const id = `accepted:${environment.id}`;
  const from = testedSince(release, { cutAt }, environment);
  const words = from ? release.decisions.filter((d) => d.environment === environment.id && d.kind === 'accepted' && d.at >= from && opens(d, environment)) : [];
  const enforced = lastOf(words, (d) => d.enforcement === 'enforced');
  if (enforced) return check(id, 'pass', null, enforced.ref);
  if (words.length) return check(id, 'fail', 'the acceptance was only stated: no platform enforced it, and that does not open production', lastOf(words).ref);
  if (environment.approval !== 'platform') return check(id, 'could-not-measure', `acceptance is manual: no platform holds ${environment.id}, so it is not enforced and does not open production`);
  return check(id, 'could-not-measure', `it waits for the acceptance in ${environment.id}`);
}

function stillWanted({ release, cutAt }) {
  const no = lastOf(release.decisions, (d) => d.kind === 'rejected' && d.at >= cutAt);
  if (no) return check('not-rejected', 'fail', 'a person rejected this release', no.ref);
  const newer = lastOf(release.successors);
  return newer ? check('not-rejected', 'fail', 'a newer release took its place', newer.ref) : check('not-rejected', 'pass');
}

export function judgeRelease(input) {
  const { tenant, to, name, release, tasks, candidates, skipDevelopment = false, extra = [] } = input;
  const tests = [...release.tests, ...[...tasks.values()].filter(Boolean).flatMap((t) => t.tests)];
  const onTree = (t) => (t.tree ? t.tree === release.tree : Boolean(t.commit) && candidates.treeOf(t.commit) === release.tree);
  const before = [...(skipDevelopment ? [] : withRole(tenant, 'development')), ...(to?.role === 'production' ? withRole(tenant, 'acceptance') : [])];
  const accepted = to?.role === 'production' ? withRole(tenant, 'acceptance') : [];
  return [
    configured(tenant, to, name),
    ...(to?.role === 'production' && !accepted.length ? [check('accepted', 'fail', 'the delivery file has no acceptance environment, so nobody accepted it')] : []),
    treeCheck(input),
    ...buildChecks(tenant, tests, onTree, [...tasks].find(([, t]) => !t)?.[0] ?? null),
    ...receiptChecks(input),
    ...before.map((e) => environmentCheck(e, tests, release.digests)),
    ...accepted.map((e) => acceptanceCheck(input, e)),
    stillWanted(input),
    ...extra,
  ];
}

/** A candidate of one task, before it goes to development: the last commit, on the source tree that a merge gives now. */
export function judgeTask({ tenant, to, name, task, commit, candidates, at }) {
  const change = lastOf(task.changes, (c) => !(c.closed && !c.merged));
  const head = lastOf(change?.heads ?? []);
  const base = lastOf(change?.bases ?? []);
  const candidate = lastOf(task.candidates, (c) => c.commit === commit);
  if (!candidate) return [configured(tenant, to, name), check('candidate', 'fail', 'nothing was built from this commit')];
  const newest = head?.commit === commit ? check('newest-commit', 'pass') : check('newest-commit', 'fail', 'the task has a newer commit, so this one is not deployed');
  const kept = candidates.keeps(candidate, commit);
  const moved = kept.status === 'pass' && base && !change.merged && base.tree !== candidate.tree;
  return [
    configured(tenant, to, name), newest,
    moved ? check('same-tree', 'fail', 'the main branch moved: update the branch, build and test it again') : check('same-tree', kept.status, kept.reason),
    ...(candidate.unsettled ? [check('settled', 'could-not-measure', 'something began on this commit after its checks were good, and has not ended well', candidate.ref)] : []),
    ...buildChecks(tenant, task.tests, (t) => t.commit === commit && (!t.tree || t.tree === candidate.tree)),
    receiptCheck('receipt', candidates.receipt(candidate, at)),
  ];
}

export function verdictOf(checks) {
  if (checks.some((c) => c.status === 'fail')) return 'refused';
  return checks.length && checks.every((c) => c.status === 'pass') ? 'allowed' : 'could-not-measure';
}
/** What to say first: a refusal before what could not be read. */
export const firstReason = (checks) => (checks.find((c) => c.status === 'fail') ?? checks.find((c) => c.status !== 'pass'))?.reason ?? null;
