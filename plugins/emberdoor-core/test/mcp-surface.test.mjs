// What the MCP tools of the plugins cost, in `emberdoor tokens` and in `emberdoor tokens --budget` (M88, M108).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { mcpLines, mcpSurface } from '../lib/mcp-surface.mjs';
import { measureMcp, overheadExit, renderOverhead } from '../lib/token-overhead.mjs';

const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(CORE, 'bin', 'emberdoor.mjs');
const tmp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-surface-')));
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };

const TOOL = { name: 'look', description: 'Looks.', inputSchema: { type: 'object' } };
const ANSWERS = (tools) => `process.stdin.once('data', () => {
  console.log(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { instructions: 'Ask me.' } }));
  console.log(JSON.stringify({ jsonrpc: '2.0', id: 2, result: { tools: ${JSON.stringify(tools)} } }));
});`;

/** A plugins folder: `{ name: source of its server, or null for a plugin with no server }`. */
function plugins(servers) {
  const dir = tmp();
  for (const [name, source] of Object.entries(servers)) {
    put(path.join(dir, name, '.claude-plugin', 'plugin.json'), JSON.stringify({ name }));
    if (source === null) continue;
    put(path.join(dir, name, '.mcp.json'), JSON.stringify({ mcpServers: { s: { command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/server.mjs'] } } }));
    put(path.join(dir, name, 'server.mjs'), source);
  }
  return dir;
}

test('the figure is counted by plugin from what the server answers, and the part loaded at session start is told apart', async () => {
  const s = await mcpSurface({ root: tmp(), pluginsDir: plugins({ p: ANSWERS([TOOL]), q: null }) });
  assert.equal(s.tools, 1);
  assert.deepEqual(s.unread, []);
  assert.deepEqual(s.byPlugin.map((p) => [p.plugin, p.tools, p.tokens]), [['p', 1, s.tokens]]);
  assert.ok(s.tokens >= Math.ceil((TOOL.name + TOOL.description + JSON.stringify(TOOL.inputSchema)).length / 4), `${s.tokens}`);
  assert.ok(s.startup > 0 && s.startup < s.tokens + 20, `${s.startup}`);
  const longer = await mcpSurface({ root: tmp(), pluginsDir: plugins({ p: ANSWERS([{ ...TOOL, description: 'x'.repeat(400) }]) }) });
  assert.ok(longer.tokens >= s.tokens + 95, 'a longer description costs more');
  assert.equal(longer.startup, s.startup, 'and not at session start');
});

test('a plugin that is off costs zero, and its server is not started', async () => {
  const proof = path.join(tmp(), 'started');
  const dir = plugins({ p: `import fs from 'node:fs'; fs.writeFileSync(${JSON.stringify(proof)}, ''); ${ANSWERS([TOOL])}` });
  const off = await mcpSurface({ root: tmp(), pluginsDir: dir, enabled: new Set(['q']) });
  assert.deepEqual([off.tokens, off.startup, off.tools], [0, 0, 0]);
  assert.ok(!fs.existsSync(proof));
  assert.ok((await mcpSurface({ root: tmp(), pluginsDir: dir, enabled: new Set(['p']) })).tokens > 0);
  assert.ok(fs.existsSync(proof));
});

test('a server that gives no list is could-not-measure by name, exit 2, never a smaller total', async () => {
  const cases = { silent: 'setInterval(() => {}, 1000);', stops: 'process.exit(3);', odd: "process.stdin.once('data', () => console.log('{\"id\":2,\"result\":{}}'));" };
  for (const [name, source] of Object.entries(cases)) {
    const pluginsDir = plugins({ [name]: source, good: ANSWERS([TOOL]) });
    const surface = await mcpSurface({ root: tmp(), pluginsDir, timeoutMs: 1500 });
    assert.deepEqual(surface.unread.map((u) => u.plugin), [name]);
    assert.match(mcpLines(surface).join('\n'), new RegExp(`could not measure: ${name}\\b`));
  }
  const m = await measureMcp(tmp(), { pluginsDir: plugins({ stops: cases.stops }) });
  assert.equal(m.status, 'could-not-measure');
  const within = { status: 'within' };
  assert.equal(overheadExit({ eager: within, recall: within, mcp: m }), 2);
  assert.equal(overheadExit({ eager: within, recall: within, mcp: { status: 'reported' } }), 0);
  assert.equal(overheadExit({ eager: { status: 'over' }, recall: within, mcp: m }), 1);
});

test('emberdoor tokens and its budget print the tools of the plugins a project enables, and none of one it does not', () => {
  const root = tmp();
  const enable = (...names) => put(path.join(root, '.claude', 'settings.json'), JSON.stringify({ enabledPlugins: Object.fromEntries(names.map((n) => [`${n}@emberdoor`, true])) }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|EMBERDOOR)_/.test(k)));
  const run = (...args) => spawnSync(process.execPath, [CLI, 'tokens', ...args], { cwd: root, encoding: 'utf8', env: { ...env, HOME: root, USERPROFILE: root, EMBERDOOR_PROJECT_DIR: root } });
  put(path.join(root, '.git', 'HEAD'), 'ref: refs/heads/main\n');

  enable('emberdoor-core', 'emberdoor-graph');
  assert.match(run().stdout, /MCP tool descriptions +~\d+ tokens in \d+ tools: emberdoor-core ~\d+, emberdoor-graph ~[1-9]\d*/);
  const { mcp } = JSON.parse(run('--budget', '--enabled', '--json').stdout);
  assert.equal(mcp.byPlugin.find((p) => p.plugin === 'emberdoor-graph').tools, 7);

  enable('emberdoor-core');
  assert.doesNotMatch(run().stdout, /emberdoor-graph/);
  const report = JSON.parse(run('--budget', '--enabled', '--json').stdout);
  assert.deepEqual(report.mcp.byPlugin.map((p) => p.plugin), ['emberdoor-core']);
  assert.match(renderOverhead(report), /MCP tools, no ceiling +~\d+ tokens in \d+ tools/);
});
