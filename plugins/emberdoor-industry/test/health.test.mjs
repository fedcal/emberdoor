/** ROADMAP M133: the records of software that touches health data (REQ-CONS-IND-030 to -042). */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { after, describe, test } from 'node:test';

import { cleanUp, commit, decision, fact, project, put, run } from './helpers.mjs';

after(cleanUp);
const HEALTH = fact({ 'data.health': true, 'product.medical-purpose': true, 'product.learning-component': true, 'org.gxp-system': true });
const make = (files, options) => project(['healthcare'], { ...HEALTH, ...files }, options);
const index = async (root) => JSON.parse((await run(root, ['index', '--json'])).out);
const row = async (root, id) => (await index(root)).rows.find((r) => r.id === id);
const texts = (r) => r.findings.map((f) => `${f.file ?? ''} ${f.text}`).join('\n');
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

describe('fixtures (REQ-CONS-IND-030)', () => {
  const FIX = { 'test/fixtures/visite.csv': 'paziente;diagnosi\nROSSI;J10\n' };
  test('a health-like fixture with no origin is named; its content is not printed', async () => {
    const r = await row(make(FIX), 'h17');
    assert.match(texts(r), /visite\.csv has fields that look like health data/);
    assert.doesNotMatch(JSON.stringify(r), /ROSSI|J10/);
  });
  test('synthetic, with the method and a person, is enough; signed by a program it is not', async () => {
    const say = (recordedBy) => ({ ...FIX, 'fixtures-provenance.json': [{ path: 'test/fixtures/visite.csv', origin: 'synthetic', method: 'faker 9, seed 1', recordedBy }] });
    assert.equal(texts(await row(make(say('Ada Rossi')), 'h17')), '');
    assert.match(texts(await row(make(say('Claude')), 'h17')), /nobody is named/);
  });
  test('field names in JSON, SQL and XML count; the names a project sets replace the list; other fixtures do not count', async () => {
    const files = { 'test/fixtures/a.json': '[{"bloodPressure": 1}]', 'test/fixtures/b.sql': 'INSERT INTO t (id, date_of_birth) VALUES (1, 2);', 'test/fixtures/c.xml': '<r><allergy/></r>', 'test/fixtures/d.csv': 'sku,price\n1,2\n' };
    const found = texts(await row(make(files), 'h17'));
    for (const f of ['a.json', 'b.sql', 'c.xml']) assert.match(found, new RegExp(f.replace('.', '\\.')));
    assert.doesNotMatch(found, /d\.csv/);
    assert.match(texts(await row(make(files, { industry: { healthcare: { healthFieldNames: ['sku'] } } }), 'h17')), /d\.csv/);
  });
  test('a folder declared as real data is not opened, and its use as a fixture is a finding', async () => {
    const r = await row(make({ 'test/fixtures/real/a.csv': 'x\nROSSI\n' }, { industry: { protectedDataPaths: ['test/fixtures/real'] } }), 'h17');
    assert.match(texts(r), /real\/a\.csv lies in a folder declared as real personal data/);
  });
});

describe('exchange, code systems, validator (REQ-CONS-IND-031 to -033)', () => {
  test('another version than the rule names gives both versions and both sources, and chooses none', async () => {
    const r = await row(make({ 'docs/exchange-standards.csv': 'context,standard,version\nUS-certified,HL7 FHIR,R5\n' }), 'h19');
    assert.equal(r.state, 'present');
    assert.match(texts(r), /implements 5\.0\.0; the rule for this context names HL7 FHIR Release 4\.0\.1 \(https:\/\/www\.govinfo\.gov[\s\S]*hl7\.org\/fhir/);
    assert.equal(texts(await row(make({ 'docs/exchange-standards.csv': 'context,standard,version\nUSA,FHIR,4.0.1\n' }), 'h19')), '');
  });
  test('a market the pack knows nothing about is said, not passed over', async () => {
    assert.match((await row(make({ 'docs/exchange-standards.csv': 'contesto,standard,versione\nItalia,FHIR,R4\n' }), 'h19')).note, /no dated rule for "Italia"/);
  });
  test('a code system used in the source needs its line, version and licence', async () => {
    const src = { 'src/lab.js': "const system = 'http://loinc.org';" };
    assert.match(texts(await row(make(src), 'h20')), /src\/lab\.js uses LOINC \(http:\/\/loinc\.org\)/);
    assert.match(texts(await row(make({ ...src, 'docs/terminologie.csv': 'sistema;versione;licenza\nLOINC;2.81;\n' }), 'h20')), /no licence: hand it to licence-analyst/);
    assert.equal(texts(await row(make({ ...src, 'docs/terminologie.csv': 'sistema;versione;licenza\nLOINC;2.81;LOINC License, accepted 2026-10-01\n' }), 'h20')), '');
  });
  test('the validator is the user\'s: unset is not measured, and its output is stored as it came', async () => {
    const none = await run(make({}), ['validate']);
    assert.equal(none.code, 2);
    assert.match(none.out, /industry\.healthcare\.validatorCommand/);
    const root = make({ 'v.mjs': "console.log('3 errors'); process.exit(3);" }, { industry: { healthcare: { validatorCommand: 'node v.mjs' } } });
    const r = await run(root, ['validate']);
    assert.equal(r.code, 1);
    assert.match(r.out, /exit code 3/);
    assert.equal(fs.readFileSync(path.join(root, '.emberdoor/industry/validator-output.txt'), 'utf8').trim(), '3 errors');
    assert.equal((await run(make({}, { industry: { healthcare: { validatorCommand: 'no-such-validator-here' } } }), ['validate'])).code, 2);
  });
});

describe('learning component, security, computerised system, quality system (REQ-CONS-IND-038 to -042)', () => {
  const model = (digest) => ({ 'models/m.bin': 'weights', 'docs/results.md': 'r', 'models/model-record.json': { modelVersion: '2', modelFile: 'models/m.bin', data: { version: 'd3', on: '2026-10-01' }, evaluation: { report: 'docs/results.md', modelVersion: '2', on: '01/11/2026', modelSha256: digest, subgroups: [{ name: 'over 65', count: 40, results: { recall: 0.9 } }] }, change: { since: '1', what: 'new data' } } });
  test('the released model must be the measured one, byte for byte', async () => {
    const good = await row(make(model(sha('weights'))), 'h18');
    assert.deepEqual([good.state, texts(good)], ['present', '']);
    const other = await row(make(model(sha('older weights'))), 'h18');
    assert.equal(other.state, 'stale');
    assert.match(other.note, /is not the model that was measured/);
  });
  test('a threat model older than the code is stale, with both days', async () => {
    const root = make({ 'docs/threat-model.md': 't', 'SECURITY.md': 'write to security@example.org', 'src/a.js': '1' });
    assert.equal((await row(root, 'h13')).state, 'present');
    put(root, 'src/a.js', '2');
    commit(root);
    const r = await row(root, 'h13');
    assert.equal(r.state, 'stale');
    assert.match(r.note, /threat-model\.md \(\d{4}-\d\d-\d\d\) is older than the code: src\/a\.js changed after it \(\d{4}-\d\d-\d\d\)/);
  });
  test('a component list older than the lock file does not describe the release', async () => {
    const root = make({ 'docs/threat-model.md': 't', 'SECURITY.md': 'write to security@example.org', 'sbom.json': '{}', 'package-lock.json': '{}' });
    assert.equal(texts(await row(root, 'h13')), '');
    put(root, 'package-lock.json', '{"a":1}');
    commit(root);
    assert.match(texts(await row(root, 'h13')), /sbom\.json older than the lock files/);
  });
  test('a computerised system approved by a program, or before its last test, is not approved', async () => {
    const sys = (release) => ({ 'docs/t1.md': 'ok', 'docs/computerised-system.json': { system: 'Lab', version: '1', owner: 'Ada Rossi', requirements: [{ id: 'U1', risk: 'high', test: 'docs/t1.md', result: 'passed', testedBy: 'Ugo Verdi', testedOn: '2026-11-10' }], release } });
    assert.equal(texts(await row(make(sys({ approvedBy: 'Ada Rossi', approvedOn: '2026-11-11' })), 'h22')), '');
    assert.match(texts(await row(make(sys({ approvedBy: 'regulatory-evidence-analyst', approvedOn: '2026-11-11' })), 'h22')), /no person approved/);
    assert.match(texts(await row(make(sys({ approvedBy: 'Ada Rossi', approvedOn: '2026-11-01' })), 'h22')), /approved before the last test/);
  });
  test('quality-system records without the management system are undetermined, with the reason', async () => {
    const r = await row(make({}, { industry: { scale: 'sme' } }), 'h24');
    assert.equal(r.state, 'undetermined');
    assert.match(r.note, /management-system core not installed/);
  });
  test('a route lists documents once a person chose it, and marks the ones a person writes', async () => {
    const before = await run(make({}), ['index']);
    assert.match(before.out, /route EU medical-device route \(undetermined, waits for decision healthcare d3/);
    const chosen = await run(make(decision('healthcare', 'd3', 'eu-device-route')), ['index']);
    assert.match(chosen.out, /Clinical evaluation {2}\[a person writes it\]/);
    assert.match(chosen.out, /\[can be derived from the project\]/);
  });
});

describe('the fixed statement, and what is not covered (M112)', () => {
  test('the index, a release, a decision form and the output of the validator all carry it', async () => {
    const root = make({ 'docs/requirements/a.md': '# REQ-001 A\n', 'test/a.test.js': 'REQ-001' }, { industry: { healthcare: { validatorCommand: 'node -e 0' } } });
    await run(root, ['index']);
    await run(root, ['release', '1.0.0']);
    await run(root, ['decisions', 'new', 'healthcare', 'd1']);
    await run(root, ['validate']);
    for (const f of ['index.json', 'releases/1.0.0.json', 'decisions/healthcare.d1.json', 'validator.json']) {
      const { statement } = JSON.parse(fs.readFileSync(path.join(root, '.emberdoor/industry', f), 'utf8'));
      assert.match(statement.join(' '), /not a statement of safety, clinical validity, conformity or clearance[\s\S]*Not clinical advice/, f);
    }
    for (const args of [['hazards', '--json'], ['lifecycle', '--json']]) assert.match((await run(root, args)).out, /not a statement of safety|no hazard file/);
  });
  test('the rules on promoting medicines and devices are named as not covered, in the pack and on both limits pages', () => {
    const pack = JSON.parse(fs.readFileSync(new URL('../packs/healthcare.json', import.meta.url), 'utf8'));
    assert.ok(pack.boundary.notCovered.some((x) => /promoting medicines and devices/.test(x)));
    const page = (lang) => fs.readFileSync(new URL(`../../../site/src/content/docs/${lang}/start/limits.md`, import.meta.url), 'utf8').replace(/\s+/g, ' ');
    assert.match(page('en'), /do not cover: United States healthcare rules \(HIPAA\)[^.]*promoting medicines and devices/);
    assert.match(page('it'), /regole sulla promozione di medicinali e dispositivi/);
  });
});
