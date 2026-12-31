/** REQ-CONS-STRAT-040: four parts that do not mix, and evidence that can be opened. */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { project } from './helpers.mjs';

const ITEM = '- Half of the schools have no budget line (S2, https://example.org/2025/report, published 2025-06, read 2026-12-31).';
const BRIEF = `# Answer to the consultation\n\n## 1. Question\n\nQ3. Should schools share data?\n\n## Evidence\n\n${ITEM}\n\n## Position\n\nWe ask for one format.\n\n## What is not known\n\nNobody asked the parents.\n`;
const run = (text) => project({ files: { 'b.md': text } }).script('brief-lint.mjs', 'b.md');
const rules = (r) => r.findings.map((f) => f.rule);

test('a brief with its four parts passes, in English and in Italian', () => {
  assert.deepEqual([run(BRIEF).code, run(BRIEF).findings], [0, []]);
  const it = BRIEF.replace('1. Question', 'Domanda').replace('## Evidence', '## Prove').replace('## Position', '## Posizione').replace('What is not known', 'Che cosa non si sa');
  assert.deepEqual([run(it).code, run(it).findings], [0, []]);
});

test('a missing part, an empty one, evidence with no source or one date', () => {
  assert.deepEqual(rules(run(BRIEF.replace('## Position', '## Thoughts'))), ['part-missing']);
  assert.deepEqual(rules(run(BRIEF.replace('Nobody asked the parents.', ''))), ['part-empty']);
  assert.deepEqual(rules(run(BRIEF.replace(ITEM, '- Everybody knows it.'))), ['evidence-without-source']);
  assert.match(run(BRIEF.replace(', read 2026-12-31', '')).findings[0].message, /lacks two dates/, 'the year in the link is no date');
});

test('what a law requires is a quotation in the evidence, or it is refused', () => {
  assert.deepEqual(rules(run(BRIEF.replace('We ask', 'The regulation requires consent. We ask'))), ['says-what-a-law-requires']);
  assert.deepEqual(rules(run(BRIEF.replace('We ask', 'La legge impone il consenso. We ask'))), ['says-what-a-law-requires']);
  const quoted = '- "The regulation requires that consent is given" (S1, https://example.org/law, published 2016-04-27, read 2026-12-31).';
  assert.deepEqual(rules(run(BRIEF.replace(ITEM, `${ITEM}\n${quoted}`))), []);
});

test('nothing to read is 2', () => {
  assert.equal(run('no headings here').code, 2);
  assert.equal(run('').code, 2);
  assert.equal(project({}).script('brief-lint.mjs', 'b.md').code, 2);
});
