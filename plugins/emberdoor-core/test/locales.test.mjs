// M104 (REQ-ECCS-019, REQ-K410E-022): the locale check. 0 the same, 1 a difference, 2 could not measure.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from './bounded-spawn.mjs';
import { PLUGIN, cleanUp, temp } from './fixtures/orchestration.mjs';

after(cleanUp);

/** Writes `{ 'en.json': object or text }` and checks the folder. */
function check(files, ...args) {
  const dir = temp('locales');
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), typeof content === 'string' || Buffer.isBuffer(content) ? content : JSON.stringify(content));
  }
  return run(dir, dir, ...args);
}
function run(cwd, ...args) {
  const r = spawnSync(process.execPath, [path.join(PLUGIN, 'bin', 'emberdoor.mjs'), 'locales', 'check', ...args], { cwd, encoding: 'utf8', env: { ...process.env, EMBERDOOR_PROJECT_DIR: cwd } });
  return { code: r.status, out: r.stdout + r.stderr };
}

test('the same keys in every language: 0, and what was not checked is said', () => {
  const r = check({ 'en.json': { a: 'Save', b: { c: 'Hi {name}' } }, 'it.json': { a: 'Salva', b: { c: 'Ciao {name}' } } }, '--source', 'en');
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /it: 2 of 2 keys/);
  assert.match(r.out, /Unicode form: not checked/);
});

test('a key missing in one language: 1, with the language, the file and the key', () => {
  const r = check({ 'en.json': { a: 'x', b: { c: 'y' } }, 'it.json': { a: 'x1' }, 'fr.json': { a: 'x2', b: { c: 'y2' } } }, '--source', 'en');
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /it\.json: b\.c is missing/);
  assert.ok(!r.out.includes('fr.json: '));
});

test('an unreadable file: 2, even beside a missing key', () => {
  for (const broken of ['{"a": ', Buffer.from([0x7b, 0x22, 0x61, 0x22, 0x3a, 0x22, 0xff, 0xfe, 0x22, 0x7d]), '["a"]', '{"a": 1, "a": 2']) {
    const r = check({ 'en.json': { a: 'x' }, 'it.json': broken, 'fr.json': {} }, '--source', 'en');
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /it\.json cannot be read/);
    assert.match(r.out, /fr\.json: a is missing/);
  }
});

test('nothing to compare is 2: no source, no other language, no text in the source, a format it does not read, a wrong call', () => {
  assert.equal(check({ 'it.json': { a: 'x' } }, '--source', 'en').code, 2);
  assert.equal(check({ 'en.json': { a: 'x' } }, '--source', 'en').code, 2);
  assert.equal(check({ 'en.json': {}, 'it.json': {} }, '--source', 'en').code, 2);
  const po = check({ 'en.po': 'msgid "a"', 'it.po': 'msgid "a"' }, '--source', 'en');
  assert.equal(po.code, 2);
  assert.match(po.out, /it\.po/);
  assert.equal(check({ 'en.json': { a: 'x' }, 'it.json': { a: 'x' } }).code, 2);
  assert.equal(check({ 'en.json': { a: 'x' }, 'it.json': { a: 'x' } }, '--source', 'en', '--form', 'NFX').code, 2);
});

test('a language that is named and is not there is 2; a file that is no language is named and left out', () => {
  const files = { 'en.json': { a: 'x' }, 'it.json': { a: 'y' }, 'app.json': { other: 1 } };
  const r = check(files, '--source', 'en');
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /left out: app\.json/);
  assert.equal(check(files, '--source', 'en', '--target', 'it,de').code, 2);
});

test('placeholders that differ, in braces, double braces, printf and inside ICU plurals; the text itself is never printed', () => {
  const pairs = [
    ['{count} files', '{conteggio} file', /\{count\}/],
    ['Hi {{ name }}', 'Ciao {{nome}}', /name/],
    ['%s of %d', '%s', /%d/],
    ['{n, plural, one {# file of {owner}} other {# files of {owner}}}', '{n, plural, one {# file} other {# file}}', /owner/],
  ];
  for (const [en, it, said] of pairs) {
    const r = check({ 'en.json': { k: en }, 'it.json': { k: it } }, '--source', 'en');
    assert.equal(r.code, 1, `${en}\n${r.out}`);
    assert.match(r.out, said);
    assert.ok(!r.out.includes(' files') && !r.out.includes('Ciao'), r.out);
  }
  assert.equal(check({ 'en.json': { k: '100% sure, {a} then {b}' }, 'it.json': { k: 'sicuro al 100%, {b} e poi {a}' } }, '--source', 'en').code, 0);
});

test('plural forms follow the language: Polish needs few and many, Japanese does not need one', () => {
  const en = { item_one: '{{count}} item', item_other: '{{count}} items' };
  const pl = check({ 'en.json': en, 'pl.json': { item_one: '{{count}} a', item_other: '{{count}} b' }, 'ja.json': { item_other: '{{count}} c' } }, '--source', 'en');
  assert.equal(pl.code, 1);
  assert.match(pl.out, /pl\.json: item_few is missing/);
  assert.match(pl.out, /pl\.json: item_many is missing/);
  assert.ok(!pl.out.includes('ja.json: '), pl.out);
  const icu = check({ 'en.json': { k: '{n, plural, one {a} other {b}}' }, 'pl.json': { k: '{n, plural, one {a} other {b}}' } }, '--source', 'en');
  assert.match(icu.out, /pl\.json: k has no plural form few, many/);
});

test('the Unicode form is checked when it is chosen', () => {
  const files = { 'en.json': { k: 'x' }, 'it.json': { k: 'perche\u0301' } };
  assert.equal(check(files, '--source', 'en').code, 0);
  const r = check(files, '--source', 'en', '--form', 'NFC');
  assert.equal(r.code, 1);
  assert.match(r.out, /it\.json: k is not in NFC/);
  assert.equal(check(files, '--source', 'en', '--form', 'NFD').code, 0);
});

test('one folder for each language, ARB files with their notes, and a key that is only in the target', () => {
  const folders = check({ 'en/common.json': { a: 'x' }, 'en/shop.json': { b: 'y' }, 'it/common.json': { a: 'x', old: 'z' } }, '--source', 'en');
  assert.equal(folders.code, 1);
  assert.match(folders.out, /it\/shop\.json is missing/);
  assert.match(folders.out, /it\/common\.json: old is not in the source/);
  const arb = check({ 'app_en.arb': { '@@locale': 'en', hi: 'Hi {n}', '@hi': { description: 'greeting' } }, 'app_it.arb': { '@@locale': 'it', hi: 'Ciao {n}' } }, '--source', 'en');
  assert.equal(arb.code, 0, arb.out);
});

test('--record keeps a check-result.v1 with the same verdict', () => {
  const dir = temp('locales-record');
  fs.mkdirSync(path.join(dir, '.emberdoor'));
  fs.mkdirSync(path.join(dir, 'l'));
  fs.writeFileSync(path.join(dir, 'l', 'en.json'), '{"a":"x"}');
  fs.writeFileSync(path.join(dir, 'l', 'it.json'), '{}');
  const r = run(dir, 'l', '--source', 'en', '--record');
  assert.equal(r.code, 1, r.out);
  const file = fs.readdirSync(path.join(dir, '.emberdoor', 'blackboard'), { recursive: true }).find((f) => f.endsWith('.json'));
  const kept = JSON.parse(fs.readFileSync(path.join(dir, '.emberdoor', 'blackboard', file), 'utf8'));
  assert.deepEqual([kept.schema, kept.status, kept.exitCode], ['check-result.v1', 'fail', 1]);
});

test('a real tree it was not written for: every English page of this site has its Italian one', (t) => {
  const docs = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'site', 'src', 'content', 'docs');
  if (!fs.existsSync(docs)) return t.skip('installed without the site');
  const r = run(temp('locales-site'), docs, '--source', 'en');
  assert.equal(r.code, 0, r.out.slice(0, 2000));
  assert.match(r.out, /pages, compared by name only/);
});
