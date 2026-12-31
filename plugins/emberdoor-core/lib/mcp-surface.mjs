/**
 * What the MCP servers of the enabled plugins cost a session: each server is started as its `.mcp.json`
 * declares it and asked for its tools, so the text counted is the text a client receives.
 *
 *   tokens    names, descriptions and schemas of every tool
 *   startup   the part Claude Code loads at the start of a session by default, the tool names and the
 *             server instructions; it loads a definition when it needs one, unless tool search is off
 *             (https://code.claude.com/docs/en/mcp, "Scale with MCP tool search", read 2026-12-31)
 *
 * Tokens are an estimate at ~4 characters each. lib/mcp-probe.mjs answers "is it healthy" for `doctor` and
 * gives only the names of the tools.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { estimateTokens } from './emberdoor.mjs';
import { PROBE_TIMEOUT_MS, declaredServers } from './mcp-probe.mjs';
import { defaultPluginsDir, pluginRoots } from './plugins.mjs';

const MESSAGES = [
  { id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'emberdoor-tokens', version: '1' } } },
  { method: 'notifications/initialized' },
  { id: 2, method: 'tools/list', params: {} },
].map((m) => `${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`).join('');

/** `{ tools, instructions }`, or `{ reason }`. Never rejects. */
function askTools(server, timeoutMs) {
  return new Promise((resolve) => {
    const child = spawn(server.command, server.args, { env: { ...process.env, ...server.env }, stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
    const finish = (answer) => { clearTimeout(timer); child.kill(); resolve(answer); };
    const timer = setTimeout(() => finish({ reason: `no answer within ${timeoutMs / 1000} s` }), timeoutMs);
    let pending = '';
    let instructions = '';
    child.on('error', (e) => finish({ reason: `could not start: ${e.code ?? e.message}` }));
    child.on('close', () => finish({ reason: 'it stopped before listing its tools' }));
    child.stdin.on('error', () => { /* 'close' reports it */ });
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      const lines = (pending + chunk).split('\n');
      pending = lines.pop();
      for (const line of lines) {
        let m;
        try { m = JSON.parse(line); } catch { continue; }
        if (m?.id === 1) instructions = String(m.result?.instructions ?? '');
        if (m?.id === 2) finish(Array.isArray(m.result?.tools) ? { tools: m.result.tools, instructions } : { reason: 'it gave no list of tools' });
      }
    });
    child.stdin.write(MESSAGES);
  });
}

/** `{ tokens, startup, tools, byPlugin, unread }`; `enabled` is a Set of plugin names, or null for every plugin found. */
export async function mcpSurface({ root, pluginsDir = defaultPluginsDir(), enabled = null, timeoutMs = PROBE_TIMEOUT_MS }) {
  const byPlugin = [];
  const unread = [];
  for (const plugin of pluginRoots(pluginsDir)) {
    if ((enabled !== null && !enabled.has(plugin.name)) || !fs.existsSync(path.join(plugin.root, '.mcp.json'))) continue;
    const { servers = [], error } = declaredServers(plugin.root, root);
    if (error) unread.push({ plugin: plugin.name, reason: error });
    for (const server of servers) {
      const { tools, instructions, reason } = await askTools(server, timeoutMs);
      if (reason) { unread.push({ plugin: plugin.name, reason }); continue; }
      const names = tools.map((t) => `mcp__plugin_${plugin.name}_${server.name}__${t.name}`).join('\n');
      byPlugin.push({
        plugin: plugin.name, tools: tools.length,
        tokens: estimateTokens(JSON.stringify(tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })))),
        startup: estimateTokens(`${names}\n${instructions}`),
      });
    }
  }
  byPlugin.sort((a, b) => b.tokens - a.tokens || a.plugin.localeCompare(b.plugin));
  const sum = (key) => byPlugin.reduce((n, p) => n + p[key], 0);
  return { tokens: sum('tokens'), startup: sum('startup'), tools: sum('tools'), byPlugin, unread };
}

/** The lines both reports print. With a server that did not answer there is no total, only its name and the reason. */
export function mcpLines({ tokens, startup, tools, byPlugin, unread }) {
  if (unread.length) return [`could not measure: ${unread.map((u) => `${u.plugin} (${u.reason})`).join(', ')}`];
  if (!tools) return ['~0 tokens: no plugin counted here has an MCP server'];
  return [
    `~${tokens} tokens in ${tools} tools: ${byPlugin.map((p) => `${p.plugin} ~${p.tokens}`).join(', ')} [estimated]`,
    `at session start Claude Code loads ~${startup} of names and instructions, and a description when it needs one, unless tool search is off`,
  ];
}
