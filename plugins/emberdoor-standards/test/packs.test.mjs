/** The standard packs, read by the kernel loader as `packs list`, `packs show` and `packs check` read them. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { allowedStatuses, applicability, controlsOf, findPack, loadPacks, resolvePack, runControlChecks } from '../../emberdoor-core/lib/packs.mjs';
import { packSources } from '../../emberdoor-core/lib/plugins.mjs';
import { PLUGIN, folder, read } from './search.mjs';

const PLUGINS = path.dirname(PLUGIN);
const REPO = path.dirname(PLUGINS);
const loaded = loadPacks({ sources: packSources({ pluginsDir: PLUGINS, enabled: new Set(['emberdoor-standards', 'emberdoor-legal']) }) });
const standards = loaded.packs.filter((p) => p.plugin === 'emberdoor-standards');
const pack = (id) => resolvePack(loaded, findPack(loaded, `standard/${id}`).pack.key);
const control = (id) => standards.flatMap((p) => p.controls).find((c) => c.controlId === id);
const catalogue = read(path.join(PLUGIN, 'data', 'standards.json')).rows;

test('every standard pack loads, with nothing unverified in a link, and applies by adoption', () => {
  assert.equal(standards.length, fs.readdirSync(path.join(PLUGIN, 'packs')).length);
  assert.deepEqual(loaded.problems.filter((p) => p.file.includes('emberdoor-standards')), []);
  for (const p of standards) {
    assert.equal(p.header.lastReviewed, null, p.id);
    for (const c of p.controls) assert.equal(applicability(p, c, {}).status, 'undetermined', `${c.controlId}: nobody said the standard is adopted`);
  }
});

test('no pack says that a person confirmed it, that somebody is certified, or what a clause of a sold text says', () => {
  const text = JSON.stringify(standards.map((p) => [p.header, p.controls]));
  assert.doesNotMatch(text, /(reviewed|confirmed|approved|checked) by a (qualified |lawyer|DPO|auditor)/i);
  for (const p of standards) for (const c of p.controls.filter((x) => /^ISO/.test(x.instrument))) {
    assert.equal(c.unverifiedCitation, true, c.controlId);
    assert.match(c.requirement, /^Not verified: the text is sold\. Our own check, not what a clause says: /, c.controlId);
  }
  assert.match(pack('std-soc2').header.scope, /an attestation, not a certificate/);
});

/* ------------------------------------------------------------------ M56 */

/** The ids as released. A renamed one breaks every result, exception and link that names it. */
const GBL_27001 = ['a5-1-policy', 'a5-15-access', 'a5-19-suppliers', 'a5-23-cloud', 'a5-24-incident', 'a5-30-continuity', 'a5-34-pii', 'a6-3-training', 'a8-8-vulns', 'a8-10-deletion', 'a8-12-leakage', 'a8-15-logging', 'a8-24-crypto', 'a8-25-sdlc', 'a8-31-envsep'].map((s) => `gbl-iso27001-${s}`);

test('the gbl-iso27001 ids are unchanged, and a control of std-iso27001 links to each', () => {
  const ids = findPack(loaded, 'global-baseline').pack.controls.map((c) => c.controlId);
  assert.deepEqual(ids.filter((id) => id.startsWith('gbl-iso27001-')), GBL_27001);
  const links = pack('std-iso27001').controls.flatMap((c) => c.mapsTo ?? []);
  assert.deepEqual([...new Set(links.map((l) => l.controlId))].sort(), [...GBL_27001].sort());
});

test('every link of a standard pack leads to a control that is loaded, with its source and day', () => {
  const known = new Set(loaded.packs.flatMap((p) => p.controls.map((c) => c.controlId)));
  for (const c of standards.flatMap((p) => p.controls)) for (const l of c.mapsTo ?? []) {
    assert.ok(known.has(l.controlId), `${c.controlId}: ${l.controlId}`);
    assert.equal(l.verified, true, c.controlId);
  }
});

test('std-iso27001 holds clauses 4 to 10 and the five Annex A controls that were missing', () => {
  const has = (re) => pack('std-iso27001').controls.some((c) => re.test(c.instrument));
  for (let clause = 4; clause <= 10; clause += 1) assert.ok(has(new RegExp(`clause ${clause} `)), `clause ${clause}`);
  for (const a of ['8.4', '8.9', '8.13', '8.29', '8.30']) assert.ok(has(new RegExp(`Annex A ${a.replace('.', '\\.')} `)), a);
});

/** Lines that state how many controls ISO/IEC 27001 or its Annex A has, without the mark, in English or Italian. */
const COUNT = /(?<![\w.:/-])(?:\d{2,3}|ninety-three)\s+(?:(?:annex\s+a|reference|information|security)\s+){0,3}controls\b/i;
const COUNT_IT = /(?<![\w.:/-])(?:\d{2,3}|novantatr[eé])\s+(?:controlli|misure)\b/i;
const barelyCounted = (text) => text.split('\n').filter((l) => (COUNT.test(l) || COUNT_IT.test(l)) && /27001|27002|annex a|allegato a/i.test(l) && !l.includes('[UNVERIFIED]'));

test('no text of the repository states a count of Annex A controls without [UNVERIFIED]', () => {
  assert.equal(barelyCounted('ISO/IEC 27001 has 93 controls in Annex A.').length, 1);
  assert.equal(barelyCounted('The 93 Annex A controls').length, 1);
  for (const s of ["I 93 controlli dell'Allegato A", 'ISO/IEC 27001 ha 93 controlli di sicurezza', 'La ISO/IEC 27002 elenca novantatré misure.', '27001: 93 controlli\u00a0di riferimento']) assert.equal(barelyCounted(s).length, 1, s);
  assert.deepEqual(barelyCounted("I 93 controlli dell'Allegato A [UNVERIFIED]\nIl pacchetto ha 40 controlli.\nI controlli della ISO/IEC 27001:2022"), []);
  assert.deepEqual(barelyCounted('ISO/IEC 27001 has 93 controls [UNVERIFIED].\nThe pack has 40 controls.\nISO/IEC 27001:2022 controls'), []);
  const r = spawnSync('git', ['-C', REPO, 'ls-files', '-z', '*.md', '*.mdx', '*.json', '*.mjs', '*.html'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  assert.equal(r.status, 0, r.stderr);
  const files = r.stdout.split('\0').filter((f) => f && f !== 'plugins/emberdoor-standards/test/packs.test.mjs' && fs.existsSync(path.join(REPO, f)));
  assert.ok(files.length > 500, 'the repository was read');
  assert.deepEqual(files.flatMap((f) => barelyCounted(fs.readFileSync(path.join(REPO, f), 'utf8')).map((l) => `${f}: ${l.trim().slice(0, 160)}`)), []);
});

/* ------------------------------------------------------------ M57, M58 */

const card = `4${'1'.repeat(15)}`;
const answers = async (id, files) => (await runControlChecks(control(id), { projectDir: folder(files) })).map((r) => [r.status, r.exitCode]);

test('the card number check runs from its pack: found -> fail, none -> review, never pass', async () => {
  const id = 'std-pcidss-4-0-1-pan-in-files';
  assert.deepEqual(await answers(id, { 'a.log': card }), [['fail', 1]]);
  assert.deepEqual(await answers(id, { 'a.log': `${card.slice(0, 15)}2` }), [['review', 0]]);
  assert.deepEqual(await answers(id, { 'a.pdf': '%PDF-1.7\n' }), [['could-not-measure', 2]]);
});

test('the check of ISO/IEC 25010 runs from its pack', async () => {
  const id = 'std-iso25010-2023-nfr-target';
  const doc = (then) => JSON.stringify({ schema: 'requirement.v1', producedBy: 'test-agent', id: 'R-1', kind: 'non-functional', title: 'Page', acceptanceCriteria: [{ given: 'a', when: 'b', then }], priority: 'must' });
  assert.deepEqual(await answers(id, { 'r.json': doc('it is fast') }), [['fail', 1]]);
  assert.deepEqual(await answers(id, { 'r.json': doc('it takes at most 300 ms') }), [['review', 0]]);
  assert.deepEqual(await answers(id, { 'a.txt': 'x' }), [['could-not-measure', 2]]);
});

/* ------------------------------------------------------------------ M59 */

/** The entry of the dated list for the standard a pack is about: std-iso22301 -> iso-22301-2019. */
const entryOf = (p) => catalogue.find((r) => r.status === 'current' && r.id === `${p.id.replace(/^std-iso/, 'iso-')}-${p.header.edition}`);
const REVISED = /to be revised|periodic review/i;

test('every pack about a standard under revision carries watch.checkedOn', () => {
  const revised = standards.filter((p) => REVISED.test(entryOf(p)?.watch ?? ''));
  assert.deepEqual(revised.map((p) => p.id).sort(), ['std-iso22301', 'std-iso27002', 'std-iso27005', 'std-iso31000', 'std-iso45001', 'std-iso50001']);
  for (const p of revised) assert.match(p.header.watch?.checkedOn ?? '', /^\d{4}-\d{2}-\d{2}$/, p.id);
  // The dated list has one entry for each part of ISO/IEC 27035, and one pack holds them all.
  assert.match(catalogue.find((r) => r.id === 'iso-27035-3-2020').watch, REVISED);
  assert.match(pack('std-iso27035').header.watch?.checkedOn ?? '', /^\d{4}-\d{2}-\d{2}$/);
});

test('a pack about one ISO standard names an edition that the dated list calls current', () => {
  const several = ['std-ai', 'std-iso27035', 'std-iso29119'];
  for (const p of standards.filter((x) => x.id.startsWith('std-iso') && !several.includes(x.id))) assert.ok(entryOf(p), p.id);
  for (const id of ['iso-42001-2023', 'iso-23894-2023', 'iso-22989-2022', 'iso-42005-2025', 'iso-27035-1-2023', 'iso-27035-2-2023', 'iso-27035-3-2020', 'iso-29119-1-2022', 'iso-29119-2-2021', 'iso-29119-3-2021', 'iso-29119-4-2021', 'iso-29100-2024']) {
    assert.equal(catalogue.find((r) => r.id === id)?.status, 'current', id);
  }
});

test('guidance never yields non-compliant', () => {
  for (const id of ['std-iso27005', 'std-iso31000', 'std-nistcsf', 'std-iso25010']) for (const c of pack(id).controls) assert.ok(!allowedStatuses(c).includes('non-compliant'), c.controlId);
});

/* ------------------------------------------------------------------ M61 */

const SITE = { 'std-iso14001': 'site.operates-premises', 'std-iso45001': 'site.has-employees', 'std-iso50001': 'site.operates-premises' };
const adopted = (id) => ({ [`adopts.${id.slice(4)}`]: true });

test('with the standard adopted and no site fact, every control of 14001, 45001 and 50001 is undetermined', () => {
  for (const [id, fact] of Object.entries(SITE)) {
    const p = pack(id);
    assert.ok(controlsOf(p).length > 1, id);
    for (const c of controlsOf(p)) {
      const without = applicability(p, c, adopted(id));
      assert.deepEqual([without.status, without.unknown], ['undetermined', [fact]], c.controlId);
      assert.equal(applicability(p, c, { ...adopted(id), [fact]: true }).status, 'in-scope', `${c.controlId}: the site fact is what was missing`);
      assert.equal(applicability(p, c, { ...adopted(id), [fact]: false }).status, 'not-applicable', c.controlId);
    }
  }
});

test('what a repository cannot show has a question for a person and no check that could pass', () => {
  const unseen = standards.flatMap((p) => p.controls).filter((c) => c.repoObservable === 'none');
  assert.ok(unseen.length >= 13);
  for (const c of unseen) {
    assert.ok(c.evidenceHints.some((h) => h.startsWith('ask: ')), c.controlId);
    assert.equal(c.checks, undefined, c.controlId);
  }
  for (const id of [...Object.keys(SITE), 'std-iso37001']) assert.ok(pack(id).controls.every((c) => c.repoObservable === 'none'), id);
});
