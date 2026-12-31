/** The set for an auditor (M80). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { exitOf, state } from '../lib/flow-state.mjs';
import { wrongDocument } from '../lib/wording.mjs';
import { ON, company, flowRecords, pluginsDir } from './flow-project.mjs';
import { profile, register } from './ims-project.mjs';
import { PLUGIN, folder, json, read } from './search.mjs';

/** The 91 numbers of the public file, and the two that a real copy may add. */
const range = (theme, last) => Array.from({ length: last }, (_, i) => `A.${theme}.${i + 1}`);
const numbers = [...range(5, 37), ...range(6, 8), ...range(7, 14), ...range(8, 33)];
const id = (n) => n.toLowerCase().replaceAll('.', '-');
const annex = { '.emberdoor/ims/annex-controls.csv': `id,control,edition\n${numbers.map((n) => `${id(n)},${n},2022`).join('\n')}\n` };
const decided = (n, more = {}) => ({ id: `soa-${id(n)}`, control: n, included: true, because: 'We need it', state: 'planned', decidedBy: 'Ada Example', decidedOn: '2026-11-01', ...more });
const soa = (rows) => ({ '.emberdoor/ims/soa.json': register('soa', rows) });
const complete = numbers.map((n) => decided(n, n === 'A.7.1' ? { included: false, state: undefined, because: 'We have no office of our own' } : {}));
const script = (name, root, ...more) => spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', `${name}.mjs`), ...(root ? ['--root', root, '--on', ON, '--plugins-dir', pluginsDir()] : []), ...more], { encoding: 'utf8', timeout: 60_000 });
const VERDICT = /(^|[^-])\b(compliant|certified)\b/i;

test('the six parts are made for an organisation that adopts ISO/IEC 27001, and the statement has no gap', () => {
  const root = company({ ...annex, ...soa(complete) });
  assert.equal(script('soa-build', root, '--check').status, 0, script('soa-build', root, '--check').stdout);
  const out = path.join(folder({}, { git: false }), 'set');
  const r = script('evidence-pack', root, '--out', out);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const names = ['1-scope.md', '2-gap-analysis.md', '3-statement-of-applicability.md', '4-audit-programme.md', '5-management-review.md'];
  for (const n of names) {
    const text = fs.readFileSync(path.join(out, n), 'utf8');
    assert.ok(text.length > 300, n);
    for (const line of text.split('\n').filter((l) => !l.startsWith('>'))) assert.doesNotMatch(line, VERDICT, n);
  }
  const index = read(path.join(out, 'index.json'));
  assert.deepEqual(index.files.map((f) => f.file).filter((f) => f.endsWith('.md') && !f.startsWith('records/')), names);
  assert.ok(index.files.some((f) => f.file === 'records/.emberdoor/ims/audit-programme.json'));
  const review = index.population.find((p) => p.control === 'std-iso27001-2022-c9-evaluation');
  assert.ok(review.records.includes('.emberdoor/ims/audit-programme.json'), 'the population of a control');

  assert.equal(script('evidence-pack', null, '--verify', out).status, 0);
  const changed = path.join(out, 'records/.emberdoor/ims/audit-programme.json');
  fs.chmodSync(changed, 0o644);
  fs.appendFileSync(changed, ' ');
  const after = script('evidence-pack', null, '--verify', out, '--json');
  assert.equal(after.status, 1);
  assert.deepEqual(json(after).wrong, ['records/.emberdoor/ims/audit-programme.json is not the file that was indexed']);
  fs.writeFileSync(path.join(out, 'more.txt'), 'x');
  assert.match(script('evidence-pack', null, '--verify', out).stdout, /more\.txt is in the folder and not in the index/);
  assert.equal(script('evidence-pack', root, '--out', out).status, 2, 'a folder that is not empty is left alone');
});

test('a statement with one control missing, or one left out without a reason, ends with 1', () => {
  const missing = script('soa-build', company({ ...annex, ...soa(complete.slice(1)) }), '--check');
  assert.equal(missing.status, 1);
  assert.match(missing.stdout, /A\.5\.1 is not in the statement/);
  const silent = complete.map((r) => (r.control === 'A.7.1' ? { ...r, because: undefined } : r));
  const reason = script('soa-build', company({ ...annex, ...soa(silent) }), '--check');
  assert.equal(reason.status, 1);
  assert.match(reason.stdout, /A control that is left out needs a reason/);
});

const check = (rows, files = annex) => { const r = script('soa-build', company({ ...files, ...soa(rows) }), '--check', '--json'); return { exit: r.status, ...json(r).results[0] }; };

test('a number that no public file confirms is asked about, and the statement is never called complete', () => {
  const own = check(complete);
  assert.deepEqual([own.exit, own.state], [0, 'undetermined']);
  assert.match(own.ask.join(), /Are A\.7\.6 in your copy of Annex A\? No public file/);
  const none = check(complete, {});
  assert.deepEqual([none.exit, none.state], [0, 'undetermined']);
  assert.match(none.ask.join(), /more controls than the 91/);
  assert.match(none.ask.join(), /Are A\.7\.6 in your copy/);
});

test('a short list is not a list, and a number after a hole is a mistake', () => {
  const list = (all) => ({ '.emberdoor/ims/annex-controls.csv': `id,control,edition\n${all.map((n) => `${id(n)},${n},2022`).join('\n')}\n` });
  const twenty = numbers.slice(0, 20);
  assert.equal(check(twenty.map((n) => decided(n)), list(twenty)).exit, 2);
  assert.equal(check(twenty.map((n) => decided(n)), {}).exit, 1, 'the public numbers are missing');
  const odd = [...numbers, 'A.5.99', 'A.7.88'];
  const r = check([...complete, decided('A.5.99'), decided('A.7.88')], list(odd));
  assert.equal(r.exit, 1);
  assert.match(r.why.join(), /A\.5\.99 is in ims\/annex-controls after a hole/);
  assert.match(check([...complete, decided('A.5.99')], {}).why.join(), /A\.5\.99 is in the statement, after a hole/);
  assert.equal(script('soa-build', company(annex), '--check').status, 1, 'no statement at all');
});

test('a full stop is no reason, and a statement that leaves everything out is a gap', () => {
  const out = (because) => check(complete.map((r) => ({ ...r, included: false, state: undefined, because })));
  assert.equal(out('.').exit, 1);
  assert.match(out('.').why.join(), /gives no reason/);
  assert.match(out('We do not do this work').why.join(), /every control is left out/);
  for (const because of ['n/a', 'Not applicable.', 'TBD']) assert.equal(check(complete.map((r) => (r.control === 'A.7.1' ? { ...r, because } : r))).exit, 1, because);
  const some = check(complete.map((r) => (/^A\.7\.[1-6]$/.test(r.control) ? { ...r, included: false, state: undefined, because: 'We have no office of our own' } : r)));
  assert.equal(some.exit, 0);
  assert.match(some.ask.join(), /one reason right for all of/);
});

test('a draft profile is the first thing that every report and every document says', () => {
  const draft = profile(JSON.parse(flowRecords()['.emberdoor/compliance/profile.json']).facts).replace(/"confirmedBy": ?"[^"]*"/, '"confirmedBy":null');
  assert.match(draft, /"confirmedBy":null/);
  const root = company({ ...annex, ...soa(complete), '.emberdoor/compliance/profile.json': draft });
  for (const [name, ...more] of [['gap-analysis'], ['gap-analysis', '--markdown'], ['soa-build', '--check'], ['soa-build'], ['flow-map-check', '--flow', 'F10'], ['ims-check']]) assert.match(script(name, root, ...more).stdout.split('\n')[0], /DRAFT PROFILE/, name);
  assert.match(json(script('gap-analysis', root, '--json')).profile, /DRAFT PROFILE/);
  const out = path.join(folder({}, { git: false }), 'set');
  assert.match(script('evidence-pack', root, '--out', out).stdout.split('\n')[0], /DRAFT PROFILE/);
  for (const f of fs.readdirSync(out).filter((n) => n.endsWith('.md'))) assert.match(fs.readFileSync(path.join(out, f), 'utf8').split('\n')[0], /DRAFT PROFILE/, f);
  assert.match(read(path.join(out, 'index.json')).profile, /DRAFT PROFILE/);
  assert.doesNotMatch(script('gap-analysis', company()).stdout, /DRAFT/, 'a confirmed one says nothing');
});

test('honest words of people do not stop the set, and a record that cannot be read ends with 2', () => {
  const records = flowRecords();
  const change = (name, more) => { const file = `.emberdoor/ims/${name}.json`; const doc = JSON.parse(records[file]); return { [file]: JSON.stringify({ ...doc, rows: doc.rows.map((r) => ({ ...r, ...more })) }) }; };
  const make = (over) => { const out = path.join(folder({}, { git: false }), 'set'); return { ...script('evidence-pack', company({ ...annex, ...soa(complete), ...over }), '--out', out), out }; };
  const honest = make({ ...change('audit-programme', { auditor: 'Bruno Example, certified auditor' }), ...change('ims', { scope: 'Running of the service "Example Shop For Small Bakeries" and its help desk.' }) });
  assert.equal(honest.status, 0, honest.stdout + honest.stderr);
  const broken = make({ '.emberdoor/registers/backups.json': '{' });
  assert.equal(broken.status, 2, broken.stdout);
  assert.ok(fs.existsSync(path.join(broken.out, 'index.json')));
});

test('a run that measured nothing ends with 2 in every report, and says so (the maintainer, 2026-12-31)', () => {
  const r = script('flow-map-check', folder(), '--flow', 'F33');
  assert.equal(r.status, 2);
  assert.match(r.stdout, /NOTHING MEASURED/);
  const bare = company({ ...Object.fromEntries(Object.keys(flowRecords()).map((f) => [f, null])), '.emberdoor/compliance/profile.json': profile({ 'adopts.iso50001': true }) });
  for (const more of [[], ['--markdown']]) assert.equal(script('gap-analysis', bare, ...more).status, 2, script('gap-analysis', bare, ...more).stdout);
  assert.equal(script('evidence-pack', bare, '--out', path.join(folder({}, { git: false }), 'set')).status, 2);
  assert.equal(json(script('flow-map-check', folder(), '--flow', 'F33', '--json')).measured, false);
  assert.doesNotMatch(script('flow-map-check', company(), '--flow', 'F10').stdout, /NOTHING MEASURED/);
});

test('one open question beside a record that was read does not change the code, and a gap stays 1', () => {
  const ask = state('undetermined', { ask: 'Who?' });
  const looked = state('undetermined', { ask: 'Who?', records: ['a.json'] });
  const cases = [[[ask], 2], [[ask, ask], 2], [[looked], 0], [[ask, looked], 0], [[ask, state('evidence-complete')], 0], [[ask, state('not-applicable')], 0], [[ask, state('gap')], 1], [[state('gap'), state('could-not-measure')], 2], [[], 2]];
  for (const [states, code] of cases) assert.equal(exitOf(states), code, states.map((s) => s.state).join());
});

test('a control that is left out is "excluded" in the analysis, and a flow that serves only such controls too', () => {
  const rows = complete.map((r) => (['A.8.9', 'A.8.13'].includes(r.control) ? { ...r, included: false, state: undefined, because: 'Another company does it for us' } : r));
  const r = json(script('gap-analysis', company({ ...annex, ...soa(rows) }), '--json')).results;
  assert.equal(r.find((x) => x.id === 'std-iso27001-2022-a8-13-backup').state, 'excluded');
  assert.equal(r.find((x) => x.id === 'std-iso27001-2022-c9-evaluation').state, 'evidence-complete');
});

test('the analysis asks where nothing is recorded, and names what has no checks', () => {
  const facts = JSON.parse(flowRecords()['.emberdoor/compliance/profile.json']).facts;
  const root = company({ '.emberdoor/compliance/profile.json': profile({ ...facts, 'adopts.soc2': true, 'adopts.iso31000': true }) });
  const r = json(script('gap-analysis', root, '--json'));
  assert.ok(r.results.some((x) => x.state === 'undetermined' && /No flow records it/.test(x.ask.join())));
  const text = script('gap-analysis', root, '--markdown').stdout;
  assert.match(text, /an attestation, which is not a certificate/);
  assert.equal(script('gap-analysis', folder()).status, 2, 'nothing adopted');
  const odd = (more) => script('gap-analysis', company({ '.emberdoor/compliance/profile.json': profile({ ...facts, ...more }) }));
  assert.match(odd({ 'adopts.iso-27001': true }).stderr, /adopts\.iso-27001, which the catalogue does not know/);
  assert.match(odd({ 'adopts.soc2': 'true' }).stderr, /a fact is true, false or "unknown"/);
  assert.equal(odd({ 'adopts.soc2': 'true' }).status, 2);
});

test('a document may not say a verdict, nor quote more of a standard than the limit', () => {
  assert.equal(wrongDocument('d', 'The company is compliant.').length, 1);
  assert.equal(wrongDocument('d', 'It is Certified now').length, 1);
  assert.deepEqual(wrongDocument('d', '> We are certified since 2020\n\nA non-compliant part stays a gap.'), []);
  assert.match(wrongDocument('d', `He wrote "${'word '.repeat(26)}" (ISO/IEC 27001:2022, 6.1.3)`).join(), /26 words/);
  const root = company({ ...annex, ...soa(complete.map((r) => ({ ...r, because: `"${'one two three four five six '.repeat(5)}"` }))) });
  assert.equal(script('evidence-pack', root, '--out', path.join(folder({}, { git: false }), 's')).status, 1, 'copied text in the reasons');
});
