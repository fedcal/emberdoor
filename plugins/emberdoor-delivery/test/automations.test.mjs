// M157, M158 · the platforms' own automations: prepared for this project, and seen to be active or not: REQ-DELIV-068, -050.
//
// The answers of Jira below are NOT recordings: only an administrator of a site may ask for them. They are written from the examples in
// https://developer.atlassian.com/cloud/automation/swagger.v3.json (read 2026-12-31). The real site is the *Account* box of each milestone.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';

import { preparedRules } from '../lib/automation-rules.mjs';
import { run } from '../lib/cli.mjs';
import { loadPlatforms } from '../lib/data.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { generated } from './fixtures/pipeline.mjs';
import { MARKER_TOKEN, cleanTemps, project, tenant } from './fixtures/project.mjs';
import { fakeTime, recordingServer } from './fixtures/server.mjs';

const servers = [];
after(async () => { for (const s of servers) await s.close(); cleanTemps(); });

const CLOUD = '182b9218-d56a-453d-9659-3f29ea2aa7eb';
const SITE = `https://api.atlassian.com/ex/jira/${CLOUD}`;
const RULES = `/automation/public/jira/${CLOUD}/rest/v1/rule/summary`;
const PROJECT = `ari:cloud:jira:${CLOUD}:project/10001`;
const NAMES = ['Emberdoor: Branch created -> In Progress', 'Emberdoor: Deployment successful -> Done'];
const JIRA_TOKEN = 'a-token-of-the-reader';
const TEXTS = [NAMES[0], `${NAMES[1]}, when {{deployment.environment}} equals production`];
const summary = (name, state = 'ENABLED', scope = PROJECT) => ({ uuid: '0192e5ac-0e25-71de-ba7b-d972e6a2049a', name, state, description: 'A rule description', actorAccountId: null, authorAccountId: '5b10ac8d82e05b22cc7d4ef5', created: 1743568964.174, updated: 1743568964.174, labels: [], ruleScopeARIs: [scope] });
const page = (data, next = null) => ({ json: { data, links: { self: '?limit=100', next, prev: null } } });
const mine = (edit) => tenant((t) => { t.tracker.site = SITE; delete t.chat; edit?.(t); });
/** What GitHub says, so that only the automations are left open. */
const GITHUB = (() => {
  const environment = (name, ...ids) => ({ json: { id: 1, name, deployment_branch_policy: null, can_admins_bypass: false, protection_rules: [{ id: 2, type: 'required_reviewers', prevent_self_review: true, reviewers: ids.map((id) => ({ type: 'User', reviewer: { id, login: 'someone' } })) }] } });
  return {
    'GET /repos/example/orders': { json: { id: 9, full_name: 'example/orders', private: true } }, 'GET /repos/example/orders/branches/main': { json: { name: 'main', protected: true } },
    'GET /repos/example/orders/environments/acceptance': environment('acceptance', 1001), 'GET /repos/example/orders/environments/production': environment('production', 1002),
    [`GET /ex/jira/${CLOUD}/rest/api/3/project/ORD`]: { json: { id: '10001', key: 'ORD', name: 'Orders', projectTypeKey: 'software' } },
  };
})();

async function check(routes, { file = mine(), seen, online = true, env = {}, settings } = {}) {
  const server = await recordingServer({ ...GITHUB, ...routes });
  servers.push(server);
  const time = fakeTime(Date.parse('2026-12-31T12:00:00Z'));
  const root = project(file, { settings: { releasesFrom: 'tag', ...settings, ...(seen ? { automationsSeen: seen } : {}) } });
  const said = [];
  for (const more of [['--json'], []]) {
    await run(['check', ...(online ? ['--online'] : []), ...more], {
      root, kernel, now: time.now, env: { FORGE_READ_TOKEN: MARKER_TOKEN, JIRA_READ_TOKEN: JIRA_TOKEN, JIRA_EMAIL: 'reader@example.org', ...env }, out: (s) => said.push(s), errOut: (s) => said.push(s),
      http: { client: { baseUrl: server.url, now: time.now, sleep: time.sleep, random: () => 0 } },
    });
  }
  const data = JSON.parse(said[0]);
  return { data, text: said[1], server, exit: data.exitCode, parts: data.capabilities.filter((c) => c.id.startsWith('automation:') && c.doneBy.kind !== 'nobody'), cap: (id) => data.capabilities.find((c) => c.id === id) };
}
const words = (c) => [c.reason?.text, ...c.notes.map((n) => n.text), c.needs?.text].join(' ');

describe('the rules are prepared for the columns of this project (-068)', () => {
  const jira = loadPlatforms().tracker.jira;
  const of = (stateMap, edit) => preparedRules(tenant((t) => { t.tracker.stateMap = stateMap; edit?.(t); }), jira);
  test('with one column of each kind: a branch starts the work, and it is done when production has it', () => {
    const { rules, byPerson } = of({ 'To Do': 'ready', 'In Arbeit': 'in-progress', Fertig: 'done', Blocked: 'blocked' });
    assert.deepEqual(rules.map((r) => [r.trigger, r.condition, r.column]), [['Branch created', null, 'In Arbeit'], ['Deployment successful', '{{deployment.environment}} equals production', 'Fertig']]);
    assert.deepEqual(byPerson, ['To Do', 'Blocked']);
  });
  test('with two of a kind: a review, and a merge into the default branch of this project', () => {
    const { rules, byPerson } = of({ Doing: 'in-progress', Review: 'in-progress', Testing: 'in-progress', Merged: 'done', Live: 'done' }, (t) => { t.forge.defaultBranch = 'trunk'; });
    assert.deepEqual(rules.map((r) => [r.id, r.condition, r.column]), [
      ['branch-created', null, 'Doing'], ['change-opened', null, 'Review'], ['change-merged', '{{pullRequest.destinationBranch}} equals trunk', 'Merged'], ['deployed', '{{deployment.environment}} equals production', 'Live']]);
    assert.deepEqual(byPerson, ['Testing']);
  });
  test('without a column, or without an environment that the platform knows, a rule is not invented', () => {
    assert.deepEqual(of({ 'To Do': 'ready' }).rules, []);
    assert.deepEqual(of({ Done: 'done' }, (t) => { delete t.environments.find((e) => e.role === 'production').forgeEnvironment; }).rules, []);
  });
  test('the report gives each one: name, trigger, condition, column, permission and what the plan allows', async () => {
    const r = await check({}, { online: false });
    assert.deepEqual(r.parts.map((c) => [c.id, c.state, c.finding]), [['automation:tracker:branch-created', 'not-checkable', false], ['automation:tracker:deployed', 'not-checkable', false]]);
    for (const part of [...NAMES, 'trigger "Branch created"', '{{deployment.environment}} equals production', 'move the item to "Done"', 'administer the space', '150']) assert.ok(r.text.includes(part), `${part}\n${r.text}`);
    assert.match(words(r.parts[0]), /no rule for To Do, Blocked/);
    assert.deepEqual(r.server.calls, []);
  });
});

describe('what the check says of each rule (-068)', () => {
  test('active, and how it was seen: its setting was read, and what it does was not', async () => {
    const r = await check({ [`GET ${RULES}?limit=100`]: page([summary('Another'), summary(NAMES[0])], '?cursor=bbb&limit=100'), [`GET ${RULES}?cursor=bbb&limit=100`]: page([summary(NAMES[1], 'ENABLED', `ari:cloud:jira::site/${CLOUD}`)]) });
    assert.deepEqual(r.parts.map((c) => [c.state, c.finding]), [['active', false], ['active', false]], r.text);
    assert.equal(r.exit, 0, r.text);
    assert.match(words(r.parts[0]), /its setting was read.*what the rule does was not/s);
    assert.ok(r.server.calls.every((x) => x.method === 'GET'));
  });
  test('missing: not there, switched off, or for another project: exit 1, with the permission and the plan it needs', async () => {
    const other = `ari:cloud:jira:${CLOUD}:project/10002`;
    for (const [rules, why] of [[[], /no rule with this name/], [[summary(NAMES[0]), summary(NAMES[1], 'DISABLED')], /switched off/], [[summary(NAMES[0]), summary(NAMES[1], 'ENABLED', other)], /not for this project/]]) {
      const r = await check({ [`GET ${RULES}?limit=100`]: page(rules) });
      const c = r.cap('automation:tracker:deployed');
      assert.deepEqual([r.exit, c.state, c.finding, why.test(words(c))], [1, 'missing', true, true], words(c));
      assert.match(c.needs.text, /administer the space.*150/s);
    }
  });
  test('what the platform does not let a program see is not measured, exit 2, and never active', async () => {
    const answers = {
      'an account that is no administrator': [{ [`GET ${RULES}?limit=100`]: { status: 403, json: {} } }, /only to an administrator/], 'a platform that is down': [{ [`GET ${RULES}?limit=100`]: { status: 500, json: {} } }, /500/],
      'an answer in another form': [{ [`GET ${RULES}?limit=100`]: { json: { data: [{ name: NAMES[0] }], links: { next: null } } } }, /shape/], 'a next page that leads elsewhere': [{ [`GET ${RULES}?limit=100`]: page([], '//evil.example/x') }, /shape/],
      'a project that is not there': [{ [`GET ${RULES}?limit=100`]: page(NAMES.map((n) => summary(n))), [`GET /ex/jira/${CLOUD}/rest/api/3/project/ORD`]: { status: 404 } }, /project/],
    };
    for (const [name, [routes, why]] of Object.entries(answers)) {
      const r = await check(routes);
      assert.deepEqual([r.exit, ...r.parts.map((c) => c.state)], [2, 'could-not-measure', 'could-not-measure'], name);
      assert.match(words(r.parts[0]), why, name);
    }
    const site = await check({}, { file: mine((t) => { t.tracker.site = 'https://example.atlassian.net'; }) });
    assert.deepEqual([site.exit, /cloud id/.test(words(site.parts[0]))], [2, true]);
    for (const provider of ['github', 'gitlab', 'azure-devops']) {
      const r = await check({}, { file: mine((t) => { t.tracker.provider = provider; }) });
      assert.deepEqual([r.exit, r.parts.map((c) => [c.id, c.state])], [2, [['automation:tracker', 'could-not-measure']]], provider);
    }
  });
  test('a person who saw a test item move can say so, for this very rule; a platform that says otherwise wins', async () => {
    const seen = TEXTS.map((text, i) => ({ id: ['automation:tracker:branch-created', 'automation:tracker:deployed'][i], for: text, by: 'A. Person', at: '2026-12-30' }));
    const refused = { [`GET ${RULES}?limit=100`]: { status: 403, json: {} } };
    const r = await check(refused, { seen });
    assert.deepEqual([r.exit, ...r.parts.map((c) => c.state)], [0, 'active', 'active'], r.text);
    assert.match(words(r.parts[0]), /A\. Person.*2026-12-30.*no program/s);
    assert.equal((await check({ [`GET ${RULES}?limit=100`]: page([]) }, { seen })).exit, 1);
    for (const [edit, why] of [[{ for: 'Emberdoor: Branch created -> Doing' }, /another rule/], [{ at: '2027-01-02' }, /day that is not later than today/], [{ at: 'yesterday' }, /day/], [{ by: '' }, /name/]]) {
      const bad = await check(refused, { seen: [{ ...seen[0], ...edit }, seen[1]] });
      assert.deepEqual([bad.exit, bad.parts[0].state, why.test(words(bad.parts[0]))], [2, 'could-not-measure', true], words(bad.parts[0]));
    }
    assert.equal((await check({}, { seen, online: false })).parts[0].state, 'not-checkable', 'offline nothing is said of it');
  });
});

describe('the notices of each channel (-050)', () => {
  const REST = 'subscribe example/orders workflows:{event:"pull_request","release","workflow_dispatch"} deployments';
  const COMMAND = `/github ${REST}`;
  const two = () => mine((t) => { delete t.tracker; t.chat = [{ provider: 'slack', channel: '#deploys', connectedBy: 'github-app' }, { provider: 'teams', channel: 'Deploys', connectedBy: 'github-app' }]; });
  test('the subscription is prepared for each one, and with no way to read it the check does not say that it is active', async () => {
    const r = await check({}, { file: two() });
    assert.deepEqual([r.exit, ...r.parts.map((c) => [c.id, c.state])], [2, ['automation:chat:slack', 'could-not-measure'], ['automation:chat:teams', 'could-not-measure']]);
    assert.ok(words(r.parts[0]).includes(`in the channel, ${COMMAND}`) && words(r.parts[1]).includes(`in the channel, @GitHub ${REST}`) && words(r.parts[0]).includes('"for":"#deploys, '), r.text);
    assert.match(words(r.parts[0]), /permission to install apps/);
  });
  test('it asks for the runs that start a delivery, and says what each notice shows: without the events the app tells only of pull requests', async () => {
    const r = await check({}, { file: two(), online: false });
    const said = r.parts[0].notes.find((n) => n.code === 'notice-shows');
    assert.match(said.text, /request to approve it.*when it failed.*deployments: each change of state.*pull_request, release, workflow_dispatch/);
    const { on } = generated().raw;
    assert.deepEqual(Object.keys(on).filter((event) => !said.values.events.includes(event)), [], 'every event that starts the pipeline that Emberdoor prints');
    assert.match(words((await check({}, { file: two(), online: false, settings: { releasesFrom: 'branch' } })).parts[0]), /"pull_request","push","workflow_dispatch"/);
  });
  test('until a person says that a test notice arrived, with name and day', async () => {
    const seen = [{ id: 'automation:chat:slack', for: `#deploys, ${COMMAND}`, by: 'A. Person', at: '2026-12-31' }];
    const r = await check({}, { file: two(), seen });
    assert.deepEqual([r.exit, ...r.parts.map((c) => c.state)], [2, 'active', 'could-not-measure']);
    const both = await check({}, { file: two(), seen: [...seen, { ...seen[0], id: 'automation:chat:teams', for: `Deploys, @GitHub ${REST}` }] });
    assert.equal(both.exit, 0, both.text);
  });
  test('the entry to copy is in the report, and copying it is enough', async () => {
    const r = await check({}, { file: two() });
    const entry = JSON.parse(/\{"id":.*"at":"[^"]*"\}/.exec(words(r.parts[0]))[0]);
    const again = await check({}, { file: two(), seen: [{ ...entry, by: 'A. Person', at: '2026-12-31' }] });
    assert.equal(again.parts[0].state, 'active');
  });
  test('a channel that the file does not say how it is connected is a finding: the app is not there', async () => {
    const r = await check({}, { file: mine((t) => { delete t.tracker; t.chat = [{ provider: 'slack', channel: '#deploys' }]; }) });
    assert.deepEqual([r.exit, r.parts[0].state, r.parts[0].finding], [1, 'missing', true]);
    assert.match(r.parts[0].needs.text, /permission to install apps/);
  });
});
