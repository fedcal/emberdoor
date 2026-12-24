/**
 * What will cost the user money, and where it can be stopped (REQ-DELIV-066). Node standard library only.
 * Emberdoor pays nothing, counts nothing and receives nothing: every line names whose account it is.
 *
 *   -> [{ id, what, note, page }]   `note` is a message; `page` is where the vendor sets a limit, or null
 */
import { say } from './messages.mjs';

export function costNotes(t, { platforms, pipeline, isPrivate = null }) {
  const forge = t.forge && platforms.forge[t.forge.provider];
  const own = forge && pipeline === forge.ci;
  return [
    ...(pipeline ? [{ id: 'ci-minutes', what: `${platforms.ci[pipeline].name} minutes`, note: say(own && isPrivate === false ? 'cost-ci-public' : 'cost-ci'), page: own ? forge.budgetPage : null }] : []),
    ...(forge ? [{ id: 'vendor-agents', what: forge.agentCost, note: say('cost-vendor-agents'), page: null }] : []),
  ];
}
