/** emberdoor-risk registers against REQ-CONS-FIN-029, through the same command a person runs. */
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

const [mapped] = description('obligation-controls').example;
const map = (over, on) => project({ rows: { 'obligation-controls': [{ ...mapped, ...over }] }, files: { 'support/complaints-2026.csv': 'x' } }).check('obligation-controls', on);

test('criterion 3: an obligation that maps to no control -> 1, and the obligation is named', () => {
  const r = map({ controls: undefined, evidence: undefined });
  assert.deepEqual([r.code, r.findings.map((f) => [f.id, f.rule])], [1, [['obl-1', 'no-control']]]);
  assert.deepEqual(rules(map({ controls: [], evidence: undefined })), ['no-control']);
  assert.equal(map({}).code, 0);
});

test('missing evidence is a finding, never a pass', () => {
  assert.deepEqual(rules(map({ evidence: undefined })), ['nothing-shows-it']);
  assert.deepEqual(rules(map({ evidence: 'support/gone.csv' })), ['evidence-missing']);
  assert.equal(project({}).check('obligation-controls').code, 2);
});

test('whether a rule applies is answered by a person, with a reason when it does not', () => {
  assert.deepEqual(rules(map({ applies: 'not-determined', decidedBy: undefined })), ['applies-not-determined']);
  assert.deepEqual(rules(map({ decidedBy: 'compliance-engine' })), ['not-a-person']);
  assert.deepEqual(rules(map({ applies: 'no', controls: undefined, evidence: undefined })), ['does-not-apply-without-reason']);
});

test('an undated source is a finding, and so is a passed day to read it again', () => {
  assert.deepEqual(rules(map({ source: { title: 'Contract', url: 'https://example.com/c' } })), ['source-undated']);
  assert.deepEqual(rules(map({ reviewBy: '2026-12-23' })), ['read-the-source-again']);
  assert.match(map({}).notices.join(' '), /Not legal advice/);
});

const [activity] = description('critical-activities').example;
const continuity = (over, config = { risk: { exerciseIntervalDays: 49 } }, on) => project({ rows: { 'critical-activities': [{ ...activity, ...over }] }, files: { 'continuity/exercise-2026-11-05.md': 'x' }, config }).check('critical-activities', on);

test('criterion 5: a critical activity with no recovery objective -> 1', () => {
  const r = continuity({ backWithinHours: undefined });
  assert.deepEqual([r.code, r.findings.map((f) => [f.id, f.field])], [1, [['act-orders', 'backWithinHours']]]);
});

test('the interval is chosen by the user: without it -> 2; on its last day -> 0; a day later -> 1', () => {
  const r = continuity({}, {});
  assert.equal(r.code, 2);
  assert.match(r.unmeasured.join(' '), /risk\.exerciseIntervalDays/);
  assert.equal(continuity({}).code, 0);
  assert.deepEqual(rules(continuity({}, undefined, '2026-12-25')), ['exercise-too-old']);
});

test('no exercise, no record of one, or one slower than the objective are findings', () => {
  assert.deepEqual(rules(continuity({ lastExercise: undefined, hoursTaken: undefined, evidence: undefined })), ['never-exercised']);
  assert.deepEqual(rules(continuity({ evidence: undefined })), ['exercise-without-record']);
  assert.deepEqual(rules(continuity({ hoursTaken: 9 })), ['slower-than-the-objective']);
  assert.deepEqual(rules(continuity({ dependsOn: undefined })), ['missing-field']);
});
