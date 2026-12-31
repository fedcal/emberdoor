/** dated-values-check (ROADMAP M112 and M114, REQ-CONS-FIN-003): a rate, a limit, a day or an article has a dated source beside it. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { statutoryValues } from '../lib/bound-text.mjs';

const SCRIPT = fileURLToPath(new URL('../scripts/dated-values-check.mjs', import.meta.url));
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'dated-')));
after(() => fs.rmSync(root, { recursive: true, force: true }));
const put = (name, text) => { const file = path.join(root, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, typeof text === 'string' || Buffer.isBuffer(text) ? text : JSON.stringify(text)); return name; };
put('.emberdoor/config.json', '{}');
put('books/ledger.csv', 'a,b\n');
const HASH = createHash('sha256').update('a,b\n').digest('hex');
const S1 = { id: 's1', publisher: 'Agency', url: 'https://example.com/rates', retrieved: '2026-12-01', expires: '2027-06-30' };
const paper = (text, more) => put('wp.json', {
  schema: 'workpaper.v1', producedBy: 'tax-preparer', id: 'vat-q4', engagement: null, department: 'emberdoor-tax', title: 'VAT', period: '2026-Q4', preparedOn: '2026-12-02', intendedUsers: ['self'],
  inputs: [{ path: 'books/ledger.csv', sha256: HASH }], sources: [S1], body: put('body.md', text), computed: [], limitations: [], reservedAct: null, reliance: 'internal-use-only',
  professionalReview: { required: false, reviewerRole: null, status: 'not-requested', reviewer: null, date: null, reviewerStatement: null }, ...more,
});
const run = (...args) => { const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: root, encoding: 'utf8', timeout: 30_000 }); return { code: r.status, text: `${r.stdout}${r.stderr}` }; };
const check = (text, more, on = '2026-12-31') => run(paper(text, more), '--on', on);

test('a rate with no reference exits 1 and prints its line; with a dated source it is 0, as review and never as pass', () => {
  const bare = check('# VAT\n\nThe rate is 22%.\n');
  assert.equal(bare.code, 1);
  assert.match(bare.text, /body\.md:3 .*22%/);
  for (const text of ['The rate is 22% [src:s1].', 'The rate is 22%. [src:s1]', 'The rate\nis 22%\n[src:s1].']) {
    const good = check(text);
    assert.equal(good.code, 0, text);
    assert.match(good.text, /review/);
    assert.doesNotMatch(good.text, /\bpass(ed)?\b/i);
  }
});

test('an expired source, one that is not listed and one with no last day exit 1 and are named', () => {
  assert.equal(check('The rate is 22% [src:s1].', {}, '2027-06-30').code, 0, 'the last day still counts');
  assert.match(check('The rate is 22% [src:s1].', {}, '2027-07-01').text, /s1.*expired/);
  assert.equal(check('The rate is 22% [src:s1].', {}, '2027-07-01').code, 1);
  assert.match(check('The rate is 22% [src:s9].').text, /s9.*not in the sources/);
  const { expires, ...open } = S1;
  assert.equal(expires, S1.expires);
  put('list.json', [open]);
  put('plain.md', 'The rate is 22% [src:s1].');
  const r = run('plain.md', '--sources', 'list.json', '--on', '2026-12-31');
  assert.equal(r.code, 1);
  assert.match(r.text, /s1.*expires/);
});

test('one reference does not cover the next sentence, nor the next row of a table', () => {
  assert.match(check('The rate is 22% [src:s1]. The limit is 85.000 €.').text, /85\.000 €/);
  const table = check('| Kind | Rate |\n|---|---|\n| Books | 4% [src:s1] |\n| Food | 10% |\n');
  assert.equal(table.code, 1);
  assert.match(table.text, /body\.md:4 .*10%/);
  assert.doesNotMatch(table.text, /body\.md:3 /);
});

test('a figure from the user\'s own file is marked with its fingerprint, in the row or in the heading row of the table', () => {
  assert.equal(check(`The margin was 31% [computed:${HASH.slice(0, 12)}].`).code, 0);
  assert.equal(check(`| Month | Share [computed:${HASH}] |\n|---|---|\n| 11 | 12% |\n| 12 | 14% |\n`).code, 0);
  const strange = check(`The margin was 31% [computed:${'0'.repeat(12)}].`);
  assert.equal(strange.code, 1);
  assert.match(strange.text, /no input/);
  assert.equal(check('The margin was 31% [computed].').code, 1, 'with no fingerprint it says nothing');
});

test('values are seen as people write them, in English and in Italian', () => {
  const seen = (text) => statutoryValues(text).map((v) => v.text);
  assert.deepEqual(seen('The limit is 85.000 €, before EUR 65,000 or $1,500.50 or 5 million euros.'), ['85.000 €', 'EUR 65,000', '$1,500.50', '5 million euros']);
  assert.deepEqual(seen('By 31/12/2026, 2027-03-16, 16 March 2027, March 16, 2027 or il 16 marzo 2027.'), ['31/12/2026', '2027-03-16', '16 March 2027', 'March 16, 2027', '16 marzo 2027']);
  assert.deepEqual(seen('See Article 226, art. 21, comma 2, § 164.312 and section 4.1.'), ['Article 226', 'art. 21', 'comma 2', '§ 164.312', 'section 4.1']);
  assert.deepEqual(seen('A rate of 5.5 per cent, or il 4 per cento.'), ['5.5 per cent', '4 per cento']);
  assert.deepEqual(seen('Keep records for 10 years, or per 5 anni, or within 30 days.'), ['10 years', '5 anni', '30 days']);
  assert.deepEqual(seen('Version 3.2 has 14 tests in 2 files, item 7.'), []);
});

test('code, links, comments and the days of the work itself are not statutory values', () => {
  const text = '---\ndate: 2026-01-01\n---\n<!-- 22% -->\nPrepared on 2026-12-02. See [the page](https://example.com/2026-12-24/22%25).\n\n```\nrate = 22%\n```\n\nUse `22%`.\n';
  assert.equal(check(text).code, 0);
});

test('could not measure: nothing to read, a binary, a document with no list of sources, a broken workpaper', () => {
  assert.equal(run().code, 2);
  assert.equal(run('none.json').code, 2);
  assert.equal(run('plain.md').code, 2);
  assert.equal(check(Buffer.from([0x50, 0, 1])).code, 2);
  assert.equal(check('').code, 2);
  assert.equal(run(paper('x', { body: 'none.md' })).code, 2);
  assert.equal(run(paper('x', { inputs: [] })).code, 2);
  put('none.json', '[]');
  assert.equal(run('plain.md', '--sources', 'none.json').code, 1, 'an empty list is a list: the value has no source');
});

test('a line of many digits does not stop the check', () => {
  const from = performance.now();
  statutoryValues('1,'.repeat(100_000));
  statutoryValues(`art. ${'1'.repeat(100_000)}`);
  assert.ok(performance.now() - from < 5_000);
});

test('a document with no such value is 0 and says that it found none', () => {
  const r = check('Nothing here has a number.');
  assert.equal(r.code, 0);
  assert.match(r.text, /no rate, amount, day or article/);
});

test('other currencies, short days, basis points and gg are seen; words that look like a currency are not', () => {
  const seen = (text) => statutoryValues(text).map((v) => v.text);
  assert.deepEqual(seen('Pay AUD 4.000.000, 300 CAD, PLN 12,50, 5 million SEK, ₹500 or 40 zł.'), ['AUD 4.000.000', '300 CAD', 'PLN 12,50', '5 million SEK', '₹500', '40 zł']);
  assert.deepEqual(seen('Entro il 31.12.26 o il 31/12/26, entro 30 gg, 5 pct, 50 basis points, 25 bps, 2 punti percentuali.'), ['31.12.26', '31/12/26', '30 gg', '5 pct', '50 basis points', '25 bps', '2 punti percentuali']);
  assert.deepEqual(seen('Try 3 times, see ALL 4 files of version 1.2.26 at 10.0.0.1.'), []);
});

test('a mark over one column says nothing about the others', () => {
  const r = check(`| Month | Share [computed:${HASH}] | VAT rate set by law |\n|---|---|---|\n| 11 | 12% | 22% |\n`);
  assert.equal(r.code, 1);
  assert.match(r.text, /22%/);
  assert.doesNotMatch(r.text, / 12%/);
});

test('the file behind a calculated figure is compared: changed or gone, the figure has no input', () => {
  const file = path.join(root, 'books/ledger.csv');
  const was = fs.readFileSync(file);
  const text = `The margin was 31% [computed:${HASH.slice(0, 12)}].`;
  assert.equal(check(text).code, 0);
  try {
    fs.appendFileSync(file, 'x');
    const r = check(text);
    assert.equal(r.code, 1);
    assert.match(r.text, /books\/ledger\.csv is not as it was/);
  } finally { fs.writeFileSync(file, was); }
});

test('a number beside the word of a rate, a threshold or a day, with no mark, is named and not measured', () => {
  for (const text of ['The threshold for small firms is 85000.', 'La soglia è 85.000.', 'The VAT rate is 22.', 'IVA 22, come per legge.', 'Entro il 31 si versa il saldo.', 'Interest, percentage: 4.5', '| Item | Threshold |\n|---|---|\n| Books | 85000 |']) {
    const r = check(text);
    assert.equal(r.code, 2, `${text}: ${r.text}`);
    assert.match(r.text, /could not measure: 1 number .*(?:85000|85\.000|22|31|4\.5)/);
  }
  assert.equal(check('The threshold is 85000 [src:s1].').code, 0, 'a mark stands beside it');
  assert.equal(check('The rate is 22%. The threshold is 85000.').code, 1, 'a finding wins');
});

test('a plain number is not a dated value: the check does not speak of it', () => {
  for (const text of ['The company has 412 vans.', 'The rate is 22% [src:s1]. The company has 412 vans.', '# 2. Method\n\nIn 2026 we used B2B data.\n', '| Item | Threshold |\n|---|---|\n| 412 vans | none |']) {
    const r = check(text);
    assert.equal(r.code, 0, `${text}: ${r.text}`);
    assert.doesNotMatch(r.text, /412|could not measure/);
  }
});
