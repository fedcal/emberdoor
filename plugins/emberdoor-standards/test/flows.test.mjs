/** The flows of the work and the records they leave (M74 to M79). */
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';

import { checkFlows, company, flowRecords, row, rows } from './flow-project.mjs';
import { profile, register, reviewBody, document, REVIEW } from './ims-project.mjs';
import { PLUGIN, folder, git, json, read } from './search.mjs';

const BROKEN = '{ "register": ';
const FLOWS = read(path.join(PLUGIN, 'data', 'flows.json')).rows;
const file = (id) => `.emberdoor/registers/${id}.json`;
const facts = (more) => ({ '.emberdoor/compliance/profile.json': profile({ ...JSON.parse(flowRecords()['.emberdoor/compliance/profile.json']).facts, ...more }) });
const config = (change) => { const c = JSON.parse(flowRecords()['.emberdoor/config.json']); change(c); return { '.emberdoor/config.json': JSON.stringify(c) }; };
function flow(id, over = {}, ...more) {
  const r = checkFlows(company(over), '--flow', id, '--json', ...more);
  const [result] = json(r).results;
  return { exit: r.status, text: [...result.why, ...result.ask].join('\n'), ...result };
}
const complaint = (more) => rows('complaints', row('complaints', more));
const openComplaint = (more) => complaint({ acknowledgedOn: undefined, assessedOn: undefined, answeredOn: undefined, closedOn: undefined, outcome: undefined, cause: undefined, state: 'open', ...more });
const statement = (more) => ({ '.emberdoor/ims/attestations.json': register('attestations', [{ ...read(path.join(PLUGIN, 'ims', 'attestations.json')).example[0], ...more }]) });

/** Per flow: a gap, and the record that cannot be read. */
const CASES = {
  F09: [rows('ai-systems', row('ai-systems', { evalResults: undefined })), 'ai-systems'],
  F10: [rows('datasets', row('datasets', { removal: undefined })), 'datasets'],
  F11: [rows('accessibility-claims', row('accessibility-claims', { level: 'AAA' })), 'accessibility-tests'],
  F12: [rows('personal-data-uses', row('personal-data-uses', { basis: 'not-determined' })), 'personal-data-uses'],
  F13: [rows('app-releases', row('app-releases', { masvsEdition: 'v1.5.0' })), 'app-releases'],
  F14: [rows('service-incidents', row('service-incidents', { restoredAt: '2026-12-03T08:00:00Z' })), 'problems'],
  F15: [{ [file('readiness')]: null }, 'services'],
  F16: [rows('host-baselines', row('host-baselines', { differences: 3 })), 'host-baselines'],
  F17: [rows('vulnerabilities', row('vulnerabilities', { due: '2026-12-25' })), 'vulnerabilities'],
  F18: [rows('backups', row('backups', { lastRestoreOn: undefined, restoreOutcome: undefined, restoredTo: undefined, restoredBy: undefined, restoreMinutes: undefined, restoreRecord: undefined })), 'backups'],
  F19: [rows('detection-rules', row('detection-rules', { testedOn: undefined })), 'detection-rules'],
  F20: [rows('security-tests', row('security-tests', { authorisation: undefined, startsAt: '2026-12-15T09:00:00Z', endsAt: '2026-12-15T11:00:00Z', state: 'done' })), 'security-tests'],
  F21: [{ 'exports/repo-accounts.csv': 'login;owner;last_used\nA.E. ;Somebody;2026-12-10\n' }, 'access-campaigns'],
  F22: [rows('accounting-periods', row('accounting-periods'), { id: '2026-02', first: '2026-02-01', last: '2026-02-28' }), 'account-reconciliations'],
  F23: [rows('invoice-intents', row('invoice-intents', { taxNote: undefined })), 'invoice-intents'],
  F24: [rows('control-matrix', row('control-matrix', { approver: ' bruno example' })), 'control-matrix'],
  F25: [rows('vendors', row('vendors', { dpa: undefined, dpaOn: undefined })), 'vendors'],
  F26: [rows('obligations', row('obligations', { department: 'emberdoor-ops' })), 'obligations'],
  F27: [rows('sales-handovers', row('sales-handovers', { contactBasis: 'consent' })), 'sales-handovers'],
  F28: [rows('campaigns', row('campaigns', { links: ['https://example.com/course?utm_source=x'] })), 'campaigns'],
  F29: [rows('social-posts', row('social-posts', { paid: true })), 'social-posts'],
  F30: [openComplaint({}), 'complaints'],
  F31: [rows('satisfaction-results', row('satisfaction-results', { csat: 92 })), 'satisfaction-results'],
  F32: [rows('joiners-leavers', row('joiners-leavers', { doneOn: undefined, evidence: undefined })), 'joiners-leavers'],
  F33: [statement({ about: 'F33', validUntil: '2026-12-01' }), 'attestations'],
  F34: [rows('contracts', row('contracts', { renewal: 'by-agreement', endsOn: undefined })), 'contracts'],
  F35: [rows('obligation-controls', row('obligation-controls', { controls: ['We are careful'] })), 'obligation-controls'],
  F36: [statement({ about: 'F36', validUntil: '2026-12-01' }), 'attestations'],
  F37: [{ 'docs/changes/price.json': null }, 'change-impact'],
  F38: [{ [REVIEW]: document({ heldOn: '2026-11-20' }, reviewBody()) }, 'objectives'],
  F39: [{ '.emberdoor/runbooks/invoices.md': '---\ntitle: Invoices\nowner: Ada Example\nlastVerified: null\n---\n' }, 'processes'],
  F40: [{ 'docs/plans/site.json': null }, 'enterprise-risks'],
  F41: [statement({ about: 'F41', validUntil: '2026-12-01' }), 'attestations'],
};
const broken = (id) => (id === 'attestations' ? { '.emberdoor/ims/attestations.json': BROKEN } : id === 'change-impact' ? { 'docs/changes/change-impact-2.json': BROKEN } : { [file(id)]: BROKEN });

test('the table has the flows F09 to F41, each with a case below', () => {
  assert.deepEqual(FLOWS.map((r) => r.id), Array.from({ length: 33 }, (_, i) => `F${String(i + 9).padStart(2, '0')}`));
  assert.deepEqual(Object.keys(CASES), FLOWS.map((r) => r.id));
});

for (const { id, flow: name, repoObservable } of FLOWS) {
  test(`${id} ${name}: 0 with its record, 1 with a gap, 2 when it cannot be read`, () => {
    const whole = flow(id);
    assert.deepEqual([whole.exit, whole.state], [0, repoObservable === 'none' ? 'attested' : 'evidence-complete'], whole.text);
    const gap = flow(id, CASES[id][0]);
    assert.deepEqual([gap.exit, gap.state], [1, 'gap'], gap.text);
    const unread = flow(id, broken(CASES[id][1]));
    assert.deepEqual([unread.exit, unread.state], [2, 'could-not-measure'], unread.text);
  });
}

test('a domain ends with 0 when each of its flows left its record', () => {
  for (const domain of new Set(FLOWS.map((r) => r.domain))) {
    const r = checkFlows(company(), '--domain', domain);
    assert.equal(r.status, 0, r.stdout + r.stderr);
  }
  assert.equal(json(checkFlows(company(), '--domain', 'infra', '--json')).results.filter((r) => r.state === 'evidence-complete').length, 8);
});

test('a project with nothing has gaps and questions, and never a flow that looks done', () => {
  const r = checkFlows(folder(), '--json');
  assert.notEqual(r.status, 0);
  const states = new Set(json(r).results.map((x) => x.state));
  assert.ok(!states.has('evidence-complete') && !states.has('no-occurrence') && !states.has('attested'), [...states].join());
});

test('a register with no rows and the reason is "nothing happened", not a pass and not a gap', () => {
  const none = flow('F30', { [file('complaints')]: register('complaints', [], { emptyBecause: 'No complaint this year' }) });
  assert.deepEqual([none.exit, none.state], [0, 'no-occurrence']);
  assert.equal(flow('F30', { [file('complaints')]: register('complaints', []) }).exit, 2, 'no rows and no reason');
  assert.equal(flow('F29', rows('social-posts', row('social-posts', { publishedOn: '2025-03-01', confirmedOn: '2025-02-28' }))).state, 'no-occurrence', 'last year');
});

test('a row of the table that names a control no pack holds ends with 1', () => {
  const table = path.join(folder({ 'f.json': JSON.stringify({ rows: [{ ...FLOWS[1], controls: ['std-gone-1'] }] }) }, { git: false }), 'f.json');
  const r = checkFlows(company(), '--flows', table, '--flow', 'F10');
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /no installed pack holds the control std-gone-1/);
});

/* ------------------------------------------------------------------ M74 */

test('F09: product.ai-system false is not-applicable; not known and no record is a question', () => {
  const only = flow('F09', { ...facts({ 'product.ai-system': false }), [file('ai-systems')]: null });
  assert.equal(only.exit, 0);
  assert.equal(only.state, 'not-applicable', only.text);
  const unknown = flow('F09', { ...facts({ 'product.ai-system': 'unknown' }), [file('ai-systems')]: null });
  assert.deepEqual([unknown.exit, unknown.state], [0, 'undetermined'], unknown.text);
  assert.equal(flow('F09', { [file('ai-systems')]: null }).exit, 1, 'an AI system and no row');
});

test('F11: a claim needs a test of that page at that level, and a program alone never settles it', () => {
  assert.match(flow('F11', rows('accessibility-claims', row('accessibility-claims', { scope: ['/checkout', '/account'] }))).text, /for \/account, and no recorded test/);
  const program = flow('F11', rows('accessibility-tests', row('accessibility-tests', { how: 'program' })));
  assert.deepEqual([program.exit, program.state], [0, 'undetermined']);
});

test('F13: while the catalogue does not know the edition of MASVS, nothing is compared', () => {
  const table = read(path.join(PLUGIN, 'data', 'standards-catalogue.json'));
  const unknown = { ...table, rows: table.rows.map((r) => (r.id === 'owasp-masvs' ? { ...r, edition: { value: 'unknown' } } : r)) };
  const at = path.join(folder({ 'c.json': JSON.stringify(unknown) }, { git: false }), 'c.json');
  const r = flow('F13', CASES.F13[0], '--catalogue', at);
  assert.deepEqual([r.exit, r.state], [0, 'undetermined'], r.text);
});

/* ------------------------------------------------------------------ M75 */

test('F18: a job that says it succeeded is not a restore', () => {
  assert.match(flow('F18', CASES.F18[0]).text, /restore/i);
  const job = row('backups').jobRecord;
  assert.match(flow('F18', rows('backups', row('backups', { restoreRecord: job }))).text, /not the record of a restore/);
});

test('F20: a test with no authorisation is a gap', () => assert.match(flow('F20', CASES.F20[0]).text, /authorisation/));

test('F21: a leaver in one export is a gap, by row and not by name; an old export is a question', () => {
  const still = flow('F21', { 'exports/repo-accounts.csv': 'login,owner,last_used\nada,Ada Example,2026-12-10\nx1,a.e.,2026-12-10\n' });
  assert.equal(still.exit, 1);
  assert.match(still.text, /ae-repo: this person left on 2026-11-30 and still stands in exports\/repo-accounts\.csv/);
  assert.doesNotMatch(still.text, /a\.e\./i);
  assert.equal(flow('F21', rows('access-campaigns', row('access-campaigns', { exportedOn: '2026-11-01' }))).state, 'undetermined');
  assert.equal(flow('F21', { 'exports/repo-accounts.csv': 'user,name\nada,Ada\n' }).exit, 2, 'the columns are not there');
});

test('F21: initials in the register and names in the export: only a written login settles it', () => {
  const at = (owner, login = 'mrossi') => ({ 'exports/repo-accounts.csv': `login,owner,last_used\n${login},${owner},2026-12-10\n` });
  const left = rows('joiners-leavers', row('joiners-leavers', { who: 'M.R.' }));
  const none = { [file('leaver-accounts')]: null };
  for (const owner of ['Mario Rossi', '"Rossi, Mario"', 'Mario  Rossi', 'mario.rossi@example.com']) {
    const r = flow('F21', { ...left, ...none, ...at(owner) });
    assert.equal(r.state, 'undetermined', owner);
    assert.match(r.text, /is line 2 of exports\/repo-accounts\.csv this person/, owner);
    assert.doesNotMatch(r.text, /Rossi|mrossi|M\.R\./i);
  }
  assert.match(flow('F21', { ...left, ...none, ...at('Ada Example', 'ada') }).text, /which account did this person have/);
  const login = (more) => rows('leaver-accounts', row('leaver-accounts', more));
  assert.equal(flow('F21', { ...left, ...login({ login: 'mrossi' }), ...at('Mario Rossi') }).exit, 1);
  assert.equal(flow('F21', { ...left, ...login({ login: 'mrossi' }), ...at('Ada Example', 'ada') }).state, 'evidence-complete');
  assert.equal(flow('F21', { ...left, ...login({ login: 'none' }), ...at('Ada Example', 'ada') }).state, 'evidence-complete');
  assert.equal(flow('F21', { ...left, ...login({ login: 'mrossi', system: 'another one' }), ...at('Mario Rossi') }).state, 'undetermined');
});

test('F21: an export with no account is not measured, and who came back is no leaver', () => {
  assert.equal(flow('F21', { 'exports/repo-accounts.csv': 'login,owner,last_used\n' }).exit, 2);
  const again = rows('joiners-leavers', row('joiners-leavers'), row('joiners-leavers', { id: 'ae-back', event: 'joins', day: '2026-12-05', doneOn: '2026-12-05' }));
  assert.equal(flow('F21', { ...again, 'exports/repo-accounts.csv': 'login,owner,last_used\naexample,A.E.,2026-12-10\n' }).exit, 0);
});

/* ------------------------------------------------------------------ M76 */

test('F24: the same person is a gap at the scale enterprise, and a question in a small one', () => {
  assert.match(flow('F24', CASES.F24[0]).text, /the same person prepares and approves/);
  assert.equal(flow('F24', { ...CASES.F24[0], ...config((c) => { c.scale = 'solo'; }) }).state, 'undetermined');
  assert.match(flow('F24', { ...CASES.F24[0], ...config((c) => { delete c.scale; }) }).text, /scale of the organisation is not set/);
});

test('F25: personal data and no agreement is a gap', () => assert.match(flow('F25', CASES.F25[0]).text, /dpa/));

/* ------------------------------------------------------------------ M77 */

test('F30: the window is counted in working days, over a weekend and a holiday', () => {
  assert.equal(flow('F30', complaint({ receivedOn: '2026-12-04', acknowledgedOn: '2026-12-09' })).exit, 0, 'Friday, weekend, Monday, holiday, Wednesday');
  assert.match(flow('F30', complaint({ receivedOn: '2026-12-04', acknowledgedOn: '2026-12-10', assessedOn: '2026-12-10' })).text, /acknowledged on 2026-12-10, after 2026-12-09/);
  assert.equal(flow('F30', openComplaint({ receivedOn: '2026-12-30' })).exit, 0, 'there is still time');
  assert.equal(flow('F30', config((c) => { delete c.support; })).exit, 2, 'nobody chose a window');
  assert.equal(flow('F30', complaint({ receivedOn: '07/12/2026' })).exit, 1, 'a day written the Italian way is not guessed');
});

test('F31: the figure is counted again; without answers it is a gap, and a word is not a score', () => {
  const csv = (text) => flow('F31', { 'docs/support/q4.csv': text });
  assert.match(csv('score\n').text, /holds no answer/);
  assert.equal(csv('score\n').exit, 1);
  assert.equal(flow('F31', { 'docs/support/q4.csv': null }).exit, 1, 'a typed figure with no file');
  assert.equal(csv('score\n5\ngood\n').exit, 2);
  assert.equal(csv('punteggio\n5\n').exit, 2, 'another column');
});

/* ------------------------------------------------------------------ M78 */

test('F33: with no statement of a person it is a question, never a pass', () => {
  const r = flow('F33', { '.emberdoor/ims/attestations.json': null });
  assert.deepEqual([r.exit, r.state], [0, 'undetermined']);
  assert.equal(r.ask.length, 3);
  assert.match(r.ask[0], /who can state how this is done/);
});

test('F35: an obligation whose controls no pack holds is a gap', () => assert.match(flow('F35', CASES.F35[0]).text, /none of its controls is the id of a control/));

/* ------------------------------------------------------------------ M79 */

test('F38: a review that does not speak of the objectives is a gap', () => {
  assert.match(flow('F38', CASES.F38[0]).text, /no management review names an objective/);
  assert.equal(flow('F38', { [REVIEW]: document({ heldOn: '2026-11-20' }, reviewBody({ 'Objectives and their results': null })) }).exit, 1);
});

test('F41: with no site fact every control stays undetermined, even with a statement', () => {
  const r = flow('F41', { '.emberdoor/compliance/profile.json': profile({ 'adopts.iso14001': true }) });
  assert.deepEqual([r.exit, r.state], [0, 'undetermined']);
  assert.ok(r.controls.length >= 5);
  for (const c of r.controls) assert.equal(c.state, 'undetermined', c.controlId);
});

test('F40: a plan that git does not keep has no date, so it is a question', () => {
  const root = company();
  git(root, 'rm', '-q', '--cached', 'docs/plans/site.json');
  const [r] = json(checkFlows(root, '--flow', 'F40', '--json')).results;
  assert.equal(r.state, 'undetermined');
  assert.match(r.ask[0], /When was docs\/plans\/site\.json written\?/);
});

test('the records say the state, and only a complete flow is a pass', () => {
  const root = company();
  checkFlows(root, '--write', 'w2');
  const at = (id) => read(path.join(root, `.emberdoor/blackboard/w2/emberdoor-standards.${id}.json`));
  assert.deepEqual([at('f18').status, at('f33').status], ['pass', 'review']);
  assert.match(at('f33').reasonDetail, /^attested\. /);
});

test('no report says that a standard is met', () => {
  for (const root of [company(), folder()]) assert.doesNotMatch(checkFlows(root).stdout, /\b(compliant|certified|conforms?)\b/i);
});
