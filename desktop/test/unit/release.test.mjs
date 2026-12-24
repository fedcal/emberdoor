import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDemoCycle } from '../../src/core/demo-cycle.mjs';
import { canBeDecided, placesOf, stepsOf } from '../../src/core/release.mjs';
import en from '../../src/parts/cycle/words.mjs';

const PROMOTION = { ...createDemoCycle().read().promotions[0], from: 'test', to: 'live' };
const states = (promotion) => stepsOf(promotion).map(({ state }) => state);

test('only a release with all of its proofs waits for a person', () => {
  assert.deepEqual(states(PROMOTION), ['done', 'done', 'wait', 'todo']);
  assert.ok(canBeDecided(PROMOTION));
  const blocked = { ...PROMOTION, evidence: [{ kind: 'a', result: 'passed' }, { kind: 'b', result: 'failed' }], blockers: ['b'] };
  assert.deepEqual(states(blocked), ['done', 'stop', 'todo', 'todo']);
  assert.ok(!canBeDecided(blocked));
});

test('a proof that is missing, or a word that the app does not know, is not a failure and not a success', () => {
  for (const result of ['missing', 'half-done']) assert.equal(states({ ...PROMOTION, evidence: [{ kind: 'a', result }], blockers: ['a'] })[1], 'blind', result);
  const none = stepsOf({ ...PROMOTION, evidence: [] })[1];
  assert.deepEqual([none.state, none.say], ['blind', ['cycle.say.no-checks']]);
});

test('a decision noted in the app never says that the release arrived', () => {
  assert.deepEqual(states({ ...PROMOTION, status: 'approved' }), ['done', 'done', 'done', 'todo']);
  assert.deepEqual(states({ ...PROMOTION, status: 'rejected' }), ['done', 'done', 'stop', 'todo']);
  assert.equal(stepsOf({ ...PROMOTION, status: 'rejected' })[3].say[0], 'cycle.say.stays');
});

test('every step has its words, and a decision held by a platform names it', () => {
  const all = ['waiting', 'approved', 'rejected'].flatMap((status) => [null, 'Forge'].flatMap((enforcedBy) => [[], ['x']].flatMap((blockers) => stepsOf({ ...PROMOTION, status, enforcedBy, blockers }))));
  for (const { id, place, say: [key] } of all) {
    assert.ok(key in en.en && key in en.it, key);
    assert.ok(place !== null || `cycle.step.${id}` in en.en, id);
  }
  assert.deepEqual(stepsOf({ ...PROMOTION, enforcedBy: 'Forge' })[2].say, ['cycle.say.on-platform', { platform: 'Forge' }]);
});

test('the places are in the order of the releases, whatever the order they are told in, even in a circle', () => {
  assert.deepEqual(placesOf([{ from: 'b', to: 'c' }, { from: 'a', to: 'b' }, { from: 'b', to: 'c' }]), ['a', 'b', 'c']);
  assert.deepEqual(placesOf([{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }]).toSorted(), ['a', 'b']);
  assert.deepEqual(placesOf([]), []);
});
