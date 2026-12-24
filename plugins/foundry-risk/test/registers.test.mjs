/** foundry-risk registers against REQ-CONS-FIN-029, through the same command a person runs. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { description, project } from './helpers.mjs';

const [risk] = description('enterprise-risks').example;
const risks = (over, on) => project({ rows: { 'enterprise-risks': [{ ...risk, ...over }] } }).check('enterprise-risks', on);
const rules = (r) => r.findings.map((f) => f.rule);

test('criterion 4: a review day that is today -> 0; one day earlier -> 1', () => {
  assert.equal(risks({ reviewBy: '2026-12-24' }).code, 0);
  const r = risks({ reviewBy: '2026-12-23' });
  assert.deepEqual([r.code, rules(r)], [1, ['review-passed']]);
});

test('a risk with no owner, or owned by an agent, is a finding', () => {
  assert.deepEqual(rules(risks({ owner: undefined })), ['missing-field']);
  assert.deepEqual(rules(risks({ owner: 'risk-manager' })), ['not-a-person']);
});

test('a treatment needs work, and acceptance needs a person', () => {
  assert.deepEqual(rules(risks({ action: undefined })), ['treatment-without-action']);
  assert.deepEqual(rules(risks({ treatment: 'accept', status: 'accepted' })), ['accepted-by-nobody']);
  assert.equal(risks({ treatment: 'accept', status: 'accepted', acceptedBy: 'Ada Example' }).code, 0);
  assert.deepEqual(rules(risks({ status: 'accepted' })), ['treatment-and-status-disagree']);
});

test('no figure in euros is fine when there is one in days; neither is a finding', () => {
  assert.equal(risks({ impactEur: undefined, impactDays: 20 }).code, 0);
  assert.deepEqual(rules(risks({ impactEur: undefined })), ['no-impact']);
});

test('a closed risk says why, and its review day no longer counts', () => {
  assert.deepEqual(rules(risks({ status: 'closed', reviewBy: '2026-01-01' })), ['closed-without-reason']);
  assert.equal(risks({ status: 'closed', reviewBy: '2026-01-01', closedBecause: 'The contract ended' }).code, 0);
});

test('no register -> 2', () => assert.equal(project({}).check('enterprise-risks').code, 2));
