/** What people are called where a task is shown, and that a name is never more than that. Names here are invented. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matching, namesIn, NO_FILTER, rowOf } from '../../src/core/tasks/order.mjs';
import { callsOf } from '../../src/core/tasks/people.mjs';
import { stepOf } from '../../src/core/tasks/step-of.mjs';
import { taskFrom } from '../tasks/platform.mjs';

const ME = { provider: 'github', accountId: '583231' };
const rowFor = (task, more = {}) => {
  const facts = { task, taskNow: 'x', mapped: null, analysis: null, delivery: null, me: ME, approvals: null, run: null, unread: [], ...more };
  return rowOf(facts, stepOf(facts));
};

test('a name is only shown: who has a task, whose turn it is and the filter go by the account', () => {
  // Somebody else took the number of this person as a name.
  const named = taskFrom({ state: 'x', assignees: ['1002'], names: { 1002: ME.accountId } });
  const row = rowFor(named, { mapped: ['in_development'] });
  assert.deepEqual([row.mine, row.others, row.names], [false, ['1002'], { 1002: ME.accountId }]);
  const { names: _, ...unnamed } = named;
  assert.deepEqual({ ...rowFor(unnamed, { mapped: ['in_development'] }), names: row.names }, row, 'without the name everything else is the same');
  const mine = rowFor(taskFrom({ assignees: [ME.accountId], names: { [ME.accountId]: 'Ann' } }));
  assert.deepEqual([mine.mine, mine.names], [true, {}], 'the row has only the names of the others');
  assert.deepEqual(matching([row], { ...NO_FILTER, who: 'person 1002' }), [row]);
  assert.deepEqual(matching([row], { ...NO_FILTER, who: `person ${ME.accountId}` }), []);
  const long = rowFor(taskFrom({ assignees: ['9'], names: { 9: `a\u202E${'x'.repeat(5000)}` } })).names[9];
  assert.ok(long.length <= 300 && !long.includes('\u202E'));
});

test('an account has one name in the whole list, the one that was read last', () => {
  const of = (sourceId, readAt, names) => rowFor({ ...taskFrom({ sourceId, assignees: ['9'], names }), readAt });
  const rows = [of('1', '2026-12-25T08:00:00Z', { 9: 'Ann New' }), of('2', '2026-12-24T08:00:00Z', { 9: 'Ann Old' }), of('3', '2026-12-26T08:00:00Z')];
  assert.deepEqual(namesIn(rows), { 9: 'Ann New' });
  assert.deepEqual(namesIn(rows.toReversed()), { 9: 'Ann New' });
});

test('the account stands beside a name that does not say who it is, and alone where there is no name', () => {
  assert.deepEqual(callsOf(['1', '2'], { 1: 'Ann', 2: 'Bob' }), { 1: 'name', 2: 'name' });
  assert.deepEqual(callsOf(['1', '2', '3'], { 1: 'Ann', 2: ' \uFF21nn' }), { 1: 'both', 2: 'both', 3: 'account' }, 'two that read the same');
  assert.deepEqual(callsOf(['1', '2'], { 1: 'You', 2: '583231' }, ['You']), { 1: 'both', 2: 'both' }, 'a word of the app, and a number');
  assert.deepEqual(callsOf(['', 'constructor'], {}), { '': 'nobody', constructor: 'account' });
});
