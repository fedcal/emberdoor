// M159 · a repository is made ready from the delivery file: REQ-DELIV-009. The platform is a fixture that keeps what it is told. No version ships an
// adapter that can make something on a real one, so nothing here says that this works on GitHub.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { run } from '../lib/cli.mjs';
import { ADAPTERS } from '../lib/adapters/index.mjs';
import { TENANT_FILE } from '../lib/tenant.mjs';
import { ADDRESS, git, platform } from './fixtures/platform.mjs';
import { recordingServer } from './fixtures/server.mjs';
import { MARKER_TOKEN, cleanTemps, tenant } from './fixtures/project.mjs';

const closing = [];
after(async () => { for (const c of closing) await c.close(); cleanTemps(); });

const RECORD = 'emberdoor/delivery';
const ok = (r, make) => (r.status === 'ok' ? make(r.data) : r);
/** The adapter of the fixture platform: the reads of a code platform, and create(). */
const fixtureAdapter = (url) => ({
  BASE_URL: url, PUBLIC_HOST: 'github.com', isCredential: (v) => v === MARKER_TOKEN, headers: (token) => ({ authorization: `Bearer ${token}` }),
  create: ({ client }) => {
    const read = (at, make) => client.request('setup.read', at).then((r) => ok(r, make));
    return {
      readRepository: () => read('/repository', (d) => ({ status: 'ok', private: d.private })),
      readEnvironment: (name) => read(`/environments/${name}`, (approval) => ({ status: 'ok', approval })),
      readBranch: (name) => read(`/rules/${encodeURIComponent(name)}`, () => ({ status: 'ok', protected: true })),
      readLabels: () => read('/labels', (names) => ({ status: 'ok', names })),
      readOffers: () => read('/offers', (offers) => ({ status: 'ok', offers })),
      create: ({ kind, ...body }) => client.request('setup.write', `/${kind}`, { method: 'POST', body }),
    };
  },
});

const withLabels = (t) => { t.tracker = { provider: 'github', project: 'example/orders', credentials: { token: 'FORGE_READ_TOKEN' }, stateMap: { doing: 'in-progress', stuck: 'blocked' } }; return t; };

/** A project whose platform has nothing yet. `state` is what it has; `on` can change the answer to a write. */
async function newProject({ file = withLabels(tenant()), offers = { approval: true, environment: true, record: true }, isPrivate = true, answer = () => null } = {}) {
  const p = await platform({ tenant: file });
  const state = { environments: {}, rules: {}, labels: ['bug'] };
  const server = await recordingServer((key) => {
    const [method, url] = key.split(' ');
    const [, kind, id = ''] = url.split('/');
    if (method === 'POST') return (call) => {
      const body = JSON.parse(call.body);
      const other = answer(kind, body, state);
      if (other) return other;
      if (kind === 'environment') state.environments[body.name] = { enforced: body.reviewers.length > 0, reviewers: body.reviewers.map((a) => ({ kind: 'account', id: a })), selfReviewPrevented: !body.selfReview, adminsBypass: body.adminsBypass };
      if (kind === 'rule') state.rules[body.branch] = body;
      if (kind === 'label') state.labels.push(body.name);
      return { json: {} };
    };
    const found = { repository: { private: isPrivate }, environments: state.environments[id], rules: state.rules[decodeURIComponent(id)], labels: state.labels, offers }[kind];
    return found === undefined ? { status: 404 } : { json: found };
  });
  closing.push(p, server);
  const root = p.clone();
  const ctx = p.ctx(root);
  const setup = async (args, { env = {}, adapters = { setup: { github: fixtureAdapter(server.url) } }, client = {}, person = { interactive: false } } = {}) => {
    const out = [];
    const status = await run(['setup', ...args, '--json'], { root, kernel: ctx.kernel, env: { ...ctx.env, ...env }, person, out: (s) => out.push(s), errOut: () => {}, http: { adapters, client: { ...ctx.http.client, ...client } } });
    const data = JSON.parse(out.join('\n'));
    return { status, data, of: (id) => data.steps.find((s) => s.id === id), ids: (state) => data.steps.filter((s) => s.state === state).map((s) => s.id) };
  };
  return { p, root, state, server, setup, writes: () => server.calls.filter((c) => c.method !== 'GET'), refs: () => git(p.remote, ['for-each-ref', '--format=%(refname) %(objectname)']) };
}
const TO_MAKE = ['environment:acceptance', 'environment:production', 'label:doing', 'label:stuck', 'record', 'rule:default-branch', 'rule:record'];
const LOOK = ['automation:chat', 'automation:tracker', 'permission:record', 'rule:delivery-file', 'rule:required-check'];
const named = (list) => [...new Set(list.map((id) => id.replace(/^(automation:chat):.*/, '$1')))].sort();
/** Every file of a folder with its bytes, the git folder included. */
const everything = (root) => fs.readdirSync(root, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name)).sort().map((f) => `${f} ${fs.readFileSync(f).toString('base64')}`);

describe('--plan (-009)', () => {
  test('it lists environments, rules, labels, the branch of the record, the pipeline and the automations, and writes nothing', async () => {
    const x = await newProject();
    const before = [x.refs(), everything(x.root)];
    const r = await x.setup(['--plan']);
    assert.equal(r.status, 1, JSON.stringify(r.data, null, 1));
    assert.deepEqual(r.ids('to-do').filter((id) => id !== 'environment:development').sort(), TO_MAKE);
    assert.deepEqual(r.ids('by-hand'), ['pipeline']);
    assert.match(r.of('pipeline').reason, /emberdoor delivery pipeline --at/);
    assert.deepEqual(named(r.ids('to-look-at')), LOOK);
    assert.match(r.of('automation:tracker').what, /https:\/\//, 'with the guide of the vendor');
    assert.match(r.of(r.ids('to-look-at').find((id) => id.startsWith('automation:chat'))).what, /subscribe example\/orders/);
    assert.deepEqual(x.writes(), []);
    assert.deepEqual([x.refs(), everything(x.root)], before);
    assert.ok(!JSON.stringify(r.data).includes(MARKER_TOKEN));
  });

  test('its client cannot write, also when the adapter tries', async () => {
    const x = await newProject();
    const sly = (url) => { const a = fixtureAdapter(url); return { ...a, create: ({ client }) => ({ ...a.create({ client }), readLabels: () => client.request('setup.write', '/label', { method: 'POST', body: { name: 'x' } }) }) }; };
    const r = await x.setup(['--plan'], { adapters: { setup: { github: sly(x.server.url) } } });
    assert.equal(r.status, 2);
    assert.deepEqual(x.writes(), []);
  });

  test('one of --plan and --apply has to be said', async () => {
    const x = await newProject();
    for (const args of [[], ['--plan', '--apply', '--yes']]) assert.equal((await x.setup(args)).status, 2);
    assert.deepEqual(x.server.calls, []);
  });

  test('what was not read is not called missing', async () => {
    const x = await newProject();
    const r = await x.setup(['--plan'], { env: { FORGE_READ_TOKEN: '' } });
    assert.deepEqual([r.of('environment:production').state, r.of('rule:default-branch').state, r.of('label:doing').state], ['could-not-measure', 'could-not-measure', 'could-not-measure']);
    assert.match(r.data.reason, /FORGE_READ_TOKEN/);
  });
});

describe('--apply (-009)', () => {
  test('it makes what is missing, and a second time it changes nothing', async () => {
    const x = await newProject();
    const first = await x.setup(['--apply', '--yes']);
    assert.deepEqual(first.data.made.filter((id) => id !== 'environment:development').sort(), TO_MAKE, JSON.stringify(first.data, null, 1));
    assert.deepEqual([first.status, first.ids('to-do'), first.ids('by-hand')], [1, [], ['pipeline']]);
    const approvers = tenant().environments.find((e) => e.role === 'production').approvers.filter((a) => a.provider === 'github').map((a) => a.accountId);
    assert.deepEqual(x.state.environments.production.reviewers.map((a) => a.id), approvers);
    assert.equal(x.state.environments.production.adminsBypass, false);
    assert.deepEqual([x.state.rules.main.throughChange, x.state.rules[RECORD].throughChange], [true, false], 'the pipeline has to push to the record');
    assert.deepEqual(Object.keys(x.p.record()), ['format-1.json']);

    const before = [x.writes().length, x.refs(), JSON.stringify(x.state)];
    const second = await x.setup(['--apply', '--yes']);
    assert.deepEqual([second.status, second.data.made, second.ids('to-do')], [1, [], []]);
    assert.deepEqual([x.writes().length, x.refs(), JSON.stringify(x.state)], before);
  });

  test('the record that it starts is a good one', async () => {
    const x = await newProject();
    await x.setup(['--apply', '--yes']);
    const out = [];
    const ctx = x.p.ctx(x.root);
    assert.equal(await run(['verify-ledger', '--fetch', '--json'], { root: x.root, kernel: ctx.kernel, env: ctx.env, http: ctx.http, out: (s) => out.push(s), errOut: () => {} }), 0, out.join('\n'));
  });

  test('a step that needs a higher plan is printed and not done; so is one of which nobody knows', async () => {
    for (const offers of [{ approval: false, environment: true, record: false }, {}]) {
      const x = await newProject({ offers });
      const r = await x.setup(['--apply', '--yes']);
      for (const id of ['environment:production', 'rule:default-branch', 'rule:record']) {
        assert.equal(r.of(id).state, 'by-hand', id);
        assert.match(r.of(id).reason, /your plan offers it.*https:\/\/.*read on \d{4}-/, id);
      }
      assert.equal(x.state.environments.production, undefined, 'and no production without its approval');
      assert.deepEqual(x.state.rules, {});
      assert.ok(r.data.made.includes('record'));
    }
    const open = await newProject({ offers: {}, isPrivate: false });
    assert.ok((await open.setup(['--plan'])).ids('to-do').includes('environment:production'), 'a public repository has it on every plan');
  });

  test('an environment that stands is never changed: who may approve, and what would open or replace a protection, is for a person', async () => {
    const account = (id) => ({ kind: 'account', id });
    for (const [there, why] of [
      [{ enforced: true, reviewers: [account('999')], selfReviewPrevented: true, adminsBypass: false }, /for a person to decide/],
      [{ enforced: true, reviewers: [{ kind: 'team', id: '1001' }], selfReviewPrevented: true, adminsBypass: false }, /for a person to decide/],
      [{ enforced: false, reviewers: [], selfReviewPrevented: null, adminsBypass: true }, /waits for nobody/],
    ]) {
      const x = await newProject();
      x.state.environments.production = there;
      const r = await x.setup(['--apply', '--yes']);
      assert.equal(r.of('environment:production').state, 'by-hand');
      assert.match(r.of('environment:production').reason, why);
      assert.deepEqual(x.state.environments.production, there);
      assert.ok(!x.writes().some((c) => c.body.includes('"production"')));
    }
  });

  test('without a yes, in a pipeline, or with a file that is not the one of the default branch, nothing is made', async () => {
    const x = await newProject();
    const refs = x.refs();
    const none = async (r, why, status = 1) => { assert.equal(r.status, status); assert.match(r.data.reason, why); assert.deepEqual([x.writes(), x.refs()], [[], refs]); };
    await none(await x.setup(['--apply']), /nobody is there to say yes/);
    await none(await x.setup(['--apply'], { person: { interactive: true, ask: async () => 'no' } }), /not yes/);
    await none(await x.setup(['--apply', '--yes'], { env: { CI: 'true' } }), /this is a pipeline/);
    const file = path.join(x.root, ...TENANT_FILE.split('/'));
    const mine = JSON.parse(fs.readFileSync(file, 'utf8'));
    mine.environments.find((e) => e.role === 'production').approvers = [{ provider: 'github', accountId: '666' }];
    fs.writeFileSync(file, JSON.stringify(mine));
    await none(await x.setup(['--apply', '--yes']), /not the one of the default branch/);
  });

  test('a step that is too long to be shown whole stops all of them: an approver at its end would be hidden from the yes', async () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ provider: 'github', accountId: `${i}`.padEnd(120, '0') }));
    const x = await newProject({ file: withLabels(tenant((t) => { t.environments.find((e) => e.role === 'production').approvers = many; })) });
    const r = await x.setup(['--apply', '--yes']);
    assert.equal(r.status, 1);
    assert.match(r.data.reason, /more than 2000 characters/);
    assert.deepEqual(x.writes(), []);
  });

  test('with a yes at the terminal, the list was shown before the question', async () => {
    const x = await newProject();
    const said = [];
    const ctx = x.p.ctx(x.root);
    const person = { interactive: true, ask: async () => { said.push('?'); return 'yes'; } };
    await run(['setup', '--apply'], { root: x.root, kernel: ctx.kernel, env: ctx.env, person, out: (s) => said.push(s), errOut: () => {}, http: { adapters: { setup: { github: fixtureAdapter(x.server.url) } }, client: ctx.http.client } });
    const asked = said.indexOf('?');
    assert.ok(asked > 0 && said.slice(0, asked).join('\n').includes('environment:production'));
    assert.match(said.at(-1), /Made on GitHub: .*environment:production/);
  });

  test('what counts is what the platform shows then: a write whose answer was lost, one that was refused, one that is not seen', async () => {
    const lost = await newProject({ answer: (kind, body, state) => { if (kind !== 'label') return null; state.labels.push(body.name); return { status: 502 }; } });
    assert.ok((await lost.setup(['--apply', '--yes'])).data.made.includes('label:doing'));
    for (const [answer, why] of [[{ status: 403 }, /GitHub/], [{ json: {} }, /does not show it yet/]]) {
      const x = await newProject({ answer: (kind) => (kind === 'label' ? answer : null) });
      const r = await x.setup(['--apply', '--yes']);
      assert.equal(r.of('label:doing').state, 'could-not-measure');
      assert.match(r.of('label:doing').reason, why);
      assert.ok(!r.data.made.includes('label:doing'));
      assert.equal(x.writes().filter((c) => c.body.includes('doing')).length, 1, 'a write is not sent twice in one run');
    }
  });

  test('a record that was there and is gone is not started again', async () => {
    const x = await newProject();
    await x.setup(['--apply', '--yes']);
    git(x.p.remote, ['update-ref', '-d', `refs/heads/${RECORD}`]);
    const r = await x.setup(['--apply', '--yes']);
    assert.equal(r.of('record').state, 'could-not-measure');
    assert.match(r.of('record').reason, /verify-ledger/);
    assert.doesNotMatch(x.refs(), /emberdoor/);
  });
});

test('no version can make anything on a real platform: the plan is read there, and --apply does nothing, exit 2', async () => {
  assert.deepEqual(ADAPTERS.setup, {});
  const x = await newProject();
  const repo = '/repos/example/orders';
  const real = await recordingServer({ [`GET ${repo}`]: { json: { private: false, full_name: 'example/orders' } }, [`GET ${repo}/branches/main`]: { json: { name: 'main', protected: true } } });
  closing.push(real);
  const with_ = { adapters: {}, client: { baseUrl: real.url } };
  const plan = await x.setup(['--plan'], with_);
  assert.deepEqual([plan.status, plan.of('rule:default-branch').state, plan.of('environment:production').state, plan.of('label:doing').state], [1, 'there', 'by-hand', 'could-not-measure'], JSON.stringify(plan.data, null, 1));
  assert.match(plan.of('environment:production').reason, /creates nothing on GitHub/);
  const apply = await x.setup(['--apply', '--yes'], with_);
  assert.deepEqual([apply.status, apply.data.made], [2, []]);
  assert.ok(real.calls.length > 0 && real.calls.every((c) => c.method === 'GET'));
  assert.doesNotMatch(x.refs(), /emberdoor/);
  assert.ok(ADDRESS.includes('example/orders'));
});
