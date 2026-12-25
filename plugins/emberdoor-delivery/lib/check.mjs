/**
 * `emberdoor delivery check [--online] [--json]` (REQ-DELIV-001 to -006, -065 to -067).
 *
 * Offline it reads the tenant file and nothing else. With --online it also asks the user's forge,
 * with read-only calls, for the visibility of the repository and the protection rules of each
 * environment that needs an approval. It writes nothing anywhere.
 *
 * Exit: 1 when there is a finding, even if something else could not be read; 2 when nothing was
 * found and something could not be measured; 0 when everything was read and is in order. What no
 * version of this command can read (`not-checkable`) leaves the code as it is, and is listed apart: it
 * is for a person to look at, and it would otherwise make 0 impossible.
 */
import { TENANT_FILE, readTenant } from './tenant.mjs';
import { buildCapabilities } from './capabilities.mjs';
import { loadPlanFacts, loadPlatforms } from './data.mjs';
import { readOnline } from './online.mjs';
import { costNotes } from './costs.mjs';

/** The plan facts about the vendors this tenant names. */
function factsFor(t, facts) {
  const used = new Set([t.tracker?.provider, t.forge?.provider, 'claude-code'].filter(Boolean));
  return facts.filter((f) => used.has(f.provider)).map(({ id, statement, source, readOn }) => ({ id, statement, source, readOn }));
}

export function verdictOf(problems, capabilities, unreadable) {
  if (unreadable) return { exitCode: 2, verdict: 'could-not-measure' };
  if (problems.length || capabilities.some((c) => c.finding)) return { exitCode: 1, verdict: 'findings' };
  if (capabilities.some((c) => c.state === 'could-not-measure')) return { exitCode: 2, verdict: 'could-not-measure' };
  return { exitCode: 0, verdict: 'ready' };
}

/** The report of `check`, as data. `ctx` is { root, kernel, env, http }. */
export async function check(ctx, { online = false } = {}) {
  const read = readTenant(ctx.root, ctx.kernel);
  const base = { command: 'check', format: 1, file: TENANT_FILE, mode: online ? 'online' : 'offline', tenant: read.tenant?.tenant ?? null };
  if (!read.tenant) {
    return { ...base, ...verdictOf(read.problems, [], read.unreadable), problems: read.problems, capabilities: [], notCheckable: [], costs: [], planFacts: [], reads: [] };
  }
  const facts = loadPlanFacts();
  const platforms = loadPlatforms();
  const reading = online ? await readOnline(read.tenant, ctx) : null;
  const capabilities = buildCapabilities(read.tenant, { platforms, facts, online: reading });
  return {
    ...base,
    ...verdictOf([], capabilities, false),
    problems: [],
    capabilities,
    notCheckable: capabilities.filter((c) => c.state === 'not-checkable').map((c) => c.id),
    costs: costNotes(read.tenant, { platforms, isPrivate: reading?.private ?? null }),
    planFacts: factsFor(read.tenant, facts),
    reads: reading?.reads ?? [],
  };
}
