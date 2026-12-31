/** The set for an auditor (M80). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { wrongDocument } from '../lib/wording.mjs';
import { ON, company, flowRecords, pluginsDir } from './flow-project.mjs';
import { profile, register } from './ims-project.mjs';
import { PLUGIN, folder, json, read } from './search.mjs';

/** An invented Annex: the numbers our packs know, and one more. */
const known = ['5.1', '5.15', '5.19', '5.23', '5.24', '5.30', '5.34', '6.3', '8.4', '8.8', '8.9', '8.10', '8.12', '8.13', '8.15', '8.24', '8.25', '8.29', '8.30', '8.31'];
const numbers = [...known, '7.1'].map((n) => `A.${n}`);
const id = (n) => n.toLowerCase().replaceAll('.', '-');
const annex = { '.emberdoor/ims/annex-controls.csv': `id,control,edition\n${numbers.map((n) => `${id(n)},${n},2022`).join('\n')}\n` };
const decided = (n, more = {}) => ({ id: `soa-${id(n)}`, control: n, included: true, because: 'We need it', state: 'planned', decidedBy: 'Ada Example', decidedOn: '2026-11-01', ...more });
const soa = (rows) => ({ '.emberdoor/ims/soa.json': register('soa', rows) });
const complete = numbers.map((n) => decided(n, n === 'A.7.1' ? { included: false, state: undefined, because: 'We have no office' } : {}));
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

test('without the list of the project, nobody can say that no control is missing', () => {
  const none = script('soa-build', company(soa(complete)), '--check');
  assert.equal(none.status, 2);
  assert.match(none.stdout, /does not hold the whole list of Annex A/);
  const short = { '.emberdoor/ims/annex-controls.csv': 'id,control,edition\na,A.5.1,2022\n' };
  assert.match(script('soa-build', company({ ...short, ...soa([decided('A.5.1')]) }), '--check').stdout, /is not the whole list/);
  assert.equal(script('soa-build', company(annex), '--check').status, 1, 'no statement at all');
});

test('a control that is left out is "excluded" in the analysis, and a flow that serves only such controls too', () => {
  const rows = complete.map((r) => (['A.8.9', 'A.8.13'].includes(r.control) ? { ...r, included: false, state: undefined, because: 'Another company does it' } : r));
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
