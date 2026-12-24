/**
 * The online part of `check`: what the user's forge really enforces. Read-only.
 *
 *   readOnline(tenant, ctx) -> {
 *     private,        true, false, or null when it was not read
 *     environments,   { [id]: { status: 'ok'|'not-found'|'could-not-measure'|'unsupported', reason, approval } }
 *     automations,    { tracker, chat }: { status: 'configured'|'missing'|..., reason, needs }, when it can be read
 *     reads }         every call that was made: operation, host, path, outcome (never a header)
 *
 * No answer is ever turned into "enforced" or into "not enforced": it stays could-not-measure.
 */
import { openAdapter } from './adapters/index.mjs';

const needsApproval = (e) => e.role === 'acceptance' || e.role === 'production';

export async function readOnline(tenant, ctx) {
  const targets = tenant.environments.filter(needsApproval);
  const same = (status, reason) => ({
    private: null, reads: [], automations: {}, environments: Object.fromEntries(targets.map((e) => [e.id, { status, reason, approval: null }])),
  });
  const opened = openAdapter('forge', tenant, ctx);
  if (!opened.adapter) return same(opened.status, opened.reason);

  const repo = await opened.adapter.readRepository();
  const environments = {};
  for (const e of targets) {
    if (repo.status !== 'ok') {
      environments[e.id] = { status: 'could-not-measure', reason: repo.reason ?? 'the repository was not found, or the token may not see it', approval: null };
    } else if (e.forgeEnvironment) {
      environments[e.id] = { approval: null, ...await opened.adapter.readEnvironment(e.forgeEnvironment) };
    }
  }
  // An adapter that can say whether the platform's automation is active has readAutomation(kind). None yet.
  const automations = {};
  for (const kind of ['tracker', 'chat']) if (tenant[kind] && opened.adapter.readAutomation) automations[kind] = await opened.adapter.readAutomation(kind);
  return { private: repo.status === 'ok' ? repo.private : null, environments, automations, reads: opened.client.log() };
}
