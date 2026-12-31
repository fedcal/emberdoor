/** The graph through the kernel's command line: the same output, and the contract. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { jsSmall, node, KERNEL, OWN, PLUGINS } from './helpers.mjs';

test('emberdoor graph and the plugin’s own script print the same and exit the same', () => {
  const root = jsSmall();
  for (const args of [['importers', 'a.mjs'], ['build'], ['importers', 'a.mjs'], ['impact', 'a.mjs', '--json'], ['find', 'nothing-like-it'], ['status'], ['build', '--check'], ['stats'], ['help'], ['nonsense'], ['importers', 'a.mjs', '--live', '--budget', '30']]) {
    const own = node(root, OWN, ...args);
    if (args[0] === 'build' && args.length === 1) fs.rmSync(path.join(root, '.emberdoor', 'graph'), { recursive: true });
    assert.deepEqual(node(root, KERNEL, 'graph', ...args), own, args.join(' '));
    assert.ok(own.out.length > 10, args.join(' '));
  }
});

test('REQ-GRAPH-001: emberdoor validate accepts a built graph, and names the edge that has no evidence', () => {
  const root = jsSmall();
  assert.equal(node(root, KERNEL, 'graph', 'build').code, 0);
  const file = path.join(root, '.emberdoor', 'graph', 'graph.json');
  const good = node(root, KERNEL, 'validate', 'graph.v1', '.emberdoor/graph/graph.json');
  assert.equal(good.code, 0, good.out + good.err);
  const g = JSON.parse(fs.readFileSync(file, 'utf8'));
  delete g.edges[1].evidence;
  fs.writeFileSync(file, JSON.stringify(g));
  const bad = node(root, KERNEL, 'validate', 'graph.v1', '.emberdoor/graph/graph.json');
  assert.equal(bad.code, 1);
  assert.match(bad.out + bad.err, /edges\/1: missing required property "evidence"/);
});

test('the kernel has no runtime dependency, and neither has this plugin', () => {
  for (const plugin of ['emberdoor-core', 'emberdoor-graph']) {
    const root = path.join(PLUGINS, plugin);
    const files = fs.readdirSync(root, { recursive: true }).map(String).filter((f) => !/^test[\\/]/.test(f));
    assert.deepEqual(files.filter((f) => /(^|[\\/])(package(-lock)?\.json|node_modules)$/.test(f)), [], plugin);
    for (const f of files.filter((x) => /\.[cm]?js$/.test(x))) {
      const text = fs.readFileSync(path.join(root, f), 'utf8');
      for (const [, name] of text.matchAll(/^(?:import\s*|(?:import|export)\b[^'"\n;=]*?\bfrom\s*)['"]([^'"\n]+)['"]/gm)) {
        assert.match(name, /^(node:|\.{1,2}\/)/, `${plugin}/${f} imports ${name}`);
      }
    }
  }
});
