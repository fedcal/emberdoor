/**
 * R-1: before something that cannot be taken back, the approvals are those of the platform and not what this computer last fetched.
 *
 * It is `todo` until `latest` of the service of the approvals is there, which comes with work/app-mend: then it is wired where
 * src/services/tasks/facts.mjs says, and the mark goes away here. docs/tasks/delivery-read.md says what else to look at.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { whyNotYet } from '../../src/core/tasks/merge.mjs';
import { createTaskServices, MAKERS } from '../../src/services/tasks/index.mjs';

const ID = 'github:example/orders#70';
const sha = (letter) => `sha256:${letter.repeat(64)}`;
const TASK = { id: ID, key: '70', source: { provider: 'github', place: 'example/orders', url: null }, fields: { title: { read: 'Invented' }, text: { read: '' }, state: { read: 'In Progress' }, assignees: { read: [] } }, comments: [], unread: [] };
const ME = { provider: 'github', accountId: '583231' };
const answered = (answer) => ({ valid: true, approval: { subject: { kind: 'analysis', id: '70', version: 2, document: sha('a'), task: sha('b') }, answer, by: ME } });

/** The services as the app makes them, for a task that may be merged. `there` is what the platform has, and `says` the word of `latest`. */
async function services({ there, says = 'ok' }) {
  let here = [answered('yes')];
  const approvals = { of: async () => here, async latest(id) { assert.equal(id, ID); if (says === 'ok') here = there; return says; } };
  const made = MAKERS.filter(([name]) => name === 'facts');
  const { facts } = await createTaskServices({ digest: { sha256: () => sha('b') }, runOf: () => null }, [['store', () => ({ read: async () => TASK })], ...made, ['approvals', () => approvals]]);
  facts.give('mapped', async () => ['mergeable']);
  facts.give('analysis', async () => ({ version: 2, document: sha('a'), blocking: 0, missing: [] }));
  facts.give('me', async () => ME);
  facts.give('delivery', async () => ({ value: { state: 'mergeable', since: '2026-12-31T08:00:00Z' }, unread: false, how: { answer: 'known', confirmed: true, change: 'open', released: false } }), { tells: 'deliveryRead' });
  return facts;
}

test('a yes that stands on the platform too lets the merge go', async () => {
  const facts = await services({ there: [answered('yes')] });
  assert.equal(whyNotYet(await facts.read(ID, { fresh: true })), null);
});
test('a withdrawal that is only on the platform stops the merge', { todo: 'approvals.latest, with work/app-mend' }, async () => {
  const facts = await services({ there: [answered('yes'), answered('withdrawn')] });
  assert.equal(whyNotYet(await facts.read(ID)), null, 'a page shows what this computer has');
  assert.equal(whyNotYet(await facts.read(ID, { fresh: true }))?.why[0], 'task.why.lapsed');
});
test('every other word than "ok" is an approval that was not read, and stops it too', { todo: 'approvals.latest, with work/app-mend' }, async () => {
  for (const says of ['gone', 'not-fetched', 'a word of tomorrow', null]) {
    const now = await (await services({ there: [], says })).read(ID, { fresh: true });
    assert.deepEqual([now.approvals, now.unread, whyNotYet(now)?.missing], [null, ['approvals'], ['approvals']], String(says));
  }
});
