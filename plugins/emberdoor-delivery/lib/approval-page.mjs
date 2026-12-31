/**
 * Where a person gives the yes that a release waits for (REQ-DELIV-042, -055). Pure. Node standard library only.
 *
 *   waitingApprovals(tenant, state, requestOf) -> [{ environment, page, exact }]
 *     requestOf(environment)   the reference of the platform's own request there, such as run/123, or null when it named none
 *     page                     the run that waits, or else the list of the runs; null when no page is known
 *     exact                    whether the page is that run
 *
 * It says where to go, and nothing here gives the yes. Only an environment that the delivery file gives to the platform is in the
 * list: for a manual one there is no page to open. With several environments of acceptance the record does not say which of them
 * has answered already, so all of them are there.
 */
import { pipelineOf } from './capabilities.mjs';
import { loadPlatforms } from './data.mjs';
import { linkFor, runsOf } from './links.mjs';

const WAITS_IN = Object.freeze({ in_acceptance: 'acceptance', awaiting_approval: 'production' });

const IS_RUN = /^run\/\d+$/;

export function waitingApprovals(tenant, state, requestOf = () => null) {
  if (!Object.hasOwn(WAITS_IN, state ?? '')) return [];
  const platforms = loadPlatforms();
  // The page is the one of the platform's own pipeline. Another pipeline asks somewhere else.
  const isOwn = tenant.forge && pipelineOf(tenant, platforms) === platforms.forge[tenant.forge.provider].ci;
  return tenant.environments.filter((e) => e.role === WAITS_IN[state] && e.approval === 'platform').map((e) => {
    const request = isOwn ? requestOf(e) : null;
    const run = IS_RUN.test(request ?? '') ? linkFor(tenant, request) : null;
    return { environment: e.id, page: run ?? (isOwn ? runsOf(tenant) : null), exact: run !== null };
  });
}

export const approvalLine = ({ environment, page, exact }) => {
  const where = page === null ? 'its page is not known here' : exact ? `open ${page}` : `open ${page} and choose the run that waits`;
  return `to answer for ${environment}, on the platform: ${where}`;
};
