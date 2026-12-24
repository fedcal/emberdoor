/** The skills and capacity registers of M120 (REQ-CONS-STRAT-031): each rule broken once. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

import { checkRows } from '../../emberdoor-core/lib/registers.mjs';

const ON = '2026-12-24';
const load = (file) => JSON.parse(fs.readFileSync(new URL(`../registers/${file}`, import.meta.url), 'utf8'));
const [NEEDS, HOLDERS, HELD] = ['skill-needs.json', 'skill-holders.json', 'skills-held.json'].map(load);
const OTHERS = { 'skill-needs': NEEDS.example, 'skill-holders': HOLDERS.example, 'skills-held': HELD.example };

const check = (d, rows, more = {}) => checkRows(d, rows, {
  on: ON, files: false, settings: { maxPeople: 1, hoursPerWeek: 10 }, others: OTHERS, ...more,
});
const rulesOf = (r) => [...new Set(r.findings.map((f) => f.rule))].sort();
const need = NEEDS.example[0];
const person = HOLDERS.example[0];
const held = HELD.example[0];

test('needs, holders and what is held keep every rule together', () => {
  for (const d of [NEEDS, HOLDERS, HELD]) {
    const r = check(d, d.example);
    assert.equal(r.code, 0, `${d.id}: ${JSON.stringify([r.findings, r.unmeasured])}`);
  }
});

test('a need nobody holds is a gap, by name', () => {
  const r = check(HELD, HELD.example, { others: { ...OTHERS, 'skill-needs': [need, { ...need, id: 'video-m4', skill: 'Edit a video' }] } });
  assert.equal(r.code, 1);
  assert.deepEqual(rulesOf(r), ['skill-gap']);
  assert.match(r.findings[0].message, /video-m4/);
});

test('a holder with nothing to show does not make a need met', () => {
  assert.deepEqual(rulesOf(check(HELD, [{ ...held, evidence: '' }])), ['nothing-to-show']);
});

test('one holder is enough for the check: the skill counts them and offers a risk', () => {
  assert.equal(check(HELD, [held]).code, 0);
});

test('hours: exactly what the project has passes, one more does not, and other periods are apart', () => {
  const hours = (n, period = need.period) => check(NEEDS, [{ ...need, hoursPerWeek: 6 }, { ...need, id: 'b', skill: 'Edit a video', hoursPerWeek: n, period }]);
  assert.equal(hours(4).code, 0);
  assert.deepEqual(rulesOf(hours(5)), ['more-hours-than-available']);
  assert.equal(hours(5, '2099-Q2').code, 0);
});

test('people: up to the number the user chose, and each one was told', () => {
  const second = { ...person, id: 'bb' };
  assert.equal(check(HOLDERS, [person]).code, 0);
  assert.deepEqual(rulesOf(check(HOLDERS, [person, second])), ['ask-for-a-review']);
  assert.equal(check(HOLDERS, [person, { id: 'an-agent', kind: 'agent' }]).code, 0, 'agents are not people');
  assert.deepEqual(rulesOf(check(HOLDERS, [{ ...person, toldOn: '' }])), ['person-not-told']);
});

test('without the two numbers of the user, the checks could not measure and ask for them', () => {
  const [needs, holders] = [NEEDS, HOLDERS].map((d) => check(d, d.example, { settings: {} }));
  assert.equal(needs.code, 2);
  assert.match(needs.unmeasured.join(' '), /people\.hoursPerWeek/);
  assert.equal(holders.code, 2);
  assert.match(holders.unmeasured.join(' '), /people\.maxPeople/);
});

test('no rows, or no list of needs to compare with, is never clean', () => {
  for (const d of [NEEDS, HOLDERS, HELD]) assert.equal(check(d, []).code, 2, d.id);
  assert.equal(check(HELD, HELD.example, { others: {} }).code, 2);
});

test('no field rates a person', () => {
  assert.deepEqual(Object.keys(HOLDERS.fields).sort(), ['kind', 'toldOn']);
  assert.deepEqual(Object.keys(HELD.fields).sort(), ['evidence', 'holder', 'need', 'statedOn']);
  assert.deepEqual(rulesOf(check(HELD, [{ ...held, score: 7 }])), ['unknown-field']);
});
