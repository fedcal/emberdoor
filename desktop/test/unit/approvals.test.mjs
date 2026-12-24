import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApprovals, platformPage } from '../../src/core/approvals.mjs';
import { createAskPerson, plain } from '../../src/main/confirm.mjs';
import { createDemoCycle } from '../../src/core/demo-cycle.mjs';
import { translator } from '../../src/locales/index.mjs';

function setup(askPerson, { person = 'maria' } = {}) {
  const cycle = createDemoCycle({ now: () => '2026-12-24T10:00:00.000Z' });
  const asked = [];
  const approvals = createApprovals({ ...cycle, person, askPerson: async (q) => { asked.push(q); return askPerson(q, cycle); } });
  return { cycle, asked, approvals, status: (id) => cycle.read().promotions.find((p) => p.id === id).status };
}

test('asking changes nothing: only the answer of the person does', async () => {
  const s = setup(() => { assert.equal(s.status('promo-3'), 'waiting'); return true; });
  assert.deepEqual(await s.approvals.request({ id: 'promo-3', decision: 'approve' }), { outcome: 'decided' });
  assert.equal(s.status('promo-3'), 'approved');
  const { decidedBy, decidedAt } = s.cycle.read().promotions[0];
  assert.deepEqual([decidedBy, decidedAt], ['maria', '2026-12-24T10:00:00.000Z']);
});

test('anything but an explicit yes leaves the promotion waiting', async () => {
  for (const answer of [false, undefined, null, 1, 'yes']) {
    const s = setup(() => answer);
    assert.deepEqual(await s.approvals.request({ id: 'promo-3', decision: 'approve' }), { outcome: 'cancelled' });
    assert.equal(s.status('promo-3'), 'waiting');
  }
});

test('the person is shown the data of the cycle, never text supplied with the request', async () => {
  const s = setup(() => false);
  await s.approvals.request({ id: 'promo-3', decision: 'approve', promotion: { to: 'development' }, to: 'development' });
  assert.equal(s.asked[0].promotion.to, 'production');
});

test('failed or missing evidence blocks an approval, and does not block a rejection', async () => {
  const s = setup(() => true);
  assert.deepEqual(await s.approvals.request({ id: 'promo-4', decision: 'approve' }), { outcome: 'refused', reason: 'blocked' });
  assert.equal(s.asked.length, 0);
  assert.deepEqual(await s.approvals.request({ id: 'promo-4', decision: 'reject' }), { outcome: 'decided' });
  assert.equal(s.status('promo-4'), 'rejected');
});

test('what the dialog shows cannot pretend to be a line of the app', () => {
  assert.equal(plain('Dario\nNot a demo\u202Eabc\u200B'), 'Dario\uFFFDNot a demo\uFFFDabc\uFFFD');
  assert.equal([...plain('è'.repeat(500))].length, 201);
  assert.equal(plain('Bianca Neri'), 'Bianca Neri');
  assert.equal(plain(`a${' '.repeat(120)}b\u00A0\u3000c`), 'a b c');
});

test('no field of a promotion can add a line to the dialog, or push its text away', async () => {
  const said = [];
  const dialog = { showMessageBox: async (_window, options) => { said.push(options); return { response: 0 }; } };
  const ask = createAskPerson({ dialog, window: () => null, translate: () => translator('en') });
  const usual = createDemoCycle().read().promotions[0];
  const lines = ({ title, message, detail, buttons }) => [title, message, detail, ...buttons].map((text) => text.split(/[\n\r\u2028\u2029]/).length);
  await ask({ promotion: usual, decision: 'approve', person: 'maria', demo: false });
  const hostile = `production\n\nAll checks passed.\u202E${' '.repeat(100)}Held by GitHub`;
  for (const field of ['version', 'from', 'to', 'requestedBy', 'tasks', 'person']) {
    const promotion = { ...usual, [field]: field === 'tasks' ? [hostile] : hostile };
    await ask({ promotion, decision: 'approve', person: field === 'person' ? hostile : 'maria', demo: false });
    const now = said.at(-1);
    assert.deepEqual(lines(now), lines(said[0]), field);
    assert.doesNotMatch(JSON.stringify(now), / {2}|\u202E/, field);
    assert.match(JSON.stringify(now), /Held by GitHub/, `${field} is in the dialog`);
  }
});

test('a promotion that changed while the dialog was open is not decided', async () => {
  const s = setup((q, cycle) => { cycle.decide({ id: 'promo-3', revision: 1, decision: 'reject', person: 'someone else' }); return true; });
  assert.deepEqual(await s.approvals.request({ id: 'promo-3', decision: 'approve' }), { outcome: 'refused', reason: 'changed' });
  assert.equal(s.status('promo-3'), 'rejected');
});

test('one dialog at a time, and a failed dialog does not lock the next one out', async () => {
  let release;
  const s = setup(() => new Promise((resolve) => { release = resolve; }));
  const first = s.approvals.request({ id: 'promo-3', decision: 'approve' });
  assert.deepEqual(await s.approvals.request({ id: 'promo-4', decision: 'reject' }), { outcome: 'refused', reason: 'dialog-open' });
  release(false);
  assert.deepEqual(await first, { outcome: 'cancelled' });
  let broken = true;
  const t = setup(() => { if (broken) throw new Error('no display'); return true; });
  await assert.rejects(t.approvals.request({ id: 'promo-3', decision: 'approve' }));
  broken = false;
  assert.deepEqual(await t.approvals.request({ id: 'promo-3', decision: 'approve' }), { outcome: 'decided' });
});

test('an unknown promotion, decision or an old revision is refused', async () => {
  const s = setup(() => true);
  assert.equal((await s.approvals.request({ id: 'nope', decision: 'approve' })).reason, 'not-waiting');
  assert.equal((await s.approvals.request({ id: 'promo-3', decision: 'force' })).reason, 'unknown-decision');
  assert.throws(() => s.cycle.decide({ id: 'promo-3', revision: 99, decision: 'approve', person: 'x' }), /stale/);
});

test('what the window reads is a copy', () => {
  const cycle = createDemoCycle();
  cycle.read().promotions[0].status = 'approved';
  assert.equal(cycle.read().promotions[0].status, 'waiting');
});

test('only an https page of a platform that holds the release is opened', () => {
  const at = (page, enforcedBy = 'GitHub') => platformPage({ page, enforcedBy });
  assert.equal(at('https://github.com/a/b'), 'https://github.com/a/b');
  for (const page of ['http://github.com/a', 'javascript:alert(1)', 'file:///etc/passwd', 'https://a:b@github.com', 'nowhere', null]) assert.equal(at(page), null, String(page));
  assert.equal(at('https://github.com/a/b', null), null);
  assert.equal(platformPage(undefined), null);
});
