/**
 * Spawn a plugin's MCP server exactly as its `.mcp.json` declares it and ask it for its tools
 * (ROADMAP M07, idea 5 of §4.3). Reused by later `doctor` lines that need "present and healthy".
 *
 * Statuses:
 *   healthy            — `initialize` and `tools/list` both answered; `tools` lists the names.
 *   unhealthy          — the server started and then exited, or answered with an error or with
 *                        something that is not a tools list. That is a defect: FAIL.
 *   could-not-measure  — no `.mcp.json`, the server script or command is missing, or no answer
 *                        arrived within the timeout. Nothing was learned about the server.
 *
 * The probe sends only `initialize`, `notifications/initialized` and `tools/list`; the Emberdoor
 * server writes nothing to disk for those, so `doctor` stays free of side effects.
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

export const PROBE_TIMEOUT_MS = 5000;
const SCRIPT = /\.(mjs|cjs|js)$/;
const PROTOCOL = '2025-06-18';

function substitute(value, vars) {
  return String(value).replace(/\$\{([A-Z_]+)\}/g, (all, name) => (name in vars ? vars[name] : all));
}

/** The servers a plugin declares, with variables resolved. */
export function declaredServers(pluginRoot, projectRoot) {
  const file = path.join(pluginRoot, '.mcp.json');
  if (!fs.existsSync(file)) return { error: `no .mcp.json in ${pluginRoot}` };
  let cfg;
  try { cfg = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return { error: `.mcp.json does not parse: ${e.message}` }; }
  const vars = { CLAUDE_PLUGIN_ROOT: pluginRoot, CLAUDE_PROJECT_DIR: projectRoot };
  const servers = Object.entries(cfg?.mcpServers || {}).map(([name, s]) => ({
    name,
    command: s.command === 'node' ? process.execPath : substitute(s.command, vars),
    args: (s.args || []).map((a) => substitute(a, vars)),
    env: Object.fromEntries(Object.entries(s.env || {}).map(([k, v]) => [k, substitute(v, vars)])),
  }));
  return { servers };
}

/** Probe one resolved server. Never rejects. */
export function probeServer(server, { timeoutMs = PROBE_TIMEOUT_MS } = {}) {
  const missing = server.args.find((a) => SCRIPT.test(a) && !fs.existsSync(a));
  if (missing) return Promise.resolve({ status: 'could-not-measure', reason: `server script not found at ${missing}` });

  return new Promise((resolve) => {
    let settled = false;
    let out = '';
    let err = '';
    const child = spawn(server.command, server.args, {
      env: { ...process.env, ...server.env }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
    });
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { child.stdin.end(); } catch { /* already closed */ }
      child.kill();
      resolve(result);
    };
    const timer = setTimeout(() => finish({ status: 'could-not-measure', reason: `no answer within ${timeoutMs / 1000} s` }), timeoutMs);

    child.on('error', (e) => finish({ status: 'could-not-measure', reason: `could not start ${server.command}: ${e.code || e.message}` }));
    child.on('close', (code) => finish({
      status: 'unhealthy',
      reason: `exited with code ${code} before listing its tools${err.trim() ? `: ${err.trim().split('\n')[0]}` : ''}`,
    }));
    child.stderr.on('data', (d) => { err += d; });
    child.stdout.on('data', (d) => {
      out += d;
      for (const line of out.split('\n')) {
        let msg;
        try { msg = JSON.parse(line); } catch { continue; }
        if (msg.id === 1 && msg.error) finish({ status: 'unhealthy', reason: `initialize failed: ${msg.error.message}` });
        if (msg.id !== 2) continue;
        if (msg.error) return finish({ status: 'unhealthy', reason: `tools/list failed: ${msg.error.message}` });
        const tools = Array.isArray(msg.result?.tools) ? msg.result.tools.map((t) => t?.name).filter(Boolean) : null;
        return finish(tools ? { status: 'healthy', tools } : { status: 'unhealthy', reason: 'tools/list returned no tools array' });
      }
    });
    child.stdin.on('error', () => { /* the exit handler reports it */ });
    const send = (msg) => child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...msg })}\n`);
    send({ id: 1, method: 'initialize', params: { protocolVersion: PROTOCOL, capabilities: {}, clientInfo: { name: 'emberdoor-doctor', version: '1' } } });
    send({ method: 'notifications/initialized' });
    send({ id: 2, method: 'tools/list', params: {} });
  });
}
