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

import fs from 'node:fs';
import path from 'node:path';
import { checkIntegrity } from './integrity.mjs';
import { declaredServers, probeServer } from './mcp-probe.mjs';
import { installedPlugins, isEmberdoor, hookOverlaps, ruleFileAgents } from './coexistence.mjs';
import { connectorTierCheck, defaultFiles } from './connector-tiers.mjs';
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
  const unread = r.unread.length ? `not read (their hooks are not loaded either):\n${r.unread.join('\n')}` : '';
  if (r.status === 'could-not-measure') {
    return { status: 'cnm', label: `hook coexistence: could-not-measure — ${r.reason}`, detail: [...r.overlaps, unread].filter(Boolean).join('\n') };
  }
  if (r.overlaps.length) {
    const n = r.overlaps.length;
    return {
      status: 'note',
      label: `${n} hook event${n === 1 ? ' overlaps' : 's overlap'} with other plugins or settings — each runs; check they agree`,
      detail: [...r.overlaps, unread].filter(Boolean).join('\n'),
    };
  }
  return {
    status: 'ok',
    label: `no hook event overlaps another plugin or settings layer (${plural(r.otherPlugins, 'other plugin', 'other plugins')} read)`,
    detail: unread,
  };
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
  ];
}
