/**
 * Whom the United States health rules reach (issue #421). HIPAA binds covered entities and their business associates
 * (45 CFR 160.102), the FTC Health Breach Notification Rule binds those who offer a personal health record outside HIPAA
 * (16 CFR 318.1). Neither follows from health data alone, so the pack asks, and never decides in silence.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

import { applicability, controlsOf, loadPacks, resolvePack } from '../../emberdoor-core/lib/packs.mjs';
import { startNote } from '../../emberdoor-core/lib/pack-days.mjs';

const plugin = fileURLToPath(new URL('../', import.meta.url));
const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const loaded = loadPacks({ sources: [{ plugin: 'emberdoor-legal', root: plugin, packsDir: `${plugin}packs` }] });
const na = resolvePack(loaded, 'jurisdiction/north-america');
const control = (id) => na.controls.find((c) => c.controlId === id);
const answer = (id, profile) => applicability(na, control(id), profile);

const HIPAA = ['na-hipaa-security-rule', 'na-hipaa-privacy-baa', 'na-hipaa-breach-notification'];
const FTC = 'na-ftc-health-breach-notification';
const REGULATED = 'org.us-hipaa-regulated';
const RECORDS = 'org.us-health-records-vendor';
const US = { 'markets.us': true, 'data.health': true, 'sector.health': false };

test('HIPAA applies when the profile says covered entity or business associate, and not when it says neither', () => {
  for (const id of HIPAA) {
    assert.equal(answer(id, { ...US, [REGULATED]: true }).status, 'in-scope', id);
    assert.equal(answer(id, { 'markets.us': true, 'data.health': false, 'sector.health': true, [REGULATED]: true }).status, 'in-scope', id);
    const neither = answer(id, { ...US, [REGULATED]: false });
    assert.deepEqual([neither.status, neither.deciding], ['not-applicable', [REGULATED]], `${id}: a wellness app for no covered entity`);
  }
});

test('a profile written before the question existed gets undetermined, the missing fact and the question, never a silent no', () => {
  for (const profile of [US, { 'markets.us': true, 'data.health': false, 'sector.health': true }, { ...US, [REGULATED]: 'unknown' }, { 'markets.us': true, 'data.health': 'unknown', 'sector.health': false }]) {
    for (const id of HIPAA) {
      const r = answer(id, profile);
      assert.equal(r.status, 'undetermined', `${id} ${JSON.stringify(profile)}`);
      assert.ok(r.unknown.includes(REGULATED), id);
    }
  }
  assert.deepEqual([answer(FTC, US).status, answer(FTC, US).unknown], ['undetermined', [RECORDS]]);
  for (const id of HIPAA) assert.match(control(id).evidenceHints[0], /^ask: .*covered entity.*business associate/, id);
  assert.match(control(FTC).evidenceHints[0], /^ask: .*personal health record/);
});

test('a project with no health data, outside the health sector or outside the United States is not asked', () => {
  for (const id of [...HIPAA, FTC]) {
    assert.equal(answer(id, { 'markets.us': true, 'data.health': false, 'sector.health': false }).status, 'not-applicable', id);
    assert.equal(answer(id, { ...US, 'markets.us': false }).status, 'not-applicable', id);
  }
});

test('an explicit yes wins over the facts it contradicts, and the answer says so: never not-applicable', () => {
  const no = { 'markets.us': false, 'data.health': false, 'sector.health': false };
  const blank = { 'markets.us': 'unknown' };
  for (const [ids, fact, follows] of [[HIPAA, REGULATED, ['markets.us', 'sector.health']], [[FTC], RECORDS, ['markets.us', 'data.health']]]) {
    for (const id of ids) {
      for (const others of [no, blank, { ...no, 'markets.us': true }]) {
        const r = answer(id, { ...others, [fact]: true });
        assert.equal(r.status, 'in-scope', `${id} ${JSON.stringify(others)}`);
        assert.deepEqual(r.implied, follows.filter((f) => others[f] !== true).map((f) => `${f} from ${fact}`), id);
      }
      assert.equal(answer(id, { 'markets.us': true, 'data.health': true, 'sector.health': true, [fact]: true }).implied, undefined, 'nothing to report');
      for (const v of [false, 'unknown', undefined]) assert.equal(answer(id, { ...no, [fact]: v }).status, 'not-applicable', `${id}: only a yes counts`);
    }
  }
  const format = read('packs/PACK-FORMAT.md');
  for (const fact of [REGULATED, RECORDS]) assert.match(format, new RegExp(`\\| \`${fact}\` \\| \`markets\\.us\``), fact);
});

test('a yes moves the controls that name it and no other: CCPA and NIS2 read the profile as written', () => {
  const every = loaded.packs.flatMap((p) => { const r = resolvePack(loaded, p.key); return controlsOf(r, { inherited: false }).map((c) => [r, c]); });
  const states = (profile) => new Map(every.map(([r, c]) => [c.controlId, JSON.stringify(applicability(r, c, profile))]));
  const host = { 'markets.us': false, 'markets.us-ca': true, 'markets.eu': true, 'markets.it': true, 'data.personal': true, 'data.health': false, 'sector.health': false };
  for (const profile of [host, { ...host, 'markets.us': 'unknown', 'data.health': 'unknown', 'sector.health': 'unknown' }, {}]) {
    for (const [fact, expected] of [[REGULATED, HIPAA], [RECORDS, [FTC]]]) {
      const [no, yes] = [states({ ...profile, [fact]: false }), states({ ...profile, [fact]: true })];
      const moved = [...no.keys()].filter((id) => no.get(id) !== yes.get(id));
      assert.deepEqual(moved.sort(), [...expected].sort(), `${fact} ${JSON.stringify(profile)}`);
    }
  }
  const ids = every.map(([, c]) => c.controlId);
  for (const name of [/ccpa/, /nis2/]) assert.ok(ids.some((id) => name.test(id)), `${name}: the comparison covers it`);
});

test('the question reaches a supplier that only stores the data, and one customer is enough', () => {
  const reach = /creates, receives, keeps or transmits.*even without looking at it/;
  for (const id of HIPAA) for (const w of [reach, /even for one customer/]) assert.match(control(id).evidenceHints[0], w, id);
  const derivation = read('skills/compliance-scan/references/profile-derivation.md');
  const question = (fact) => derivation.split('\n').find((l) => l.startsWith(`| \`${fact}\``));
  for (const w of [reach, /even for one customer/]) assert.match(question(REGULATED), w);
  assert.doesNotMatch(question('sector.*'), /one customer/, 'it would put any supplier under NIS2');
});

test('the breach controls give their limits and exceptions', () => {
  const said = (id) => [control(id).requirement, ...control(id).evidenceHints].join('\n');
  for (const id of ['na-hipaa-breach-notification', FTC]) {
    assert.match(said(id), /unsecured/, id);
    assert.match(said(id), /law enforcement official/, id);
  }
  assert.match(said('na-hipaa-breach-notification'), /business associate.*covered entity.*60 calendar days/);
  assert.match(said('na-hipaa-breach-notification'), /spoken.*30 days/);
  assert.match(said(FTC), /[Aa]ccess.*counts as acquisition unless.*reliable evidence/);
  assert.match(said('na-hipaa-privacy-baa'), /shorter period.*prevails/);
});

test('the FTC rule stands beside HIPAA: one organisation may be under both for different activities', () => {
  assert.equal(answer(FTC, { ...US, [REGULATED]: false, [RECORDS]: true }).status, 'in-scope');
  assert.equal(answer(FTC, { ...US, [REGULATED]: true, [RECORDS]: true }).status, 'in-scope');
  assert.equal(answer(FTC, { ...US, [REGULATED]: true, [RECORDS]: false }).status, 'not-applicable');
  const said = [control(FTC).instrument, control(FTC).requirement, ...control(FTC).evidenceHints].join('\n');
  for (const wanted of [/16 CFR Part 318/, /60 calendar days/, /500 or more residents/, /Federal Trade Commission/, /service provider/, /does not cover|outside/]) assert.match(said, wanted);
});

test('the access period of HIPAA is given for both sides of 19 July 2027', () => {
  const { requirement } = control('na-hipaa-privacy-baa');
  assert.match(requirement, /30 days.*until 18 July 2027.*15 calendar days.*from 19 July 2027/);
  assert.match(startNote(requirement, '2026-12-31'), /^scope only; part of it from 2027-07-19$/);
  assert.equal(startNote(requirement, '2027-07-19'), null);
});

test('the two facts are in the vocabulary, are asked and are never derived', () => {
  assert.deepEqual(loaded.problems.filter((p) => /north-america/.test(p.file)), []);
  const derivation = read('skills/compliance-scan/references/profile-derivation.md');
  const asked = derivation.slice(derivation.indexOf('## Facts that must be asked'), derivation.indexOf('## Anti-patterns'));
  for (const fact of [REGULATED, RECORDS]) {
    assert.match(asked, new RegExp(`^\\| \`${fact}\` \\| ".+\\?"`, 'm'), fact);
    assert.ok(read('agents/compliance-engine.md').includes(fact), fact);
  }
});

test('each text read for these controls is a source with its day', () => {
  const notes = na.sources.filter((s) => s.checkedOn === '2026-12-31').map((s) => s.note).join('\n');
  for (const id of [...HIPAA, FTC]) assert.ok(notes.includes(id), id);
});
