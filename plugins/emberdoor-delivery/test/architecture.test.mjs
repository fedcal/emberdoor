// The fitness function of ADR-0009, read from the source: REQ-DELIV-010, -015, -059, -067.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';

import { loadOperations, loadPlatforms } from '../lib/data.mjs';
import { EMBERDOOR_PARTS } from '../lib/capabilities.mjs';
import { problemsIn } from '../lib/pipeline-rules.mjs';
import { PLUGIN, cleanTemps, tenant } from './fixtures/project.mjs';
import { MODELS, generated } from './fixtures/pipeline.mjs';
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

describe('M152 · the engine knows no platform (-010, -015)', () => {
  const engine = files.filter((f) => !f.rel.startsWith('lib/adapters/'));

  test('no name of a provider, a chat, a forge or a build tool outside the adapters and the data', () => {
    const p = loadPlatforms();
    const providers = [p.tracker, p.chat, p.forge, p.ci].flatMap((g) => Object.entries(g).flatMap(([id, v]) => [id, v.name]));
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

/** Every file of this plugin that `from` needs, itself included. */
function reached(from) {
  const seen = new Set();
  const walk = (rel) => {
    if (seen.has(rel)) return;
    seen.add(rel);
    const { text } = files.find((f) => f.rel === rel);
    for (const s of importsOf(text).filter((x) => x.startsWith('.'))) walk(path.posix.normalize(path.posix.join(path.posix.dirname(rel), s)));
  };
  walk(from);
  return seen;
}
const WRITES = /writeFile|appendFile|mkdir|\brmSync|\bunlink|createWriteStream|renameSync|O_WRONLY|O_RDWR|O_CREAT/;

test('programs are started where it is known: git and gh, two more ways to the network; Claude Code in one file, after its cost was said; the project own `observe` in one and its end-to-end tests in one, which never start `deploy`; the container tool of this machine in one, the client of a throwaway database in one, and what a person writes after `area --` in one', () => {
  assert.deepEqual(holding(/node:child_process/).sort(), ['lib/adapters/container-stack.mjs', 'lib/adapters/github-cli.mjs', 'lib/adapters/postgres-data.mjs', 'lib/area.mjs', 'lib/observe.mjs', 'lib/stack.mjs', 'lib/start.mjs']);
  assert.deepEqual(files.filter((f) => f.rel === 'lib/observe.mjs' && /commands\??\.(?!observe\b)/.test(f.text)), []);
  assert.deepEqual(files.filter((f) => f.rel === 'lib/stack.mjs' && /\.commands\b/.test(f.text)), []);
  assert.deepEqual(holding(/planSpawn\(/), ['lib/start.mjs']);
  const pushes = holding(/'push'/);
  assert.deepEqual(pushes, ['lib/record-git.mjs']);
  assert.deepEqual(holding(/--force|--mirror|'\+refs/), []);
});

test('files are written in two places, the record (its temporary files, and the mark of the last reading in the git folder) and the throwaway folder of a task, and nothing runs in another thread', () => {
  assert.deepEqual(holding(WRITES).sort(), ['lib/record-git.mjs', 'lib/task-folder.mjs']);
  assert.deepEqual(holding(/node:worker_threads/), []);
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

  test('the only call that could write is asked by reconcile, and no adapter for a real platform has it', async () => {
    assert.deepEqual(holding(/\.writeCheck\(/), ['lib/reconcile.mjs']);
    const { ADAPTERS } = await import('../lib/adapters/index.mjs');
    const parts = Object.values(ADAPTERS.facts).flatMap((of) => Object.values(of));
    assert.equal(parts.length, 3);
    const client = { request: async () => ({ status: 'not-found' }), download: async () => ({ status: 'not-found' }) };
    const tenant = { tenant: 'orders', forge: { provider: 'github', repository: 'example/orders' }, components: [], environments: [] };
    for (const part of parts) assert.deepEqual([part.READ_ONLY, 'writeCheck' in part.create({ tenant, client })], [true, false]);
    // `setup` asks for a client that may write only with --apply, and has no adapter for a real platform either.
    assert.deepEqual(ADAPTERS.setup, {});
    assert.deepEqual(holding(/openSetup\(/).sort(), ['lib/adapters/index.mjs', 'lib/setup.mjs']);
  });

  test('every client for a real platform can only read, whatever a caller passes', () => {
    assert.deepEqual(holding(/createClient\(/, files.filter((f) => f.rel !== 'lib/http.mjs')), ['lib/adapters/index.mjs']);
    const { text } = files.find((f) => f.rel === 'lib/adapters/index.mjs');
    assert.equal(text.split('createClient(').length - 1, 3);
    assert.match(text, /\.\.\.ctx\.http\?\.client, readOnly: !writes \|\| module\.READ_ONLY === true \}/);
    assert.equal(text.split('writes: true').length - 1, 1, 'only the part that puts the check on a commit');
    assert.equal(text.match(/\.\.\.ctx\.http\?\.client, readOnly: true \}/g).length, 2);
  });

  test('check and read import nothing that can reach git or the record', () => {
    for (const from of ['lib/check.mjs', 'lib/read.mjs']) {
      const seen = reached(from);
      assert.ok(seen.has('lib/adapters/index.mjs'), from);
      for (const rel of ['lib/git.mjs', 'lib/record-git.mjs', 'lib/reconcile.mjs']) assert.ok(!seen.has(rel), `${from}: ${rel}`);
    }
    assert.ok(reached('lib/read.mjs').has('lib/adapters/github-reader.mjs'));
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

describe('M155 · the fitness function on a generated pipeline (-010)', () => {
  after(cleanTemps);
  const made = generated();
  const rules = (text, t = tenant()) => problemsIn(made.adapter.readWorkflow(text), { tenant: t, models: MODELS, own: true }).map((p) => p.code);
  const planted = (from, to) => { assert.ok(made.text.includes(from), from); return made.text.replace(from, to); };

  test('the one that Emberdoor makes passes', () => { assert.deepEqual(rules(made.text), []); });
  test('one with a model does not, called by a command or by an action', () => {
    assert.ok(rules(planted("    steps:\n", "    steps:\n      - run: \"npx claude -p 'review this'\"\n")).includes('calls-model'));
    assert.ok(rules(planted("    steps:\n", "    steps:\n      - uses: anthropics/claude-code-action@v1\n")).includes('calls-model'));
  });
  test('one with a schedule does not', () => {
    assert.ok(rules(planted('on:\n', "on:\n  schedule:\n    - cron: '0 3 * * *'\n")).includes('has-schedule'));
  });
  test('one with a production job that no approval holds does not: outside the environment, or where nothing holds it', () => {
    assert.ok(rules(planted('    environment: "production"\n', '')).includes('production-not-held'));
    assert.ok(rules(made.text, tenant((t) => { t.environments.find((e) => e.role === 'production').approval = 'manual'; })).includes('production-not-held'));
  });
  test('one that gives a secret, or the right to write, to the code of a change does not', () => {
    const code = '    permissions:\n      contents: "read"\n      packages: "write"\n';
    assert.ok(rules(planted(code, '    permissions:\n      contents: "write"\n')).includes('code-with-rights'));
    assert.ok(rules(planted(code, `${code}    env2: {}\n`).replace('    env:\n', '    env:\n      KEY: "${{ secrets.KEY }}"\n')).includes('code-with-rights'));
  });
});
