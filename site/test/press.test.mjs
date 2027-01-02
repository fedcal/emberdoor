// The press sheet says what the repository says, in both languages, and stays a draft until it is complete.
// Run: node --test site/test/press.test.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { DESCRIPTIONS, named, sheet, SUPPLIED, waiting } from '../../brand/source/press.mjs';
import { html, markdown, readFacts } from '../scripts/brand/sheet.mjs';
import { PRODUCT_NAMES } from '../../plugins/emberdoor-core/lib/names.mjs';

const facts = readFacts(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'));
const made = { version: '0.9.8', released: '2020-02-03', plugins: 777, pluginsOn: '2020-02-05', gates: 888, gatesOn: '2020-02-06', tests: { passed: 999, failed: 5, date: '2020-02-04', platform: 'Plan 9' } };
const words = (s, lang) => named(s, lang).trim().split(/\s+/).length;
// Every name before the present one. Read from names.mjs, which a rename leaves alone.
const formerNames = new RegExp(PRODUCT_NAMES.slice(0, -1).join('|'), 'i');

for (const lang of ['en', 'it']) {
  const page = markdown(sheet(lang, facts), { order: 9, base: '/docs/' });
  test(`${lang}: the descriptions keep their length`, () => {
    const { line, short, long } = DESCRIPTIONS[lang];
    assert.ok(words(line, lang) <= 25, `line: ${words(line, lang)}`); assert.ok(words(short, lang) >= 40 && words(short, lang) <= 50, `short: ${words(short, lang)}`); assert.ok(words(long, lang) >= 135 && words(long, lang) <= 150, `long: ${words(long, lang)}`);
  });
  test(`${lang}: no name is left to fill and no address is invented`, () => {
    for (const text of [page, html(sheet(lang, facts), lang)]) { assert.doesNotMatch(text, /\{\w+\}|undefined|\[object/); assert.doesNotMatch(text.replaceAll(SUPPLIED.contact[lang], ''), /[\w.]+@[\w-]+\.\w|mailto:/); assert.doesNotMatch(text, /[®™]/); }
  });
  test(`${lang}: the old name is nowhere in the words`, () => {
    const read = html(sheet(lang, facts), lang).replace(/<a href="[^"]*"/g, '<a').replace(/\/plugins\/[\w-]+/g, ''); assert.doesNotMatch(read, formerNames); });
  test(`${lang}: every figure follows the repository`, () => {
    const text = markdown(sheet(lang, made), { order: 9, base: '/docs/' }); for (const value of ['0.9.8', '2020', '777', '888', '999', 'Plan 9']) assert.ok(text.includes(value), value);
    const told = /newer than|più recente della/; assert.doesNotMatch(text, told); assert.match(markdown(sheet(lang, { ...made, version: '0.3.4' }), { order: 9, base: '/docs/' }), told);
  });
  test(`${lang}: what is missing is visible, and keeps the page a draft`, () => {
    const missing = Object.values(SUPPLIED).filter((v) => v === undefined).length; const mark = lang === 'it' ? 'Da completare' : 'To be supplied';
    assert.equal(page.split(mark).length - 1, missing); assert.equal(/^draft: true$/m.test(page), waiting().length > 0);
  });
}
test('both languages have the same parts', () => { const shape = (l) => sheet(l, facts).blocks.map((b) => `${Object.keys(b)[0]}${b.list?.length ?? b.table?.[1].length ?? ''}`); assert.deepEqual(shape('it'), shape('en')); });
