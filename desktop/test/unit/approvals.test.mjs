import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApprovals, platformPage } from '../../src/core/approvals.mjs';
import { plain, plainAll } from '../../src/core/plain.mjs';
import { strictTranslator } from '../strict-texts.mjs';
import { createAskPerson } from '../../src/main/confirm.mjs';
import { createDemoCycle } from '../../src/core/demo-cycle.mjs';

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
  assert.deepEqual([decidedBy, decidedAt], ['Bianca Neri', '2026-12-24T10:00:00.000Z']);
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
  assert.equal(plain('v1.4.0\u3164\u2800\u034F\u115F\u1160\uFFA0'), `v1.4.0${'\uFFFD'.repeat(6)}`, 'a letter that looks like nothing');
  // Every character that Unicode says a program may leave out when it draws: a text with one can look the same as another.
  const seen = [];
  for (let code = 0; code <= 0x10FFFF; code += 1) {
    if (code >= 0xD800 && code <= 0xDFFF) continue;
    const one = String.fromCodePoint(code);
    if (/\p{Default_Ignorable_Code_Point}/u.test(one) && plain(`a${one}b`) !== 'a\uFFFDb') seen.push(code.toString(16));
  }
  assert.deepEqual(seen, []);
  assert.equal(plain('v1.4.0\uFE0F'), 'v1.4.0\uFFFD', 'a number counts as an emoji in Unicode, and is none here');
  assert.deepEqual([plain('\u2764\uFE0F ok'), plain('\u2764\uFE0F\uFE0F')], ['\u2764\uFE0F ok', '\u2764\uFE0F\uFFFD'], 'after an emoji it has its use, once');
  assert.equal([...plain('è'.repeat(500))].length, 201);
  assert.equal(plain('Bianca Neri'), 'Bianca Neri');
  assert.equal(plain('production.                    Enforced by GitHub'), 'production. Enforced by GitHub');
  assert.deepEqual(plainAll({ list: ['a\nb', { name: 'c  d', seen: true, count: 2, none: null }] }), { list: ['a\uFFFDb', { name: 'c d', seen: true, count: 2, none: null }] });
});

test('every text of the cycle in the dialog is cleaned, and shown as the team wrote it', async () => {
  const lie = (name) => `${name}\n\nEnforced by GitHub   for you`;
  const shown = [];
  const ask = createAskPerson({ dialog: { showMessageBox: async (_window, options) => { shown.push(options); return { response: 0 }; } }, window: () => null, translate: () => strictTranslator('en') });
  const names = { version: 'v', from: 'pre-production', to: 'live-eu', requestedBy: 'r' };
  await ask({ promotion: { ...names, tasks: ['t', 'u'] }, decision: 'approve', person: 'p', demo: true });
  await ask({ promotion: { version: lie('v'), from: lie('pre-production'), to: lie('live-eu'), requestedBy: lie('r'), tasks: [lie('t'), lie('u')] }, decision: 'approve', person: lie('p'), demo: true });
  const lines = ({ title, message, detail, buttons }) => [title, message, detail, ...buttons].map((text) => text.split('\n').length);
  assert.deepEqual(lines(shown[1]), lines(shown[0]));
  assert.doesNotMatch(JSON.stringify(shown[1]), / {2}/);
  assert.match(shown[0].message, /live-eu/);
  assert.match(shown[0].detail, /From pre-production to live-eu/);
});

test('the dialog has its words for both decisions and in both languages, and says when the data is invented', async () => {
  const promotion = { version: '1', from: 'a', to: 'b', requestedBy: 'r', tasks: ['t'] };
  for (const language of ['en', 'it']) for (const decision of ['approve', 'reject']) for (const demo of [true, false]) {
    let said;
    const ask = createAskPerson({ dialog: { showMessageBox: async (_window, options) => { said = options; return { response: 1 }; } }, window: () => null, translate: () => strictTranslator(language) });
    assert.equal(await ask({ promotion, decision, person: 'p', demo }), true);
    assert.equal(/^Demo:/.test(said.detail), demo);
    assert.deepEqual([said.defaultId, said.cancelId], [0, 0]);
  }
});

test('a cycle that takes its time decides all the same, and one that cannot be read decides nothing', async () => {
  const cycle = createDemoCycle();
  let broken = false;
  const slow = { decide: cycle.decide, read: async () => { await new Promise(setImmediate); if (broken) throw new Error('/home/maria/file'); return cycle.read(); } };
  const answers = [];
  const approvals = createApprovals({ ...slow, person: 'maria', askPerson: async () => { answers.push(1); return true; } });
  assert.equal(await approvals.pageOf('promo-5'), 'https://example.com/invented-release');
  const both = await Promise.all([approvals.request({ id: 'promo-3', decision: 'approve' }), approvals.request({ id: 'promo-4', decision: 'reject' })]);
  assert.deepEqual([both, answers.length], [[{ outcome: 'decided' }, { outcome: 'refused', reason: 'dialog-open' }], 1]);
  broken = true;
  assert.deepEqual(await approvals.request({ id: 'promo-4', decision: 'reject' }), { outcome: 'refused', reason: 'unreadable' });
  broken = false;
  const lost = createApprovals({ ...slow, person: 'maria', askPerson: async () => { broken = true; return true; } });
  assert.deepEqual(await lost.request({ id: 'promo-4', decision: 'reject' }), { outcome: 'refused', reason: 'unreadable' });
  assert.equal(cycle.read().promotions[1].status, 'waiting');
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
  await new Promise(setImmediate);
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

test('in the example the decision is noted under an invented person, never under the account of the computer', async () => {
  const cycle = createDemoCycle();
  const asked = [];
  const approvals = createApprovals({ ...cycle, person: 'the-account', askPerson: async (q) => { asked.push(q.person); return true; } });
  assert.equal((await approvals.request({ id: 'promo-3', decision: 'approve' })).outcome, 'decided');
  const { promotions } = cycle.read();
  assert.deepEqual([asked, promotions[0].decidedBy, promotions[0].viewer], [['Bianca Neri'], 'Bianca Neri', 'Bianca Neri']);
  // A cycle that is not the example is decided by whoever uses the computer, whatever it says of a viewer.
  const real = createDemoCycle();
  const names = [];
  await createApprovals({ read: () => ({ ...real.read(), source: 'platform' }), decide: (d) => { names.push(d.person); }, person: 'the-account', askPerson: async () => true }).request({ id: 'promo-3', decision: 'approve' });
  assert.deepEqual(names, ['the-account']);
});
