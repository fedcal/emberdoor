/** NIS2, DORA and the Cyber Resilience Act in the eu pack (M62): each control has the day it was read and its CELEX address. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const { pack, controls } = JSON.parse(readFileSync(new URL('../packs/eu.json', import.meta.url), 'utf8'));
const CELEX = { nis2: '32022L2555', dora: '32022R2554', cra: '32024R2847' };
const of = (law) => controls.filter((c) => c.controlId.startsWith(`eu-${law}-`));

test('each control of the three instruments has its day and its CELEX address, and a source of the pack says what was read for it', () => {
  assert.deepEqual(Object.keys(CELEX).map((law) => of(law).length), [2, 3, 2]);
  for (const [law, celex] of Object.entries(CELEX)) {
    const url = `https://publications.europa.eu/resource/celex/${celex}`;
    for (const c of of(law)) {
      assert.match(c.checkedOn, /^2026-12-(24|31)$/, c.controlId);
      assert.equal(c.source, url, c.controlId);
      assert.ok(!c.unverifiedCitation, c.controlId);
      assert.ok(pack.sources.some((s) => s.url === url && s.checkedOn === c.checkedOn && s.note.includes(c.controlId)), `${c.controlId}: a source read on ${c.checkedOn}`);
    }
  }
});

test('EN 301 549 has the day and the text its legal status was read in, and still says that its clauses were not', () => {
  const c = controls.find((x) => x.controlId === 'eu-en301549-conformance');
  assert.deepEqual([c.checkedOn, c.source, c.unverifiedCitation], ['2026-12-24', 'https://publications.europa.eu/resource/celex/02018D2048-20220212', true]);
  const source = pack.sources.find((s) => s.url === c.source && s.checkedOn === c.checkedOn);
  assert.match(source.note, /eu-en301549-conformance.*clauses of the standard were not read/);
});

test('DORA was read whole in the articles its controls rest on, and they say the duties found there', () => {
  const source = pack.sources.find((s) => s.checkedOn === '2026-12-31' && s.url.endsWith(CELEX.dora));
  assert.match(source.note, /Art\. 2, 5 to 16, 24 to 30 and 64, every paragraph/);
  const text = (id) => controls.find((c) => c.controlId === id).requirement;
  for (const [id, said] of Object.entries({
    'eu-dora-ict-risk': [/management body.*Art\. 5\(2\)/, /once a year.*microenterprise.*Art\. 6\(5\)/, /once a year.*Art\. 11\(6\)/],
    'eu-dora-third-party': [/hard to replace.*subcontracting.*Art\. 29/],
    'eu-dora-resilience-testing': [/at least once a year.*Art\. 24\(6\)/, /Art\. 27\(1\).*approval of the authority.*Art\. 27\(2\)/, /internal testers contracts external ones every three tests/],
  })) for (const s of said) assert.match(text(id), s, id);
});

test('no report shows the day of a control without saying that its clauses were not read', () => {
  const flagged = controls.find((c) => c.controlId === 'eu-en301549-conformance');
  assert.match(flagged.requirement, /its clauses were not read/i);
  for (const f of ['agents/compliance-engine.md', 'skills/compliance-scan/SKILL.md']) {
    const text = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\s+/g, ' ');
    assert.match(text, /`unverifiedCitation: true`[^.]*`checkedOn`/, f);
  }
});
