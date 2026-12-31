/** The contract register and the playbook (M30, REQ-CONS-FIN-026 to -028): the shipped command over a project on disk. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { description, project } from './helpers.mjs';

const ON = '2026-12-31';
const CONFIG = { legal: { noticeWindowDays: 30 } };
const CONTRACT = { ...description('contracts').example[0], obligations: undefined };
const PLAYBOOK = description('contract-playbook').example[0];
const without = (row, ...fields) => Object.fromEntries(Object.entries(row).filter(([k]) => !fields.includes(k)));
const contracts = (row, config = CONFIG) => project({ rows: { contracts: [row] }, config }).check('contracts', ON);
const rules = (r) => r.findings.map((f) => f.rule).sort();

const DECIDED = { decidedBy: 'Ada Example', decidedOn: '2026-12-01', decisionFor: '2026-12-01' };

test('a decision counts for its own term only: an old one never silences the next notice date', () => {
  const old = { ...CONTRACT, endsOn: '2027-03-31', noticeBy: '2026-12-01', decision: 'renew', decidedBy: 'Ada Example', decidedOn: '2024-11-01' };
  assert.deepEqual(rules(contracts(old)), ['decided-by-nobody'], 'the term it is about is not written');
  const stale = contracts({ ...old, decisionFor: '2024-12-01' });
  assert.equal(stale.code, 1);
  assert.deepEqual(rules(stale), ['decision-for-another-term']);
  assert.equal(contracts({ ...old, decisionFor: '2026-12-01' }).code, 0);
});

test('an in-force contract whose last day passed is reported, however it renews', () => {
  for (const renewal of ['automatic', 'by-agreement', 'ends', 'open-ended']) {
    const row = { ...CONTRACT, renewal, endsOn: '2025-12-31', noticeBy: '2025-10-02', ...DECIDED, decision: 'renew', decidedOn: '2025-09-01', decisionFor: '2025-10-02' };
    assert.deepEqual(rules(contracts(row)), ['term-over'], renewal);
  }
});

test('a contract past its notice date with no decision exits 1; the day itself is the last useful one', () => {
  const at = (noticeBy, more = {}) => contracts({ ...CONTRACT, noticeBy, ...more });
  const late = at('2026-12-30');
  assert.equal(late.code, 1);
  assert.deepEqual(rules(late), ['notice-passed']);
  assert.deepEqual(rules(at(ON)), ['notice-near']);
  assert.deepEqual(rules(at('2027-01-30')), ['notice-near']);
  assert.equal(at('2027-01-31').code, 0);
  assert.equal(at('2026-12-30', { ...DECIDED, decision: 'renew', decisionFor: '2026-12-30' }).code, 0);
  assert.equal(at('2026-12-30', { state: 'ended' }).code, 0);
});

test('a decision names a person and a day, and one that ends the contract comes in time', () => {
  assert.deepEqual(rules(contracts({ ...CONTRACT, decision: 'end' })), ['decided-by-nobody', 'decided-by-nobody', 'decided-by-nobody']);
  const end = { ...CONTRACT, noticeBy: '2026-12-01', ...DECIDED, decision: 'end' };
  assert.equal(contracts({ ...end, decidedOn: '2026-12-01' }).code, 0);
  assert.deepEqual(rules(contracts({ ...end, decidedOn: '2026-12-02' })), ['decided-too-late']);
  assert.deepEqual(rules(contracts({ ...end, decidedOn: '2026-12-01', decidedBy: 'an agent' })), ['not-a-person']);
});

test('term, renewal, notice and governing law are all there', () => {
  assert.deepEqual(rules(contracts(without(CONTRACT, 'noticeBy', 'noticeClause', 'endsOn'))), ['no-notice-date', 'no-notice-date', 'no-notice-date']);
  assert.deepEqual(rules(contracts(without(CONTRACT, 'governingLaw'))), ['missing-field']);
  const ends = { ...without(CONTRACT, 'noticeBy', 'noticeClause'), renewal: 'ends' };
  assert.deepEqual(rules(contracts(without(ends, 'endsOn'))), ['no-term']);
  assert.deepEqual(rules(contracts({ ...ends, endsOn: '2026-12-30' })), ['term-over']);
  assert.deepEqual(rules(contracts({ ...CONTRACT, noticeBy: '2099-01-01' })), ['notice-after-the-end']);
});

test('a duty of a contract is a row of the one calendar', () => {
  const row = { ...CONTRACT, obligations: ['report-2027'] };
  const duty = { ...description('obligations', 'emberdoor-core').example[0], id: 'report-2027' };
  const check = (rows) => project({ rows, config: CONFIG }).check('contracts', ON);
  assert.equal(check({ contracts: [row], obligations: [duty] }).code, 0);
  assert.deepEqual(rules(check({ contracts: [row], obligations: [{ ...duty, id: 'other' }] })), ['unknown-reference']);
  assert.equal(check({ contracts: [row] }).code, 2, 'no calendar: the duty was not looked at');
});

test('no register, no row or no window chosen: could not measure', () => {
  assert.equal(project({ config: CONFIG }).check('contracts', ON).code, 2);
  assert.equal(project({ rows: { contracts: [] }, config: CONFIG }).check('contracts', ON).code, 2);
  const unset = contracts(CONTRACT, {});
  assert.equal(unset.code, 2);
  assert.match(unset.unmeasured.join(), /legal\.noticeWindowDays/);
});

test('playbook: a topic with no walk-away point exits 1, no playbook exits 2', () => {
  const check = (rows) => project({ rows: rows ? { 'contract-playbook': rows } : {} }).check('contract-playbook', ON);
  assert.equal(check([PLAYBOOK]).code, 0);
  assert.deepEqual(rules(check([without(PLAYBOOK, 'walkAway')])), ['missing-field']);
  assert.deepEqual(rules(check([PLAYBOOK, { ...PLAYBOOK, id: 'again' }])), ['same-topic-twice']);
  assert.equal(check(null).code, 2);
});
