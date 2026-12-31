/** Access reviews (M28, REQ-K410B-027): every account decided, every period chosen by the user. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { description, project } from './helpers.mjs';

const CAMPAIGN = description('access-campaigns').example[0];
const DECISION = description('access-decisions').example[0];
const PEOPLE = { accessInactiveDays: 90, accessReviewDays: 180 };
const EXPORT = 'login,owner,last_used\nada,Ada Example,2026-12-20\n';
const rules = (r) => r.findings.map((f) => f.rule).sort();
const run = ({ accounts = EXPORT, decisions = [DECISION], campaigns = [CAMPAIGN], people = PEOPLE, on = '2026-12-31', name = '2027-Q1' } = {}) => project({
  rows: { 'access-campaigns': campaigns, ...(decisions ? { 'access-decisions': decisions } : {}) }, files: { 'exports/repo-accounts.csv': accounts }, config: { people },
}).script('access-review.mjs', '--campaign', name, '--on', on);

test('every account decided: 0; one with no decision, or no decision file yet: 1', () => {
  assert.equal(run().code, 0);
  assert.deepEqual(rules(run({ accounts: `${EXPORT}bob,Bruno Example,2026-12-19\n` })), ['no-decision']);
  assert.deepEqual(rules(run({ decisions: null })), ['no-decision']);
});

test('a period nobody chose: 2, with the question', () => {
  for (const key of Object.keys(PEOPLE)) {
    const r = run({ people: Object.fromEntries(Object.entries(PEOPLE).filter(([k]) => k !== key)) });
    assert.equal(r.code, 2);
    assert.match(r.unmeasured.join(), new RegExp(`people\\.${key}`));
  }
});

test('an account with no person, one unused for too long, and one that is not in the export', () => {
  assert.deepEqual(rules(run({ accounts: 'login,owner,last_used\nada,,2026-12-20\n' })), ['no-owner']);
  const old = 'login,owner,last_used\nada,Ada Example,2026-10-01\n';
  assert.deepEqual(rules(run({ accounts: old })), ['unused-and-kept']);
  assert.equal(run({ accounts: old.replace('10-01', '10-02') }).code, 0, 'ninety days are allowed');
  assert.deepEqual(rules(run({ accounts: old.replace('2026-10-01', '2026-10-01T09:30:00Z') })), ['unused-and-kept'], 'a time of day is read');
  assert.equal(run({ accounts: old, decisions: [{ ...DECISION, reason: 'Break-glass account' }] }).code, 0);
  assert.deepEqual(rules(run({ decisions: [DECISION, { ...DECISION, id: 'x', account: 'eve', decision: 'remove', carriedOutOn: '2026-12-21' }] })), ['not-in-the-export']);
});

test('the next review is due when the last one closed too long ago', () => {
  const closed = { ...CAMPAIGN, exportedOn: '2026-06-01', closesOn: '2026-07-04' };
  assert.equal(run({ campaigns: [closed] }).code, 0, '180 days');
  assert.deepEqual(rules(run({ campaigns: [{ ...closed, closesOn: '2026-07-03' }] })), ['review-overdue']);
});

test('an unknown review, a cut export or a missing column: 2', () => {
  assert.equal(run({ name: '2020-Q1' }).code, 2);
  assert.equal(run({ accounts: 'login,owner\nada,Ada Example\n' }).code, 2);
  assert.equal(run({ accounts: `${EXPORT}bob,Bruno\n` }).code, 2);
  assert.equal(run({ accounts: `${EXPORT}ada,Ada Example,2026-12-20\n` }).code, 2);
  assert.equal(run({ accounts: 'login,owner,last_used\nada,Ada Example,20/12/2026\n' }).code, 2);
});
