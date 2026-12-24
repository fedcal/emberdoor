/** The EU controls read again on 24 December 2026: articles, dates, and the address they were read at. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const { pack, controls } = JSON.parse(readFileSync(new URL('../packs/eu.json', import.meta.url), 'utf8'));
const control = (id) => controls.find((c) => c.controlId === id);
const DAY = '2026-12-24';
const reread = pack.sources.filter((s) => s.checkedOn === DAY);
const CORRECTED = /^eu-(aiact-(classification|risk-management|data-governance|technical-documentation|human-oversight|transparency-users|gpai|literacy)|nis2-|dora-|cra-|eaa-|wad-)/;

test('every control read again names an article, and a source of that day names the control and the CELEX address', () => {
  const list = controls.filter((c) => CORRECTED.test(c.controlId));
  assert.equal(list.length, 17);
  for (const c of list) {
    assert.match(c.instrument, /Art\. \d/, c.controlId);
    assert.ok(!c.unverifiedCitation, c.controlId);
    const source = reread.find((s) => s.note.includes(c.controlId));
    assert.match(source?.url ?? '', /^https:\/\/publications\.europa\.eu\/resource\/celex\/\d{5}[A-Z]\d{4}/, c.controlId);
  }
});

test('the high-risk rules of the AI Act carry their two dates of application', () => {
  for (const id of ['classification', 'risk-management', 'data-governance', 'technical-documentation', 'human-oversight']) {
    const { requirement } = control(`eu-aiact-${id}`);
    assert.match(requirement, /2 December 2027/, id);
    assert.match(requirement, /2 August 2028/, id);
  }
});

test('the reporting clocks are the ones of the two acts', () => {
  assert.match(control('eu-nis2-incident-reporting').requirement, /24 hours.*72 hours.*one month/);
  assert.match(control('eu-cra-vulnerability-handling').requirement, /11 September 2026.*24 hours.*72 hours.*14 days/);
});

test('EN 301 549 is not called harmonised without saying for which act, and stays unverified', () => {
  const c = control('eu-en301549-conformance');
  assert.doesNotMatch(c.instrument, /harmonised/);
  assert.match(c.requirement, /V3\.2\.1.*Web Accessibility Directive/);
  assert.equal(c.unverifiedCitation, true);
});

test('nobody has reviewed the whole pack: the date stays empty until a person does', () => assert.equal(pack.lastReviewed, null));
