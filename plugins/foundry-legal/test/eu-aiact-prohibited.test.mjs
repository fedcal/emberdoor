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
