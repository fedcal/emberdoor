/**
 * The `emberdoor doctor` lines added by ROADMAP M07: hook integrity, MCP server health, hook
 * coexistence and rule files, plus the M17 connector-tier line (lib/connector-tiers.mjs). Each returns `{status, label, detail}` where status is one of
 *
 *   ok    measured, nothing to report
 *   fail  measured, defect found                       -> exit 1
 *   cnm   could not measure (printed `could-not-measure`) -> exit 2 when nothing failed
 *   note  measured, worth knowing, not a defect        -> exit code unchanged
 *
 * Overlaps and rule-file findings are notes: sharing an event with another plugin is
 * coexistence, and a third-party rule file (for example `~/.claude/rules/common/`) is allowed to
 * load beside Emberdoor. What the operator needs is the list, not a red line.
 */

import { shown } from './write-rules.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { checkIntegrity } from './integrity.mjs';
import { declaredServers, probeServer } from './mcp-probe.mjs';
import { installedPlugins, isEmberdoor, hookOverlaps, ruleFileAgents, nameCollisions, isOwnPlugin } from './coexistence.mjs';
import { connectorTierCheck, defaultFiles } from './connector-tiers.mjs';
import { learnedName, refusals, unexplained } from './learning.mjs';
import { keyInGit, keyStatus } from './corrections-key.mjs';
import { relativeSetting } from './renamed-rules.mjs';
import { connectorDoctorChecks } from './connectors.mjs';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function pluginName(root) {
  try { return JSON.parse(fs.readFileSync(path.join(root, '.claude-plugin', 'plugin.json'), 'utf8')).name; } catch { return path.basename(root); }
}

function integrityCheck(roots) {
  const results = roots.map(({ name, root }) => ({ name, ...checkIntegrity(root) })).filter((r) => r.status !== 'no-hooks');
  const lines = (status) => results.filter((r) => r.status === status)
    .flatMap((r) => r.problems.map((p) => `${r.name}/${p.file}: ${p.message}`));
  if (results.some((r) => r.status === 'drift')) {
    return { status: 'fail', label: 'hook integrity: drift — a file the hooks run or read changed since its manifest was written', detail: [...lines('drift'), ...lines('could-not-measure')].join('\n') };
  }
  if (results.some((r) => r.status === 'could-not-measure')) {
    return { status: 'cnm', label: 'hook integrity: could-not-measure', detail: lines('could-not-measure').join('\n') };
  }
  if (!results.length) return { status: 'cnm', label: 'hook integrity: could-not-measure — no plugin with hooks found' };
  return { status: 'ok', label: `hook integrity: match (${results.map((r) => `${r.name}: ${r.files} files, ${r.entries} entries`).join('; ')})` };
}

async function mcpChecks(pluginRoot, projectRoot, results = []) {
  const { servers, error } = declaredServers(pluginRoot, projectRoot);
  if (error) return [{ status: 'cnm', label: `MCP server: could-not-measure — ${error}` }];
  const out = [];
  for (const server of servers) {
    const r = await probeServer(server);
    results.push({ name: server.name, ...r });
    const name = `MCP server "${server.name}"`;
    if (r.status === 'healthy') out.push({ status: 'ok', label: `${name} answers: ${plural(r.tools.length, 'tool', 'tools')}`, detail: r.tools.join(', ') });
    else if (r.status === 'unhealthy') out.push({ status: 'fail', label: `${name}: unhealthy — ${r.reason}` });
    else out.push({ status: 'cnm', label: `${name}: could-not-measure — ${r.reason}` });
  }
  return out;
}

function coexistenceCheck(ctx) {
  const r = hookOverlaps(ctx);
  if (r.status === 'could-not-measure') {
    return { status: 'cnm', label: `hook coexistence: could-not-measure — ${r.reason}`, detail: r.overlaps.join('\n') };
  }
  if (r.overlaps.length) {
    const n = r.overlaps.length;
    return {
      status: 'note',
      label: `${n} hook event${n === 1 ? ' overlaps' : 's overlap'} with other plugins or settings — each runs; check they agree`,
      detail: r.overlaps.join('\n'),
    };
  }
  return {
    status: 'ok',
    label: `no hook event overlaps another plugin or settings layer (${plural(r.otherPlugins, 'other plugin', 'other plugins')} read)`,
  };
}

/**
 * The file that keeps deleted rules deleted (M102). No line when the project has none. Unreadable, no
 * correction can become a rule; with a hash nobody can explain, something may be silencing a correction.
 */
export function refusalChecks(root) {
  const r = refusals(root);
  if (r.status === 'absent') return [];
  if (r.status === 'could-not-measure') return [{ status: 'cnm', label: `refused rules: could-not-measure — ${r.reason}; until it is repaired no repeated correction becomes a rule` }];
  const odd = unexplained(root);
  if (!odd.length) return [{ status: 'ok', label: `${plural(r.entries.length, 'rule', 'rules')} learned from repeated corrections, each with its trace` }];
  return [{
    status: 'note', label: `${plural(odd.length, 'refused rule', 'refused rules')} with no trace of the rule: not in the facts, not written on this machine, not in the git history`,
    detail: `${odd.map((e) => `${shown(e.fact ?? 'no fact named')}, ${shown(e.on ?? 'no date')}, ${e.words.slice(0, 12)}`).join('\n')}\nIf nobody here refused it, remove the line from ${learnedName(root)}.`,
  }];
}

/**
 * The key that tells the sessions of this computer (lib/corrections-key.mjs). While the learning is off nothing
 * depends on it, so only a key that git has or could take, and a relative setting, are named.
 */
export function learningKeyChecks({ learning } = {}) {
  const k = keyStatus();
  const git = keyInGit(k.file);
  const relative = relativeSetting();
  const out = [];
  if (!k.ignored) {
    out.push({
      status: 'note', label: `repeated corrections: ${k.file} has no .gitignore beside it: if that folder is kept in git, the key can reach a commit`,
      detail: 'The next correction writes one.',
    });
  }
  if (git.tracked === 'yes') {
    out.push({
      status: 'note', label: `repeated corrections: git tracks ${k.file}: whoever has that repository has the key`,
      detail: `Run git -C "${git.dir}" rm --cached ${git.name} and commit, then delete the key: the count starts again. To delete it is not enough: git would take the new one.`,
    });
  }
  if (git.tracked === 'unknown') out.push({ status: 'cnm', label: `repeated corrections: could-not-measure — git did not say whether it tracks ${k.file}` });
  if (relative) {
    out.push({
      status: 'note', label: `CLAUDE_CONFIG_DIR is a relative path (${shown(relative)}): it names another folder in each place a command starts from`,
      detail: 'Set it to a full path. Until then the learning from corrections keeps its key in ~/.claude, and `emberdoor migrate` does not write your own settings.',
    });
  }
  if (!(learning?.correctionSessions > 0)) return out;
  if (k.status === 'ok') return [...out, { status: 'ok', label: 'the sessions of this computer can be counted for repeated corrections' }];
  if (k.status === 'absent') return [...out, { status: 'ok', label: 'repeated corrections: no session counted yet on this computer; the first correction makes the key' }];
  const then = k.status === 'short' ? 'the next correction replaces it, and the count starts again' : 'until it is repaired no session counts; the sessions already stored are kept';
  return [...out, { status: 'cnm', label: `repeated corrections: could-not-measure — ${k.reason}; ${then}` }];
}

/**
 * The two gates of emberdoor-marketing are off until the project declares what they watch, and a wrong
 * declaration is as silent as none: one line says which it is. No line where there is nothing of marketing.
 */
export function marketingGateChecks({ marketing } = {}, root) {
  if (marketing === undefined && !fs.existsSync(path.join(root, 'marketing'))) return [];
  const copy = marketing?.paths?.copy;
  const sends = marketing?.outbound?.requireApproval;
  const wrong = [];
  let copyState = 'off (no marketing.paths.copy)';
  if (copy !== undefined) {
    const folders = Array.isArray(copy) ? copy.filter((p) => typeof p === 'string' && fs.existsSync(path.resolve(root, p.replace(/\/\*\*.*$/, '')))) : [];
    if (!Array.isArray(copy) || folders.length !== copy.length || !copy.length) wrong.push('marketing.paths.copy must list folders that exist');
    copyState = marketing.copyGuard === false ? 'switched off' : `${folders.length} folder(s)`;
  }
  let sendState = 'off (no marketing.outbound.requireApproval)';
  if (sends !== undefined) {
    const lists = sends && typeof sends === 'object' && !Array.isArray(sends) ? Object.values(sends) : [];
    const good = lists.filter((l) => Array.isArray(l) && l.length && l.every((t) => typeof t === 'string' && t.startsWith('mcp__')));
    if (!lists.length || good.length !== lists.length) wrong.push('marketing.outbound.requireApproval must be {"<channel>": ["mcp__…"]}');
    sendState = `${good.flat().length} tool(s); any other send is not watched by it`;
  }
  const said = `copy ${copyState}; send approval ${sendState}`;
  if (wrong.length) return [{ status: 'note', label: `marketing gates, wrong declaration: ${wrong.join('; ')} (${said})` }];
  return [{ status: 'ok', label: `marketing gates, with emberdoor-marketing enabled: ${said}` }];
}

function ruleCheck(ctx) {
  const r = ruleFileAgents(ctx);
  if (!r.files.length) return { status: 'ok', label: `no rule files found (looked in ${r.dirs.join(', ')})` };
  if (r.missing.length) {
    return {
      status: 'note',
      label: 'rule files name agents that are not installed — a rule that routes work to them will not find them',
      detail: r.missing.map((m) => `${m.file}: ${m.names.join(', ')}`).join('\n'),
    };
  }
  const n = r.files.length;
  return { status: 'ok', label: n === 1 ? '1 rule file loads beside Emberdoor; every agent it names is installed' : `${n} rule files load beside Emberdoor; every agent they name is installed` };
}

/** One `name-collision` line per name (M103): two assets with one name, and the user picks blind. */
function nameChecks({ inventory, ...ctx }) {
  let found;
  try { found = nameCollisions(ctx); } catch (e) {
    return [{ status: 'cnm', label: `name-collision: could-not-measure — ${e.message}` }];
  }
  const notes = found.shared.map((c) => ({
    status: 'note',
    label: `name-collision: "${c.name}" is ${c.emberdoor.join(' and ')} and also ${c.others.length === 1 ? 'something else' : `${c.others.length} other things`}`,
    detail: [...c.others, `Use the full name, ${c.emberdoor[0].split(' ')[0]}, when you want Emberdoor's.`].join('\n'),
  }));
  const blind = [...(['ok', 'absent'].includes(inventory.status) ? [] : [inventory.reason]), ...(inventory.pathless ?? []), ...found.unread];
  if (blind.length) return [...notes, { status: 'cnm', label: `name-collision: could-not-measure — ${blind.join('; ')}` }];
  if (notes.length) return notes;
  return [{ status: 'ok', label: 'no other installed skill, command or agent has the name of an Emberdoor one (built-in commands are not compared)' }];
}

/**
 * @param {{pluginRoot: string, projectRoot: string, home: string, enabled: Set<string>|null}} opts
 */
export async function coexistenceChecks({ pluginRoot, projectRoot, home, enabled, cfg = {} }) {
  const emberdoorName = pluginName(pluginRoot);
  const inventory = installedPlugins(home, projectRoot, enabled);
  const emberdoorRoots = [{ name: emberdoorName, root: pluginRoot }];
  for (const p of inventory.plugins) {
    if (isEmberdoor(p.name) && p.name !== emberdoorName && fs.existsSync(p.root)) emberdoorRoots.push({ name: p.name, root: p.root });
  }
  const pluginRoots = [...emberdoorRoots, ...inventory.plugins.filter((p) => !isEmberdoor(p.name))];
  // In a source checkout the sibling Emberdoor plugins sit next to this one; their agents count too.
  const parent = path.dirname(pluginRoot);
  for (const name of fs.readdirSync(parent)) {
    const root = path.join(parent, name);
    if (root !== pluginRoot && fs.existsSync(path.join(root, '.claude-plugin', 'plugin.json'))) pluginRoots.push({ name: pluginName(root), root });
  }
  const probed = [];
  return [
    integrityCheck(emberdoorRoots),
    ...(await mcpChecks(pluginRoot, projectRoot, probed)),
    // M17: Tier 1 from the healthy servers just probed, Tier 2 tools and whether the gate holds.
    connectorTierCheck({ results: probed, cfg, ...defaultFiles(pluginRoot) }),
    // M70: which catalogue connectors are configured, read from names alone.
    ...connectorDoctorChecks({ pluginRoot, projectRoot, home, cfg }),
    coexistenceCheck({ pluginRoot, emberdoorName, inventory, home, projectRoot }),
    ruleCheck({ home, projectRoot, pluginRoots }),
    ...nameChecks({ inventory, home, projectRoot, emberdoorRoots: emberdoorRoots.filter((p) => p.root === pluginRoot || isOwnPlugin(p)), otherPlugins: inventory.plugins.filter((p) => !isOwnPlugin(p)) }),
  ];
}
