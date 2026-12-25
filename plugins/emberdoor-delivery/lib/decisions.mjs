/**
 * What a person's word opens, and how it is shown (REQ-DELIV-041, -042). Pure functions.
 * Node standard library only.
 *
 *   opens(word, environment, approvers) -> boolean   may this yes move a release on?
 *   mayConfirm(account, approvers)      -> boolean   may this account say that a task is still in production?
 *   decisionsIn(steps, tenant)         -> [{ environment, decision, enforcement, account, listed }]
 *   weakestOf(decisions)                -> 'enforced' | 'stated' | 'manual' | null
 *
 * `enforcement` says what stood behind the word: `enforced`, a platform held the job until it was given;
 * `stated`, a person said so and nothing held anything; `manual`, somebody acted by hand.
 *
 * A no needs none of this: a rejection counts from any source (lib/release-rules.mjs).
 */
const ORDER = ['enforced', 'stated', 'manual'];

export const sameAccount = (a, b) => (a?.provider ?? null) === (b?.provider ?? null) && (a?.accountId ?? null) === (b?.accountId ?? null);

/** Whether the delivery file expects this account to approve there; null when it lists nobody. */
function isListed(approvers, role, account) {
  const list = approvers?.[role];
  return list?.length ? list.some((a) => sameAccount(a, account)) : null;
}

/**
 * A yes always needs an account. Where the file says that the platform holds the job, only the
 * platform's own answer counts, and the platform decides who may give it. Elsewhere nothing holds the
 * job, so a word that was only stated has to come from a person whom the file expects.
 */
export function opens(word, environment, approvers) {
  if (!word.by) return false;
  if (word.enforcement === 'enforced') return true;
  return environment.approval !== 'platform' && isListed(approvers, environment.role, word.by) !== false;
}

/** Whose word can settle what git cannot tell of a live release: the rule of a stated yes, for production. */
export const mayConfirm = (account, approvers) => isListed(approvers, 'production', account) !== false;

/** The words that the recorded steps rest on, in their order. */
export function decisionsIn(steps, tenant) {
  const roleOf = (id) => tenant.environments.find((e) => e.id === id)?.role;
  return steps.flatMap((s) => s.evidence).filter((e) => e.enforcement).map((e) => ({
    environment: e.environment ?? null,
    decision: e.kind === 'deployment' ? 'deployed' : e.status,
    enforcement: e.enforcement,
    account: e.account ?? null,
    listed: e.account ? isListed(tenant.approvers, roleOf(e.environment), e.account) : null,
  }));
}

/**
 * Why a release that waits for production will not get there on the acceptance it has; null when nothing
 * is known against it. An acceptance that a person only stated moves the release to `accepted`, and is
 * never enough for production: no platform enforced it (docs/adr/0009).
 */
export function cannotPromote(state, decisions) {
  const stated = decisions.some((d) => d.decision === 'accepted' && d.enforcement === 'stated');
  return stated && ['accepted', 'awaiting_approval', 'approval_expired'].includes(state) ? 'stated-acceptance' : null;
}

/** How weak the weakest yes is; null while nobody said one. */
export function weakestOf(decisions) {
  const yes = decisions.filter((d) => ['accepted', 'approved', 'deployed'].includes(d.decision));
  return ORDER.findLast((e) => yes.some((d) => d.enforcement === e)) ?? null;
}
