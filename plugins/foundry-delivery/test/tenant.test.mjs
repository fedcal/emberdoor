// The tenant file (.foundry/delivery.json) and the offline check: REQ-DELIV-001, -002, -003, -005, -065, -067.
// Every case runs `foundry delivery check` as a real process.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

import { EXAMPLE, FOUNDRY, MARKER_AWS, MARKER_TOKEN, cleanEnv, cleanTemps, foundry, foundryJson, project, tenant } from './fixtures/project.mjs';

after(cleanTemps);

const cap = (r, id) => r.data?.capabilities.find((c) => c.id === id);
const check = (file, args = []) => foundryJson(project(file), ['check', ...args]);
const problem = (r, p) => r.data.problems.find((x) => x.path === p);

describe('a complete tenant', () => {
  test('exits 0 and prints every capability with its state (-001)', () => {
    const r = check(tenant());
    assert.equal(r.status, 0, r.all);
    assert.deepEqual(r.data.problems, []);
    for (const id of ['tracker', 'chat', 'forge', 'ci', 'component:api', 'component:web', 'end-to-end',
      'environment:development', 'environment:acceptance', 'environment:production',
      'approval:acceptance', 'approval:production', 'rollback:production',
      'record', 'promotion-rule', 'plan-and-cost-check', 'machine-gates', 'throwaway-data']) {
      assert.ok(cap(r, id)?.state, `no capability ${id}`);
    }
    assert.equal(cap(r, 'tracker').state, 'configured');
  });

  test('the text and the JSON name the same capabilities and states', () => {
    const dir = project(tenant());
    const text = foundry(dir, ['check']);
    assert.equal(text.status, 0, text.all);
    for (const c of foundryJson(dir, ['check']).data.capabilities) {
      assert.match(text.out, new RegExp(`${c.state}\\s+${c.id}\\b`), c.id);
    }
  });

  test('an approval the file states is never shown as enforced offline', () => {
    const c = cap(check(tenant()), 'approval:production');
    assert.notEqual(c.state, 'enforced');
    assert.match(c.notes.join(' '), /--online/);
  });

  test('the kernel validates the example against tenant.v1, and refuses it changed', () => {
    const validate = (file) => spawnSync(process.execPath, [FOUNDRY, 'validate', 'tenant.v1', file], { cwd: project(), env: cleanEnv(), encoding: 'utf8' });
    const ok = validate(EXAMPLE);
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    const dir = project(tenant((t) => { t.environments[0].role = 'staging'; }));
    assert.equal(validate(path.join(dir, '.foundry', 'delivery.json')).status, 1);
  });
});

describe('a file that is wrong', () => {
  test('an unknown key exits 1 and names the key and its path (-001)', () => {
    const r = check(tenant((t) => { t.tracker.boardColumn = 'x'; }));
    assert.equal(r.status, 1, r.all);
    assert.match(problem(r, 'tracker').message, /boardColumn/);
  });

  for (const [what, value] of [['a token', MARKER_TOKEN], ['a key id that has the shape of a name', MARKER_AWS]]) {
    test(`${what} in place of a credential name exits 1, names the key and never prints the value (-003)`, () => {
      const file = tenant((t) => { t.tracker.credentials.token = value; });
      for (const args of [['check'], ['check', '--json'], ['check', '--online'], ['check', '--online', '--json']]) {
        const r = foundry(project(file), args);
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
      const r = foundry(project(file), ['check']);
      assert.equal(r.status, 1, r.all);
      assert.ok(!r.all.includes(MARKER_TOKEN), 'the value was printed');
    }
  });

  test('a file that is not JSON exits 1 and its text is not echoed', () => {
    const r = foundry(project(`{"tenant": ${MARKER_TOKEN}`), ['check']);
    assert.equal(r.status, 1, r.all);
    assert.match(r.all, /not valid JSON/);
    assert.ok(!r.all.includes(MARKER_TOKEN.slice(0, 8)));
  });

  test('two production environments exit 1; none is reported as absent (-005)', () => {
    const two = check(tenant((t) => { t.environments.push({ ...t.environments[2], id: 'live', order: 4 }); }));
    assert.equal(two.status, 1);
    assert.match(problem(two, 'environments').message, /production, live/);
    const none = check(tenant((t) => { t.environments.pop(); }));
    assert.equal(none.status, 1);
    assert.equal(cap(none, 'environment:production').state, 'absent');
  });

  test('duplicate ids and duplicate orders exit 1', () => {
    assert.match(problem(check(tenant((t) => { t.environments[1].order = 1; })), 'environments').message, /order/);
    assert.match(problem(check(tenant((t) => { t.environments[1].id = 'development'; })), 'environments').message, /development/);
    assert.match(problem(check(tenant((t) => { t.components[1].id = 'api'; })), 'components').message, /api/);
  });

  test('an end-to-end skip needs a reason, and a state map a neutral state', () => {
    assert.ok(problem(check(tenant((t) => { t.endToEnd = { skip: true }; })), 'endToEnd'));
    assert.ok(problem(check(tenant((t) => { t.tracker.stateMap['To Do'] = 'started'; })), 'tracker.stateMap'));
    const skipped = check(tenant((t) => { t.endToEnd = { skip: true, reason: 'the project has no user interface yet' }; }));
    assert.equal(skipped.status, 0, skipped.all);
    assert.equal(cap(skipped, 'end-to-end').state, 'skipped');
  });

  test('a path that leaves the repository is refused, with either separator', () => {
    for (const p of ['../x', 'a/../../x', '/etc/x', 'C:\\x', 'a\\..\\..\\x']) {
      assert.equal(check(tenant((t) => { t.components[0].path = p; })).status, 1, p);
    }
  });

  test('no file at all is could-not-measure, not a pass', () => {
    const r = foundryJson(project(), ['check']);
    assert.equal(r.status, 2, r.all);
    assert.match(r.data.problems[0].message, /delivery\.json/);
  });

  test('control characters in a key cannot reach the terminal', () => {
    const r = foundry(project(tenant((t) => { t['\u001b[2Jx\u202e'] = 1; })), ['check']);
    assert.equal(r.status, 1);
    assert.ok(!/[\u001b\u202e]/.test(r.all));
  });
});

describe('a partial tenant (-002)', () => {
  const partial = () => check(tenant((t) => { t.environments = [t.environments[0]]; delete t.approvers; }));

  test('no acceptance environment: exit 1, the missing keys listed, tracker and development configured', () => {
    const r = partial();
    assert.equal(r.status, 1, r.all);
    assert.equal(cap(r, 'tracker').state, 'configured');
    assert.equal(cap(r, 'environment:development').state, 'configured');
    const a = cap(r, 'environment:acceptance');
    assert.equal(a.state, 'absent');
    assert.ok(a.missing.includes('forgeEnvironment') && a.missing.includes('commands.deploy') && a.missing.includes('commands.observe'), a.missing.join());
    assert.match(foundry(project(tenant((t) => { t.environments = [t.environments[0]]; })), ['check']).out, /commands\.deploy/);
  });

  test('a tracker with no credential name is partial, and says which key is missing', () => {
    const r = check(tenant((t) => { delete t.tracker.credentials; }));
    assert.equal(r.status, 1);
    assert.equal(cap(r, 'tracker').state, 'partial');
    assert.deepEqual(cap(r, 'tracker').missing, ['tracker.credentials.user', 'tracker.credentials.token']);
  });

  test('no tracker and no chat are absent, are not findings, and name the account to create (-065)', () => {
    const r = check(tenant((t) => { delete t.tracker; delete t.chat; }));
    assert.equal(r.status, 0, r.all);
    for (const id of ['tracker', 'chat']) {
      assert.equal(cap(r, id).state, 'absent');
      assert.ok(cap(r, id).accounts.length > 0 && cap(r, id).accounts.every((a) => a.page.startsWith('https://')), id);
    }
  });

  test('two, three or four environments with any names are accepted (-005)', () => {
    const names = (n) => tenant((t) => {
      const extra = { ...t.environments[0], id: 'demo', role: 'other', order: 9 };
      t.environments = [...t.environments, extra].slice(0, n).map((e, i) => ({ ...e, id: `stage-${i}` }));
    });
    for (const n of [2, 3, 4]) {
      const r = check(names(n));
      assert.deepEqual(r.data.problems, [], `${n} environments`);
      assert.equal(r.data.capabilities.filter((c) => c.id.startsWith('environment:stage-')).length, n);
    }
  });
});

describe('who does the work (-067) and with which account (-065)', () => {
  test('every capability says platform, person, nobody or Foundry', () => {
    const r = check(tenant());
    for (const c of r.data.capabilities) {
      assert.ok(['platform', 'foundry', 'person', 'nobody'].includes(c.doneBy.kind), `${c.id}: ${JSON.stringify(c.doneBy)}`);
      assert.ok(c.doneBy.name, c.id);
    }
  });

  test('Foundry does five things and no other', () => {
    const own = check(tenant()).data.capabilities.filter((c) => c.doneBy.kind === 'foundry').map((c) => c.id).sort();
    assert.deepEqual(own, ['machine-gates', 'plan-and-cost-check', 'promotion-rule', 'record', 'throwaway-data']);
  });

  test('a part that is not built says so', () => {
    const r = check(tenant());
    assert.equal(cap(r, 'promotion-rule').state, 'not-built');
    assert.equal(cap(r, 'throwaway-data').state, 'not-built');
  });

  test('the chat capability prints the exact subscription of the vendor app', () => {
    assert.match(cap(check(tenant()), 'chat').notes.join(' '), /\/github subscribe example\/orders workflows deployments/);
  });
});

describe('arguments', () => {
  test('an unknown subcommand or option exits 2 and prints the usage', () => {
    for (const args of [['promote'], ['check', '--force'], []]) {
      const r = foundry(project(tenant()), args);
      assert.equal(r.status, args.length ? 2 : 0, `${args}: ${r.all}`);
      assert.match(r.all, /foundry delivery check/);
    }
  });
});
