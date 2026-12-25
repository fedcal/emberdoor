// The order of a project with a development branch, and of one with a single environment (docs/adr/0013, sections 1 and 2).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { replay } from '../lib/advance.mjs';
import { countsFor } from '../lib/order.mjs';
import { parseTenant } from '../lib/tenant.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { tenant } from './fixtures/project.mjs';
import { PASSING, at, person, releaseFacts, sha, taskFacts } from './fixtures/history.mjs';

const actor = { kind: 'engine', tenantFileCommit: '1'.repeat(40) };
const run = (kind, facts, file, seams = PASSING) => replay({ kind, id: facts.id, tenant: file, facts, seams, actor });
const path = (...a) => run(...a).map((s) => s.to);
const second = (edit) => tenant((t) => { t.schema = 'tenant.v2'; edit(t); });
const without = (t, ...roles) => { t.environments = t.environments.filter((e) => !roles.includes(e.role)); t.notUsed = roles.map((role) => ({ role, reason: 'this project has no such place' })); };
const DEVELOP = second((t) => { t.branches = { development: 'develop' }; });
const STRAIGHT = second((t) => { t.branches = { development: 'develop', mergeInto: ['develop'] }; without(t, 'development'); });
const ONE = second((t) => { t.oneEnvironment = true; without(t, 'development', 'acceptance'); });
const into = (branch) => (f) => { f.changes[0].targets = [{ branch, at: at(20) }]; };
const TO_MERGE = ['planned', 'assigned', 'in_development', 'in_verification', 'in_development', 'in_verification'];

describe('a development branch', () => {
  test('a merge into it is the merge of the task, with the environment that is filled before', () => {
    assert.deepEqual(path('task', taskFacts(into('develop')), DEVELOP), [...TO_MERGE, 'dev_queued', 'in_functional_test', 'mergeable', 'merged']);
  });
  test('without that environment the checks of the change are enough, and the step names the commit that was tested', () => {
    const steps = run('task', taskFacts(into('develop')), STRAIGHT);
    assert.deepEqual(steps.map((s) => s.to), [...TO_MERGE, 'mergeable', 'merged']);
    assert.ok(steps.find((s) => s.to === 'mergeable').evidence.some((e) => e.kind === 'candidate' && e.commit === sha('two')));
  });
  test('a change into another branch, or into nobody knows which, is not one', () => {
    for (const edit of [into('main'), () => {}]) assert.equal(path('task', taskFacts(edit), STRAIGHT).at(-1), 'in_development');
  });
  test('the branch it goes into can change while it is open', () => {
    const facts = taskFacts((f) => { f.changes[0].targets = [{ branch: 'main', at: at(20) }, { branch: 'develop', at: at(45) }]; });
    assert.equal(path('task', facts, STRAIGHT).at(-1), 'merged');
    assert.equal(countsFor(STRAIGHT, facts.changes[0]), true);
  });
  test('a project that names none, and has no development environment, waits as it did', () => {
    const plain = tenant((t) => without(t, 'development'));
    assert.equal(path('task', taskFacts(), plain).at(-1), 'dev_queued');
    assert.deepEqual(run('task', taskFacts(into('anything')), tenant()), run('task', taskFacts(), tenant()));
  });
});

describe('one environment', () => {
  const said = (kind, minute, by = '1002') => ({ kind, trial: true, enforcement: 'stated', by: person(by), at: at(minute), ref: `decision/r-7/${minute}` });
  const facts = (...words) => releaseFacts((f) => {
    for (const list of ['tests', 'deployments', 'observations']) f[list] = f[list].filter((x) => x.environment === 'production');
    f.decisions = [f.decisions[1], ...words];
  });
  const UP = ['cut', 'awaiting_approval', 'deploying', 'verifying'];

  test('publishing needs the approval of production, and the trial follows it', () => {
    assert.deepEqual(path('release', facts(said('accepted', 190)), ONE), [...UP, 'live']);
    assert.deepEqual(path('release', facts(), ONE), UP);
  });
  test('without the promotion rule it stays where it was cut', () => assert.deepEqual(path('release', facts(), ONE, undefined), ['cut']));
  test('the yes of a trial does not publish', () => {
    const early = facts(said('accepted', 95), said('accepted', 141));
    early.decisions.shift();
    assert.equal(path('release', early, ONE).at(-1), 'awaiting_approval');
  });
  test('a yes ends it only from somebody who is listed, and while it was not taken back', () => {
    assert.equal(path('release', facts(said('accepted', 190, '1009')), ONE).at(-1), 'verifying');
    assert.equal(path('release', facts(said('accepted', 180), said('withdrawn', 182)), ONE).at(-1), 'verifying');
  });
  test('a no takes the version back; from somebody who is not listed it only stops the end', () => {
    assert.deepEqual(path('release', facts(said('rejected', 160)), ONE), [...UP, 'rolling_back']);
    assert.equal(path('release', facts(said('rejected', 160, '1009'), said('accepted', 190)), ONE).at(-1), 'verifying');
  });
  test('the task merges on the checks of its change', () => assert.equal(path('task', taskFacts(), ONE).at(-1), 'merged'));
});

describe('the delivery file', () => {
  const codes = (file) => parseTenant(JSON.stringify(file), kernel).problems.map((p) => [p.path, p.code]);
  test('the second version holds them', () => { for (const t of [DEVELOP, STRAIGHT, ONE]) assert.deepEqual(codes(t), []); });
  test('the first version does not, and says what to write', () => {
    for (const [key, value] of [['branches', { development: 'develop' }], ['oneEnvironment', true]]) {
      assert.deepEqual(codes(tenant((t) => { t[key] = value; })), [['', 'needs-second-version']], key);
    }
  });
  test('what does not go together is said', () => {
    assert.deepEqual(codes(second((t) => { t.branches = { development: 'main' }; })), [['branches.development', 'development-is-default']]);
    assert.deepEqual(codes(second((t) => { t.branches = { development: 'develop', mergeInto: ['main', 'develop'] }; })), [['branches.mergeInto', 'merge-into-default']]);
    assert.deepEqual(codes(second((t) => { t.branches = { development: 'develop', mergeInto: ['next'] }; })), [['branches.mergeInto', 'development-not-listed']]);
    assert.deepEqual(codes(second((t) => { t.oneEnvironment = true; })), [['oneEnvironment', 'one-environment']]);
    assert.deepEqual(codes(second((t) => { t.oneEnvironment = false; })).length, 1);
  });
});
