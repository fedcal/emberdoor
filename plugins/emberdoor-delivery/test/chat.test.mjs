// M158 · a chat decides nothing, and nothing of the cycle calls one: REQ-DELIV-050 (fourth criterion), -051.
import { test, describe, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { ADAPTERS } from '../lib/adapters/index.mjs';
import { loadOperations } from '../lib/data.mjs';
import { cycle } from './fixtures/cycle.mjs';
import { at, person } from './fixtures/history.mjs';
import { cleanTemps, tenant } from './fixtures/project.mjs';

let c;
afterEach(async () => { await c?.close(); c = null; });
after(cleanTemps);

/** A project that connected both chats. */
const chatty = () => tenant((t) => {
  t.chat = [{ provider: 'slack', channel: '#orders-deploys', connectedBy: 'github-app' }, { provider: 'teams', channel: 'Orders', connectedBy: 'github-app' }];
});
const word = (n, kind, environment, by, enforcement) => ({ kind, environment, enforcement, by, at: at(n), ref: `message/${n}` });

describe('a reaction or a reply changes nothing (-050)', () => {
  const yes = { 'a reaction by an account of the chat': person('U024BE7LH', 'slack'), 'a reply that names the approver of the platform': person('1002'), 'a reply by nobody known': null };
  for (const [what, by] of Object.entries(yes)) {
    test(`${what} does not approve production`, async () => {
      c = await cycle({ tenant: chatty(), release: (f) => { f.decisions[1] = word(140, 'approved', 'production', by, 'stated'); } });
      c.upTo(145);
      const r = await c.promote();
      assert.equal(r.exitCode, 2, r.reason);
      assert.deepEqual([r.promotion.approval.state, r.promotion.approval.by], ['pending', null]);
    });
    test(`${what} does not accept a release for production`, async () => {
      c = await cycle({ tenant: chatty(), release: (f) => { f.decisions = [word(120, 'accepted', 'acceptance', by, 'stated')]; } });
      c.upTo(145);
      const r = await c.promote({ 'before-approval': true });
      assert.notEqual(r.exitCode, 0, r.reason);
    });
  }
  test('the same yes, held by the platform, does approve: the difference is who held the job', async () => {
    c = await cycle({ tenant: chatty() });
    c.upTo(145);
    assert.equal((await c.promote()).exitCode, 0);
  });
});

describe('no run calls a chat (-051)', () => {
  test('from the item to production, every call goes to the code platform or to the record', async () => {
    c = await cycle({ tenant: chatty() });
    const reports = [await c.reconcile(), await c.reconcile({ release: 'r-7' }), await c.reconcile({ task: 'ORD-142' })];
    assert.ok(reports.some((r) => r.subjects.some((s) => s.id === 'r-7' && s.state === 'live')), 'the cycle came to its end');
    const calls = reports.flatMap((r) => r.calls);
    assert.ok(calls.length > 3);
    const own = new URL(c.p.server.url).host;
    for (const call of calls) assert.ok(call.host === own || (call.host === null && call.operation === 'record.push'), JSON.stringify(call));
    assert.doesNotMatch(JSON.stringify(calls), /slack|teams|office\.com|webhook/i);
  });
  test('there is no adapter and no operation with which it could', () => {
    assert.deepEqual(Object.keys(ADAPTERS), ['forge', 'facts', 'setup', 'reader']);
    assert.doesNotMatch(JSON.stringify([...loadOperations().values()]), /slack|teams|message|chat/i);
  });
});
