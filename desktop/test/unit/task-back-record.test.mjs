/** What going back may rest on: the word of the delivery record, that of GitHub, and the notes of the app itself. Everything is invented. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { waysOf } from '../../src/core/tasks/back.mjs';
import words from '../../src/parts/taskBack/words.mjs';

const known = (more = {}) => ({ answer: 'known', confirmed: true, change: 'none', released: false, ...more });
const NOTHING_SENT = { last: null, isUnsure: false };
const factsOf = ({ state = 'in_development', read = known(), unread = [], ...more } = {}) => ({
  task: { key: '70', source: { provider: 'github' }, fields: { state: { read: 'In Progress' }, assignees: { read: [] } } },
  mapped: ['in_development'], analysis: null, approvals: [], taskNow: 'x', me: null, run: null, merges: NOTHING_SENT,
  delivery: state && { state, since: '2026-12-31T08:00:00Z' }, deliveryRead: read, unread, ...more,
});
const placed = (step, at = step) => ({ step, at, why: ['task.why.planned', {}] });
const at = (facts, step = placed('in-development')) => {
  const { can, cannot, unsure } = waysOf(facts, step);
  return { can, unsure, why: Object.fromEntries(cannot.map(({ way, why }) => [way, why])) };
};
const notRead = (answer, more = {}) => factsOf({ state: null, read: { answer, confirmed: null, change: null, ...more }, unread: ['not-read', 'damaged', 'contradictory'].includes(answer) ? ['delivery'] : [] });

describe('cancelling', () => {
  test('takes both: GitHub and the record have no merge, and the app has sent none whose end nobody knows', () => {
    assert.deepEqual(at(factsOf()).can, ['pause', 'cancel']);
    const last = '2026-12-31T07:00:00Z';
    for (const [what, merges] of [['the end of one is not known', { last: null, isUnsure: true }], ['one arrived, and the record is newer', { last, isUnsure: false }]]) {
      const { can, why } = at(factsOf({ merges }));
      assert.deepEqual([can, why.cancel, why.revert], [['pause'], 'merge-unclear', 'merge-unclear'], what);
    }
  });
  test('says for each answer what is in the way, and the other ways after a merge give the same reason', () => {
    const rows = [
      [factsOf({ read: known({ change: 'open' }) }), 'change-open', 'still-open'], [factsOf({ read: known({ released: true }) }), 'was-released'],
      ...['in_verification', 'dev_queued', 'in_functional_test', 'mergeable'].map((state) => [factsOf({ state, read: known({ confirmed: false }) }), 'change-gone', 'not-found']),
      [factsOf({ read: known({ confirmed: false, change: null }) }), 'not-confirmed'], [factsOf({ read: known({ confirmed: null, change: null }) }), 'not-confirmed'],
      [factsOf({ read: null }), 'not-confirmed'], [factsOf({ state: null, read: null }), 'merge-not-known'],
      ...['no-record', 'not-used', 'not-of-this-project', 'not-read', 'damaged', 'contradictory'].map((answer) => [notRead(answer), answer]),
      [notRead('contradictory', { change: 'merged' }), 'merged-there'],
      // From there the record does not move any more, so waiting and checks change nothing.
      [notRead('contradictory', { change: 'merged', recorded: { state: 'cancelled', since: null } }), 'contradictory'],
    ];
    for (const [facts, reason, after = reason] of rows) {
      const { can, why } = at(facts);
      assert.deepEqual([can.includes('cancel'), why.cancel, why.previous, why.revert], [false, reason, after, after], reason);
      for (const language of ['en', 'it']) for (const one of [reason, after]) assert.ok(words[language][`taskBack.why.${one}`], `${language} ${one}`);
    }
  });
  test('how to cancel is said beside the cancelling only', () => {
    for (const reason of ['still-open', 'not-found']) for (const language of ['en', 'it']) assert.doesNotMatch(words[language][`taskBack.why.${reason}`], /cancel|annull/i, `${language} ${reason}`);
  });
  test('a release that does not list its tasks may have had this one, and the words say no more', () => {
    assert.match(words.en['taskBack.why.was-released'], /may already have been.*may be merged/);
    assert.match(words.it['taskBack.why.was-released'], /potrebbe essere già stata.*potrebbe essere già unita/);
  });
  test('with an open pull request the way out is to close it and the issue, which the record then follows', () => {
    for (const reason of ['change-open', 'change-gone']) {
      assert.match(words.en[`taskBack.why.${reason}`], /close the issue on GitHub as not planned/, reason);
      assert.match(words.it[`taskBack.why.${reason}`], /chiudi la issue su GitHub come non pianificata/, reason);
    }
  });
});

describe('a record that could not be read', () => {
  test('stops no pause and no going on, as the maintainer decided', () => {
    for (const answer of ['not-read', 'damaged', 'contradictory']) {
      assert.deepEqual([at(notRead(answer)).can, at(notRead(answer)).unsure], [['pause'], null], answer);
      assert.deepEqual(at(notRead(answer), placed('stopped', 'in-development')).can, ['resume'], answer);
    }
  });
  test('stops them when GitHub says that the work is merged', () => {
    const { can, why } = at(notRead('contradictory', { change: 'merged' }));
    assert.deepEqual([can, why.pause, why.analysis], [[], 'merged-there', 'merged-there']);
  });
  test('holds the opening again, because it may say that the task is cancelled there', () => {
    for (const answer of ['not-read', 'damaged', 'contradictory']) assert.equal(at(notRead(answer), placed('cancelled', null)).why.restart, answer);
    assert.deepEqual(at(notRead('no-record'), placed('cancelled', null)).can, ['restart']);
  });
  test('every other fact that was not read still stops everything', () => {
    for (const name of ['mapped', 'approvals', 'analysis', 'run']) assert.deepEqual([at(factsOf({ unread: [name] })).can, at(factsOf({ unread: [name] })).unsure], [[], 'not-read'], name);
  });
});
