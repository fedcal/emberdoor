/**
 * What a person's word opens, and how it is shown (REQ-DELIV-041, -042). Pure functions.
 * Node standard library only.
 *
 *   approversOf(environment)            -> [account]   whom the delivery file lists there
 *   opens(word, environment)            -> boolean     may this yes move a release on?
 *   mayConfirm(account, tenant)         -> boolean     may this account say that a task is still in production?
 *   lastAssignee(steps)                 -> account | null    who had a task last, as its recorded steps say
 *   decisionsIn(steps, tenant, stepsOf) -> [{ environment, decision, enforcement, account, listed, byAuthor }]
 *                                          stepsOf(id): the recorded steps of a task of the release
 *   isByAuthor(account, { writers, assignees }) -> true | false | null     is it one of these? null: nobody can say that it is not
 *   askedOfNobody(state, decisions, tenant) -> [id]    the environments that need a yes and list nobody
 *   weakestOf(decisions)                -> 'enforced' | 'stated' | 'manual' | null
 *
 * Each environment has its own list, `approvers`. One that is missing, empty or not a list of accounts means
 * that NOBODY may approve or confirm there, never that anybody may, whatever the platform enforces.
 *
 * `enforcement` says what stood behind the word: `enforced`, a platform held the job until it was given;
 * `stated`, a person said so and nothing held anything; `manual`, somebody acted by hand.
 *
 * A no needs none of this: a rejection counts from any source (lib/release-rules.mjs).
 */
import { AUTHOR } from './authors.mjs';

const ORDER = ['enforced', 'stated', 'manual'];

export const sameAccount = (a, b) => (a?.provider ?? null) === (b?.provider ?? null) && (a?.accountId ?? null) === (b?.accountId ?? null);

const isText = (v) => typeof v === 'string' && v !== '';
/** Whom the delivery file lists for one environment. What is not a whole account is nobody. */
export function approversOf(environment) {
  const list = environment?.approvers;
  return Array.isArray(list) ? list.filter((a) => isText(a?.provider) && isText(a?.accountId)) : [];
}
const isListed = (environment, account) => approversOf(environment).some((a) => sameAccount(a, account));

/**
 * A yes always needs an account. Where the file says that the platform holds the job, only the
 * platform's own answer counts, and the platform decides who may give it: an account that the file does not
 * list is pointed out. Elsewhere nothing holds the job, so a word that was only stated has to come from a
 * person of the list. Where the list is empty no yes counts at all.
 */
export function opens(word, environment) {
  if (!word.by || !approversOf(environment).length) return false;
  if (word.enforcement === 'enforced') return true;
  return environment.approval !== 'platform' && isListed(environment, word.by);
}

const withRole = (tenant, role) => (Array.isArray(tenant?.environments) ? tenant.environments.filter((e) => e.role === role) : []);
/** The one environment of production; none, or more than one, is null. */
const productionOf = (tenant) => { const live = withRole(tenant, 'production'); return live.length === 1 ? live[0] : null; };
/** Whether anybody at all may confirm. */
export const someoneMayConfirm = (tenant) => approversOf(productionOf(tenant)).length > 0;
/** Whose word can settle what git cannot tell of a live release: somebody whom production lists. */
export const mayConfirm = (account, tenant) => Boolean(account) && isListed(productionOf(tenant), account);

/** The roles whose yes a release still needs in each state. Whose word the acceptance was, is asked until production. */
const NEEDS = {
  in_acceptance: ['acceptance'], accepted: ['acceptance', 'production'], awaiting_approval: ['acceptance', 'production'], approval_expired: ['acceptance', 'production'],
};
export function askedOfNobody(state, decisions, tenant) {
  const nobody = (e) => !approversOf(e).length;
  const waiting = (NEEDS[state] ?? []).flatMap((role) => withRole(tenant, role)).filter(nobody).map((e) => e.id);
  const byHand = tenant.environments.filter((e) => nobody(e) && decisions.some((d) => d.enforcement === 'manual' && d.environment === e.id)).map((e) => e.id);
  return [...new Set([...waiting, ...byHand])];
}

export const lastAssignee = (steps) => steps.flatMap((s) => s.evidence).findLast((e) => e.kind === 'item' && e.account)?.account ?? null;

/** The yes of a person that somebody could take for an independent one. */
const YES = ['accepted', 'approved', 'deployed'];
/**
 * An author is whoever wrote a commit of a change (lib/authors.mjs), and also whoever had the task last: one match is enough. A no needs
 * more: it is known who had every task, and every commit has an author that is known, with an account of the same platform as the one that
 * said yes, because an account of a tracker cannot be compared with one of a code platform. In every other case nobody can say that the yes is independent.
 */
export function isByAuthor(account, { writers, assignees }) {
  if ([...writers, ...assignees].some((a) => a && sameAccount(a, account))) return true;
  return writers.length > 0 && writers.every((w) => w?.provider === account.provider) && assignees.every(Boolean) ? false : null;
}

/** The words that the recorded steps rest on, in their order. */
export function decisionsIn(steps, tenant, stepsOf = () => []) {
  const items = steps.flatMap((s) => s.evidence).filter((e) => e.kind === 'item').map((e) => e.ref.slice('item/'.length));
  const assignees = [...new Set(items)].map((id) => lastAssignee(stepsOf(id) ?? []));
  const writers = steps.map((s) => s.evidence.filter((e) => e.kind === AUTHOR)).findLast((list) => list.length)?.map((e) => e.account ?? null) ?? [];
  const byAuthor = ({ decision, account }) => (YES.includes(decision) && account ? isByAuthor(account, { writers, assignees }) : null);
  const at = (id) => tenant.environments.find((e) => e.id === id);
  return steps.flatMap((s) => s.evidence).filter((e) => e.enforcement).map((e) => ({
    environment: e.environment ?? null,
    decision: e.kind === 'deployment' ? 'deployed' : e.status,
    enforcement: e.enforcement,
    account: e.account ?? null,
    listed: e.account ? isListed(at(e.environment), e.account) : null,
  })).map((word) => ({ ...word, byAuthor: byAuthor(word) }));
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
  const yes = decisions.filter((d) => YES.includes(d.decision));
  return ORDER.findLast((e) => yes.some((d) => d.enforcement === e)) ?? null;
}
