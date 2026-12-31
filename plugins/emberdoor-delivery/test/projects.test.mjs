// M152 · the file has to fit real projects before its format is fixed (REQ-DELIV-001, -005).
// Each case is a project that the first version of the format refused or could not complete.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';

import { cleanTemps, emberdoorJson, project, tenant } from './fixtures/project.mjs';

after(cleanTemps);

const cap = (r, id) => r.data?.capabilities.find((c) => c.id === id);
const check = (file, args = []) => emberdoorJson(project(file), ['check', ...args]);
const env = (t, role) => t.environments.find((e) => e.role === role);
const complete = (name, edit, more = () => {}) => test(name, () => {
  const r = check(tenant(edit));
  assert.deepEqual(r.data.problems, [], r.all);
  assert.equal(r.status, 0, r.all);
  more(r);
});
const WHY = 'one customer, who tries it in development';

describe('projects that fit', () => {
  complete('production only', (t) => {
    t.environments = [env(t, 'production')];
    t.notUsed = [{ role: 'development', reason: WHY }, { role: 'acceptance', reason: WHY }];
  }, (r) => {
    assert.equal(cap(r, 'environment:acceptance').state, 'skipped');
    assert.match(cap(r, 'environment:acceptance').notes[0].text, /one customer/);
  });
  complete('six environments, each with its own approvers', (t) => {
    const like = (id, role, order, account) => ({ ...structuredClone(env(t, role)), id, order, approvers: [{ provider: 'github', accountId: account }] });
    t.environments = [like('dev', 'development', 1, '1'), like('test-a', 'acceptance', 2, '2'), like('test-b', 'acceptance', 3, '3'), like('pre', 'acceptance', 4, '4'), like('demo', 'acceptance', 5, 'anna.verdi'), like('live', 'production', 6, '6')];
  });
  complete('three services, not all in each environment', (t) => { env(t, 'development').components = ['api']; });
  complete('a library: packages, and no environment at all', (t) => {
    t.components[0].artifact = { kind: 'package', name: '@example/orders' };
    t.components[1].artifact = { kind: 'package', name: 'com.example:orders' };
    t.environments = [];
    t.notUsed = ['development', 'acceptance', 'production'].map((role) => ({ role, reason: 'a library that nobody deploys' }));
  });
  complete('a mobile app and a static site', (t) => {
    t.components[0].artifact = { kind: 'store', name: 'com.example.orders' };
    t.components[1].artifact = { kind: 'file', name: 'site.zip' };
  });
  complete('a code platform and a tracker on the company\'s own servers', (t) => {
    t.forge = { ...t.forge, provider: 'gitlab', site: 'https://git.example.com/scm', repository: 'group/sub group/orders' };
    t.tracker.site = 'https://tools.example.com/jira';
  });
  complete('a project with a space in its name', (t) => { t.forge = { ...t.forge, provider: 'azure-devops', repository: 'example/Order Desk/orders' }; });
  complete('a pipeline that is not the code platform\'s', (t) => { t.ci = { provider: 'jenkins' }; }, (r) => {
    assert.equal(cap(r, 'ci').doneBy.name, 'Jenkins');
  });
  complete('.NET results, forward-only, and approval by a change ticket', (t) => {
    t.components[0].results = [{ kind: 'unit', format: 'trx', glob: 'TestResults/*.trx' }];
    t.endToEnd.results = [{ format: 'trx', glob: 'e2e/*.trx' }];
    Object.assign(env(t, 'production'), { approval: 'ticket', rollback: { strategy: 'forward-only', runbook: env(t, 'production').rollback.runbook } });
  }, (r) => {
    assert.equal(cap(r, 'approval:production').state, 'manual');
    assert.ok(cap(r, 'approval:production').notes.some((n) => n.code === 'approval-by-ticket'));
  });
  complete('two chats at once', (t) => { t.chat.push({ provider: 'teams', channel: 'Orders', connectedBy: 'github-app' }); }, (r) => {
    assert.equal(cap(r, 'chat:slack').state, 'configured');
    assert.equal(cap(r, 'chat:teams').state, 'configured');
    assert.ok(cap(r, 'automation:chat:teams'));
  });
  complete('its only tests have a name of their own', (t) => { t.components[0].results = [{ kind: 'pytest', format: 'junit-xml', glob: 'reports/*.xml' }]; });
  complete('fields of its own, which nothing reads and the check names', (t) => {
    t.extra = { costCentre: '42' };
    t.limits = { modelUsdPerRun: 5, confirmPaidCi: true };
    t.tasks = { overlap: 'refuse', throwaway: { database: 'orders_{item}' } };
    t.stateLabels = [{ kind: 'task', state: 'mergeable', label: 'Ready to merge' }];
    t.environments[0].extra = { region: 'eu' };
  }, (r) => {
    // `start` reads the limit of a run, `pick` the rule on overlaps and `status` the labels: those three are not in the list.
    assert.deepEqual([...r.data.ignored].sort(), ['environments.0.extra.region', 'extra.costCentre', 'limits.confirmPaidCi', 'tasks.throwaway']);
  });
  complete('labels in its own language', (t) => { env(t, 'acceptance').label = 'Collaudo'; }, (r) => {
    assert.equal(cap(r, 'environment:acceptance').label, 'Collaudo');
  });
});

describe('what is still refused, by name', () => {
  const refused = (name, edit, path, text) => test(name, () => {
    const r = check(tenant(edit));
    assert.equal(r.status, 1, r.all);
    const p = r.data.problems.find((x) => x.path === path);
    assert.ok(p, JSON.stringify(r.data.problems));
    assert.match(p.text, text);
  });
  refused('a component that is not there', (t) => { t.environments[0].components = ['apy']; }, 'environments.0.components', /apy/);
  refused('a role that is both used and not used', (t) => { t.notUsed = [{ role: 'production', reason: WHY }]; }, 'notUsed', /production/);
  refused('a format of results nobody knows', (t) => { t.components[0].results[0].format = 'junit'; }, 'components.0.results.0.format', /Known: junit-xml, trx/);
  refused('a kind of approval nobody knows', (t) => { t.environments[2].approval = 'mail'; }, 'environments.2.approval', /Known: platform, manual, ticket/);
  refused('a way back nobody knows', (t) => { t.environments[2].rollback.strategy = 'undo'; }, 'environments.2.rollback.strategy', /Known: previous-digest/);
  refused('a kind of artifact nobody knows', (t) => { t.components[0].artifact.kind = 'image'; }, 'components.0.artifact.kind', /Known: container/);
  refused('a container with a tag', (t) => { t.components[0].artifact.name += ':latest'; }, 'components.0.artifact.name', /no tag/);
  refused('a segment of dots in the repository', (t) => { t.forge.repository = 'a/..'; }, 'forge.repository', /./);
  refused('a segment of dots in the name of an environment', (t) => { t.environments[2].forgeEnvironment = '..'; }, 'environments.2.forgeEnvironment', /./);
  refused('a value where the name of a variable goes', (t) => { t.forge.credentials.token = 'ZX81QWERTYUIOPASDFGHJKL9'; }, 'forge.credentials.token', /name of a variable/);
  test('that value is not printed', () => {
    const r = check(tenant((t) => { t.environments[0].credentials = ['ZX81QWERTYUIOPASDFGHJKL9']; }));
    assert.equal(r.status, 1);
    assert.ok(!r.all.includes('ZX81'), r.all);
  });
  test('a secret inside extra is refused too', () => {
    const token = ['ghp_', 'a1B2c3D4'.repeat(5)].join('');
    const r = check(tenant((t) => { t.extra = { note: token }; }));
    assert.equal(r.status, 1);
    assert.ok(!r.all.includes(token));
  });
});

test('a stack with a typing error is said, and is not an error: the list is not complete', () => {
  const r = check(tenant((t) => { t.components[0].stack = 'mavn'; }));
  assert.equal(r.status, 0, r.all);
  assert.ok(cap(r, 'component:api').notes.some((n) => n.code === 'stack-not-known' && n.values.stack === 'mavn'));
});
