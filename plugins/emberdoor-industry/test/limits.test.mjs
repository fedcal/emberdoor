/** ROADMAP M132, REQ-CONS-IND-017: the list of industries with and without a pack is the one of the pages. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { INDUSTRY_FACTS } from '../../emberdoor-core/lib/industry-pack.mjs';
import { CHECK_NAMES } from '../lib/checks.mjs';
import { PLUGIN } from './helpers.mjs';

const REPO = path.resolve(PLUGIN, '..', '..');
const data = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'data', 'industries.json'), 'utf8'));
const packs = fs.readdirSync(path.join(PLUGIN, 'packs')).filter((f) => f.endsWith('.json')).map((f) => f.replace('.json', '')).sort();
const read = (...p) => fs.readFileSync(path.join(REPO, ...p), 'utf8');
const doc = read('plugins', 'emberdoor-industry', 'packs', 'INDUSTRY-PACK.md');

test('the packs of the folder are the ones of the list, and none of them is also in the other list', () => {
  assert.deepEqual(data.with, packs);
  assert.equal(packs.length, 14);
  assert.deepEqual(data.without.filter((w) => packs.includes(w.id)), []);
});
for (const [lang, heading] of [['en', '## Industries with no pack'], ['it', '## Settori senza pacchetto']]) {
  test(`the ${lang} limits page names every industry without a pack`, () => {
    const page = read('site', 'src', 'content', 'docs', lang, 'start', 'limits.md');
    const section = page.slice(page.indexOf(heading)).split('\n## ')[0].replace(/\s+/g, ' ');
    assert.ok(page.includes(heading));
    assert.deepEqual(data.without.filter((w) => !section.includes(w[lang])).map((w) => w.id), []);
    assert.match(section, /HIPAA/);
  });
}
test('the format page lists every fact and every check', () => {
  for (const [ns, names] of Object.entries(INDUSTRY_FACTS)) for (const n of names) assert.ok(doc.split('\n').some((l) => l.startsWith(`| \`${ns}.\``) && l.includes(`\`${n}\``)), `${ns}.${n}`);
  for (const c of CHECK_NAMES) assert.ok(doc.includes(`\`${c}\``), c);
});
