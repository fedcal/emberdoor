// M152 · the tenant file (.emberdoor/delivery.json): REQ-DELIV-001, -003, -005.
// Every case runs `emberdoor delivery check` as a real process.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

import { CONFIG_FILE, EXAMPLE, EMBERDOOR, MARKER_AWS, MARKER_TOKEN, STATE_DIR, cleanEnv, cleanTemps, emberdoor, emberdoorJson, project, tempDir, tenant } from './fixtures/project.mjs';
import { PRODUCT_NAMES, STATE_DIRS } from '../lib/names.mjs';
import { TENANT_FILE } from '../lib/tenant.mjs';

after(cleanTemps);

const cap = (r, id) => r.data?.capabilities.find((c) => c.id === id);
const check = (file, args = []) => emberdoorJson(project(file), ['check', ...args]);
const problem = (r, p) => r.data.problems.find((x) => x.path === p);

describe('a complete tenant', () => {
  test('exits 0 and prints every capability with its state (-001)', () => {
    const r = check(tenant());
    assert.equal(r.status, 0, r.all);
    assert.deepEqual(r.data.problems, []);
    for (const id of ['tracker', 'chat:slack', 'forge', 'ci', 'component:api', 'component:web', 'end-to-end',
      'environment:development', 'environment:acceptance', 'environment:production',
      'approval:acceptance', 'approval:production', 'rollback:production',
      'record', 'promotion-rule', 'plan-and-cost-check', 'machine-gates', 'throwaway-data']) {
      assert.ok(cap(r, id)?.state, `no capability ${id}`);
    }
    assert.equal(cap(r, 'tracker').state, 'configured');
  });

  test('the text and the JSON name the same capabilities and states', () => {
    const dir = project(tenant());
    const text = emberdoor(dir, ['check']);
    assert.equal(text.status, 0, text.all);
    for (const c of emberdoorJson(dir, ['check']).data.capabilities) {
      assert.match(text.out, new RegExp(`${c.state}\\s+${c.id}\\b`), c.id);
    }
  });

  test('an approval the file states is never shown as enforced offline', () => {
    const c = cap(check(tenant()), 'approval:production');
    assert.notEqual(c.state, 'enforced');
    assert.match(c.notes.map((n) => n.text).join(' '), /--online/);
  });

  test('the kernel validates the example against tenant.v1, and refuses it changed', () => {
    const validate = (file) => spawnSync(process.execPath, [EMBERDOOR, 'validate', 'tenant.v1', file], { cwd: project(), env: cleanEnv(), encoding: 'utf8' });
    const ok = validate(EXAMPLE);
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    const dir = project(tenant((t) => { t.environments[0].role = 'staging'; }));
    assert.equal(validate(path.join(dir, '.emberdoor', 'delivery.json')).status, 1);
  });
});

describe('a file that is wrong', () => {
  test('an unknown key exits 1 and names the key and its path (-001)', () => {
    const r = check(tenant((t) => { t.tracker.boardColumn = 'x'; }));
    assert.equal(r.status, 1, r.all);
    assert.match(problem(r, 'tracker').text, /boardColumn/);
  });

  for (const [what, value] of [['a token', MARKER_TOKEN], ['a key id that has the shape of a name', MARKER_AWS]]) {
    test(`${what} in place of a credential name exits 1, names the key and never prints the value (-003)`, () => {
      const file = tenant((t) => { t.tracker.credentials.token = value; });
      for (const args of [['check'], ['check', '--json'], ['check', '--online'], ['check', '--online', '--json']]) {
        const r = emberdoor(project(file), args);
        assert.equal(r.status, 1, r.all);
        assert.match(r.all, /tracker\.credentials\.token/);
        assert.ok(!r.all.includes(value), 'the value was printed');
      }
    });
  }

  test('a secret anywhere else, or as a key, is refused and not printed', () => {
    for (const file of [
      tenant((t) => { t.environments[0].commands.deploy.push(`--token=${MARKER_TOKEN}`); }),
      tenant((t) => { t[MARKER_TOKEN] = 1; }),
      tenant((t) => { t.tracker.stateMap[MARKER_TOKEN] = 'ready'; }),
    ]) {
      const r = emberdoor(project(file), ['check']);
      assert.equal(r.status, 1, r.all);
      assert.ok(!r.all.includes(MARKER_TOKEN), 'the value was printed');
    }
  });

  test('a file that is not JSON exits 1 and its text is not echoed', () => {
    const r = emberdoor(project(`{"tenant": ${MARKER_TOKEN}`), ['check']);
    assert.equal(r.status, 1, r.all);
    assert.match(r.all, /not valid JSON/);
    assert.ok(!r.all.includes(MARKER_TOKEN.slice(0, 8)));
  });

  test('two production environments exit 1; none is reported as absent (-005)', () => {
    const two = check(tenant((t) => { t.environments.push({ ...t.environments[2], id: 'live', order: 4 }); }));
    assert.equal(two.status, 1);
    assert.match(problem(two, 'environments').text, /production, live/);
    const none = check(tenant((t) => { t.environments.pop(); }));
    assert.equal(none.status, 1);
    assert.equal(cap(none, 'environment:production').state, 'absent');
  });

  test('duplicate ids and duplicate orders exit 1', () => {
    assert.match(problem(check(tenant((t) => { t.environments[1].order = 1; })), 'environments').text, /order/);
    assert.match(problem(check(tenant((t) => { t.environments[1].id = 'development'; })), 'environments').text, /development/);
    assert.match(problem(check(tenant((t) => { t.components[1].id = 'api'; })), 'components').text, /api/);
  });

  test('an end-to-end skip needs a reason, and a state map a neutral state', () => {
    assert.ok(problem(check(tenant((t) => { t.endToEnd = { skip: true }; })), 'endToEnd'));
    assert.ok(problem(check(tenant((t) => { t.tracker.stateMap['To Do'] = 'started'; })), 'tracker.stateMap'));
    const skipped = check(tenant((t) => { t.endToEnd = { skip: true, reason: 'the project has no user interface yet' }; }));
    assert.equal(skipped.status, 0, skipped.all);
    assert.equal(cap(skipped, 'end-to-end').state, 'skipped');
  });

  test('a confirmation says one thing about one release, and names the other task only when that one replaced it', () => {
    const one = (more = {}) => ({
      task: 'ORD-142', release: { id: 'r-8', commit: 'b'.repeat(40) }, laterCommits: ['c'.repeat(40)], meaning: 'still-there',
      by: { provider: 'github', accountId: '1002' }, at: '2026-12-24T10:00:00Z', reason: 'the form still sends the order', ...more,
    });
    const said = (...list) => check(tenant((t) => { t.schema = 'tenant.v2'; t.confirmations = list; }));
    const elsewhere = { release: { id: 'r-9', commit: 'd'.repeat(40) } };
    for (const key of ['confirmations', 'reconciliations']) {
      const old = check(tenant((t) => { t[key] = []; }));
      assert.equal(old.status, 1, old.all);
      assert.match(problem(old, '').text, new RegExp(`${key}.*tenant\\.v2`), 'the first version has no such list, and the message says which one has');
    }
    // Nothing is wrong in the file. Whether the words count is not measured (confirmations-reviewed.test.mjs), and that alone gives 2.
    for (const r of [said(one(), one(elsewhere), one({ task: 'ORD-150' })), said(one({ meaning: 'replaced', replacedBy: 'ORD-150' }))]) {
      assert.deepEqual([r.status, r.data.problems, r.data.capabilities.filter((c) => c.finding || c.state === 'could-not-measure').map((c) => c.id)], [2, [], ['confirmations']], r.all);
    }
    assert.match(problem(said(one(), one({ meaning: 'replaced', replacedBy: 'ORD-150' })), 'confirmations').text, /more than one/);
    assert.match(problem(said(one({ meaning: 'replaced' })), 'confirmations.0').text, /replacedBy/);
    assert.match(problem(said(one({ replacedBy: 'ORD-150' })), 'confirmations.0').text, /replacedBy/);
    assert.match(problem(said(one({ meaning: 'replaced', replacedBy: 'ORD-142' })), 'confirmations.0').text, /itself/);
  });

  test('a path that leaves the repository is refused, with either separator', () => {
    for (const p of ['../x', 'a/../../x', '/etc/x', 'C:\\x', 'a\\..\\..\\x']) {
      assert.equal(check(tenant((t) => { t.components[0].path = p; })).status, 1, p);
    }
  });

  test('no file at all is could-not-measure, not a pass', () => {
    const r = emberdoorJson(project(), ['check']);
    assert.equal(r.status, 2, r.all);
    assert.match(r.data.problems[0].text, /delivery\.json/);
  });

  test('characters that change how a line is read do not reach the output, in text or in JSON', () => {
    const dir = project(tenant((t) => { t.endToEnd = { skip: true, reason: 'nothing \u202e to \u009b test yet' }; }));
    for (const args of [['check'], ['check', '--json']]) {
      const r = emberdoor(dir, args);
      assert.equal(r.status, 0, r.all);
      assert.match(r.out, /nothing \? to \? test yet/);
      assert.ok(!/[\u202e\u009b]|\\u202e|\\u009b/.test(r.out));
    }
  });

  test('control characters in a key cannot reach the terminal', () => {
    const r = emberdoor(project(tenant((t) => { t['\u001b[2Jx\u202e'] = 1; })), ['check']);
    assert.equal(r.status, 1);
    assert.ok(!/[\u001b\u202e]/.test(r.all));
  });
});

describe('arguments', () => {
  test('an unknown subcommand or option exits 2 and prints the usage', () => {
    for (const args of [['approve'], ['check', '--force'], []]) {
      const r = emberdoor(project(tenant()), args);
      assert.equal(r.status, args.length ? 2 : 0, `${args}: ${r.all}`);
      assert.match(r.all, /emberdoor delivery check/);
    }
  });
});

describe('platforms are data, and environments are the project\'s', () => {
  test('a platform nobody listed is a problem that names the known ones', () => {
    const r = check(tenant((t) => { t.tracker.provider = 'trello'; }));
    assert.equal(r.status, 1, r.all);
    assert.match(problem(r, 'tracker.provider').text, /Known: jira, github/);
    assert.equal(check(tenant((t) => { t.forge.provider = 'constructor'; })).status, 1);
  });

  test('seven environments with names of their own, and a kind of test of their own, exit 0', () => {
    const r = check(tenant((t) => {
      const like = (id, role, order) => ({ ...structuredClone(t.environments.find((e) => e.role === role)), id, order });
      t.environments = [like('integration', 'development', 1), like('team-b', 'development', 2), { schema: 'environment.v1', id: 'demo', role: 'other', order: 3, forgeEnvironment: 'demo', commands: { deploy: ['node', 'deploy/deploy.mjs'], observe: ['node', 'deploy/observe.mjs'] } },
        like('collaudo', 'acceptance', 4), like('pre-production', 'acceptance', 5), like('load', 'acceptance', 6), like('live-eu', 'production', 7)];
      t.components[0].results.push({ kind: 'security-scan', format: 'junit-xml', glob: 'scan/*.xml' });
    }));
    assert.equal(r.status, 0, r.all);
    for (const id of ['environment:collaudo', 'environment:demo', 'approval:load', 'approval:live-eu']) assert.ok(cap(r, id), id);
  });
});

test('a project set up under an earlier name keeps its folder, and the file is read there', () => {
  for (const name of STATE_DIRS) {
    const dir = project(tenant());
    if (name !== path.dirname(TENANT_FILE)) fs.renameSync(path.join(dir, path.dirname(TENANT_FILE)), path.join(dir, name));
    const { data } = emberdoorJson(dir, ['check']);
    assert.equal(data.file, `${name}/delivery.json`);
    assert.deepEqual(data.problems, [], name);
    // The runbook the example names moves with the folder in this trial, so only the file is judged here.
    assert.equal(data.tenant, tenant().tenant, name);
  }
});

describe('a delivery key in a personal or a global configuration (-008)', () => {
  const NAME = path.basename(CONFIG_FILE);
  /** A project whose own file says `shared`, with the same namespace in the two files of a person. */
  function layered({ shared = {}, local, everywhere }) {
    const dir = project(tenant(), { on: false });
    const home = tempDir();
    const put = (file, value) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value)); };
    put(path.join(dir, ...CONFIG_FILE.split('/')), { delivery: shared });
    if (local !== undefined) put(path.join(dir, STATE_DIR, 'config.local.json'), local);
    if (everywhere !== undefined) put(path.join(home, PRODUCT_NAMES.at(-1), NAME), everywhere);
    return { dir, env: { XDG_CONFIG_HOME: home, APPDATA: home } };
  }

  test('it is ignored and reported, with its layer and without its value', () => {
    const { dir, env } = layered({ local: { delivery: { experimental: true, releasesFrom: 'MARKER-value' }, enforcement: 'gate' }, everywhere: { delivery: { experimental: true } } });
    const r = emberdoorJson(dir, ['check'], { env });
    assert.deepEqual([r.status, r.data.ignoredLayers], [0, [{ layer: 'local', keys: ['delivery.experimental', 'delivery.releasesFrom'] }, { layer: 'global', keys: ['delivery.experimental'] }]]);
    const text = emberdoor(dir, ['check'], { env }).all;
    assert.match(text, /Ignored in your local configuration: delivery\.experimental, delivery\.releasesFrom/);
    assert.match(text, /Ignored in your global configuration: delivery\.experimental/);
    assert.ok(!text.includes('MARKER-value') && !r.out.includes('MARKER-value'));
    // It does not turn the cycle on, and the answer says why.
    for (const name of ['reconcile', 'status']) {
      const off = emberdoor(dir, [name], { env });
      assert.equal(off.status, 2, off.all);
      assert.match(off.all, /the delivery cycle is off.*Your local configuration sets delivery\.experimental, and that is ignored/);
    }
  });

  test('it does not turn the cycle off either, and what the project shares goes on', () => {
    const { dir, env } = layered({ shared: { experimental: true }, local: { delivery: { experimental: false } } });
    assert.doesNotMatch(emberdoor(dir, ['status'], { env }).all, /cycle is off/);
  });

  test('a file that says nothing of the delivery is not mentioned, and one that cannot be read is', () => {
    const quiet = layered({ local: { enforcement: 'gate' }, everywhere: {} });
    assert.deepEqual(emberdoorJson(quiet.dir, ['check'], { env: quiet.env }).data.ignoredLayers, []);
    const broken = layered({ local: '{', everywhere: { delivery: 'x' } });
    const r = emberdoorJson(broken.dir, ['check'], { env: broken.env });
    assert.deepEqual([r.status, r.data.ignoredLayers], [0, [{ layer: 'local', keys: null }, { layer: 'global', keys: ['delivery'] }]]);
    assert.match(emberdoor(broken.dir, ['check'], { env: broken.env }).all, /Your local configuration could not be read\. No delivery key in it would count/);
  });
});
