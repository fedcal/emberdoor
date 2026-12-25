// The fitness function of ADR-0009, read from the source: REQ-DELIV-010, -015, -059, -067.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';

import { loadOperations, loadPlatforms } from '../lib/data.mjs';
import { EMBERDOOR_PARTS } from '../lib/capabilities.mjs';
import { PLUGIN } from './fixtures/project.mjs';
import { code, importsOf } from './fixtures/source.mjs';

const files = code();
/** Files of `list` whose code, without comments, matches `re`. */
const uncommented = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const holding = (re, list = files) => list.filter((f) => re.test(uncommented(f.text))).map((f) => f.rel);

test('the reader of the source sees the source (it would pass on nothing otherwise)', () => {
  assert.ok(files.length > 10, `${files.length} files`);
  assert.deepEqual(importsOf("import a from 'x';\nexport { b } from \"y\";\nawait import('z'); import 'w';"), ['x', 'y', 'z', 'w']);
});

describe('M152 · imports (-059)', () => {
  test('only node: modules and files of this plugin; the kernel is passed in, never imported by path', () => {
    for (const { rel, text } of files) {
      for (const spec of importsOf(text)) {
        if (spec.startsWith('node:')) continue;
        assert.ok(spec.startsWith('.'), `${rel} imports ${spec}`);
        const target = path.posix.normalize(path.posix.join(path.posix.dirname(rel), spec));
        assert.ok(!target.startsWith('..'), `${rel} leaves the plugin with ${spec}`);
        assert.ok(files.some((f) => f.rel === target), `${rel} imports ${spec}, which is not shipped`);
      }
    }
  });
});

describe('M153 · the engine knows no platform (-010, -015)', () => {
  const engine = files.filter((f) => !f.rel.startsWith('lib/adapters/'));

  test('no name of a provider, a chat, a forge or a build tool outside the adapters and the data', () => {
    const p = loadPlatforms();
    const providers = [p.tracker, p.chat, p.forge].flatMap((g) => Object.entries(g).flatMap(([id, v]) => [id, v.name]));
    const names = [...new Set([...providers, 'maven', 'gradle', 'docker', 'kubernetes', 'kubectl', 'aws', 'azure', 'gcloud', 'angular'])];
    const re = new RegExp(`\\b(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'i');
    assert.match('GitHub', re);
    assert.deepEqual(holding(re, engine), []);
  });

  test('the network is used in one file, and no adapter is imported except by the list of adapters', () => {
    assert.deepEqual(holding(/\bfetch\s*\(|node:https?\b|node:net\b/), ['lib/http.mjs']);
    for (const { rel, text } of files) {
      if (rel === 'lib/adapters/index.mjs') continue;
      assert.deepEqual(importsOf(text).filter((s) => /adapters\/(?!index\.mjs)/.test(s)), [], rel);
    }
  });

  test('one retry policy: nothing else waits or counts attempts', () => {
    assert.deepEqual(holding(/setTimeout|setInterval|Retry-After/i), ['lib/http.mjs']);
  });

  test('no program is started through a shell', () => {
    assert.deepEqual(holding(/shell:\s*true|\bexecSync\s*\(|\bexec\s*\(\s*[`'"]/), []);
  });
});

test('M153 · programs are started in three files: git and gh, two more ways to the network, and Claude Code', () => {
  assert.deepEqual(holding(/node:child_process/).sort(), ['lib/adapters/github-cli.mjs', 'lib/git.mjs', 'lib/spend.mjs']);
  const pushes = holding(/'push'/);
  assert.deepEqual(pushes, ['lib/record-git.mjs']);
  assert.deepEqual(holding(/--force|--mirror|'\+refs/), []);
});

describe('a real platform is only read', () => {
  const adapters = files.filter((f) => f.rel.startsWith('lib/adapters/'));

  test('no shipped adapter holds a write: no other method, no body, no query language that needs a POST', () => {
    assert.ok(adapters.length >= 5);
    assert.deepEqual(holding(/['"`](POST|PUT|PATCH|DELETE)['"`]|\bbody:|graphql|--(raw-)?field|--input|['"`]-[fFX]['"`]|\bwriteCheck\s*[(:=]/i, adapters), []);
    const table = loadOperations();
    const named = adapters.flatMap((f) => [...f.text.matchAll(/['"]([a-z]+\.[a-z]+)['"]/g)].map((m) => m[1])).filter((id) => table.has(id));
    assert.ok(named.length > 5);
    for (const id of named) assert.equal(table.get(id).tier, 'read', id);
  });

  test('the only call that could write is asked by reconcile, which has no adapter for a real platform', async () => {
    assert.deepEqual(holding(/\.writeCheck\(/), ['lib/reconcile.mjs']);
    const { ADAPTERS } = await import('../lib/adapters/index.mjs');
    assert.deepEqual(ADAPTERS.facts, {});
    assert.match(files.find((f) => f.rel === 'lib/adapters/index.mjs').text, /\.\.\.ctx\.http\?\.client, readOnly: true \}/);
  });

  test('read imports nothing that can reach git or the record', () => {
    const seen = new Set();
    const walk = (rel) => {
      if (seen.has(rel)) return;
      seen.add(rel);
      const { text } = files.find((f) => f.rel === rel);
      for (const s of importsOf(text).filter((x) => x.startsWith('.'))) walk(path.posix.normalize(path.posix.join(path.posix.dirname(rel), s)));
    };
    walk('lib/read.mjs');
    assert.ok(seen.has('lib/adapters/github-reader.mjs'));
    for (const rel of ['lib/git.mjs', 'lib/record-git.mjs', 'lib/reconcile.mjs']) assert.ok(!seen.has(rel), rel);
    assert.deepEqual(holding(/writeFile|appendFile|mkdir|\brmSync|\bunlink|createWriteStream|renameSync/, files.filter((f) => seen.has(f.rel))), []);
  });
});

describe('M153 · operations (-010)', () => {
  test('each one has a tier, a time-out, who performs it and what it does', () => {
    const operations = [...loadOperations().values()];
    assert.ok(operations.length > 0);
    for (const o of operations) {
      assert.ok(['read', 'outward', 'irreversible'].includes(o.tier), o.id);
      assert.ok(['engine', 'session', 'platform'].includes(o.performedBy), o.id);
      // A push may run the user's own hooks; a call to a platform may not take this long.
      assert.ok(o.timeoutMs > 0 && o.timeoutMs <= (o.id === 'record.push' ? 120_000 : 60_000), o.id);
      assert.ok(o.what, o.id);
      if (o.tier === 'read') assert.equal(o.writes, null, o.id);
      if (o.performedBy === 'engine') {
        assert.notEqual(o.tier, 'irreversible', `${o.id}: Emberdoor does nothing that cannot be undone`);
        assert.ok(o.tier === 'read' || ['record', 'check'].includes(o.writes), `${o.id} writes ${o.writes}`);
      }
    }
  });

  test('every operation an adapter names is in the table', () => {
    const table = loadOperations();
    const used = files.filter((f) => f.rel.startsWith('lib/adapters/'))
      .flatMap((f) => [...f.text.matchAll(/\brequest\(\s*'([^']+)'/g)].map((m) => [f.rel, m[1]]));
    assert.ok(used.length > 0);
    for (const [rel, id] of used) assert.equal(table.get(id)?.performedBy, 'engine', `${rel}: ${id}`);
  });
});

test('M152 · Emberdoor itself does five things; a sixth needs a decision record first (-067)', () => {
  assert.deepEqual(EMBERDOOR_PARTS.map((p) => p.id).sort(), ['machine-gates', 'plan-and-cost-check', 'promotion-rule', 'record', 'throwaway-data']);
  assert.ok(path.basename(PLUGIN) === 'emberdoor-delivery');
});
