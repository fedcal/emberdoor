/** The flows of the work and the records they leave (M73 to M79). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { checkFlows, company, flow, flowRecords, pluginsDir, pull, release, row, rows } from './flow-project.mjs';
import { profile, register, reviewBody, document, REVIEW } from './ims-project.mjs';
import { PLUGIN, folder, git, json, read } from './search.mjs';

const BROKEN = '{ "register": ';
const FLOWS = read(path.join(PLUGIN, 'data', 'flows.json')).rows;
const file = (id) => `.emberdoor/registers/${id}.json`;
const facts = (more) => ({ '.emberdoor/compliance/profile.json': profile({ ...JSON.parse(flowRecords()['.emberdoor/compliance/profile.json']).facts, ...more }) });
const config = (change) => { const c = JSON.parse(flowRecords()['.emberdoor/config.json']); change(c); return { '.emberdoor/config.json': JSON.stringify(c) }; };
const complaint = (more) => rows('complaints', row('complaints', more));
const openComplaint = (more) => complaint({ acknowledgedOn: undefined, assessedOn: undefined, answeredOn: undefined, closedOn: undefined, outcome: undefined, cause: undefined, state: 'open', ...more });
const statement = (more) => ({ '.emberdoor/ims/attestations.json': register('attestations', [{ ...read(path.join(PLUGIN, 'ims', 'attestations.json')).example[0], ...more }]) });

/** Per flow: a gap, and the record that cannot be read. */
const CASES = {
  F01: [{ 'docs/quality/fast.json': flowRecords()['docs/quality/fast.json'].replace('95% of the answers take less than 300 ms', 'the answer is fast') }, 'requirement'],
  F02: [{ 'docs/adr/0001-one-database.md': '# 0001. One database\n\n- **Date:** 2026-10-01\n' }, 'adr'],
  F03: [{ '.emberdoor/exports/pull-requests.json': JSON.stringify([pull(1), pull(2, { reviews: [] })]) }, 'pull-requests'],
  F04: [Object.fromEntries(['unit-tests', 'codeql', 'dependency-audit', 'secret-scan'].map((id) => [`docs/checks/${id}.json`, null])), 'build'],
  F05: [{ '.emberdoor/exports/releases.json': JSON.stringify([release({ assets: [] })]) }, 'releases'],
  F06: [{ 'docs/changes/price.json': null }, 'change-impact'],
  F07: [{ 'docs/postmortems/inc-1.md': null }, 'incidents'],
  F08: [{ 'docs/sbom/app.cdx.json': '{"licences":["MIT"]}' }, 'vendors'],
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
const UNREADABLE = {
  requirement: { 'docs/quality/requirement-2.json': BROKEN }, adr: { 'docs/adr/0001-one-database.md': null, 'docs/adr/0001-shop.md': null, 'docs/adr': 'a file, not a folder' }, build: { '.emberdoor/blackboard': 'a file, not a folder' },
  'pull-requests': { '.emberdoor/exports/pull-requests.json': BROKEN }, releases: { '.emberdoor/exports/releases.json': BROKEN },
};
const broken = (id) => UNREADABLE[id] ?? (id === 'attestations' ? { '.emberdoor/ims/attestations.json': BROKEN } : id === 'change-impact' ? { 'docs/changes/change-impact-2.json': BROKEN } : { [file(id)]: BROKEN });

test('the table has the flows F01 to F41, each with a case below', () => {
  assert.deepEqual(FLOWS.map((r) => r.id), Array.from({ length: 41 }, (_, i) => `F${String(i + 1).padStart(2, '0')}`));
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
  const sdlc = json(checkFlows(company(), '--domain', 'sdlc', '--json')).results;
  assert.deepEqual(sdlc.map((r) => [r.id, r.state]), Array.from({ length: 8 }, (_, i) => [`F0${i + 1}`, 'evidence-complete']));
});

/** The states of section 4.14.4 of the roadmap, and no other. */
const STATES = ['evidence-complete', 'no-occurrence', 'not-applicable', 'excluded', 'attested', 'undetermined', 'gap', 'could-not-measure'];
test('--all prints one state for each of F01 to F41 and I1 to I9, and none of them is "compliant"', () => {
  const ids = [...FLOWS.map((r) => r.id), ...Array.from({ length: 9 }, (_, i) => `I${i + 1}`)];
  for (const root of [company(), folder()]) {
    const { results } = json(checkFlows(root, '--all', '--json'));
    assert.deepEqual(results.map((r) => r.id), ids);
    for (const r of results) assert.ok(STATES.includes(r.state), `${r.id} ${r.state}`);
    const text = checkFlows(root, '--all').stdout;
    for (const id of ids) assert.equal(text.split('\n').filter((l) => l.startsWith(`${id} `) && STATES.some((s) => l.endsWith(`: ${s}`))).length, 1, id);
  }
  assert.equal(checkFlows(company(), '--all').status, 0);
  for (const part of [['--domain', 'infra'], ['--flow', 'F18']]) assert.equal(checkFlows(company(), '--all', ...part).status, 2, 'all, or a part');
});

test('a copied register serves only F14, whose plugin does not have it yet; every other flow reads the registers that are shipped', () => {
  const copies = path.join(PLUGIN, 'test', 'fixtures', 'sibling-registers');
  const ids = fs.existsSync(copies) ? fs.readdirSync(copies, { recursive: true }).map(String).filter((f) => f.endsWith('.json')).map((f) => path.basename(f, '.json')) : [];
  const using = FLOWS.filter((r) => JSON.stringify(r).match(/"register":"([\w-]+)"/g)?.some((m) => ids.includes(m.slice(12, -1)))).map((r) => r.id);
  assert.ok(using.every((id) => id === 'F14'), using.join());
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
  const table = path.join(folder({ 'f.json': JSON.stringify({ rows: [{ ...FLOWS.find((r) => r.id === 'F10'), controls: ['std-gone-1'] }] }) }, { git: false }), 'f.json');
  const r = checkFlows(company(), '--flows', table, '--flow', 'F10');
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /no installed pack holds the control std-gone-1/);
});

/* ------------------------------------------------------------------ M73 */

test('F03: only the approval of another person before the merge counts, and a list that may be cut is asked about', () => {
  const of = (...all) => flow('F03', { '.emberdoor/exports/pull-requests.json': JSON.stringify(all) });
  const review = (more) => [{ author: { login: 'bruno' }, state: 'APPROVED', submittedAt: '2026-12-02T09:00:00Z', ...more }];
  for (const more of [{ author: { login: 'ada' } }, { state: 'COMMENTED' }, { submittedAt: '2026-12-03T09:00:00Z' }]) {
    const r = of(pull(7, { reviews: review(more) }));
    assert.equal(r.exit, 1, JSON.stringify(more));
    assert.match(r.text, /without the approval of another person: #7/);
    assert.doesNotMatch(r.text, /\bada\b|bruno/);
  }
  assert.equal(of(pull(7, { reviews: undefined })).exit, 2);
  assert.equal(of(...Array.from({ length: 30 }, (_, i) => pull(i + 1))).state, 'undetermined');
  assert.equal(of(pull(7, { mergedAt: '2024-12-02T10:00:00Z' })).state, 'no-occurrence');
  assert.equal(flow('F03', { '.emberdoor/exports/pull-requests.json': null }).exit, 1);
});

test('F04: a check that ran and could not measure is a question, not a result', () => {
  const id = 'docs/checks/codeql.json';
  assert.equal(flow('F04', { [id]: flowRecords()[id].replace('"status":"pass","exitCode":0', '"status":"could-not-measure","exitCode":2') }).state, 'undetermined');
});

test('F06: an action that names no authorisation is a question, and a broken ledger could not be measured', () => {
  const file = '.emberdoor/audit/actions.jsonl';
  assert.equal(flow('F06', { [file]: flowRecords()[file].replace('"ADR-0001"', 'null') }).state, 'undetermined');
  assert.equal(flow('F06', { [file]: null }).state, 'undetermined');
  assert.equal(flow('F06', { [file]: 'not json\n' }).exit, 2);
});

test('F05: each thing that a release lacks is named with its tag', () => {
  const of = (more) => flow('F05', { '.emberdoor/exports/releases.json': JSON.stringify([release(more)]) }).text;
  assert.match(of({ assets: [{ name: 'app.intoto.jsonl' }] }), /without a software bill of materials: v1\.2\.0/);
  assert.match(of({ assets: [{ name: 'app.cdx.json' }] }), /where it was built/);
  assert.match(of({ body: '' }), /without notes/);
  assert.match(flow('F05', { '.github/rulesets/ruleset-tags.json': null }).text, /protects the tags/);
  assert.match(flow('F05', { 'SECURITY.md': 'Write to us.\n' }).text, /for how long/);
});

test('F07 and F08: without the plugin that keeps the other part, that part is a question and the flow is never complete', () => {
  const less = folder({}, { git: false });
  for (const name of fs.readdirSync(pluginsDir()).filter((n) => !['emberdoor-security', 'emberdoor-procurement'].includes(n))) fs.cpSync(path.join(pluginsDir(), name), path.join(less, name), { recursive: true });
  for (const [id, code] of [['F07', 2], ['F08', 0]]) { // F07 reads nothing at all then, F08 still reads the list of parts
    const r = checkFlows(company(), '--flow', id, '--json', '--plugins-dir', less);
    assert.deepEqual([r.status, json(r).results[0].state], [code, 'undetermined'], id);
    assert.match(json(r).results[0].ask.join(), /No enabled plugin records/);
  }
});

test('F08: a list of parts older than the change of the dependencies is a gap', () => {
  const root = company();
  fs.writeFileSync(path.join(root, 'package-lock.json'), '{"lockfileVersion":3,"packages":{"a":{}}}');
  const when = { ...process.env, GIT_AUTHOR_DATE: '2026-12-28T10:00:00Z', GIT_COMMITTER_DATE: '2026-12-28T10:00:00Z' };
  assert.equal(spawnSync('git', ['-C', root, '-c', 'user.name=E', '-c', 'user.email=e@example.com', '-c', 'commit.gpgsign=false', 'commit', '-qam', 'More'], { env: when }).status, 0);
  const r = checkFlows(root, '--flow', 'F08');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /changed on 2026-12-28, and docs\/sbom\/app\.cdx\.json is older/);
});

function index(root, ...more) {
  const r = spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', 'evidence-index.mjs'), '--root', root, '--plugins-dir', pluginsDir(), '--period', '2026-01-01..2026-12-31', '--json', ...more], { encoding: 'utf8', timeout: 60_000 });
  return { exit: r.status, text: r.stdout + r.stderr, ...(r.stdout ? json(r) : {}) };
}

test('the evidence index lists every pull request merged in the period for each control of F03, with its approval', () => {
  const inside = Array.from({ length: 12 }, (_, i) => pull(i + 1));
  const root = company({ '.emberdoor/exports/pull-requests.json': JSON.stringify([...inside, pull(99, { mergedAt: '2025-12-31T10:00:00Z' })]) });
  const all = index(root);
  assert.equal(all.exit, 0, all.text);
  const dated = new Set(all.controls.flatMap((c) => c.items).filter((i) => /^\d{4}-\d{2}-\d{2}$/.test(i.on)).map((i) => i.flow));
  for (const { id } of FLOWS.filter((r) => r.domain === 'sdlc')) assert.ok(dated.has(id), `${id} has a dated record`);
  for (const control of FLOWS.find((r) => r.id === 'F03').controls) {
    const items = all.controls.find((c) => c.control === control).items.filter((i) => i.flow === 'F03');
    assert.equal(items.length, inside.length, control);
    assert.ok(items.every((i) => i.approvedOn === '2026-12-02' && i.on === '2026-12-02'));
  }
  assert.doesNotMatch(all.text, /bruno|"ada"/);
  const alone = company({ '.emberdoor/exports/pull-requests.json': JSON.stringify([pull(1, { reviews: [] })]) });
  assert.equal(index(alone, '--control', 'std-ssdf-1-1-ps-1-1-code-access').exit, 1);
  assert.equal(index(company({ '.emberdoor/exports/pull-requests.json': BROKEN })).exit, 2);
  assert.equal(index(folder()).exit, 2, 'no record at all');
  assert.equal(index(root, '--control', 'gone').exit, 2);
});

/* ------------------------------------------------------------------ M74 */

test('F09: product.ai-system false is not-applicable; not known and no record is a question', () => {
  const only = flow('F09', { ...facts({ 'product.ai-system': false }), [file('ai-systems')]: null });
  assert.equal(only.exit, 0);
  assert.equal(only.state, 'not-applicable', only.text);
  const unknown = flow('F09', { ...facts({ 'product.ai-system': 'unknown' }), [file('ai-systems')]: null });
  assert.deepEqual([unknown.exit, unknown.state], [2, 'undetermined'], unknown.text);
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
  assert.deepEqual([r.exit, r.state], [2, 'undetermined']);
  assert.equal(r.ask.length, 3);
  assert.match(r.ask[0], /who can state how this is done/);
});

test('F35: an obligation whose controls no pack holds is a gap', () => assert.match(flow('F35', CASES.F35[0]).text, /none of its controls is the id of a control/));

/* ------------------------------------------------------------------ M79 */

test('F38: a review that does not speak of the objectives is a gap', () => {
  assert.match(flow('F38', CASES.F38[0]).text, /the latest management review, held on 2026-11-20, names no objective/);
  assert.equal(flow('F38', { [REVIEW]: document({ heldOn: '2026-11-20' }, reviewBody({ 'Objectives and their results': null })) }).exit, 1);
});

test('F38: the latest review of the period is the one judged, whatever an older one or the name of its file says', () => {
  const says = (heldOn, text) => document({ heldOn }, reviewBody(text ? { 'Objectives and their results': text } : {}));
  const named = 'o1: half of the customers get an answer the same day.';
  const at = (name) => `.emberdoor/ims/management-reviews/${name}.md`;
  const hidden = flow('F38', { [REVIEW]: says('2026-11-20', named), [at('2026-12-15')]: says('2026-12-15') });
  assert.deepEqual([hidden.exit, hidden.state], [1, 'gap']);
  assert.match(hidden.text, /the latest management review, held on 2026-12-15, names no objective/);
  assert.equal(flow('F38', { [REVIEW]: says('2026-11-20'), [at('2026-12-15')]: says('2026-12-15', named) }).exit, 0);
  assert.equal(flow('F38', { [REVIEW]: says('2026-12-15'), [at('2026-12-31')]: says('2026-11-20', named) }).exit, 1, 'the day held counts, not the name of the file');
  assert.equal(flow('F38', { [at('part-two')]: says('2026-11-20') }).exit, 0, 'two parts held on one day are one review');
});

test('F05: a part with a known heading says for how long a version is supported, and a sentence is a question for a person', () => {
  const said = (text) => flow('F05', { 'SECURITY.md': `# Security\n\n${text}\n` });
  for (const text of ['## Supported versions\n\nOnly the latest one.', '## Supported versions\n\nThe latest one. What to do: update.', '### Support policy\n\n| Version | Until |\n|---|---|\n| 2 | 2027-06 |', 'Supported Versions\n------------------\n\n12 months.', '## 2. Supported versions\n\nOnly the latest one.', '## 🛡️ Supported versions\n\nOnly the latest one.', '## Supported versions\n\n### Kernel\n\nEach version, for 12 months.']) assert.deepEqual([said(text).exit, said(text).state], [0, 'evidence-complete'], text);
  for (const text of ['Not even the latest release is supported.', 'We never fix bugs in the latest version.', 'We do not support the latest version.', 'Only the latest version receives security fixes.', 'No version is supported until further notice.', 'Support tickets are answered within 2 months.', '## Supported versions\n\nUse this section to tell people about which versions of your project are\ncurrently being supported with security updates.\n\n| Version | Supported |\n|---|---|\n| 5.1.x | yes |']) {
    const r = said(text);
    assert.deepEqual([r.exit, r.state], [0, 'undetermined'], text);
    assert.match(r.text, /SECURITY\.md.*Supported versions/, text);
  }
  for (const text of ['Write to us.', '## Supported versions', '## Supported versions\n\n<which ones>', '## Supported versions\n\n## Contact\n\nWrite to us.', '```\n## Supported versions\nx\n```', ...['TBD', 'To be decided.', 'We have not decided yet.', 'N/A', '**N/A**', '| Version | Until |\n|---|---|\n| all | TBD |', '### Kernel'].map((body) => `## Supported versions\n\n${body}`)]) assert.match(said(text).text, /neither SECURITY\.md nor SUPPORT\.md says/, text);
});

test('a record whose day cannot be read is named and ends with 2, never skipped for an older one', () => {
  const named = { 'Objectives and their results': 'o1: half of the customers get an answer the same day.' };
  for (const head of [{ heldOn: '15/12/2026' }, {}, { heldOn: '2026-12-45' }, { heldOn: '<YYYY-MM-DD>' }]) {
    const r = flow('F38', { [REVIEW]: document({ heldOn: '2026-11-20' }, reviewBody(named)), '.emberdoor/ims/management-reviews/2026-12-15.md': document(head, reviewBody()) });
    assert.deepEqual([r.exit, r.state], [2, 'could-not-measure'], JSON.stringify(head));
    assert.match(r.text, /management-reviews\/2026-12-15\.md.*heldOn/);
  }
  for (const day of ['15/12/2026', '2026-12-45']) {
    const r = flow('F02', { 'docs/adr/0009-late.md': `# 0009. Late\n\n- **Date:** ${day}\n` });
    assert.deepEqual([r.exit, r.state], [2, 'could-not-measure'], day);
    assert.match(r.text, /0009-late\.md.*date/);
  }
  const prose = flow('F02', { 'docs/adr/0009-late.md': '# 0009. Late\n\nDates are kept in UTC.\n' });
  assert.deepEqual([prose.exit, prose.state], [1, 'gap'], 'a sentence is no date');
  const dated = (name, text) => flow('F02', { [`docs/adr/${name}.md`]: `# 0009. Late\n\n${text}\n\n## Fitness function\n\nA test.\n` });
  const older = dated('0009-late', '- **Date:** 15/12/2026\n\nReviewed.\n\nDate: 2025-01-01');
  assert.deepEqual([older.exit, older.state], [2, 'could-not-measure'], 'a valid day further down does not hide the first');
  assert.match(older.text, /0009-late\.md/);
  for (const text of ['date: "2026-12-10"', "Date: '2026-12-10'", 'Date: 2026-12-10T09:00:00Z', 'Date: every date is in UTC\n\nDate: 2026-12-10']) assert.deepEqual([dated('0009-late', text).exit, dated('0009-late', text).state], [0, 'evidence-complete'], text);
  assert.equal(dated('0009-late', 'Date: every date is in UTC').state, 'gap');
  assert.equal(dated('0000-template', '- **Date:** YYYY-MM-DD').state, 'evidence-complete', 'a template is no decision');
  const build = JSON.parse(flowRecords()['docs/checks/unit-tests.json']);
  const american = flow('F04', { 'docs/checks/late.json': JSON.stringify({ ...build, status: 'fail', finishedAt: '12/15/2026' }) });
  assert.deepEqual([american.exit, american.state], [2, 'could-not-measure']);
  assert.match(american.text, /late\.json.*finishedAt/);
  const line = (ts) => `${JSON.stringify({ ts, class: 'outward', authorisedBy: 'change-1' })}\n`;
  for (const ts of ['15/12/2026', undefined]) {
    const r = flow('F06', { '.emberdoor/audit/actions.jsonl': `${line('2026-12-10T09:00:00Z')}\n\n${line(ts)}` });
    assert.deepEqual([r.exit, r.state], [2, 'could-not-measure'], String(ts));
    assert.match(r.text, /actions\.jsonl.*line 4/, 'the line as an editor counts it');
  }
});

test('F41: with no site fact every control stays undetermined, even with a statement', () => {
  const r = flow('F41', { '.emberdoor/compliance/profile.json': profile({ 'adopts.iso14001': true }) });
  assert.deepEqual([r.exit, r.state], [2, 'undetermined']);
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
