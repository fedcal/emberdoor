/**
 * `emberdoor delivery check [--online] [--plans] [--json]` (REQ-DELIV-001 to -006, -065 to -067).
 *
 * Offline it reads the delivery file, looks whether the files it names are in the project, and reads
 * which repository the folder comes from. With --online it also asks the user's code platform, with
 * read-only calls, for the visibility of the repository and the protection rules of each environment
 * that needs an approval, and the tracker for its automation rules. It writes nothing anywhere.
 *
 * Exit: 1 when there is a finding, even if something else could not be read; 2 when nothing was
 * found and something could not be measured, which includes an online check that read nothing, whatever
 * the file asks for, and an automation that no program may read until a person says that they saw it work; 0 when the file is complete. Complete does not mean that
 * it works: nothing was tried. What no version of this command can read (`not-checkable`) leaves the
 * code as it is, and is listed apart: it is for a person to look at, and it would otherwise make 0 impossible.
 */
import { buildCapabilities, pipelineOf } from './capabilities.mjs';
import { costNotes } from './costs.mjs';
import { loadKnownValues, loadPlanFacts, loadPlatforms } from './data.mjs';
import { isFile, isFolder } from './named-files.mjs';
import { pipelineFiles } from './pipeline-files.mjs';
import { readOnline } from './online.mjs';
import { remotesOf } from './remotes.mjs';
import { settingIn } from './settings.mjs';
import { readTenant, tenantFile } from './tenant.mjs';

/** The plan facts about the vendors this project names. */
function factsFor(t, facts) {
  const used = new Set([t.tracker?.provider, t.forge?.provider].filter(Boolean));
  return facts.filter((f) => used.has(f.provider)).map(({ id, statement, source, readOn }) => ({ id, statement, source, readOn }));
}

/** Keys that are in the file and that this version does nothing with. A person must not think it does. */
function ignoredKeys(t) {
  const inside = (p, o) => Object.keys(o ?? {}).map((k) => `${p}.${k}`);
  return [
    ...inside('tasks', t.tasks).filter((k) => k !== 'tasks.overlap'), // `pick` uses that one
    ...inside('limits', t.limits).filter((k) => k !== 'limits.modelUsdPerRun'), // `start` uses that one
    ...inside('extra', t.extra), ...t.environments.flatMap((e, i) => inside(`environments.${i}.extra`, e.extra)),
  ];
}

export function verdictOf({ problems = [], capabilities = [], unreadable = false, notRead = null }) {
  if (unreadable) return { exitCode: 2, verdict: 'could-not-measure' };
  if (problems.length || capabilities.some((c) => c.finding)) return { exitCode: 1, verdict: 'findings' };
  if (notRead || capabilities.some((c) => c.state === 'could-not-measure')) return { exitCode: 2, verdict: 'could-not-measure' };
  return { exitCode: 0, verdict: 'complete' };
}

/** The report of `check`, as data. `ctx` is { root, kernel, env, http }. */
export async function check(ctx, { online = false } = {}) {
  const read = readTenant(ctx.root, ctx.kernel);
  const t = read.tenant;
  const base = { command: 'check', format: 1, file: tenantFile(ctx.root), mode: online ? 'online' : 'offline', tenant: t?.tenant ?? null };
  const nothing = { asked: null, notRead: null, capabilities: [], notCheckable: [], ignored: [], costs: [], planFacts: [], reads: [] };
  if (!t) return { ...base, ...verdictOf(read), problems: read.problems, ...nothing };

  const facts = loadPlanFacts();
  const platforms = loadPlatforms();
  const reading = online ? await readOnline(t, ctx) : null;
  const files = { isFile: (p) => isFile(ctx.root, p), isFolder: (p) => isFolder(ctx.root, p) };
  const capabilities = buildCapabilities(t, { platforms, facts, known: loadKnownValues(), files, remotes: remotesOf(ctx.root, ctx.kernel), online: reading, pipelines: pipelineFiles(ctx.root, t, ctx.kernel), releasesFrom: settingIn(ctx.root, ctx.kernel, 'releasesFrom'),
    seen: settingIn(ctx.root, ctx.kernel, 'automationsSeen'), today: new Date((ctx.now ?? Date.now)()).toISOString().slice(0, 10) });
  return {
    ...base,
    ...verdictOf({ capabilities, notRead: reading?.notRead ?? null }),
    problems: [],
    asked: reading?.asked ?? null,
    notRead: reading?.notRead ?? null,
    capabilities,
    notCheckable: capabilities.filter((c) => c.state === 'not-checkable').map((c) => c.id),
    ignored: ignoredKeys(t),
    costs: costNotes(t, { platforms, pipeline: pipelineOf(t, platforms), isPrivate: reading?.private ?? null }),
    planFacts: factsFor(t, facts),
    reads: reading?.reads ?? [],
  };
}
