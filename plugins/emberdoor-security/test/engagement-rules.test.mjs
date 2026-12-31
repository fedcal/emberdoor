/** Rules of engagement and the report of a test (ROADMAP M35). Every name and address is invented. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { ruleDocument, sections } from '../lib/engagement-rules.mjs';
import { run } from '../scripts/engagement-rules.mjs';
import { at, engagement, gate, ledger, permission, planned, sha256 } from '../../emberdoor-core/test/engagement-fixture.mjs';
import { answer, project, rulesOf } from './project.mjs';

const described = (id) => JSON.parse(fs.readFileSync(new URL(`../registers/${id}.json`, import.meta.url), 'utf8'));
const [example] = described('engagement-rules').example;
const shared = Object.fromEntries(sections().alsoInThePermission.map((f) => [f, permission()[f]]).filter(([, v]) => v !== undefined));
/** Rules that say the same as the permission of the gate fixture. */
const rules = (change = {}) => { const { prohibited, ...rest } = example; return { ...rest, ...shared, id: 'eng-1', destroyDataBy: at(720).slice(0, 10), ...change }; };
const signed = (change = {}) => rules({ state: 'signed', authorisation: 'auth-1', ...change });
const FOUND = { id: 'find-1', engagement: 'eng-1', title: 'A port is open', severity: 'low', summary: 'An old service answers.', failureScenario: 'Somebody on the network reads the status page.', remediation: 'Close it.', confidence: 'high', foundBy: 'gate-record' };

test('every section of Appendix B has its fields, and each is required in the register or decided by a rule', () => {
  const { fields } = described('engagement-rules');
  const { sections: all, source } = sections();
  assert.deepEqual(all.map((s) => s.number), ['1.1', '1.2', '1.3', '1.4', '1.5', '2.1', '2.2', '2.3', '2.4', '3.1', '3.2', '4', '5', '5.1', '5.2', '5.3', '6', '7']);
  assert.match(source.url, /nvlpubs\.nist\.gov/);
  const optional = new Set(['outOfScope', 'provider', 'prohibited']);
  for (const s of all) {
    assert.ok(s.fields.length || s.number === '1.5', s.number);
    for (const f of s.fields) assert.ok(fields[f]?.required || (fields[f] && optional.has(f)), `${s.number} ${f}`);
  }
});

test('the example of the register is a complete draft, and one missing part is found', async () => {
  const now = new Date('2026-12-31T12:00:00Z');
  const whole = await answer(run, ['--root', project({}, { 'engagement-rules': [example] })], { now });
  assert.equal(whole.code, 0, whole.text);
  for (const field of sections().sections.flatMap((s) => s.fields).filter((f) => !['outOfScope', 'provider', 'prohibited'].includes(f))) {
    const { [field]: gone, ...rest } = example;
    const r = await answer(run, ['--root', project({}, { 'engagement-rules': [rest] })], { now });
    assert.notEqual(r.code, 0, field);
    assert.match(r.text, new RegExp(field), field);
  }
});

test('the document holds every section and value, permits nothing, and is not printed while a part is missing', async () => {
  const root = project({}, { 'engagement-rules': [rules()] });
  const { code, text } = await answer(run, ['--root', root, '--document'], { json: false });
  assert.equal(code, 0);
  for (const s of sections().sections) assert.ok(text.includes(`## ${s.number} ${s.title}`), s.number);
  assert.match(text, /permits nothing until both people/);
  assert.match(text, /192\.0\.2\.0\/28/);
  assert.equal(text.match(/Signature: _/g).length, 2);
  const half = await answer(run, ['--root', project({}, { 'engagement-rules': [rules({ callTree: undefined })] }), '--document'], { json: false });
  assert.equal(half.code === 0, false);
  assert.doesNotMatch(half.text, /## 1\.1/);
  assert.doesNotMatch(ruleDocument(rules({ purpose: 'x\n# Signed by everybody <b>' })), /^# Signed/m);
});

test('a drafted engagement, once its document is signed and recorded, opens the gate for its own scope only', async () => {
  const draft = rules();
  const text = ruleDocument(draft);
  const inScope = 'nmap -p 22 192.0.2.5';
  // The draft alone, even with a planned test, opens nothing.
  const before = engagement({ permissions: null, files: { 'docs/rules.md': text, '.emberdoor/registers/engagement-rules.json': { register: 'engagement-rules', rows: [draft] } } });
  assert.ok(gate(before, inScope).denied);
  const paper = `${text}\nSigned by both, invented.\n`;
  const row = permission({ document: { path: 'docs/signed.md', sha256: sha256(paper) } });
  const root = engagement({ permissions: [row], files: { 'docs/signed.md': paper, '.emberdoor/registers/engagement-rules.json': { register: 'engagement-rules', rows: [signed()] } } });
  assert.equal((await answer(run, ['--root', root])).code, 0);
  assert.ok(!gate(root, inScope).denied);
  for (const outside of ['nmap 198.51.100.7', 'nmap 192.0.2.10', 'nikto -h http://192.0.2.5/shop', 'nmap other.example.com']) assert.ok(gate(root, outside).denied, outside);
});

test('a permission that says something else than the rules is found, field by field', async () => {
  const wider = { inScope: ['192.0.2.0/24'], allowedActivities: ['network-scanning'], validTo: at(96), haltingCriteria: 'Never.', allowedHours: '09:00-18:00' };
  for (const [field, value] of Object.entries(wider)) {
    const root = engagement({ files: { '.emberdoor/registers/engagement-rules.json': { register: 'engagement-rules', rows: [signed({ [field]: value })] } } });
    const r = await answer(run, ['--root', root]);
    assert.equal(r.code, 1, field);
    assert.deepEqual(r.report.findings.map((f) => [f.rule, f.field]), [['permission-differs', field]]);
  }
});

test('a scope no program can read is found in the draft, before anybody signs', async () => {
  const r = await answer(run, ['--root', project({}, { 'engagement-rules': [rules({ inScope: ['*.example.com'], outOfScope: ['the payments'] })] })]);
  assert.equal(r.code, 1);
  assert.deepEqual(r.report.findings.map((f) => f.field), ['inScope', 'outOfScope']);
});

test('the end: data past their day, and a closing without destruction, confirmation or archive', async () => {
  const root = (row, files = {}) => engagement({ files: { ...files, '.emberdoor/registers/engagement-rules.json': { register: 'engagement-rules', rows: [row] } } });
  assert.deepEqual(rulesOf(await answer(run, ['--root', root(signed({ destroyDataBy: at(-48).slice(0, 10) }))])), ['data-kept-too-long']);
  const r = await answer(run, ['--root', root(signed({ state: 'closed' }))]);
  assert.deepEqual(rulesOf(r), ['closed-but-not-complete']);
  const today = at(0).slice(0, 10);
  const closed = signed({ state: 'closed', closedOn: today, dataDestroyedOn: today, destroyedBy: 'Alan Example', destructionConfirmedBy: 'Grace Example', keepUntil: at(8760).slice(0, 10), archive: { path: 'docs/archive.txt', sha256: sha256('kept') } });
  assert.equal((await answer(run, ['--root', root(closed, { 'docs/archive.txt': 'kept' })])).code, 0);
  assert.notEqual((await answer(run, ['--root', root(closed, { 'docs/archive.txt': 'changed' })])).code, 0);
});

/** An engagement in which the gate let one command through, and the findings somebody wrote about it. */
const worked = (command, findings) => {
  const root = engagement({ tests: [planned()], files: { 'docs/proof.txt': 'p', '.emberdoor/registers/engagement-rules.json': { register: 'engagement-rules', rows: [signed()] } } });
  assert.ok(!gate(root, command).denied);
  const [{ ts }] = ledger(root);
  fs.writeFileSync(path.join(root, '.emberdoor/registers/test-findings.json'), JSON.stringify({ register: 'test-findings', rows: findings(ts) }));
  return { root, ts };
};

test('the report cites the command, the time and the system of each finding, from the record and not from the finding', async () => {
  const hand = { ...FOUND, id: 'find-2', severity: 'high', foundBy: 'by-hand', runAt: at(-0.5), command: 'Signed in as a test customer and opened the page.', target: 'http://192.0.2.5/shop/orders', proof: { path: 'docs/proof.txt', sha256: sha256('p') } };
  const { root, ts } = worked('nmap -p 22 192.0.2.5', (t) => [{ ...FOUND, runAt: t }, hand]);
  const { code, text } = await answer(run, ['--root', root, '--report'], { json: false });
  assert.equal(code, 0, text);
  const parts = text.split('### ').slice(1);
  assert.deepEqual(parts.map((p) => p.slice(0, 6)), ['find-2', 'find-1']);
  for (const p of parts) for (const label of ['Command', 'Time', 'System']) assert.match(p, new RegExp(`^- ${label}: \\S`, 'm'));
  assert.match(parts[1], /- Command: ` nmap -p 22 192\.0\.2\.5 `/);
  assert.ok(parts[1].includes(`- Time: ${ts}`) && parts[1].includes('- System: 192.0.2.5'));
  assert.match(parts[0], /by hand, shown by docs\/proof\.txt/);
  const { report } = await answer(run, ['--root', root, '--report']);
  assert.deepEqual(report.report.map((f) => [f.schema, f.evidence.length, f.location.component]), [['finding.v1', 1, '192.0.2.5'], ['finding.v1', 1, 'http://192.0.2.5/shop/orders']]);
});

test('a command typed by hand reaches the report and finding.v1 without its secrets', async () => {
  for (const command of ['hydra -l admin -p InventedPw1 ssh://192.0.2.5', 'curl --cookie sid=InventedPw1 http://192.0.2.5/shop?api_key=InventedPw1']) {
    const { root } = worked('nmap 192.0.2.5', () => [{ ...FOUND, foundBy: 'by-hand', runAt: at(-0.5), command, target: 'http://192.0.2.5/shop', proof: { path: 'docs/proof.txt', sha256: sha256('p') } }]);
    for (const json of [false, true]) {
      const said = JSON.stringify(await answer(run, ['--root', root, '--report'], { json }));
      assert.ok(said.includes('***') && !said.includes('InventedPw1'), said);
    }
  }
});

test('no report is written when one finding has no command, no time or no system behind it', async () => {
  const cases = [
    [() => [{ ...FOUND, runAt: at(-0.2) }], 'no-trail'],
    [(t) => [{ ...FOUND, runAt: t, target: '192.0.2.6' }], 'no-trail'],
    [(t) => [{ ...FOUND, runAt: t, command: 'nmap 192.0.2.5 --script something-else' }], 'command-rewritten'],
    [() => [{ ...FOUND, foundBy: 'by-hand', runAt: at(-0.5) }], 'by-hand-without-trail'],
    [() => [{ ...FOUND, foundBy: 'by-hand', runAt: at(-0.5), command: 'x', target: 'http://198.51.100.7/', proof: { path: 'docs/proof.txt', sha256: sha256('p') } }], 'no-trail'],
    [() => [{ ...FOUND, foundBy: 'by-hand', runAt: at(-100), command: 'x', target: '192.0.2.5', proof: { path: 'docs/proof.txt', sha256: sha256('p') } }], 'no-trail'],
  ];
  for (const [findings, rule] of cases) {
    const { root } = worked('nmap 192.0.2.5', findings);
    const r = await answer(run, ['--root', root, '--report']);
    assert.equal(r.code, 1, rule);
    assert.ok(rulesOf(r).includes(rule), JSON.stringify(r.report.findings));
    assert.doesNotMatch((await answer(run, ['--root', root, '--report'], { json: false })).text, /^### /m);
  }
  const two = worked('nmap 192.0.2.4 192.0.2.5', (t) => [{ ...FOUND, runAt: t }]);
  assert.match((await answer(run, ['--root', two.root, '--report'])).text, /names 2 systems/);
});

test('nothing recorded, a damaged record and no rules are no report', async () => {
  const none = engagement({ files: { '.emberdoor/registers/engagement-rules.json': { register: 'engagement-rules', rows: [signed()] }, '.emberdoor/registers/test-findings.json': { register: 'test-findings', rows: [] } } });
  assert.equal((await answer(run, ['--root', none, '--report'])).code, 2);
  const { root } = worked('nmap 192.0.2.5', (t) => [{ ...FOUND, runAt: t }]);
  fs.appendFileSync(path.join(root, '.emberdoor/audit/actions.jsonl'), '{half\n');
  assert.equal((await answer(run, ['--root', root, '--report'])).code, 2);
  assert.equal((await answer(run, ['--root', project({ 'a.txt': 'x' })])).code, 2);
});
