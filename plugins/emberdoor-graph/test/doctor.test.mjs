/** What `emberdoor doctor` says about the graph. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { graph, jsSmall, node, project, write, KERNEL } from './helpers.mjs';
import { graphState } from '../lib/cli.mjs';
import { graphCheck } from '../../emberdoor-core/lib/doctor-graph.mjs';

const line = (root) => node(root, KERNEL, 'doctor').out.split('\n').filter((l) => /project graph/.test(l)).join('\n');
const enable = (root, on) => write(root, '.claude/settings.json', JSON.stringify({ enabledPlugins: { 'emberdoor-core@emberdoor': true, 'emberdoor-graph@emberdoor': on } }));

test('REQ-GRAPH-009: doctor shows the state of the graph, and nothing when the plugin is off', () => {
  const root = jsSmall();
  enable(root, true);
  const exit = () => node(root, KERNEL, 'doctor').code;
  assert.match(line(root), /note .*not built yet/);
  const without = exit();
  assert.equal(graph(root, 'build').code, 0);
  assert.match(line(root), / ok .*have the size and time they had when it was built, and the same settings/);
  write(root, 'a.mjs', 'changed\n');
  assert.match(line(root), /note .*may be stale/);
  assert.match(node(root, KERNEL, 'doctor').out, /changed or touched: a\.mjs/);
  assert.equal(exit(), without, 'a stale graph does not change the exit code');
  write(root, '.emberdoor/graph/graph.json', '{');
  assert.match(line(root), /CNM .*not valid JSON/);
  enable(root, false);
  assert.equal(line(root), '');
  assert.equal(exit(), without, 'the plugin off changes nothing');
});

test('a project that never enabled the plugin and has no graph is told nothing about it', () => {
  const root = project({ 'a.mjs': '' });
  assert.equal(line(root), '');
});

test('doctor reads the stamp of the last build and no file of the tree', () => {
  const root = jsSmall();
  graph(root, 'build');
  const opened = [];
  const { openSync, readFileSync } = fs;
  fs.openSync = (f, ...a) => { opened.push(String(f)); return openSync(f, ...a); };
  fs.readFileSync = (f, ...a) => { opened.push(String(f)); return readFileSync(f, ...a); };
  try { assert.equal(graphState(root).state, 'unchanged'); } finally { Object.assign(fs, { openSync, readFileSync }); }
  assert.deepEqual(opened.filter((f) => /\.mjs$/.test(f)), []);
});

test('the stamp tells a file touched, removed or edited with its time put back, a replaced graph and a missing stamp', () => {
  const root = jsSmall();
  const at = (name) => path.join(root, '.emberdoor', 'graph', name);
  const state = () => { const s = graphState(root); return `${s.state}: ${s.why}`; };
  graph(root, 'build');
  const { atime, mtime } = fs.statSync(path.join(root, 'a.mjs'));
  write(root, 'a.mjs', 'longer than it was\n');
  fs.utimesSync(path.join(root, 'a.mjs'), atime, mtime);
  assert.match(state(), /^stale: changed or touched: a\.mjs/);
  fs.rmSync(path.join(root, 'a.mjs'));
  assert.match(state(), /^stale: removed: a\.mjs/);
  graph(root, 'build');
  fs.appendFileSync(at('graph.json'), '\n');
  assert.match(state(), /^stale: the graph file is not the one/);
  graph(root, 'build', '--full');
  fs.rmSync(at('manifest.json'));
  assert.match(state(), /^unknown: /);
  for (const graphSettings of [{ exclude: ['b.mjs'] }, { aliases: { '@/': 'src/' } }]) {
    graph(root, 'build');
    write(root, '.emberdoor/config.json', JSON.stringify({ graph: graphSettings }));
    assert.match(state(), /^stale: the graph settings changed/);
    fs.rmSync(path.join(root, '.emberdoor/config.json'));
  }
  write(root, '.emberdoor/graph/manifest.json', '{"files":{"../../x":{}}}');
  assert.match(state(), /^unknown: /);
});

test('a plugin that fails or lacks the function is could-not-measure, not a stack trace', async () => {
  const root = jsSmall();
  write(root, '.claude/settings.json', '{}');
  for (const [name, module] of [['no function', {}], ['a throw', { graphState: () => { throw new Error('broken'); } }]]) {
    const [found] = await graphCheck(root, { load: async () => ({ module, chosen: true }) });
    assert.equal(found.status, 'cnm', name);
  }
});
