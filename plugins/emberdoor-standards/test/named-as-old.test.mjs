/** When is a withdrawn edition "named as old", and when is it a finding? Doubt is a finding. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { search } from './search.mjs';

const X = 'EXAMPLE 1:2015';
const Y = 'EXAMPLE 1:2024';

const verdict = (text) => {
  const r = search({ 'a.md': text });
  return [r.exit, r.findings.length, r.namedAsOld.length];
};

for (const text of [
  `We are certified to ${X}, and consent can be withdrawn at any time.`,
  `${X} is not withdrawn and we follow it.`,
  `${X} isn't withdrawn.`,
  `Supplier A holds ${Y}; we follow ${X}.`,
  `${Y} is out, but we follow ${X}.`,
  `Under ${X}, withdrawn consent is recorded.`,
  `We follow ${X} until ${X} is withdrawn.`,
  `We have not moved from ${X} to ${Y}.`,
  `Nothing replaces ${X}.`,
  `It is not true, whatever the supplier writes in the annex, that ${X} was withdrawn.`,
  `${X} was withdrawn, but we still follow it.`,
  `${X} non \u00e8 ritirata.`,
  `Withdrawn: the old travel policy. We follow ${X}.`,
  `We are ${X}-certified.`,
  `- We follow ${X}\n- Withdrawn: the old travel policy`,
  `standard: ${X}\nwithdrawn: false`,
  `{ "standard": "${X}", "withdrawn": false }`,
  `| ${X} | withdrawn | false |`,
  `Under ${X}, withdrawn-consent requests are recorded.`,
  `We moved from ${X} to \x01.`,
]) {
  test(`a finding: ${text}`, () => assert.deepEqual(verdict(text), [1, 1, 0]));
}

for (const text of [
  `${X} was withdrawn.`,
  `${X}\nwas withdrawn by its publisher.`,
  `**${X}** (withdrawn)`,
  `| ${X} | withdrawn | 2024 |`,
  `${X} (EX 2.0) is withdrawn.`,
  `From ${X} to\n${Y}.`,
  `${X} was replaced by ${Y}.`,
  `${Y}, which replaced ${X}, has other clause numbers.`,
  `${X} \u2192 ${Y}`,
  `${X} \u00e8 stata ritirata.`,
  `We do not keep old documents. ${X} was withdrawn.`,
]) {
  test(`named as old: ${JSON.stringify(text)}`, () => assert.deepEqual(verdict(text), [0, 0, 1]));
}

test('two citations on one line: the one that is a finding wins, in both orders', () => {
  assert.deepEqual(verdict(`We follow ${X}. ${X} was withdrawn.`), [1, 1, 0]);
  assert.deepEqual(verdict(`${X} was withdrawn. We follow ${X}.`), [1, 1, 0]);
});

test('a doubt too far away to be read is a finding', () => {
  assert.deepEqual(verdict(`It is not true ${'that the supplier writes in the annex '.repeat(20)}that ${X} was withdrawn.`), [1, 1, 0]);
});
