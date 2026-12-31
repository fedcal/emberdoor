// M152 · what the user's plan does not enforce: REQ-DELIV-006, -002, -003, -065.
//
// The answers below are NOT recordings of a live account. They are written from the response schema in
// https://docs.github.com/en/rest/deployments/environments (read 2026-12-24). The comparison with a
// real repository is the *Account* box of M152 and stays open until the closing trial (M164).
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { releaseRef } from '../lib/approvals.mjs';
import fs from 'node:fs';
import path from 'node:path';

import { run } from '../lib/cli.mjs';
import { PLUGIN, cleanTemps, project, tenant, MARKER_TOKEN } from './fixtures/project.mjs';
import { recordingServer, fakeTime } from './fixtures/server.mjs';
import { kernel } from './fixtures/kernel.mjs';

const servers = [];
after(async () => { for (const s of servers) await s.close(); cleanTemps(); });

const REPO = '/repos/example/orders';
const reviewers = (name, ...ids) => ({
  id: 1,
  name,
  protection_rules: [{ id: 2, type: 'required_reviewers', prevent_self_review: true, reviewers: ids.map((id) => ({ type: 'User', reviewer: { id, login: 'someone' } })) }],
  deployment_branch_policy: null,
  can_admins_bypass: false,
});
const NONE = { id: 1, name: 'production', protection_rules: [{ id: 3, type: 'branch_policy' }], can_admins_bypass: true };
const answers = ({ isPrivate, acceptance = reviewers('acceptance', 1001), production }) => ({
  [`GET ${REPO}`]: { json: { id: 9, full_name: 'example/orders', private: isPrivate, visibility: isPrivate ? 'private' : 'public', default_branch: 'main' } },
  [`GET ${REPO}/branches/main`]: { json: { name: 'main', protected: true } }, [`GET ${REPO}/environments/acceptance`]: { json: acceptance },
  [`GET ${REPO}/environments/production`]: { json: production },
});

async function online(routes, { file = tenant(), env = { FORGE_READ_TOKEN: MARKER_TOKEN }, args = [], settings } = {}) {
  const server = await recordingServer(routes);
  servers.push(server);
  const time = fakeTime();
  const out = [];
  const status = await run(['check', '--online', ...args], {
    root: project(file, { settings }), kernel, env, out: (s) => out.push(s), errOut: (s) => out.push(s),
    http: { client: { baseUrl: server.url, now: time.now, sleep: time.sleep, random: () => 0 } },
  });
  return { status, text: out.join('\n'), server };
}
async function onlineJson(routes, opts = {}) {
  const r = await online(routes, { ...opts, args: ['--json'] });
  const data = JSON.parse(r.text);
  return { ...r, data, cap: (id) => data.capabilities.find((c) => c.id === id) };
}

describe('the approval of production', () => {
  const unprotected = () => answers({ isPrivate: true, production: NONE });

  test('a private repository without reviewers: manual, the plan that offers it, what is not enforced', async () => {
    const r = await onlineJson(unprotected());
    const c = r.cap('approval:production');
    assert.equal(c.state, 'manual');
    assert.equal(c.plan.offeredBy, 'GitHub Enterprise');
    assert.match(c.plan.source, /^https:\/\/docs\.github\.com\//);
    assert.match(c.plan.readOn, /^\d{4}-\d\d-\d\d$/);
    assert.match(c.notes.map((n) => n.text).join(' '), /anyone who can run the workflow can deploy/);
    assert.equal(r.status, 1, 'the file says platform and the platform enforces nothing');
  });

  test('the same repository with "manual" in the file is not a finding', async () => {
    const file = tenant((t) => { t.environments[2].approval = 'manual'; });
    const r = await onlineJson(unprotected(), { file });
    assert.equal(r.cap('approval:production').state, 'manual');
    assert.equal(r.status, 0, r.text);
  });

  test('a public repository without reviewers names no plan to buy', async () => {
    const c = (await onlineJson(answers({ isPrivate: false, production: NONE }))).cap('approval:production');
    assert.equal(c.state, 'manual');
    assert.equal(c.plan, null);
    assert.match(c.notes.map((n) => n.text).join(' '), /public/);
  });

  test('with reviewers it is enforced, exit 0', async () => {
    const r = await onlineJson(answers({ isPrivate: false, production: reviewers('production', 1002) }));
    assert.equal(r.cap('approval:production').state, 'enforced');
    assert.equal(r.status, 0, r.text);
  });

  test('reviewers that differ from the file, self-review and an administrator bypass are said', async () => {
    const production = { ...reviewers('production', 7), can_admins_bypass: true };
    production.protection_rules[0].prevent_self_review = false;
    const notes = (await onlineJson(answers({ isPrivate: false, production }))).cap('approval:production').notes.map((n) => n.text).join(' ');
    assert.match(notes, /not a reviewer on the platform: 1002/);
    assert.match(notes, /not in the delivery file: 7/);
    assert.match(notes, /may approve it too/);
    assert.match(notes, /bypass/);
  });

  test('an environment the forge does not have is manual, and a finding when the file says platform', async () => {
    const routes = unprotected();
    delete routes[`GET ${REPO}/environments/production`];
    const r = await onlineJson(routes);
    assert.equal(r.cap('approval:production').state, 'manual');
    assert.equal(r.status, 1);
  });
});

describe('no answer is could-not-measure, exit 2, never enforced', () => {
  const good = () => answers({ isPrivate: false, production: reviewers('production', 1002) });
  const cases = {
    'the platform is down': { [`GET ${REPO}`]: { status: 503 } },
    'the token may not read the environment': { [`GET ${REPO}/environments/production`]: { status: 403, json: {} } },
    'the answer is not JSON': { [`GET ${REPO}/environments/production`]: { text: '<html>' } },
    'the rules have an unknown shape': { [`GET ${REPO}/environments/production`]: { json: { name: 'production', protection_rules: 'yes' } } },
    'the rules are missing': { [`GET ${REPO}/environments/production`]: { json: { message: 'something else' } } },
    'a reviewer has an unknown shape': { [`GET ${REPO}/environments/production`]: { json: { name: 'production', protection_rules: [{ type: 'required_reviewers', reviewers: [{ type: 'Robot', reviewer: {} }] }] } } },
    'the visibility is missing': { [`GET ${REPO}`]: { json: { id: 1 } } },
  };
  for (const [name, change] of Object.entries(cases)) {
    test(name, async () => {
      const r = await onlineJson({ ...good(), ...change });
      assert.equal(r.cap('approval:production').state, 'could-not-measure');
      assert.equal(r.status, 2, r.text);
    });
  }

  test('a credential that is not set: its name, what it blocks, and no call (-003)', async () => {
    const r = await online(good(), { env: {} });
    assert.equal(r.status, 2);
    assert.match(r.text, /FORGE_READ_TOKEN is not set/);
    assert.match(r.text, /could-not-measure\s+approval:production/);
    assert.equal(r.server.calls.length, 0);
  });

  test('a forge this version cannot read is said by name', async () => {
    const file = tenant((t) => { t.forge = { ...t.forge, provider: 'gitlab' }; });
    const r = await online(good(), { file });
    assert.equal(r.status, 2);
    assert.match(r.text, /cannot read GitLab/);
    assert.equal(r.server.calls.length, 0);
  });
});

describe('the refs that may deploy', () => {
  const POLICIES = `GET ${REPO}/environments/production/deployment-branch-policies?per_page=100`;
  const CUSTOM = { protected_branches: false, custom_branch_policies: true };
  const PROTECTED = { protected_branches: true, custom_branch_policies: false };
  const list = (...rules) => ({ json: { total_count: rules.length, branch_policies: rules.map(([type, name], id) => ({ id, name, type })) } });
  const BRANCHES = list(['branch', 'main'], ['branch', 'hotfix/*']);
  const TAGS = list(['tag', 'v*']);
  const BOTH = list(['branch', 'main'], ['tag', 'v*']);
  const seen = async (releasesFrom, policy, policies, more = {}) => {
    const production = { ...reviewers('production', 1002), deployment_branch_policy: policy, ...more };
    const r = await onlineJson({ ...answers({ isPrivate: true, production }), ...(policies ? { [POLICIES]: policies } : {}) }, { settings: releasesFrom === undefined ? {} : { releasesFrom } });
    const a = r.cap('approval:production');
    assert.equal(a.state, 'enforced', 'the approval is a question of its own');
    assert.equal(a.finding, false);
    const c = r.cap('release-ref:production');
    return { note: a.notes.filter((n) => n.code.startsWith('refs-')).map((n) => n.code), tags: a.notes.find((n) => n.code === 'refs-tags')?.values.tags, exit: r.data.exitCode, state: c && [c.state, c.finding, (c.reason ?? c.notes[0])?.code ?? null], reason: c?.reason?.text };
  };

  test('a project that releases from a tag: a rule that names no tag refuses every release, and is a finding', async () => {
    for (const [policy, policies] of [[PROTECTED], [CUSTOM, BRANCHES]]) {
      const r = await seen('tag', policy, policies);
      assert.deepEqual([r.exit, r.state], [1, ['partial', true, 'refs-no-tag']]);
    }
    for (const policies of [TAGS, BOTH]) assert.deepEqual((await seen('tag', CUSTOM, policies)).state, ['configured', false, null]);
    assert.equal((await seen('tag', CUSTOM, BOTH)).exit, 0);
  });

  test('a project that releases from a branch with its own pipeline is right too: clean, and only a rule without branches stops it', async () => {
    for (const [policy, policies] of [[PROTECTED], [CUSTOM, BRANCHES], [CUSTOM, BOTH]]) {
      const r = await seen('branch', policy, policies);
      assert.deepEqual([r.exit, r.state], [0, ['configured', false, null]]);
    }
    const r = await seen('branch', CUSTOM, TAGS);
    assert.deepEqual([r.exit, r.state], [1, ['partial', true, 'refs-no-branch']]);
  });

  test('a project that does not say which: not measured, with the question and where to answer it', async () => {
    const r = await seen(undefined, CUSTOM, BRANCHES);
    assert.deepEqual([r.exit, r.state], [2, ['could-not-measure', false, 'releases-from-unknown']]);
    assert.match(r.reason, /from a tag or from a branch\?.*"releasesFrom": "tag".*"branch"/);
  });

  test('a value that is not one of the two is never clean, whatever the rule names, and the accepted ones are said', async () => {
    for (const said of ['Branch', 'both', '', true]) {
      for (const [policy, policies] of [[CUSTOM, TAGS], [CUSTOM, BRANCHES], [null]]) {
        const r = await seen(said, policy, policies);
        assert.deepEqual([r.exit, r.state], [2, ['could-not-measure', false, 'releases-from-value']], String(said));
        assert.match(r.reason, /"tag" or "branch"/);
      }
    }
  });

  test('offline the value is looked at too', () => {
    const about = (releasesFrom) => releaseRef({ id: 'production', role: 'production' }, { online: null, name: { id: 'x', name: 'X' }, releasesFrom });
    assert.deepEqual(about('Branch').map((c) => [c.state, c.reason.code]), [['could-not-measure', 'releases-from-value']]);
    for (const known of ['tag', 'branch', null]) assert.deepEqual(about(known), []);
  });

  test('nothing to ask when every ref may deploy, when tags are named, or when the rule was not read', async () => {
    assert.deepEqual(await seen(undefined, null), { note: ['refs-any'], tags: undefined, exit: 0, state: undefined, reason: undefined });
    const tags = await seen(undefined, CUSTOM, BOTH);
    assert.deepEqual([tags.note, tags.tags, tags.exit, tags.state], [['refs-tags'], ['v*'], 0, undefined]);
    const odd = { json: { total_count: 1, branch_policies: [{ name: 'x', type: 'odd' }] } };
    for (const bad of [{ status: 403, json: {} }, { json: { total_count: 31, branch_policies: [] } }, odd]) assert.deepEqual((await seen('tag', CUSTOM, bad)).note, ['refs-not-read']);
    assert.deepEqual((await seen('tag', undefined)).note, ['refs-not-read']);
  });

  test('without a reviewer too, and never for development', async () => {
    const file = tenant((t) => { for (const e of t.environments) e.approval = 'manual'; });
    const only = (name) => ({ ...NONE, name, deployment_branch_policy: PROTECTED });
    const routes = { ...answers({ isPrivate: true, acceptance: only('acceptance'), production: only('production') }), [`GET ${REPO}/environments/development`]: { json: only('development') } };
    const r = await onlineJson(routes, { file, settings: { releasesFrom: 'tag' } });
    assert.deepEqual(r.data.capabilities.filter((c) => c.id.startsWith('release-ref:')).map((c) => [c.id, c.finding]), [['release-ref:acceptance', true], ['release-ref:production', true]]);
  });
});

describe('the calls', () => {
  test('are read-only, go to the platform of the tenant, and print no credential (-003, -065)', async () => {
    for (const args of [[], ['--json']]) {
      const r = await online(answers({ isPrivate: true, production: NONE }), { args });
      assert.deepEqual(r.server.calls.map((c) => `${c.method} ${c.path}`), [`GET ${REPO}`, `GET ${REPO}/branches/main`, `GET ${REPO}/environments/acceptance`, `GET ${REPO}/environments/production`]);
      assert.ok(r.server.calls.every((c) => c.authorization === `Bearer ${MARKER_TOKEN}`));
      assert.ok(!r.text.includes(MARKER_TOKEN));
    }
  });

  test('an environment name with a slash or dots stays one segment of the path', async () => {
    const file = tenant((t) => { t.environments[2].forgeEnvironment = '../../user'; });
    const r = await online(answers({ isPrivate: true, production: NONE }), { file });
    assert.equal(r.server.calls.at(-1).path, `${REPO}/environments/..%2F..%2Fuser`);
  });
});

describe('the plan facts', () => {
  const { facts } = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'data', 'plans.json'), 'utf8'));
  test('every one has a source, a date that is not in the future, and a statement', () => {
    assert.ok(facts.length > 0);
    for (const f of facts) {
      assert.match(f.source, /^https:\/\/(docs\.github\.com|docs\.gitlab\.com|learn\.microsoft\.com|www\.atlassian\.com|code\.claude\.com)\//, f.id);
      assert.match(f.readOn, /^\d{4}-\d\d-\d\d$/, f.id);
      assert.ok(Date.parse(f.readOn) <= Date.now(), f.id);
      assert.ok(f.statement.length > 20, f.id);
    }
    assert.equal(new Set(facts.map((f) => f.id)).size, facts.length);
  });
  test('the check prints both', async () => {
    const r = await online(answers({ isPrivate: true, production: NONE }), { args: ['--plans'] });
    for (const f of facts.filter((x) => x.provider === 'github')) assert.ok(r.text.includes(`${f.source}, read ${f.readOn}`), f.id);
  });
});
