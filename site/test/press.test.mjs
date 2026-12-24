// The press sheet says what the repository says, in both languages, and stays a draft until it is complete.
// Run: node --test site/test/press.test.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { DESCRIPTIONS, named, sheet, SUPPLIED, waiting } from '../../brand/source/press.mjs';
import { html, markdown, readFacts } from '../scripts/brand/sheet.mjs';

const facts = readFacts(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'));
const made = { version: '0.9.8', released: '2020-02-03', plugins: 777, gates: 888, tests: { passed: 999, failed: 5, date: '2020-02-04', platform: 'Plan 9' } };
const words = (s) => named(s).trim().split(/\s+/).length;

for (const lang of ['en', 'it']) {
  const page = markdown(sheet(lang, facts), 9);
  test(`${lang}: the descriptions keep their length`, () => {
    const { line, short, long } = DESCRIPTIONS[lang];
    assert.ok(words(line) <= 25, `line: ${words(line)}`); assert.ok(words(short) >= 40 && words(short) <= 50, `short: ${words(short)}`); assert.ok(words(long) >= 135 && words(long) <= 150, `long: ${words(long)}`);
  });
  test(`${lang}: no name is left to fill and no address is invented`, () => {
    for (const text of [page, html(sheet(lang, facts), lang)]) { assert.doesNotMatch(text, /\{\w+\}|undefined|\[object/); assert.doesNotMatch(text, /[\w.]+@[\w-]+\.\w|mailto:/); assert.doesNotMatch(text, /[®™]/); }
  });
  test(`${lang}: every figure follows the repository`, () => {
    const text = markdown(sheet(lang, made), 9); for (const value of ['0.9.8', '2020', '777', '888', '999', 'Plan 9']) assert.ok(text.includes(value), value);
  });
  test(`${lang}: what is missing is visible, and keeps the page a draft`, () => {
    const missing = Object.values(SUPPLIED).filter((v) => v === undefined).length; const mark = lang === 'it' ? 'Da completare' : 'To be supplied';
    assert.equal(page.split(mark).length - 1, missing); assert.equal(/^draft: true$/m.test(page), waiting().length > 0);
  });
}
test('both languages have the same parts', () => { const shape = (l) => sheet(l, facts).blocks.map((b) => `${Object.keys(b)[0]}${b.list?.length ?? b.table?.[1].length ?? ''}`); assert.deepEqual(shape('it'), shape('en')); });
