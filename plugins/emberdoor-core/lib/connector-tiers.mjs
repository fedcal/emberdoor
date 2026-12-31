/**
 * The `emberdoor doctor` connector-tier line (ROADMAP M17, section 4.10), built on the M07 MCP
 * probe: Tier 1 is "an MCP server is present and healthy", Tier 2 is every tool of such a server
 * that data/outward-tools.json classifies outward or irreversible, which the PreToolUse mcp__
 * gate must ask for. Returns one `{ status, label, detail }` in the doctor-checks vocabulary:
 *
 *   ok    the table reads, the gate is registered and on, and the healthy servers are listed
 *   fail  the gate is not registered on PreToolUse mcp__.*, or it is switched off
 *         (enforcement "off" or connectors.gate false) while a healthy server exposes Tier 2 tools
 *   cnm   the table is missing or malformed, or hooks.json cannot be read
 *   note  no healthy MCP server was measured (every check runs at Tier 0), or the gate is off
 *         and no measured server exposes a Tier 2 tool (doctor cannot see third-party servers)
 *
 * Only the servers the M07 probe can start are measured (emberdoor-core's own .mcp.json).
 * Third-party connector servers are not spawned by doctor; lib/connectors.mjs names them (M70).
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadOutwardTools, classifyTool, compileToolClasses } from './outward-tools.mjs';

export const GATE_MATCHER = 'mcp__.*';
export const GATE_SCRIPT = 'connector-gate.mjs';

/** True when hooks.json registers connector-gate.mjs on PreToolUse with the mcp__.* matcher. */
export function gateRegistered(hooksJsonFile) {
  let doc;
  try { doc = JSON.parse(fs.readFileSync(hooksJsonFile, 'utf8')); } catch (e) { return { error: `${hooksJsonFile}: ${e.code || e.message}` }; }
  const groups = Array.isArray(doc?.hooks?.PreToolUse) ? doc.hooks.PreToolUse : [];
  const ok = groups.some((g) => g?.matcher === GATE_MATCHER && (g.hooks || [])
    .some((h) => (h.args || []).some((a) => String(a).endsWith(`/hooks/${GATE_SCRIPT}`))));
  return { registered: ok };
}

/**
 * @param {{ results: Array<{name: string, status: string, tools?: string[]}>, cfg: object,
 *           tableFile: string, hooksJsonFile: string }} opts
 *   `results` are M07 probe results; tool names are bare (`memory_write`), and are qualified here
 *   as `mcp__<server>__<tool>` the way the runtime names them for a project-declared server.
 */
export function connectorTierCheck({ results, cfg, tableFile, hooksJsonFile }) {
  const t = loadOutwardTools(tableFile);
  if (t.error) return { status: 'cnm', label: 'connector tiers: could-not-measure — the Tier 2 table cannot be read', detail: t.error };
  const reg = gateRegistered(hooksJsonFile);
  if (reg.error) return { status: 'cnm', label: 'connector tiers: could-not-measure — hooks.json cannot be read', detail: reg.error };
  if (!reg.registered) {
    return { status: 'fail', label: `connector tiers: the Tier 2 gate is not registered (no PreToolUse "${GATE_MATCHER}" entry running ${GATE_SCRIPT})` };
  }
  const overrides = compileToolClasses(cfg?.connectors?.toolClasses);
  const healthy = (results || []).filter((r) => r.status === 'healthy');
  if (!healthy.length) {
    return { status: 'note', label: 'connector tiers: no healthy MCP server measured — checks run at Tier 0; Tier 2 calls through any connector are still gated' };
  }
  const rows = healthy.map((r) => {
    const counts = { local: 0, read: 0, outward: 0, irreversible: 0 };
    for (const tool of r.tools || []) counts[classifyTool(`mcp__${r.name}__${tool}`, t.table, overrides).class] += 1;
    return { name: r.name, ...counts };
  });
  const tier2 = rows.reduce((n, r) => n + r.outward + r.irreversible, 0);
  const detail = rows.map((r) => `${r.name}: Tier 1 reads ${r.read}, local ${r.local}, Tier 2 outward ${r.outward}, irreversible ${r.irreversible}`).join('\n');
  const off = cfg?.enforcement === 'off' ? 'enforcement is "off"' : cfg?.connectors?.gate === false ? 'connectors.gate is false' : null;
  if (off && tier2) return { status: 'fail', label: `connector tiers: ${tier2} Tier 2 tool(s) exposed while the gate is off (${off})`, detail };
  if (off) {
    // Only Emberdoor's own server is probed: no Tier 2 tool among the measured servers says nothing
    // about a third-party connector the user configured, which would now run ungated.
    return { status: 'note', label: `connector tiers: the Tier 2 gate is off (${off}); no measured server exposes a Tier 2 tool, but doctor does not start third-party connector servers, so any of them runs ungated`, detail };
  }
  return {
    status: 'ok',
    label: `connector tiers: Tier 1 available through ${healthy.length} healthy server(s); ${tier2} Tier 2 tool(s), each gated with ask`,
    detail,
  };
}

export const defaultFiles = (pluginRoot) => ({
  tableFile: path.join(pluginRoot, 'data', 'outward-tools.json'),
  hooksJsonFile: path.join(pluginRoot, 'hooks', 'hooks.json'),
});
