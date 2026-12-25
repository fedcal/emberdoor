// Who may say yes: the accounts that the delivery file lists for that very environment. A list that is
// missing, empty or cannot be read means nobody, never anybody, and the command says so with exit 2.
import { test, describe, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import { approversOf, mayConfirm, opens } from '../lib/decisions.mjs';
import { pastFiles } from '../lib/past-files.mjs';
import { reconcile } from '../lib/reconcile.mjs';
import { renderReconcile } from '../lib/render.mjs';
import { cleanTemps, tenant } from './fixtures/project.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { platform } from './fixtures/platform.mjs';
import { person, releaseFacts, taskFacts } from './fixtures/history.mjs';
import { look } from './fixtures/newer-release.mjs';
import { APPROVER, RED, say, storyOn } from './fixtures/confirmed.mjs';

let p;
afterEach(async () => { await p?.close(); p = null; });
after(cleanTemps);

const env = (t, role) => t.environments.find((e) => e.role === role);
const NOBODY = { missing: undefined, null: null, empty: [], 'an object': {}, 'a word': 'anybody', 'a list of nothing': [null, {}, { provider: 'github' }, { accountId: '1002' }] };
const ACCOUNTS = [person('1001'), person('1002'), person('9999'), { provider: undefined, accountId: undefined }, {}];
const byHand = (list, role = 'acceptance') => tenant((t) => { env(t, role).approval = 'manual'; edited(env(t, role), list); });
function edited(e, list) { if (list === undefined) delete e.approvers; else e.approvers = list; }

describe('the rule itself', () => {
  for (const [name, list] of Object.entries(NOBODY)) {
    test(`${name}: nobody is listed, no yes of any kind opens, and nobody may confirm`, () => {
      for (const role of ['acceptance', 'production']) {
        const t = byHand(list, role);
        assert.deepEqual(approversOf(env(t, role)), []);
        for (const by of ACCOUNTS) for (const enforcement of ['enforced', 'stated', 'manual']) assert.equal(opens({ by, enforcement }, env(t, role)), false, `${role} ${enforcement}`);
      }
      for (const account of [...ACCOUNTS, null, undefined]) assert.equal(mayConfirm(account, byHand(list, 'production')), false);
    });
  }

  test('with no environment for production, or two, nobody may confirm', () => {
    const none = tenant((t) => { t.environments = t.environments.filter((e) => e.role !== 'production'); });
    const two = tenant((t) => { t.environments.push({ ...env(t, 'production'), id: 'other', order: 9 }); });
    for (const t of [none, two, {}, { environments: null }]) assert.equal(mayConfirm(APPROVER, t), false);
  });

  test('each environment has its own list: a person of one says nothing in another', () => {
    const t = tenant((x) => {
      const first = env(x, 'acceptance');
      Object.assign(first, { approval: 'manual', approvers: [person('1001')] });
      x.environments.push({ ...structuredClone(first), id: 'second', order: 9, approvers: [person('1003')] });
    });
    const [one, other] = t.environments.filter((e) => e.role === 'acceptance');
    const word = (id) => ({ enforcement: 'stated', by: person(id) });
    assert.deepEqual([opens(word('1001'), one), opens(word('1001'), other), opens(word('1003'), one), opens(word('1003'), other)], [true, false, false, true]);
    assert.equal(mayConfirm(person('1001'), t), false, 'a person of acceptance does not confirm for production');
  });

  test('a list at the top of the file, as an unreleased draft had it, is not read', () => {
    const t = byHand(undefined);
    t.approvers = { acceptance: [person('1001')], production: [person('1002')] };
    assert.equal(opens({ enforcement: 'stated', by: person('1001') }, env(t, 'acceptance')), false);
    delete env(t, 'production').approvers;
    assert.equal(mayConfirm(person('1002'), t), false);
  });
});

describe('through reconcile: exit 2, the reason, and the release goes no further', () => {
  const ask = async (t, facts = releaseFacts()) => {
    p = await platform({ tenant: t, releases: { 'r-7': facts } });
    return reconcile(p.ctx(p.clone()), { release: 'r-7' });
  };
  for (const [role, state] of [['acceptance', 'in_acceptance'], ['production', 'awaiting_approval']]) {
    for (const approval of ['platform', 'manual', 'ticket']) {
      test(`${role} (${approval}) without a list`, async () => {
        const t = tenant((x) => { env(x, role).approval = approval; delete env(x, role).approvers; });
        // By hand in production, the deployment itself would be a fact: that case is below.
        const r = await ask(t, releaseFacts((f) => { if (role === 'production') { f.deployments.pop(); f.observations.pop(); } }));
        const [s] = r.subjects;
        assert.deepEqual([r.exitCode, r.verdict, s.outcome, s.state], [2, 'could-not-measure', 'could-not-measure', state], JSON.stringify(r));
        assert.match(s.reason, new RegExp(`lists nobody.*${env(t, role).id}|${env(t, role).id}.*lists nobody`));
        assert.match(renderReconcile(r), /nobody may approve/);
      });
    }

    for (const [name, list] of [['an empty list', []], ['an account with no id', [{ provider: 'github' }]], ['a word', 'anybody'], ['nothing', null]]) {
      test(`${role}: ${name} cannot be read: nothing is recorded`, async () => {
        const r = await ask(tenant((t) => { env(t, role).approvers = list; }));
        assert.deepEqual([r.exitCode, r.verdict, r.subjects], [2, 'could-not-measure', []], JSON.stringify(r));
        assert.match(r.reason, /approvers.*nobody may approve/);
        assert.deepEqual(p.record(), {});
        assert.deepEqual(p.server.calls, []);
      });
    }
  }

  test('a list at the top of the file is refused as unreadable, not taken', async () => {
    const r = await ask({ ...tenant(), approvers: { acceptance: [person('1001')] } });
    assert.deepEqual([r.exitCode, r.subjects], [2, []]);
    assert.match(r.reason, /nobody may approve/);
  });

  test('a deployment by hand is recorded as what happened, and it is no approval: exit 2', async () => {
    const t = tenant((x) => { env(x, 'production').approval = 'manual'; delete env(x, 'production').approvers; });
    const r = await ask(t, releaseFacts((f) => { f.decisions.pop(); }));
    assert.deepEqual([r.exitCode, r.subjects[0].state, r.subjects[0].enforcement], [2, 'live', 'manual'], JSON.stringify(r));
    assert.match(r.subjects[0].reason, /lists nobody/);
  });

  test('the task of such a release is not proven either, also when it alone is asked for: exit 2, and no success', async () => {
    for (const list of ['with', 'without']) {
      const t = tenant((x) => { env(x, 'production').approval = 'manual'; if (list === 'without') delete env(x, 'production').approvers; });
      p = await platform({ tenant: t, tasks: { 'ORD-142': taskFacts() }, releases: { 'r-7': releaseFacts((f) => { f.decisions.pop(); }) } });
      const root = p.clone();
      await reconcile(p.ctx(root), { release: 'r-7', task: 'ORD-142' });
      const r = await reconcile(p.ctx(root), { task: 'ORD-142' });
      const s = r.subjects.find((x) => x.kind === 'task');
      const checks = Object.values(p.state.checks).map((c) => c.conclusion);
      assert.deepEqual([r.exitCode, s.state, checks], list === 'with' ? [0, 'delivered', ['success']] : [2, 'delivered', ['pending']], JSON.stringify(r));
      if (list === 'without') assert.match(s.reason, /release was not approved.*lists nobody/);
      if (list === 'with') await p.close();
    }
  });

  test('with its list again, the same release goes on, and the run is good', async () => {
    const good = tenant();
    const r = await ask(tenant((t) => { delete env(t, 'acceptance').approvers; }));
    assert.equal(r.exitCode, 2);
    p.changeTenant((t) => { env(t, 'acceptance').approvers = env(good, 'acceptance').approvers; });
    const next = await reconcile(p.ctx(p.clone()), { release: 'r-7' });
    assert.deepEqual([next.exitCode, next.subjects[0].state], [0, 'live'], JSON.stringify(next));
  });

  test('a list taken away after the acceptance stops the release before production', async () => {
    const r = await ask(tenant(), releaseFacts((f) => { f.decisions.pop(); f.deployments.pop(); f.observations.pop(); }));
    assert.equal(r.subjects[0].state, 'awaiting_approval');
    p.changeTenant((t) => { delete env(t, 'acceptance').approvers; });
    p.state.releases['r-7'] = releaseFacts();
    const next = await reconcile(p.ctx(p.clone()), { release: 'r-7' });
    assert.deepEqual([next.exitCode, next.subjects[0].state], [2, 'awaiting_approval'], JSON.stringify(next));
  });
});

describe('a confirmation, when production lists nobody', () => {
  const settled = async (edit) => {
    p = await platform();
    const s = storyOn(p, 1);
    const root = p.clone();
    for (const release of [s.first(), s.first(RED), s.newer(2, s.commits.rewritten)]) await look(p, root, release);
    say(p, s.entry());
    p.changeTenant(edit);
    const r = await look(p, root, { task: s.id, facts: s.facts });
    return { ...r, subjects: r.subjects.filter((x) => x.kind === 'task') };
  };

  test('with the list the same words count: without it the test below would prove nothing', async () => {
    const r = await settled(() => {});
    assert.deepEqual([r.exitCode, r.subjects[0].state, r.subjects[0].confirmed?.by], [0, 'delivered', APPROVER], JSON.stringify(r));
  });
  test('without it nobody may confirm: exit 2 with the reason, and the task is not delivered', async () => {
    const r = await settled((t) => { delete env(t, 'production').approvers; });
    const [s] = r.subjects;
    assert.deepEqual([r.exitCode, s.confirmed, s.unproven?.lapsed?.code, s.unproven?.canConfirm], [2, null, 'nobody', null], JSON.stringify(r));
    assert.notEqual(s.state, 'delivered');
    assert.match(s.reason, /nobody may confirm/);
    assert.match(renderReconcile(r), /nobody may confirm/);
  });
  test('an empty one: exit 2, nothing is written', async () => {
    const r = await settled((t) => { env(t, 'production').approvers = []; });
    assert.deepEqual([r.exitCode, r.subjects], [2, []]);
    assert.match(r.reason, /nobody may/);
  });
});

test('a step whose own delivery file has a list that cannot be read is could-not-measure', () => {
  const bad = tenant((t) => { env(t, 'acceptance').approvers = []; });
  const record = { mainLine: () => ({ commits: ['a'], complete: true }), fileAt: (commit, file) => (file.startsWith('.emberdoor') ? Buffer.from(JSON.stringify(bad)) : null), hasPath: () => false };
  const answer = pastFiles({ record, head: 'a', kernel })('a');
  assert.equal(answer.status, 'could-not-measure');
  assert.match(answer.reason, /approvers.*nobody may approve/);
});
