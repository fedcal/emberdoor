#!/usr/bin/env node
/**
 * Generates the schema tables, server facts and error captures of reference/mcp.md (EN and IT) by
 * starting plugins/emberdoor-core/mcp/server.mjs over stdio and asking it: initialize, tools/list,
 * resources/list, and a fixed set of malformed calls whose replies are pasted verbatim.
 *
 *   node site/scripts/gen-mcp.mjs           rewrite the blocks
 *   node site/scripts/gen-mcp.mjs --check   exit 1 if a committed block is out of date
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CORE, fence, run, table } from './lib/b3.mjs';

const SERVER = path.join(CORE, 'mcp', 'server.mjs');
const project = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-mcp-'));
fs.mkdirSync(path.join(project, '.git'));

/** Send newline-delimited JSON-RPC lines, return the parsed replies in order. */
function talk(lines) {
  const r = spawnSync(process.execPath, [SERVER], {
    input: lines.join('\n') + '\n', encoding: 'utf8', timeout: 15000,
    env: { ...process.env, EMBERDOOR_PROJECT_DIR: project, CLAUDE_PROJECT_DIR: project },
  });
  if (r.status !== 0) throw new Error(`mcp server exited ${r.status}: ${r.stderr}`);
  return r.stdout.trim().split('\n').map((l) => JSON.parse(l));
}
const rpc = (id, method, params) => JSON.stringify({ jsonrpc: '2.0', id, method, params });

const [init, tools, resources] = talk([
  rpc(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'docs', version: '0' } }),
  rpc(2, 'tools/list', {}),
  rpc(3, 'resources/list', {}),
]);

const probes = [
  ['tools/call, unknown tool', rpc(10, 'tools/call', { name: 'no_such_tool', arguments: {} })],
  ['tools/call, `memory_search` without the required `query`', rpc(11, 'tools/call', { name: 'memory_search', arguments: {} })],
  ['tools/call, `memory_search` with `limit: 99` and a wrong `type`', rpc(12, 'tools/call', { name: 'memory_search', arguments: { query: 'x', limit: 99, type: 'nope' } })],
  ['tools/call, `runbook_get` with an unknown slug', rpc(13, 'tools/call', { name: 'runbook_get', arguments: { slug: 'missing' } })],
  ['tools/call, `contract_validate` with neither `data` nor `path`', rpc(14, 'tools/call', { name: 'contract_validate', arguments: { schema: 'finding.v1' } })],
  ['resources/read, unknown URI', rpc(15, 'resources/read', { uri: 'emberdoor://nope' })],
  ['unknown method', rpc(16, 'no/such', {})],
  ['a line that is not JSON', '{'],
  ['valid JSON that is not a request object', '1'],
];
const replies = talk(probes.map((p) => p[1]));
const compact = (o) => JSON.stringify(o);
const probeBlock = replies.map((rep, i) => `${probes[i][0]}\n  -> ${compact(rep)}`).join('\n\n');
// Strip the throwaway path from any reply.
const scrub = (s) => s.split(project).join('<project>');

const typeOf = (p) => (Array.isArray(p.type) ? p.type.join(' or ') : p.type) + (p.type === 'array' && p.items ? `<${p.items.type}>` : '');
const limits = (p) => {
  const out = [];
  if (p.enum) out.push(p.enum.map((v) => `\`${v}\``).join(' \\| '));
  if (p.minLength !== undefined || p.maxLength !== undefined) out.push(`length ${p.minLength ?? 0}–${p.maxLength ?? '∞'}`);
  if (p.minimum !== undefined || p.maximum !== undefined) out.push(`${p.minimum ?? '−∞'}–${p.maximum ?? '∞'}`);
  return out.join('; ') || '—';
};

const H = {
  en: { field: 'Field', type: 'Type', req: 'Required', limits: 'Allowed / limits', desc: 'Description', yes: 'yes', no: 'no', none: 'No input.', tool: 'Tool', hint: 'Annotations', required: 'Required input' },
  it: { field: 'Campo', type: 'Tipo', req: 'Obbligatorio', limits: 'Valori / limiti', desc: 'Descrizione', yes: 'sì', no: 'no', none: 'Nessun input.', tool: 'Strumento', hint: 'Annotazioni', required: 'Input obbligatorio' },
};

function toolTable(tool, lang) {
  const h = H[lang];
  const props = Object.entries(tool.inputSchema.properties ?? {});
  if (!props.length) return h.none;
  const req = new Set(tool.inputSchema.required ?? []);
  return table([h.field, h.type, h.req, h.limits, h.desc],
    props.map(([k, p]) => [`\`${k}\``, `\`${typeOf(p)}\``, req.has(k) ? h.yes : h.no, limits(p), p.description ?? '—']));
}

function overview(lang) {
  const h = H[lang];
  const hints = (t) => Object.entries(t.annotations ?? {}).map(([k, v]) => `${k}=${v}`).join(', ');
  return table([h.tool, h.required, h.hint],
    tools.result.tools.map((t) => [`\`${t.name}\``, (t.inputSchema.required ?? []).map((r) => `\`${r}\``).join(', ') || '—', `\`${hints(t)}\``]));
}

function serverFacts() {
  const r = init.result;
  return fence(JSON.stringify({ protocolVersion: r.protocolVersion, capabilities: r.capabilities, serverInfo: r.serverInfo, instructions: r.instructions }, null, 2), 'json');
}

function resourcesBlock(lang) {
  const head = lang === 'it' ? ['URI', 'Nome', 'Tipo MIME'] : ['URI', 'Name', 'MIME type'];
  return table(head, resources.result.resources.map((r) => [`\`${r.uri}\``, r.name, `\`${r.mimeType}\``]));
}

const byName = Object.fromEntries(tools.result.tools.map((t) => [t.name, t]));
const toolBlocks = (lang) => Object.fromEntries(Object.keys(byName).map((n) => [`tool-${n}`, toolTable(byName[n], lang)]));

run({
  'reference/mcp.md': (lang) => ({
    server: serverFacts(),
    overview: overview(lang),
    resources: resourcesBlock(lang),
    errors: fence(scrub(probeBlock), 'text'),
    ...toolBlocks(lang),
  }),
});
fs.rmSync(project, { recursive: true, force: true });
