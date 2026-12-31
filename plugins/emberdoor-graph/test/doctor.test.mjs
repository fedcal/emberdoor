/** What `emberdoor doctor` says about the graph. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { graph, jsSmall, node, project, write, KERNEL } from './helpers.mjs';

const line = (root) => node(root, KERNEL, 'doctor').out.split('\n').filter((l) => /project graph/.test(l)).join('\n');
const enable = (root, on) => write(root, '.claude/settings.json', JSON.stringify({ enabledPlugins: { 'emberdoor-core@emberdoor': true, 'emberdoor-graph@emberdoor': on } }));

test('REQ-GRAPH-009: doctor shows the state of the graph, and nothing when the plugin is off', () => {
  const root = jsSmall();
  enable(root, true);
  const exit = () => node(root, KERNEL, 'doctor').code;
  assert.match(line(root), /note .*not built yet/);
  const without = exit();
  assert.equal(graph(root, 'build').code, 0);
  assert.match(line(root), / ok .*fresh/);
  write(root, 'a.mjs', 'changed\n');
  assert.match(line(root), /note .*stale/);
  assert.match(node(root, KERNEL, 'doctor').out, /changed: a\.mjs/);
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
