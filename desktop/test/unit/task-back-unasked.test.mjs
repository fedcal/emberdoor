/** Without the network the approvals cannot be asked for: a pause and going on stay, and what cannot be taken back goes. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isStale, waysOf } from '../../src/core/tasks/back.mjs';

const task = { key: '70', source: { provider: 'github' }, fields: { state: { read: 'In Progress' } } };
const facts = (more) => ({ task, mapped: ['in_development'], delivery: null, deliveryRead: null, run: null, me: null, analysis: null, approvals: null, taskNow: 't', merges: { last: null, isUnsure: false }, unread: ['approvals'], ...more });
const step = { step: 'in-development', at: 'in-development', why: ['task.why.to-develop', {}] };

test('a platform that was not asked leaves a pause, and no way that cannot be taken back', () => {
  const found = waysOf(facts({ approvalsUnasked: true }), step);
  assert.deepEqual([found.can, found.unsure], [['pause'], null]);
  assert.ok(!found.can.includes('cancel'));
});

test('approvals that could not be read at all, or another fact that was not read, leave nothing', () => {
  for (const more of [{}, { approvalsUnasked: true, unread: ['approvals', 'run'] }]) assert.deepEqual(waysOf(facts(more), step), { can: [], cannot: [], unsure: 'not-read' });
});

test('the state is old when the record was not read or the platform was not asked, and only then', () => {
  for (const unread of [['delivery'], ['delivery', 'me']]) assert.equal(isStale(facts({ unread })), true);
  assert.equal(isStale(facts({ approvalsUnasked: true })), true);
  assert.equal(isStale(facts({ unread: ['me'] })), false);
});
