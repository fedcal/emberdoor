/**
 * The online part of `check`: what the user's code platform really enforces. Read-only.
 *
 *   readOnline(tenant, ctx) -> {
 *     private,        true, false, or null when it was not read
 *     asked,          { host, repository, variable } or null when nothing was asked
 *     notRead,        a message when the platform told us nothing at all, else null. It does not depend on
 *                     whether an environment needs an approval: a report must never look complete without it
 *     environments,  { [id]: { status: 'ok'|'not-found'|'could-not-measure'|'unsupported', reason, approval } }
 *     main,          { status, reason, protected }: whether the default branch is protected
 *     automation,     what the tracker says of its rules, { status, rules | reason }, or null when this version cannot ask it
 *     reads }         every call that was made: operation, host, path, outcome (never a header)
 *
 * No answer is ever turned into "enforced" or into "not enforced": it stays could-not-measure. The
 * code platform and the tracker are asked apart: one that says nothing takes nothing away from the other. No chat is asked.
 */
import { openAdapter } from './adapters/index.mjs';
import { needsApproval } from './approvals.mjs';
import { preparedRules } from './automation-rules.mjs';
import { pipelineOf } from './capabilities.mjs';
import { loadPlatforms } from './data.mjs';
import { say } from './messages.mjs';

/** Why the rule of the code platform says nothing about this project's jobs, or null. */
function otherPipeline(tenant) {
  const platforms = loadPlatforms();
  const forge = platforms.forge[tenant.forge?.provider];
  const pipeline = pipelineOf(tenant, platforms);
  return forge && pipeline !== forge.ci ? say('other-pipeline', { pipeline: platforms.ci[pipeline].name, platform: forge.name }) : null;
}

async function readForge(tenant, ctx) {
  const targets = tenant.environments.filter(needsApproval);
  const nothing = (status, reason) => ({
    private: null, main: { status, reason, protected: null }, asked: null, notRead: reason, reads: [], environments: Object.fromEntries(targets.map((e) => [e.id, { status, reason, approval: null }])),
  });
  const other = otherPipeline(tenant);
  if (other) return nothing('could-not-measure', other);
  const opened = openAdapter('forge', tenant, ctx);
  if (!opened.adapter) return nothing(opened.status, opened.reason);

  const repo = await opened.adapter.readRepository();
  if (repo.status !== 'ok') {
    return { ...nothing('could-not-measure', repo.reason ?? say('repository-not-found')), asked: opened.asked, reads: opened.client.log() };
  }
  const main = { protected: null, reason: null, ...await opened.adapter.readBranch(tenant.forge.defaultBranch ?? 'main') };
  const environments = {};
  for (const e of targets) {
    if (e.forgeEnvironment) environments[e.id] = { approval: null, ...await opened.adapter.readEnvironment(e.forgeEnvironment) };
  }
  return { private: repo.private, main, asked: opened.asked, notRead: null, environments, reads: opened.client.log() };
}

/** The rules of the tracker, only where this project has rules prepared for it. */
async function readAutomation(tenant, ctx) {
  if (!tenant.tracker || !preparedRules(tenant, loadPlatforms().tracker[tenant.tracker.provider]).rules.length) return { answer: null, reads: [] };
  const opened = openAdapter('automation', tenant, ctx);
  if (!opened.adapter) return { answer: { status: opened.status, reason: opened.reason }, reads: [] };
  return { answer: await opened.adapter.readRules(), reads: opened.client.log() };
}

export async function readOnline(tenant, ctx) {
  const forge = await readForge(tenant, ctx);
  const { answer, reads } = await readAutomation(tenant, ctx);
  return { ...forge, automation: answer, reads: [...forge.reads, ...reads] };
}
