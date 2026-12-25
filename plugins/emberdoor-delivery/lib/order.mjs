/**
 * The order that a project chose in its delivery file (docs/adr/0013). Pure functions. Node standard library only.
 *
 *   countsFor(tenant, change)    boolean   does this change go into the branch that work is merged into?
 *   saysWhere(tenant, change)    boolean   false: a development branch is named, and nobody said where the change goes
 *   mergesStraight(tenant)       boolean   the checks of the change are enough: nothing is deployed before the merge
 *   trialPlace(tenant)           environment | null   where a person tries a release, when there is one such place
 *   asSeenBy(tenant, facts)      the facts of a task or a release as that file judges them
 *
 * A file without `branches.development` and without `oneEnvironment` keeps the order of docs/adr/0009: every change
 * counts, a task passes through an environment of development, and a release through one of acceptance.
 */
import { lastOf } from './facts.mjs';

const developmentBranch = (tenant) => tenant.branches?.development ?? null;
const inRole = (tenant, role) => (tenant.environments ?? []).filter((e) => e.role === role);

const goesInto = (change) => lastOf(change.targets ?? [])?.branch ?? null;
export const countsFor = (tenant, change) => developmentBranch(tenant) === null || goesInto(change) === developmentBranch(tenant);
export const saysWhere = (tenant, change) => developmentBranch(tenant) === null || goesInto(change) !== null;

export const mergesStraight = (tenant) => !inRole(tenant, 'development').length && Boolean(developmentBranch(tenant) || tenant.oneEnvironment);

export function trialPlace(tenant) {
  const places = inRole(tenant, tenant.oneEnvironment ? 'production' : 'acceptance');
  return places.length === 1 ? places[0] : null;
}

/** An answer of a trial names a release and no environment, so the file says which one it is about. */
const placed = (tenant) => ({ trial, ...decision }) => (trial ? { ...decision, environment: trialPlace(tenant)?.id ?? null } : decision);

export function asSeenBy(tenant, facts) {
  return {
    ...facts,
    ...(facts.changes ? { changes: facts.changes.filter((c) => countsFor(tenant, c)) } : {}),
    ...(facts.decisions ? { decisions: facts.decisions.map(placed(tenant)) } : {}),
  };
}
