// M152 · `check --online` that read nothing never says that the file is complete: REQ-DELIV-003, -006.
//
// The project here has no environment that needs an approval, which is where an unread platform could
// go unsaid: a library, or a development environment only.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';

import { run } from '../lib/cli.mjs';
import { MARKER_TOKEN, cleanTemps, emberdoorJson, project, tenant } from './fixtures/project.mjs';
import { recordingServer, fakeTime } from './fixtures/server.mjs';
import { kernel } from './fixtures/kernel.mjs';

const servers = [];
after(async () => { for (const s of servers) await s.close(); cleanTemps(); });

const REPO = '/repos/example/orders';
const READ = { [`GET ${REPO}/branches/main`]: { json: { name: 'main', protected: true } }, [`GET ${REPO}`]: { json: { private: false, full_name: 'example/orders' } } };
const onlyDevelopment = (edit = () => {}) => tenant((t) => {
  t.environments = [t.environments[0]];
  t.notUsed = [{ role: 'acceptance', reason: 'a library that nobody deploys' }, { role: 'production', reason: 'a library that nobody deploys' }];
  edit(t);
});

/** One online check, in text and in JSON, against its own server. */
async function online({ file, routes = READ, env = { FORGE_READ_TOKEN: MARKER_TOKEN } }) {
  const server = await recordingServer(routes);
  servers.push(server);
  const once = async (args) => {
    const time = fakeTime();
    const out = [];
    const print = (s) => out.push(s);
    const status = await run(['check', '--online', ...args], {
      root: project(file), kernel, env, out: print, errOut: print,
      http: { client: { baseUrl: server.url, now: time.now, sleep: time.sleep, random: () => 0 } },
    });
    return { status, text: out.join('\n') };
  };
  const text = await once([]);
  const json = await once(['--json']);
  return { text, json: { ...json, data: JSON.parse(json.text) } };
}

describe('nothing was read, and no environment needs an approval: exit 2, with the reason', () => {
  const cases = [
    ['the credential is refused', { routes: { [`GET ${REPO}`]: { status: 401, json: {} } } }],
    ['the variable is not set', { env: {} }, 'variable-not-set'],
    ['the repository does not exist', { routes: {} }, 'repository-not-found'],
    ['the platform is down', { routes: { [`GET ${REPO}`]: { status: 503, json: {} } } }],
    ['a platform this version does not read', { edit: (t) => { t.forge.provider = 'gitlab'; } }, 'platform-not-supported'],
    ['the jobs run on another pipeline', { edit: (t) => { t.ci = { provider: 'jenkins' }; } }, 'other-pipeline'],
    ['a library that nobody deploys', { env: {}, edit: (t) => { t.environments = []; t.notUsed.push({ role: 'development', reason: 'a library that nobody deploys' }); } }, 'variable-not-set'],
  ];
  for (const [name, { edit, ...options }, code] of cases) {
    test(name, async () => {
      const r = await online({ file: onlyDevelopment(edit), ...options });
      assert.equal(r.json.status, 2, r.json.text);
      assert.deepEqual([r.json.data.verdict, r.json.data.exitCode], ['could-not-measure', 2]);
      assert.ok(r.json.data.notRead?.text, 'the reason');
      if (code) assert.equal(r.json.data.notRead.code, code);
      assert.equal(r.text.status, 2, r.text.text);
      assert.ok(r.text.text.includes(r.json.data.notRead.text), r.text.text);
      assert.doesNotMatch(r.text.text, /The file is complete/);
    });
  }

  test('a finding still wins over it, and the reason is still there', async () => {
    const r = await online({ file: onlyDevelopment((t) => { delete t.components[0].artifact; }), env: {} });
    assert.equal(r.json.status, 1, r.json.text);
    assert.equal(r.json.data.notRead.code, 'variable-not-set');
    assert.ok(r.text.text.includes(r.json.data.notRead.text));
  });
});

describe('what a complete file may claim on line', () => {
  const env = (name, reviewers) => ({ id: 1, name, can_admins_bypass: false, protection_rules: reviewers });
  const reviewed = [{ type: 'required_reviewers', prevent_self_review: true, reviewers: [{ type: 'User', reviewer: { id: 1001 } }] }];

  test('the repository was read and no environment needs an approval: complete, and no rule is claimed', async () => {
    const r = await online({ file: onlyDevelopment() });
    assert.equal(r.text.status, 0, r.text.text);
    assert.equal(r.json.data.notRead, null);
    assert.doesNotMatch(r.text.text, /The platform enforces/);
    assert.match(r.text.text, /No environment needs an approval, so no rule was read/);
  });

  test('production is not enforced and the file says so: complete, and it does not say that the rules hold', async () => {
    const file = tenant((t) => { t.environments[2].approval = 'manual'; });
    const routes = { ...READ, [`GET ${REPO}/branches/main`]: { json: { name: 'main', protected: true } }, [`GET ${REPO}/environments/acceptance`]: { json: env('acceptance', reviewed) }, [`GET ${REPO}/environments/production`]: { json: env('production', []) } };
    const r = await online({ file, routes });
    assert.equal(r.text.status, 0, r.text.text);
    assert.match(r.text.text, /Not every approval is enforced/);
    assert.doesNotMatch(r.text.text, /The platform enforces/);
  });

  test('offline nothing is not read: the field is null', () => {
    assert.equal(emberdoorJson(project(tenant()), ['check']).data.notRead, null);
  });
});

describe('limits that nothing else watches', () => {
  const production = (rule) => ({
    ...READ,
    [`GET ${REPO}/branches/main`]: { json: { name: 'main', protected: true } }, [`GET ${REPO}/environments/acceptance`]: { json: { id: 1, name: 'acceptance', can_admins_bypass: false, protection_rules: [rule] } },
    [`GET ${REPO}/environments/production`]: { json: { id: 1, name: 'production', protection_rules: [rule] } },
  });
  const cap = (r, id) => r.json.data.capabilities.find((c) => c.id === id);

  test('a rule with an empty list of reviewers holds nothing: it is not enforced', async () => {
    const r = await online({ file: tenant(), routes: production({ type: 'required_reviewers', prevent_self_review: true, reviewers: [] }) });
    assert.equal(cap(r, 'approval:production').state, 'manual');
    assert.equal(cap(r, 'approval:production').finding, true);
    assert.equal(r.json.status, 1, r.json.text);
  });

  test('an answer that does not say whether administrators can bypass the rule: it is said', async () => {
    const r = await online({ file: tenant(), routes: production({ type: 'required_reviewers', prevent_self_review: true, reviewers: [{ type: 'User', reviewer: { id: 1001 } }] }) });
    const codes = (id) => cap(r, id).notes.map((n) => n.code);
    assert.ok(codes('approval:production').includes('admins-bypass-unknown'));
    assert.ok(!codes('approval:acceptance').includes('admins-bypass-unknown'));
  });

  test('a value that only contains the form of a credential is not sent', async () => {
    for (const token of [`x ${MARKER_TOKEN}`, `${MARKER_TOKEN} x`, `${MARKER_TOKEN}\nx`]) {
      const r = await online({ file: tenant(), env: { FORGE_READ_TOKEN: token } });
      assert.equal(r.json.data.notRead.code, 'variable-holds-something-else');
    }
    assert.equal(servers.at(-1).calls.length, 0);
  });

  test('a delivery file over the limit is not read: exit 2', () => {
    const r = emberdoorJson(project(JSON.stringify({ ...tenant(), extra: { pad: 'x '.repeat(130 * 1024) } })), ['check']);
    assert.deepEqual([r.status, r.data.problems[0].code], [2, 'file-too-large'], r.all.slice(0, 200));
  });
});
