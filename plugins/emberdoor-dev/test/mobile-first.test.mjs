/** Mobile first: the order of content, the static checks and the page behind one command (REQ-CRAFT-040 to -047). */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findBrowser } from '../skills/check-rendered-page/scripts/browser.mjs';
import { extractDeclarations } from '../skills/design-tokens/scripts/check-token-contrast.mjs';
import { checkFile, main } from '../skills/design-mobile-first/scripts/check-mobile.mjs';
import { judgeOrder, main as checkOrder, readOrder } from '../skills/design-mobile-first/scripts/check-content-order.mjs';

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'mobile');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-mobile-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
let n = 0;
const folder = (files) => { const root = path.join(dir, `r${n += 1}`); for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), text); } return root; };
const run = async (...args) => { const lines = []; const code = await main(args, { log: (l) => lines.push(l), error: (l) => lines.push(l) }); return { code, all: lines.join('\n') }; };
const fixture = (f) => fs.readFileSync(path.join(FIXTURES, f), 'utf8');
const skip = findBrowser({}).error ? 'no browser on this machine' : false;

describe('a field that asks for the wrong keyboard or cannot fill itself', () => {
  for (const [file, line, rules] of [['plain.html', 3, ['keyboard', 'autofill']], ['Form.jsx', 3, ['keyboard', 'autofill']], ['Form.vue', 3, ['keyboard', 'autofill']], ['Form.svelte', 2, ['keyboard', 'autofill']], ['form.component.ts', 4, ['keyboard', 'autofill']]]) {
    test(`an email field in ${file} is found on its line, and the right one beside it is not`, () => {
      const r = checkFile(file, fixture(`fields/${file}`));
      assert.deepEqual(r.findings.map((f) => [f.line, f.rule]), rules.map((rule) => [line, rule]), JSON.stringify(r.findings));
    });
  }
  test('an attribute that is computed is "cannot tell", never a pass', () => {
    const r = checkFile('Form.jsx', fixture('fields/Form.jsx'));
    assert.deepEqual(r.unsure.map((u) => u.line), [5]);
  });
  for (const [what, field, rules] of [
    ['a telephone', '<input name="phone">', ['keyboard', 'autofill']],
    ['a code sent by message', '<input name="otp" type="text">', ['keyboard', 'autofill']],
    ['a postal code', '<input id="postalCode" type="text">', ['autofill']],
    ['an address', '<input name="street_address">', ['autofill']],
    ['a quantity', '<input name="quantity" type="text">', ['keyboard']],
    ['twin: a code done right', '<input name="otp" inputmode="numeric" autocomplete="one-time-code">', []],
    ['twin: an IP address is not a home', '<input name="ip-address" type="text">', []],
    ['twin: a name nobody can place', '<input name="nickname">', []],
    ['twin: hidden fields and checkboxes', '<input type="hidden" name="email"><input type="checkbox" name="email">', []],
  ]) test(what, () => assert.deepEqual(checkFile('a.html', field).findings.map((f) => f.rule), rules));
});

describe('styles that work against a small screen', () => {
  test('each is reported with its line, and each twin is not', () => {
    const r = checkFile('bad.scss', fixture('bad.scss'));
    assert.deepEqual(r.findings.map((f) => [f.line, f.rule]).sort((a, b) => a[0] - b[0]), [[4, 'base-undone'], [12, 'full-height'], [15, 'safe-area']], JSON.stringify(r.findings, null, 1));
    assert.deepEqual(r.queries, { min: 1, max: 1, both: 0, container: 0 });
  });
  test('range queries, container queries and styles inside a component file are read', () => {
    const css = '.a{width:50%}@media (width <= 600px){.a{width:100%}}@container card (min-width: 400px){.a{color:red}}@media (400px <= width <= 800px){.b{color:red}}';
    const r = checkFile('a.vue', `<template>\n<p>x</p>\n</template>\n<style>\n${css}\n</style>`);
    assert.deepEqual(r.findings.map((f) => [f.line, f.rule]), [[5, 'base-undone']]);
    assert.deepEqual(r.queries, { min: 0, max: 1, both: 1, container: 1 });
  });
  test('the full-height class of Tailwind CSS is found, with its twin', () => {
    assert.deepEqual(checkFile('a.html', '<main class="flex min-h-screen">').findings.map((f) => f.rule), ['full-height']);
    assert.deepEqual(checkFile('a.html', '<main class="min-h-screen min-h-dvh">').findings, []);
  });
  test('the shared reader keeps its lines and resolves nested rules only when asked', () => {
    const css = '.a {\n  color: red;\n  &:hover,\n  .b { color: blue; }\n}';
    assert.deepEqual(extractDeclarations(css, { lines: true, nest: true }).map((d) => [d.line, d.selector]), [[2, '.a'], [4, '.a:hover, .a .b']]);
    assert.deepEqual(Object.keys(extractDeclarations(css)[0]), ['selector', 'conditions', 'name', 'value']);
  });
});

describe('the command', () => {
  const clean = { 'src/a.css': '.a{width:100%}' };
  test('findings have path:line and exit 1, also with no page', async () => {
    const r = await run(folder({ 'src/s.scss': fixture('bad.scss') }));
    assert.equal(r.code, 1);
    assert.match(r.all, /FINDING {2}base-undone {2}src\/s\.scss:4/);
    assert.match(r.all, /1 from the small side, 1 from the large side/);
  });
  test('a declared convention makes undone bases advice', async () => {
    const root = folder({ 'a.css': '.a{width:50%}@media (max-width:600px){.a{width:100%}}' });
    assert.equal((await run(root)).code, 1);
    const r = await run(root, '--large-first', 'an operations room with wall screens');
    assert.equal(r.code, 2, 'the page is still not measured');
    assert.match(r.all, /ADVICE .*base-undone/);
  });
  test('with no page, or no browser, the source is checked, the rest reads "not measured" and the exit is 2', async () => {
    const none = await run(folder(clean));
    assert.equal(none.code, 2);
    assert.match(none.all, /source: 1 file\(s\)/);
    const r = await run(folder(clean), '--page', path.join(FIXTURES, 'targets.html'), '--browser', '/nonexistent');
    assert.equal(r.code, 2, r.all);
    assert.match(r.all, /source: 1 file\(s\)/);
    assert.match(r.all, /NOT MEASURED {2}target size and reflow: could not measure/);
  });
  test('an empty folder and a folder that is not there are not a pass', async () => {
    assert.equal((await run(folder({ 'readme.txt': 'x' }))).code, 2);
    assert.equal((await run(path.join(dir, 'nowhere'))).code, 2);
  });
  test('with a page, target size and reflow are measured by the same command', { skip }, async () => {
    const r = await run(folder(clean), '--page', path.join(FIXTURES, 'sideways.html'), '--out', path.join(dir, 'out'));
    assert.equal(r.code, 1, r.all);
    assert.match(r.all, /sideways-scroll .*div#offer/);
    const page = folder({ 'p.html': '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>t</title><p>Words</p>' });
    const ok = await run(folder(clean), '--page', path.join(page, 'p.html'), '--out', path.join(dir, 'out2'));
    assert.equal(ok.code, 0, ok.all);
  });
});

describe('the order of content', () => {
  const record = (rows) => `# Order\n\n## Home\n\n| # | Content | Why here | On a phone |\n|---|---|---|---|\n${rows.map((r) => `| ${r.join(' | ')} |`).join('\n')}\n`;
  const good = [['1', 'What we bake today', 'people come to see if there is bread left', 'shown'], ['2', 'Opening hours', 'the second thing they ask by phone', 'shown'], ['3', 'Photo wall', 'for people who already decided', 'hidden: the link "Photos" under the hours']];
  const tags = (rows) => judgeOrder(readOrder(record(rows))).map((l) => l.split('  ')[0]);
  test('a complete record has no finding', () => assert.deepEqual(tags(good), []));
  for (const [tag, at, cell, value] of [['NO REASON', 0, 2, ''], ['NO REASON', 0, 2, 'important'], ['NO WAY', 2, 3, 'hidden'], ['NO PHONE', 1, 3, ''], ['LAYOUT', 1, 1, 'Left column with hours'], ['ORDER', 1, 0, '4'], ['TWICE', 1, 1, 'What we bake today'], ['NO CONTENT', 1, 1, 'TBD']]) {
    test(`${tag} for ${JSON.stringify(value)}`, () => assert.deepEqual(tags(good.map((r, i) => (i === at ? r.map((c, j) => (j === cell ? value : c)) : r))), [tag]));
  }
  test('no record is exit 2, a record with a hole is 1, a whole one is 0', () => {
    assert.equal(checkOrder([path.join(dir, 'none.md')]), 2);
    const root = folder({ 'good.md': record(good), 'bad.md': record([['1', 'Bread', '', 'shown']]), 'empty.md': '# Order\n' });
    assert.deepEqual(['good', 'bad', 'empty'].map((f) => checkOrder([path.join(root, `${f}.md`)])), [0, 1, 2]);
  });
});

describe('fields and bars that the first version misread', () => {
  const one = (html, file = 'a.html') => checkFile(file, html);
  for (const [what, field, rules] of [
    ['Italian: telephone', '<input name="telefono">', ['keyboard', 'autofill']], ['Italian: mail', '<input name="posta_elettronica">', ['keyboard', 'autofill']], ['Italian: post code', '<input name="cap" type="text">', ['autofill']],
    ['Italian: a quantity', '<input id="quantità" type="text">', ['keyboard']], ['Italian: a code', '<input name="codiceVerifica">', ['keyboard', 'autofill']],
    ['Spanish: mail', '<input name="correo">', ['keyboard', 'autofill']], ['French: telephone', '<input aria-label="Téléphone">', ['keyboard', 'autofill']], ['German: post code', '<input name="plz">', ['autofill']],
    ['twin: an address of a computer', '<input name="indirizzo_ip" type="text">', []],
  ]) test(what, () => assert.deepEqual(one(field).findings.map((f) => f.rule), rules));
  test('a field that is a component is "cannot tell", unless it says everything itself', () => {
    const r = one('<TextField name="email" />\n<Input name="phone" type="tel" autoComplete="tel" />\n<TextField name="nickname" />\n<ion-input name="email"></ion-input>\n', 'A.tsx');
    assert.deepEqual([r.findings.length, r.unsure.map((u) => u.line), r.fields], [0, [1, 4], 4]);
    assert.match(r.unsure[0].text, /component TextField/);
  });
  test('100VH in capitals', () => assert.deepEqual(checkFile('a.css', '.a { height: 100VH }').findings.map((f) => f.rule), ['full-height']));
  test('a bar at the top edge matters only when the page asks for the whole screen', async () => {
    const css = '.top { position: sticky; top: 0 }\n.skip { position: fixed; top: 0 }\n';
    const without = await run(folder({ 'a.css': css, 'a.html': '<meta name="viewport" content="width=device-width">' }));
    assert.doesNotMatch(without.all, /FINDING/, without.all);
    assert.match(without.all, /2 bar\(s\) at the top edge.*viewport-fit=cover/);
    assert.match(without.all, /a\.css:1 .*\.top[\s\S]*a\.css:2 .*\.skip/);
    const cover = await run(folder({ 'a.css': css, 'a.html': '<meta name="viewport" content="width=device-width, viewport-fit=cover">' }));
    assert.equal(cover.all.match(/fixed to the top edge/g)?.length, 2, cover.all);
    const bottom = await run(folder({ 'a.css': '.tabs { position: fixed; bottom: 0 }\n' }));
    assert.match(bottom.all, /fixed to the bottom edge.*viewport-fit=cover/);
  });
});
