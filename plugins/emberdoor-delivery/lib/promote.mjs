/**
 * `emberdoor delivery promote --check <environment> --release <id> | --task <key> --commit <id>` (REQ-DELIV-004, -035, -040, -063).
 *
 * The question a pipeline asks before it deploys. It reads the platforms again and brings the record up to date first
 * (lib/reconcile.mjs), so a step that a hand added is refused there, and then judges the promotion (lib/promotion.mjs). It
 * deploys nothing. Its answer names the digests that were judged: a pipeline deploys those and no others.
 *
 * `--read-only` computes the same and writes nothing: neither the record nor a check. It is for the job that deploys: that one
 * holds the secrets of an environment, so it must not be able to write to the repository.
 *
 * Exit: 0 allowed. 1 refused: something is wrong, or the release was rejected. 2 it waits for a person, or something could
 * not be read. For production 0 is given only once a person approved on the platform. `--before-approval` asks the same
 * before that person is asked, so that they see what they approve: then a release that waits only for them is a 0.
 */
import { entries, counting } from './history.mjs';
import { isItemKey, isReleaseId, itemIn } from './ids.mjs';
import { firstReason, judgeRelease, judgeTask, verdictOf } from './promotion.mjs';
import { reconcile } from './reconcile.mjs';
import { opens } from './decisions.mjs';
import { approvalLine, waitingApprovals } from './approval-page.mjs';
import { lastOf } from './facts.mjs';
import { publishedList } from './publish.mjs';
import { clean } from './text.mjs';

const COMMIT = /^[a-f0-9]{40,64}$/;
const ID = /^[a-z0-9][a-z0-9-]{0,62}$/;
const EXIT = { allowed: 0, refused: 1, 'could-not-measure': 2, waits: 2 };
const REPORT = { command: 'promote', format: 1, tenant: null, to: null, subject: null, state: null, promotion: null, changes: null, waitingApprovals: [], rollback: null };
/** What each state of a release means for whoever wants to deploy it to production. Anything else has ended or never got there. */
const ENDED = ['rejected', 'superseded', 'rolling_back', 'rolled_back', 'rollback_failed'];
const APPROVED = ['deploying', 'verifying', 'live'];

const end = (base, verdict, reason, more = {}) => ({ ...REPORT, ...base, ...more, verdict, exitCode: EXIT[verdict], reason });
const cutAt = (steps) => entries(counting(steps)).findLast((s) => s.to === 'cut')?.at ?? '';

const keyOf = (account) => `${account.provider} ${account.accountId}`;
const authorsOf = (tasks) => new Set([...tasks.values()].map((t) => lastOf(t?.items ?? [], (i) => i.assignee)?.assignee).filter(Boolean).map(keyOf));
/** Why nobody can say that the approver is somebody else than an author: the tracker did not say who had an item. */
const AUTHORS_NOT_READ = 'who had the items was not read, so nobody can say whether an author approved';
const authorsUnread = (tasks) => [...tasks.values()].some((t) => !t?.items?.length);
/** Who approved production, and what stood behind it. `manual`: no platform held anything, so nobody approved. */
function approvalOf(release, environment, state, tasks) {
  if (environment.approval !== 'platform') return { kind: 'manual', byAuthor: false, state: 'not-enforced', by: null, at: null };
  const yes = lastOf(release.decisions, (d) => d.environment === environment.id && d.kind === 'approved' && d.enforcement === 'enforced' && opens(d, environment));
  const approved = APPROVED.includes(state) && yes;
  const authors = authorsOf(tasks);
  return { kind: 'enforced', byAuthor: Boolean(approved && authors.has(keyOf(yes.by))), state: approved ? 'approved' : state === 'approval_expired' ? 'expired' : 'pending', by: approved ? yes.by : null, at: approved ? yes.at : null };
}

/** The answer as promotion.v1: what was asked, what was read, and what each check gave. */
const documentOf = ({ tenant, now, to, about, digests, source, tasks, checks, approval, verdict }) => ({
  schema: 'promotion.v1', tenant: tenant.tenant, ...about, to, source, components: digests.map(({ component, digest }) => ({ id: component, digest })),
  // No attestation is read by this version, and the answer says so.
  tasks, checks, provenance: 'not-checked', approval, verdict, checkedAt: now,
});

/** Production is open only in the states that a platform's approval leads to. */
function productionVerdict(verdict, state, approval, { beforeApproval, unread }) {
  if (ENDED.includes(state)) return ['refused', `the release is ${state}`];
  if (verdict !== 'allowed') return [verdict, null];
  if (approval.state === 'approved') return ['allowed', approval.byAuthor ? 'approved by the author: this is no independent approval' : unread ? AUTHORS_NOT_READ : null];
  const asked = ['accepted', 'awaiting_approval'].includes(state);
  if (beforeApproval && asked) return ['allowed', approval.kind === 'manual' ? 'evidence complete, approval not enforced: no platform holds this environment' : 'evidence complete, a person still has to approve'];
  return ['waits', approval.kind === 'manual' ? 'evidence complete, approval not enforced: a person deploys by hand, and nothing here says yes for them' : `it waits: the release is ${state}, and nobody has approved it on the platform`];
}

const backOf = ({ possible, rehearsal }) => ({ possible, rehearsal });
const CANNOT = 'cannot be rolled back';
function judgedRelease({ tenant, proofs, now, ledger }, result, { name, commit, beforeApproval }) {
  const to = tenant.environments.find((e) => e.id === name) ?? null;
  const { facts: release, steps } = result;
  const state = counting(steps).at(-1)?.to ?? null;
  const tasks = proofs.tasksOf(release, now);
  const candidates = proofs.candidates(ledger);
  const same = commit && commit !== release.commit ? [{ id: 'asked-commit', status: 'fail', reason: 'the pipeline runs on another commit than the one of this release', ref: null }] : [];
  const path = proofs.hotfix(ledger, tenant, release, now);
  const extra = [...proofs.clock(ledger, release), ...path.checks, ...proofs.extra(tenant, to, now, ledger)];
  const checks = [...same, ...judgeRelease({ tenant, to, name: clean(name), release, tasks, candidates, at: now, cutAt: cutAt(steps), skipDevelopment: path.hotfix, extra })];
  const found = verdictOf(checks);
  const approval = to?.role === 'production' ? approvalOf(release, to, state, tasks) : null;
  const [verdict, why] = approval ? productionVerdict(found, state, approval, { beforeApproval, unread: authorsUnread(tasks) }) : ENDED.includes(state) ? ['refused', `the release is ${state}`] : [found, null];
  const promotion = documentOf({ tenant, now, to: name, about: { release: release.id }, digests: release.digests, source: { commit: release.commit, tree: release.tree }, tasks: release.items, checks, approval, verdict });
  // What runs there now, as the platform says it: null for a component that nobody saw there.
  const present = lastOf(release.observations, (o) => o.environment === name && o.at < now)?.digests ?? (to?.role === 'production' ? release.previous : null) ?? [];
  const changes = release.digests.map(({ component, digest }) => ({ id: component, present: present.find((p) => p.component === component)?.digest ?? null, next: digest }));
  const requestOf = (e) => lastOf(release.decisions, (d) => d.environment === e.id && d.kind === 'requested')?.ref ?? null;
  return { verdict, reason: why ?? firstReason(checks), state, promotion, changes, waitingApprovals: waitingApprovals(tenant, state, requestOf), rollback: to?.role === 'production' ? backOf(proofs.wayBack(tenant, to, now, ledger)) : null };
}

function judgedTask({ tenant, proofs, now, ledger }, result, { name, commit }) {
  const to = tenant.environments.find((e) => e.id === name) ?? null;
  const checks = judgeTask({ tenant, to, name: clean(name), task: result.facts, commit, candidates: proofs.candidates(ledger), at: now });
  if (to) checks.push(...proofs.extra(tenant, to, now, ledger));
  if (to && to.role !== 'development') checks.push({ id: 'role', status: 'fail', reason: `only a release goes to ${to.id}: one task goes to development`, ref: null });
  const candidate = result.facts.candidates.find((c) => c.commit === commit);
  const verdict = verdictOf(checks);
  const promotion = documentOf({ tenant, now, to: name, about: { task: result.id }, digests: candidate?.digests ?? [], source: { commit, tree: candidate?.tree ?? null }, tasks: [result.id], checks, approval: null, verdict });
  return { verdict, reason: firstReason(checks), state: counting(result.steps).at(-1)?.to ?? null, promotion };
}

const problemWith = ({ check: name, release, task, commit }) => {
  if (!name || !ID.test(name)) return 'name the environment: --check <environment>';
  if (Boolean(release) === Boolean(task)) return 'name one release or one task';
  if (release && !isReleaseId(release)) return 'that is not the id of a release';
  if (task && !(isItemKey(task) && COMMIT.test(commit ?? ''))) return 'a task needs its key and the whole id of the commit that was built';
  return commit && !COMMIT.test(commit) ? 'that is not the whole id of a commit' : null;
};

export async function promote(ctx, options) {
  const { release, remote, check: name } = options;
  const task = options.task ?? itemIn(options.branch);
  const wrong = problemWith({ ...options, task });
  if (wrong) return end({}, 'could-not-measure', wrong);
  const about = { kind: release ? 'release' : 'task', id: release ?? task };
  let seen = null;
  const r = await reconcile({ ...ctx, readOnly: Boolean(options['read-only']), inspect: (x) => { seen = x; } }, { [about.kind]: about.id, remote });
  const base = { tenant: r.tenant, to: name, subject: about };
  const own = r.subjects.find((s) => s.kind === about.kind && s.id === about.id);
  const result = seen?.results.find((x) => x.kind === about.kind && x.id === about.id);
  // What the record or the platforms contradict is refused here, before anything is judged.
  if (r.verdict !== 'ok' && !result?.facts) return end(base, r.verdict === 'refused' ? 'refused' : 'could-not-measure', own?.reason ?? r.reason);
  if (r.problems.length || own?.outcome === 'refused') return end({ ...base, state: own?.state ?? null }, 'refused', own?.reason ?? r.reason);
  // The platform answered, and does not have what a step of the record says: a hand can have written that step. Whether the
  // platform once had it, `reconcile` cannot tell, and says so with a 2. Nothing is promoted on such a record either way.
  if (own?.outcome === 'could-not-measure' && own.unconfirmed.length && !own.unread && result?.facts) return end({ ...base, state: own.state ?? null }, 'refused', `the record holds a step that nothing confirms: ${own.reason}`);
  const j = release ? judgedRelease(seen, result, { name, commit: options.commit, beforeApproval: options['before-approval'] }) : judgedTask(seen, result, { name, commit: options.commit });
  const unread = j.verdict === 'allowed' && own.outcome !== 'ok';
  return end(base, unread ? 'could-not-measure' : j.verdict, unread ? own.reason ?? r.reason : j.reason, { state: j.state, changes: j.changes ?? null, waitingApprovals: j.waitingApprovals ?? [], rollback: j.rollback ?? null, promotion: unread ? { ...j.promotion, verdict: 'could-not-measure' } : j.promotion });
}

const MARK = { pass: 'yes', fail: 'NO', 'could-not-measure': 'not measured' };
const WORDS = { allowed: 'Allowed', refused: 'Refused', waits: 'Not yet', 'could-not-measure': 'Could not measure: this is not a yes' };
/** What would change in the environment, and whether there is a way back. */
const changeLines = (r) => [
  ...(r.rollback?.possible ? [`Can be rolled back. Last rehearsal: ${r.rollback.rehearsal ? `${r.rollback.rehearsal.at} (${r.rollback.rehearsal.ref})` : 'none that counts'}`] : []),
  ...(r.changes ?? []).map((c) => `${c.id}: ${c.present ?? 'not known'} -> ${c.next}`),
];
/** What a person sees on the platform just before the approval (REQ-DELIV-063): the same answer, as a list that cannot carry markup, a mention or a secret. */
const asPage = (r, { findSecret }) => publishedList([
  ...(r.to ? [`Environment: ${r.to}`] : []),
  ...changeLines(r),
  ...(r.promotion ? [`Tasks: ${r.promotion.tasks.join(', ') || 'none'}`] : []),
  ...sentences(r).split('\n'),
], { findSecret });
export const renderPromote = (r, options = {}, kernel = null) => (options.page ? asPage(r, kernel) : sentences(r, changeLines(r)));
function sentences(r, changes = []) {
  const p = r.promotion;
  return [
    ...(r.rollback?.possible === false ? [`${r.subject.id} ${CANNOT} in ${clean(r.to)}`] : []),
    ...(r.subject ? [`${r.subject.kind} ${clean(r.subject.id)} to ${clean(r.to)}${r.state ? `: ${r.state} in the record` : ''}`] : []),
    ...(r.tenant ? [`  delivery of ${clean(r.tenant)}${p ? `, judged at ${p.checkedAt}` : ''}`] : []),
    ...(p ? [`  built from commit ${clean(p.source.commit)}${p.source.tree ? `, tree ${clean(p.source.tree)}` : ''}`, ...p.components.map((c) => `  ${clean(c.id)}  ${c.digest}`),
      ...p.checks.map((c) => `  ${MARK[c.status].padEnd(14)}${clean(c.id)}${c.reason ? `: ${clean(c.reason, 300)}` : ''}${c.ref ? ` (${clean(c.ref)})` : ''}`),
      `  provenance    ${p.provenance}: no attestation of the build was read`] : []),
    ...(p?.approval ? [`  approval      ${p.approval.kind}, ${p.approval.state}${p.approval.by ? ` by ${clean(p.approval.by.provider)} ${clean(p.approval.by.accountId)} at ${p.approval.at}${p.approval.byAuthor ? ' (approved by the author)' : ''}` : ''}`] : []),
    ...changes.map((s) => `  ${clean(s, 400)}`),
    ...r.waitingApprovals.map((w) => `  ${approvalLine(w)}`),
    `${WORDS[r.verdict]}${r.reason ? `: ${clean(r.reason, 400)}` : ''} (exit ${r.exitCode})`,
  ].join('\n');
}
