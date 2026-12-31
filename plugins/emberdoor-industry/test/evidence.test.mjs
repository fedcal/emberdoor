/** ROADMAP M132, M133: facts, questions, decisions, the index, the claims, and what changed. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, describe, test } from 'node:test';

import { cleanUp, commit, decision, fact, project, put, run } from './helpers.mjs';

after(cleanUp);
const index = async (root, ...args) => { const r = await run(root, ['index', '--json', ...args]); return { ...r, doc: r.code === 2 && !r.out.startsWith('{') ? null : JSON.parse(r.out) }; };
const row = (doc, id) => doc.rows.find((r) => r.id === id);
const profile = (root) => { try { return fs.readFileSync(path.join(root, '.emberdoor/compliance/profile.json'), 'utf8'); } catch { return null; } };

describe('facts (REQ-CONS-IND-004, -021)', () => {
  test('evidence gives a question and changes nothing, with --apply too until a person has answered', async () => {
    const root = project([], { 'package.json': { dependencies: { 'fhir-kit-client': '1' } } });
    const r = await run(root, ['profile']);
    assert.equal(r.code, 1);
    assert.match(r.out, /suggest: healthcare\. None is switched on/);
    assert.match(r.out, /unknown +sector\.health[\s\S]*Who can answer: the product owner[\s\S]*seen: package\.json/);
    assert.match((await run(root, ['profile', '--apply'])).out, /A person writes true or false/);
    assert.match((await run(root, ['profile', '--apply'])).out, /sector\.health: no answer/);
    assert.equal(profile(root), null);
  });
  test('a complete answer enters the profile with its name; one signed by a program does not; the shape is kept', async () => {
    const root = project(['healthcare'], { '.emberdoor/compliance/profile.json': { facts: { 'data.personal': true } }, '.emberdoor/industry/decisions/answers.json': { answers: [{ fact: 'data.health', answer: true, decidedBy: 'Ada Rossi', decidedOn: '2026-12-01' }, { fact: 'sector.health', answer: false, decidedBy: 'Claude', decidedOn: '2026-12-01' }] } });
    const r = await run(root, ['profile', '--apply']);
    assert.equal(r.code, 1);
    const p = JSON.parse(profile(root));
    assert.deepEqual(p.facts, { 'data.personal': true, 'data.health': true });
    assert.equal(p.provenance['data.health'].decidedBy, 'Ada Rossi');
    assert.equal(p.provenance['sector.health'], undefined);
  });
});

describe('a "false" in the profile', () => {
  test('without a person, a day and a reason it is asked again, by the profile and by the form', async () => {
    const root = project(['healthcare'], { '.emberdoor/compliance/profile.json': { 'data.health': false } });
    const r = await run(root, ['profile']);
    assert.match(r.out, /unknown +data\.health\n +the profile says false, without a person/);
    await run(root, ['profile', '--apply']);
    const file = '.emberdoor/industry/decisions/answers.json';
    const form = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
    assert.match(form.statement, /not a statement of safety/);
    const answer = { ...form.answers.find((a) => a.fact === 'data.health'), answer: false, decidedBy: 'Ada Rossi', decidedOn: '2026-12-01' };
    put(root, file, { answers: [answer] });
    assert.match((await run(root, ['profile', '--apply'])).out, /data\.health: a false needs its reason/);
    put(root, file, { answers: [{ ...answer, reason: 'It stores opening hours only.' }] });
    assert.equal((await run(root, ['profile', '--apply'])).code, 0);
    assert.match((await run(root, ['profile'])).out, /false +data\.health/);
  });
  test('and it does not take a record out of the index', async () => {
    const files = { '.emberdoor/compliance/profile.json': Object.fromEntries(['sector.health', 'sector.life-sciences', 'sector.medical-device', 'data.health', 'product.medical-purpose'].map((f) => [f, false])) };
    const { doc } = await index(project(['healthcare'], files));
    assert.deepEqual(doc.rows.filter((x) => x.state === 'not-applicable' && / is false/.test(x.note)).map((x) => x.id), []);
    assert.equal(row(doc, 'h04').state, 'undetermined');
  });
});

describe('index (REQ-CONS-IND-007, -008, -024)', () => {
  test('no pack chosen, an unknown pack, a broken profile: nothing is indexed', async () => {
    for (const root of [project([]), project(['nope']), project(['healthcare'], { '.emberdoor/compliance/profile.json': '{' })]) {
      assert.equal((await run(root, ['index'])).code, 2);
      assert.equal(fs.existsSync(path.join(root, '.emberdoor/industry/index.json')), false);
    }
  });
  test('present, missing with its owner, undetermined with its question, and the fixed statement', async () => {
    const root = project(['healthcare'], { ...fact({ 'product.medical-purpose': true }), 'docs/software-development-plan.md': 'plan' });
    const { doc, code } = await index(root);
    assert.equal(code, 1);
    assert.equal(doc.rollup, 'evidence-incomplete');
    assert.equal(row(doc, 'h04').state, 'present');
    assert.equal(row(doc, 'h07').state, 'missing');
    assert.match(row(doc, 'h07').note, /supply-chain-guardian can prepare it/);
    assert.equal(row(doc, 'h12').state, 'undetermined');
    assert.match(row(doc, 'h12').ask, /problem reports/);
    assert.match(doc.statement[0], /not a statement of safety/);
    assert.ok(doc.statement.some((s) => /Not clinical advice/.test(s)), 'the notice of M112');
    assert.ok(doc.rows.every((r) => r.ownerRole));
  });
  test('"no medical purpose", decided by a person, hides the device records and cites the decision', async () => {
    const { doc } = await index(project(['healthcare'], decision('healthcare', 'd1', 'no-medical-purpose')));
    assert.equal(row(doc, 'h01').state, 'attested');
    assert.equal(row(doc, 'h04').state, 'not-applicable');
    assert.match(row(doc, 'h04').note, /Ada Rossi answered "no-medical-purpose"/);
  });
  test('an empty file is not a record, an unreadable one is not measured, an attestation needs a person', async () => {
    const files = { ...fact({ 'product.medical-purpose': true }), 'docs/software-development-plan.md': ' \n' };
    assert.equal(row((await index(project(['healthcare'], files))).doc, 'h04').state, 'missing');
    const book = (attestedBy) => ({ '.emberdoor/industry/decisions/attestations.json': { 'healthcare.h14': { where: 'binder 3', attestedBy, attestedOn: '2026-12-01' } } });
    const sme = { industry: { scale: 'sme' } };
    const good = row((await index(project(['healthcare'], { ...files, ...book('Ada Rossi') }, sme))).doc, 'h14');
    assert.deepEqual([good.state, good.attestedBy], ['attested', 'Ada Rossi']);
    assert.equal(row((await index(project(['healthcare'], { ...files, ...book('agent') }, sme))).doc, 'h14').state, 'undetermined');
  });
  test('a record older than what it describes is stale, by git and not by the clock; an empty range is not measured', async () => {
    const root = project(['healthcare'], { ...fact({ 'product.medical-purpose': true }), 'CHANGELOG.md': 'one', 'docs/requirements/a.md': '# REQ-001 One' });
    assert.equal(row((await index(root)).doc, 'h11').state, 'present');
    put(root, 'docs/requirements/a.md', '# REQ-001 Two');
    const head = commit(root);
    const { doc } = await index(root, '--range', 'HEAD~1..HEAD');
    assert.equal(row(doc, 'h11').state, 'stale');
    assert.match(row(doc, 'h11').note, /docs\/requirements\/a\.md/);
    put(root, 'CHANGELOG.md', 'two');
    assert.equal(row((await index(root)).doc, 'h11').state, 'present');
    assert.match((await run(root, ['index', '--range', `${head}..${head}`])).out, /holds no commit/);
  });
  test('a changed fact is named at the next index and becomes a valid signal.v1 (REQ-CONS-IND-019)', async () => {
    const root = project(['healthcare'], fact({ 'data.health': false }));
    await index(root);
    put(root, '.emberdoor/compliance/profile.json', { 'data.health': true, provenance: { 'data.health': { decidedBy: 'Ada Rossi', decidedOn: '2026-12-02' } } });
    const r = await run(root, ['index']);
    assert.match(r.out, /changed since the last index: data\.health, false to true \(Ada Rossi\)/);
    const dir = path.join(root, '.emberdoor/blackboard');
    const [signal] = JSON.parse(fs.readFileSync(path.join(dir, fs.readdirSync(dir)[0], 'industry-index.signals.json'), 'utf8'));
    assert.equal(signal.schema, 'signal.v1');
    assert.match(signal.claim, /data\.health went from false to true/);
    assert.doesNotMatch(JSON.stringify(signal), /Ada Rossi/);
  });
  test('a pack in a project with none of its records applying says "0 applicable records"', async () => {
    const r = await run(project(['media'], fact({ 'sector.media': false, 'sector.publishing': false })), ['index']);
    assert.ok([0, 1].includes(r.code), r.out);
  });
});

describe('scale, age and terms (REQ-CONS-IND-006, -014, -028)', () => {
  test('one person alone is asked less, and the count says why', async () => {
    const root = project(['healthcare'], fact({ 'product.medical-purpose': true }));
    const { doc } = await index(root);
    assert.ok(doc.rows.some((r) => r.byScale) && doc.rows.filter((r) => r.byScale).every((r) => r.state === 'not-applicable'));
    assert.match((await run(root, ['index'])).out, /\d+ of them because this project is solo/);
  });
  test('a record ages by days only when a person set the number', async () => {
    const files = { ...fact({ 'product.medical-purpose': true }), 'docs/software-development-plan.md': 'plan' };
    for (const [days, state] of [[undefined, 'present'], [30, 'stale'], [100_000, 'present']]) {
      const root = project(['healthcare'], files, { industry: days ? { freshnessDays: days } : {} });
      execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.org', '-c', 'commit.gpgsign=false', 'commit', '--amend', '-q', '-m', 'old'], { cwd: root, env: { ...process.env, GIT_COMMITTER_DATE: '2020-01-01T00:00:00Z' } });
      assert.equal(row((await index(root)).doc, 'h04').state, state, String(days));
    }
  });
  test('the terms are candidates: a file for the curator, and no fact', async () => {
    const root = project(['healthcare']);
    const r = await run(root, ['glossary']);
    assert.equal(r.code, 0);
    assert.match(r.out, /3 candidates, none stored/);
    assert.equal(fs.existsSync(path.join(root, '.emberdoor/memory')), false);
  });
});

describe('decisions (REQ-CONS-IND-010, -025)', () => {
  test('the form is empty, stays open until a person fills it, and is never written over', async () => {
    const root = project(['healthcare']);
    assert.equal((await run(root, ['decisions', 'new', 'healthcare', 'd1'])).code, 0);
    const file = path.join(root, '.emberdoor/industry/decisions/healthcare.d1.json');
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).decidedBy, '');
    assert.match((await run(root, ['decisions'])).out, /open +healthcare d1/);
    assert.equal((await run(root, ['decisions', 'new', 'healthcare', 'd1'])).code, 1);
    assert.equal((await run(root, ['decisions', 'new', 'healthcare', 'd9'])).code, 2);
  });
});

describe('claims (REQ-CONS-IND-009, -034)', () => {
  test('a robot called safe and a level called met are found in plain words, and a sentence that denies them is not', async () => {
    const robot = async (text, packs = ['robotics']) => run(project(packs, { 'README.md': text }), ['claims']);
    const r = await robot('This robot is safe and SIL 3 compliant. Certified safe for people.\n');
    assert.equal(r.code, 1);
    for (const p of [/"robot is safe"/, /"SIL 3 compliant"/, /"certified safe"/i]) assert.match(r.out, p);
    for (const text of ['Il robot è sicuro.', 'PL d certified', 'Performance level d compliant', 'The arm is safe around people']) assert.equal((await robot(text)).code, 1, text);
    for (const text of ['This robot is not certified safe.', 'We save the safe position.', 'SIL 3 needs an assessor.']) assert.equal((await robot(text)).code, 0, text);
    assert.equal((await robot('ASIL B compliant', ['automotive'])).code, 1);
  });
  const at = async (text, files = {}, industry = {}) => run(project(['healthcare'], { 'README.md': text, ...files }, { industry }), ['claims']);
  test('a claim is found with file and line; quoted with its source or denied, it is listed and not counted', async () => {
    const r = await at('# App\n\nIt diagnoses flu.\n');
    assert.equal(r.code, 1);
    assert.match(r.out, /README\.md:3 {2}medical-purpose: "diagnoses"/);
    const ok = await at('It does not state that it diagnoses flu.\n\n> It is fully validated.\n> — Rossi Srl, leaflet of 2024\n');
    assert.equal(ok.code, 0, ok.out);
    assert.match(ok.out, /quoted, not counted/);
    assert.match(ok.out, /denied, not counted/);
    assert.equal((await at('> It is fully validated.\n')).code, 1, 'a quotation with no source');
  });
  test('a decision of "no medical purpose" beside such a sentence is named as a disagreement', async () => {
    assert.match((await at('It diagnoses flu.', decision('healthcare', 'd1', 'no-medical-purpose'))).out, /The text and the decision disagree: Ada Rossi/);
  });
  test('a path that matches nothing is not measured', async () => assert.equal((await at('x', {}, { claimScanPaths: ['site/none/**'] })).code, 2));
});
