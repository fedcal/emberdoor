import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const pack = JSON.parse(readFileSync(new URL('../packs/eu.json', import.meta.url), 'utf8'));
const control = pack.controls.find((c) => c.controlId === 'eu-aiact-prohibited');

test('the prohibited-practices control names the two prohibitions added by Regulation (EU) 2026/1744', () => {
  assert.match(control.requirement, /Art\. 5\(1\)\(ba\)/);
  assert.match(control.requirement, /Art\. 5\(1\)\(bb\)/);
  assert.match(control.requirement, /2 December 2026/);
});

test('it applies to generative features and asks for evidence of the safeguards', () => {
  assert.ok(control.appliesWhen.anyOf.includes('product.genai-feature'));
  assert.ok(control.evidenceHints.some((h) => /safeguards/.test(h) && /generation/.test(h)));
});

/**
 * The points of Article 5(1), first subparagraph, and the days of Article 113, point (a), read on 25 December 2026 in the
 * consolidated version of 27 July 2026: https://publications.europa.eu/resource/celex/02024R1689-20260727.
 * A new amendment changes this table first.
 */
const POINTS = {
  a: '2 February 2025', b: '2 February 2025', ba: '2 December 2026', bb: '2 December 2026', c: '2 February 2025',
  d: '2 February 2025', e: '2 February 2025', f: '2 February 2025', g: '2 February 2025', h: '2 February 2025',
};

/** The entries of the control: { point: day }. A point stands in the group that opens with "Since <day> ...:". */
function entries(requirement) {
  const out = {};
  for (const [, day, group] of requirement.matchAll(/Since (\d{1,2} \w+ \d{4})[^:]*: ([^]*?)(?=Since \d|$)/g)) {
    for (const [, point] of group.matchAll(/Art\. 5\(1\)\(([a-z]+)\) \w/g)) out[point] ??= day;
  }
  return out;
}

test('every point of Article 5(1) has an entry with the day it applies from', () => {
  assert.deepEqual(entries(control.requirement), POINTS);
});

test('the reading of the entries notices a point that is missing or has no day', () => {
  const without = control.requirement.replace(/Art\. 5\(1\)\(f\)/, '');
  assert.equal(entries(without).f, undefined);
  assert.deepEqual(entries(control.requirement.replace(/Since \d+ \w+ \d{4}/g, 'Now')), {});
});
