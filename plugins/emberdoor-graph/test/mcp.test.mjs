/** REQ-GRAPH-008: read-only tools over stdio, with the cost of their descriptions held under a ceiling. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { project, graph, write, PLUGINS } from './helpers.mjs';

const PLUGIN = path.join(PLUGINS, 'emberdoor-graph');
const { mcpServers } = JSON.parse(fs.readFileSync(path.join(PLUGIN, '.mcp.json'), 'utf8'));
const { budget } = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'data', 'mcp-tools.json'), 'utf8'));
const SERVER = mcpServers.graph.args[0].replace('${CLAUDE_PLUGIN_ROOT}', PLUGIN);
const TREE = { 'a.mjs': '', 'b.mjs': "import './a.mjs';\n", 'c.mjs': "import './b.mjs';\n", 'd.mjs': '', 'x.md': '# One\n## Two\n' };

/** Starts the server as `.mcp.json` says, sends the messages, and gives the answers in order. */
function talk(root, ...messages) {
  const input = messages.map((m) => (typeof m === 'string' ? m : JSON.stringify({ jsonrpc: '2.0', ...m }))).join('\n');
  const r = spawnSync(process.execPath, [SERVER], { cwd: PLUGIN, input: `${input}\n`, encoding: 'utf8', timeout: 60_000, env: { ...process.env, CLAUDE_PROJECT_DIR: root } });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.split('\n').filter(Boolean).map((l) => JSON.parse(l));
}
const call = (root, name, args = {}) => {
  const [answer] = talk(root, { id: 1, method: 'tools/call', params: { name, arguments: args } });
  assert.ok(answer.result, JSON.stringify(answer));
  return { error: answer.result.isError === true, text: answer.result.content[0].text };
};
const built = (files = TREE) => { const root = project(files); assert.equal(graph(root, 'build').code, 0); return root; };
/** Every file of the project with its content. */
const snapshot = (root) => fs.readdirSync(root, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name)).sort().map((f) => [f, fs.readFileSync(f, 'utf8')]);

test('REQ-GRAPH-008: the seven tools are listed, each read-only, with a budget', () => {
  const [hello, list] = talk(project(TREE), { id: 1, method: 'initialize', params: {} }, { method: 'notifications/initialized' }, { id: 2, method: 'tools/list' });
  assert.equal(hello.result.serverInfo.name, 'emberdoor-graph');
  assert.deepEqual(list.result.tools.map((t) => t.name), ['importers', 'imports', 'impact', 'path', 'outline', 'find', 'status']);
  for (const t of list.result.tools) {
    assert.equal(t.annotations.readOnlyHint, true);
    assert.equal(t.inputSchema.type, 'object');
    assert.equal(t.inputSchema.additionalProperties, false);
    if (t.name !== 'status') assert.equal(t.inputSchema.properties.budget.type, 'integer', t.name);
  }
});

test('REQ-GRAPH-008: what a client receives stays under the ceiling', () => {
  const [hello, list] = talk(project(TREE), { id: 1, method: 'initialize', params: {} }, { id: 2, method: 'tools/list' });
  const size = Math.ceil((JSON.stringify(list.result.tools).length + hello.result.instructions.length) / 4);
  assert.ok(size <= budget, `${size} tokens against ${budget}`);
  assert.ok(size > budget / 2, `the ceiling is not a number nobody can reach: ${size}`);
});

test('REQ-GRAPH-008: each tool answers what the command answers, with the line that proves it', () => {
  const root = built();
  const same = (name, args, ...argv) => {
    const r = call(root, name, args);
    assert.equal(r.error, false, r.text);
    const [first, ...rest] = r.text.split('\n');
    assert.equal(first, `fresh: true  tree: ${root}`);
    assert.deepEqual(rest, graph(root, ...argv).lines, name);
    return r.text;
  };
  assert.match(same('importers', { file: 'a.mjs' }, 'importers', 'a.mjs'), /^b\.mjs:1 /m);
  same('imports', { file: 'b.mjs' }, 'imports', 'b.mjs');
  assert.match(same('impact', { files: ['a.mjs'] }, 'impact', 'a.mjs'), /^2 {2}c\.mjs:1 /m);
  same('impact', { files: ['a.mjs', 'b.mjs'], depth: 1 }, 'impact', 'a.mjs', 'b.mjs', '--depth', '1');
  same('path', { from: 'c.mjs', to: 'a.mjs' }, 'path', 'c.mjs', 'a.mjs');
  same('outline', { file: 'x.md' }, 'outline', 'x.md');
  same('find', { text: 'Two' }, 'find', 'Two');
  same('status', {}, 'status');
  assert.match(call(root, 'impact', { files: ['a.mjs'], budget: 1 }).text, /omitted \(budget 1\)/);
});

test('REQ-GRAPH-008: an answer has a ceiling when nobody gives one, and the project can set it', () => {
  const many = Object.fromEntries(Array.from({ length: 400 }, (_, i) => [`src/a-file-with-a-long-name-${i}.mjs`, "import './hub.mjs';\n"]));
  const root = built({ ...many, 'src/hub.mjs': '' });
  assert.match(call(root, 'importers', { file: 'src/hub.mjs' }).text, /omitted \(budget 1500\)/);
  write(root, '.emberdoor/config.json', '{"graph":{"queryBudget":60}}');
  graph(root, 'build');
  assert.match(call(root, 'importers', { file: 'src/hub.mjs' }).text, /omitted \(budget 60\)/);
});

test('REQ-GRAPH-008: no graph and a stale one are could-not-measure errors that name the build command', () => {
  const none = call(project(TREE), 'importers', { file: 'a.mjs' });
  assert.equal(none.error, true);
  assert.match(none.text, /^fresh: unknown .*\ncould not measure: there is no graph.*graph\.mjs" build/);
  const root = built();
  write(root, 'b.mjs', '');
  const stale = call(root, 'importers', { file: 'a.mjs' });
  assert.equal(stale.error, true);
  assert.match(stale.text, /^fresh: false .*\ncould not measure: .*b\.mjs/);
  assert.match(stale.text, /build --root/);
  assert.match(call(root, 'status').text, /^fresh: false .*\nSTALE/);
});

test('REQ-GRAPH-008: no tool writes a file', () => {
  const root = built();
  const before = snapshot(root);
  for (const [name, args] of [['importers', { file: 'a.mjs' }], ['imports', { file: 'b.mjs' }], ['impact', { files: ['a.mjs'] }], ['path', { from: 'c.mjs', to: 'a.mjs' }], ['outline', { file: 'x.md' }], ['find', { text: 'a' }], ['status', {}]]) call(root, name, args);
  assert.deepEqual(snapshot(root), before);
});

test('REQ-GRAPH-008: a file name is a name, never an option or standard input', () => {
  const root = built();
  for (const file of ['--live', '-', '--root', '--help']) {
    assert.match(call(root, 'importers', { file }).text, /no file matches/, file);
    assert.match(call(root, 'impact', { files: [file] }).text, /no file matches/, file);
  }
});

test('REQ-GRAPH-008: wrong arguments, tools and messages are refused, and the server goes on', () => {
  const root = built();
  for (const [name, args] of [['importers', {}], ['importers', { file: 3 }], ['importers', { file: '' }], ['importers', { file: 'a.mjs', root: '/' }], ['impact', { files: [] }], ['impact', { files: 'a.mjs' }], ['impact', { files: ['a.mjs'], depth: 0 }], ['find', { text: 'a', budget: '9' }], ['find', { text: 'x'.repeat(5000) }]]) {
    const r = call(root, name, args);
    assert.equal(r.error, true, JSON.stringify(args).slice(0, 80));
    assert.match(r.text, /^invalid arguments: /);
  }
  const answers = talk(root, 'not json', '[]', '7', { id: 1, method: 'tools/call', params: { name: 'constructor' } }, { id: 2, method: 'nothing' }, { id: 3, method: 'tools/call' }, { id: 4, method: 'ping' });
  assert.deepEqual(answers.map((a) => a.error?.code), [-32700, -32600, -32600, -32601, -32601, -32601, undefined]);
  assert.deepEqual(answers.at(-1).result, {});
});

test('a question of the model leaves no line in the query log, although the person keeps one', () => {
  const root = built({ ...TREE, '.emberdoor/config.local.json': JSON.stringify({ graph: { queryLog: true } }) });
  const log = path.join(root, '.emberdoor', 'metrics', 'graph-queries.jsonl');
  const before = snapshot(root);
  call(root, 'find', { text: 'a' });
  assert.deepEqual(snapshot(root), before);
  graph(root, 'find', 'a');
  assert.ok(fs.existsSync(log), 'the same question at the command line is kept');
});
