import { test } from 'node:test';
import assert from 'node:assert/strict';
import { outcomeOf } from '../../src/core/outcome.mjs';

test('every answer is done, refused with a reason, or could not tell', () => {
  const said = (reply) => { const { outcome, reason } = outcomeOf(reply); return reason ? `${outcome} ${reason}` : outcome; };
  const ok = (data) => said({ ok: true, data });
  assert.deepEqual([undefined, { errors: [] }, { outcome: 'opened' }, { verdict: 'failed' }, { state: 'saved' }, []].map(ok), Array(6).fill('done'));
  assert.deepEqual([null, { outcome: 'folder' }, { state: 'newer' }, { outcome: 'refused', reason: 'blocked' }].map(ok), ['refused cancelled', 'refused folder', 'refused newer', 'refused blocked']);
  assert.deepEqual([ok({ verdict: 'unreadable' }), ok({ state: 'unreadable' }), said({ ok: false, error: 'unexpected' }), said(undefined)], Array(4).fill('unknown'));
});

test('a reason that is not one of our codes is not kept', () => {
  assert.equal(outcomeOf({ ok: false, error: '/home/maria: permission denied' }).reason, 'no-reason');
});
