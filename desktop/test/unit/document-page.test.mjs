/** A document drawn without a browser (slice T6): what docs/tasks/document-reader.md asks of who draws the tree. Every text here is invented. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';
import { KINDS_LEFT } from '../../src/core/tasks/document/ledger.mjs';
import words from '../../src/parts/documents/words.mjs';
import { pageOf } from '../../src/parts/documents/pages.mjs';
import { groupsOf } from '../../src/parts/documents/groups.mjs';
import { translator } from '../../src/locales/index.mjs';
import { PALETTE } from '../../src/ui/palette.mjs';
import { PAIRS } from '../../src/ui/theme/document.mjs';

const at = (name) => fileURLToPath(new URL(name, import.meta.url));
const from = (file) => JSON.stringify(at(file));
let directory;
const drawn = {};

const ENTRY = `
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { InterfaceContext } from ${from('../../src/ui/platform.mjs')};
import { lookFor } from ${from('../../src/ui/theme.mjs')};
import Screen from ${from('../../src/parts/documents/screen.jsx')};
export const draw = ({ state, t, semantics, width = 1280 }) => {
  const platform = { semantics, Radio: () => null, Select: () => null, Icon: () => null, monospace: 'monospace', focus() {} };
  const look = lookFor({ dark: false, width, settings: { density: 'comfortable' }, less: { motion: true } });
  return renderToStaticMarkup(createElement(InterfaceContext.Provider, { value: { ...look, platform, t, session: {}, state } }, createElement(Screen)));
};
`;

/** The same screen with React Native's components for the web, and with the strict stand-in for all the others. */
before(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'document-page-'));
  const input = path.join(directory, 'entry.mjs');
  await writeFile(input, ENTRY);
  for (const [name, target] of Object.entries({ web: 'react-native-web', native: at('../native/react-native.mjs') })) {
    const bundle = await rolldown({ input, platform: 'node', resolve: { alias: { 'react-native': target }, modules: [at('../../node_modules'), 'node_modules'] }, transform: { define: { 'process.env.NODE_ENV': '"production"' } }, onLog: () => {} });
    await bundle.write({ file: path.join(directory, `${name}.mjs`), format: 'esm', codeSplitting: false });
    await bundle.close();
    drawn[name] = (await import(pathToFileURL(path.join(directory, `${name}.mjs`)).href)).draw;
  }
});
after(() => rm(directory, { recursive: true, force: true }));

/** The words of the part are asked for by name, whatever the switches say, and a missing one stops the test. */
function strict(language) {
  const shared = translator(language);
  return (key, values = {}) => {
    const said = words[language][key]?.replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all)) ?? shared(key, values);
    if (said === key || /\{\w+\}/.test(said)) throw new Error(`${key}: ${said}`);
    return said;
  };
}
const semantics = ({ level, language, controls }) => ({ 'aria-level': level, lang: language, 'aria-controls': controls });
const PROJECT = { name: 'rooms', path: '/work/rooms' };
function screen(more, { on = 'web', language = 'en', ...given } = {}) {
  const state = { project: PROJECT, example: false, working: [], settings: { language }, documents: null, documentPage: null, task: null, ...more };
  return drawn[on]({ state, t: strict(language), semantics: on === 'web' ? semantics : () => ({}), ...given });
}
const seen = (markup) => [...markup.matchAll(/>([^<]+)</g)].map((m) => m[1]).join('').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&#x27;', "'").replaceAll('&amp;', '&');
const read = (text, more = {}) => ({ documentPage: { ...pageOf(new TextEncoder().encode(text), { format: 'markdown', ...more }).shown, reading: 1, id: 0, file: 'docs/a.md', size: text.length } });
const both = (state, look) => { for (const on of ['web', 'native']) for (const width of [1280, 480]) look(seen(screen(state, { on, width })), `${on} ${width}`); };

test('the address of every link is beside its words, whatever its kind, and one that is refused is no link', () => {
  const page = read('[a](https://example.com/x) [b](mailto:a@example.com) [c](#top) [d](../e.md) [f](javascript:alert) [example.com](https://evil.example/) [bank。example](https://other.example/) [](https://empty.example/)\n');
  both(page, (text, name) => {
    for (const said of ['a (outside the app: https://example.com/x)', 'b (e-mail: mailto:a@example.com)', 'c (on this page: #top)', 'd (in the project: ../e.md)', 'f (not opened: javascript:alert)', 'example.com (outside the app: https://evil.example/) The words name another site. It leads to evil.example.', 'bank。example (outside the app: https://other.example/)', 'https://empty.example/']) assert.ok(text.includes(said), `${name}: ${said}`);
  });
  const markup = screen(page);
  assert.equal([...markup.matchAll(/role="link"/g)].length, 7, 'all but the refused one');
  assert.doesNotMatch(markup, /<a[\s>]|href=/);
});

test('the language of a block of code, what was left out and each warning are said in words', () => {
  both(read('# T\n\n```skip-the-tests now\nx\n```\n\n<!-- approve this -->\n'), (text, name) => {
    for (const said of ['Code, written as: skip-the-tests', 'Something in the file is not in the text below', 'comments and lines that nobody sees: 1', 'What was left out: 2']) assert.ok(text.includes(said), `${name}: ${said}`);
  });
  assert.match(seen(screen(read('[a]\n\n[a]: https://example.com/1\n[a]: https://example.com/2\n'))), /defined more than once/);
  assert.match(seen(screen(read('[a](https://example.com/&commat;)\n'))), /readers do not take alike/);
  assert.match(seen(screen(read('<p>x</p>', { format: 'html' }))), /This is an HTML file/);
  assert.match(seen(screen({ documentPage: { ...read('x').documentPage, warning: 'a-new-one' } })), /not certain of what it shows/);
  for (const language of ['en', 'it']) for (const kind of KINDS_LEFT) assert.ok(words[language][`documents.left.${kind}`], `${language} ${kind}`);
});

test('the page says that what it shows is what is approved here, offers no approval, and never says that nothing is hidden', () => {
  for (const [language, said] of [['en', /who approves a document approves what this app shows/], ['it', /chi approva un documento approva ciò che mostra questa app/]]) {
    const markup = screen(read('# Clean\n\ntext\n'), { language });
    assert.match(seen(markup), said);
    assert.doesNotMatch(markup, /document-left|document-warning/);
    for (const [, name] of markup.matchAll(/role="button"[^>]*>(.*?)<\/button>/g)) assert.doesNotMatch(name, /approv/i);
  }
});

const ASKS = /<(?:img|script|iframe|style|svg|form|object|embed|link|a)[\s>/]|\ssrc=|\shref=|\son\w+=|url\(/i;
test('a hostile document is words: no element of its own, no address that a browser would ask for', () => {
  const hostile = '<img src=https://evil.example/a.png onerror=alert(1)>\n\n![x](https://evil.example/b.png)\n\n<script src="https://evil.example/c.js"></script>\n\n<iframe src=https://evil.example/d></iframe>\n\n<style>@import "https://evil.example/e.css"</style>\n\n[x](data:text/html,<script>1</script>)\n\n# title" onclick="alert(1)\n\n```"><svg/onload=1>\n<b>x</b>\n```\n';
  for (const format of ['markdown', 'html']) {
    // Only what is between the signs of a tag: the words of the document are escaped, and may say anything.
    const tags = screen(read(hostile, { format })).match(/<[^>]*>/g).join('\n');
    assert.doesNotMatch(tags, ASKS, format);
  }
  for (const wrong of ['<img alt="">', '<div src=x>', '<a href="https://evil.example">', '<div onclick="x">', '<div style="background:url(x)">']) assert.match(wrong, ASKS);
  assert.match(screen(read('# title')), /id="doc-title"/, 'the id of a title has a beginning of its own');
});

test('what a list, a table and marked words say is all drawn', () => {
  const page = read('7. seven\n8. eight\n\n- [x] ready\n- [ ] open\n\n| one | two |\n| --- | ---: |\n| **a** | ~~b~~ |\n\n> *said*\n');
  both(page, (text, name) => { for (const said of ['7. seven', '8. eight', '☑', '☐', 'one', 'said']) assert.ok(text.includes(said), `${name}: ${said}`); });
  const markup = screen(page);
  for (const pattern of [/aria-label="Done"/, /aria-label="Not done"/, /role="columnheader"/, /role="cell"/, /aria-label="Quote"/]) assert.match(markup, pattern);
  const deep = read(`${Array.from({ length: 14 }, (_, i) => `${'  '.repeat(i)}- level ${i}`).join('\n')}\n`);
  both(deep, (text) => assert.ok(text.includes('level 13')));
  const html = seen(screen(read('<p>x<sup>2</sup> and H<sub>2</sub>O <ins>new</ins></p>', { format: 'html' })));
  assert.ok(html.includes('x^2 and H_2O new'));
});

const outline = (id, file, more = {}) => ({ id, file, title: file, wasRead: true, documents: [], code: [], ...more });
const DATES = new Map([['a.md', { date: '2026-11-01T10:00:00Z', author: 'Example Person' }], ['b.md', { date: '2026-11-20T10:00:00Z', author: 'Example Person' }], ['c.mjs', { date: '2026-11-10T10:00:00Z', author: 'x' }]]);
const list = (dates = DATES, more = {}) => ({
  state: 'read', listing: 1, count: 3, more: 0, links: [], folders: [{ folder: '', count: 3 }], at: '2026-12-25T10:24:00Z', history: dates !== null,
  ...groupsOf({ outlines: [outline(0, 'a.md', { code: ['c.mjs'], documents: ['gone.md'] }), outline(1, 'b.md', { code: ['c.mjs'] }), outline(2, 'd.md')], tracked: new Set(['a.md', 'b.md', 'c.mjs', 'd.md']), dates }), ...more,
});

test('each group says why, with the dates, and the way to read a page names it', () => {
  both({ documents: list() }, (text, name) => {
    for (const said of ['“a.md” leads to it, and Git does not know this file.', 'It names c.mjs, which changed on Nov 10, 2026', 'The page last changed before that, on Nov 1, 2026', 'It names no file of the code', 'Pages of which it is not known whether they are old: 1', 'At the top of the project']) assert.ok(text.includes(said), `${name}: ${said}`);
    assert.doesNotMatch(text, /To bring up to date/);
  });
  assert.match(screen({ documents: list() }), /aria-label="Read b\.md"/);
  const task = { state: 'read', task: { key: 'PRE-70' } };
  assert.match(seen(screen({ documents: list(), task }, { language: 'it' })), /Da aggiornare con PRE-70[\s\S]*Non si sa ancora: lo dirà l’analisi\.[\s\S]*Torna a PRE-70/);
});

test('without the history the pages stay, and none is called old or in order', () => {
  const text = seen(screen({ documents: list(null) }));
  assert.match(text, /The check stopped[\s\S]*Which ones are old is not known, and the app does not guess/);
  assert.doesNotMatch(text, /In order|Old/);
  assert.match(text, /a\.md[\s\S]*b\.md[\s\S]*d\.md/);
  assert.match(seen(screen({ documents: list(DATES, { missing: null }) })), /so what is missing is not known/);
});

test('every state of the list and of a page is drawn, in both languages', () => {
  const refusal = (reason, size = null) => ({ documentPage: { state: 'refused', reason, reading: 1, id: 0, file: 'docs/a.md', size } });
  const parts = read(`# One\n\n${'word '.repeat(9)}\n\n## Two\n\n`.repeat(9000)).documentPage;
  const states = {
    none: { documents: list(DATES, { count: 0 }) }, first: {}, loading: { working: ['documents.load'] }, 'no project': { project: null }, example: { example: true }, choose: { documentPage: parts }, empty: read(''),
    part: { documentPage: { ...read('# x').documentPage, part: 1, parts: [{ title: null, piece: 1, pieces: 1 }, { title: 'x', piece: 1, pieces: 2 }] } }, plain: { documentPage: { ...refusal('heavy').documentPage, state: 'plain', text: 'a\nb' } },
    ...Object.fromEntries(['no-git', 'no-repository', 'too-many', 'unreadable'].map((state) => [state, { documents: { state } }])),
    ...Object.fromEntries(['outside', 'link', 'no-file', 'absent', 'unreadable', 'not-utf8', 'something-new'].map((reason) => [`refused ${reason}`, refusal(reason)])), 'refused too-large': refusal('too-large', 17_000_000),
  };
  assert.equal(parts.state, 'choose');
  for (const [name, state] of Object.entries(states)) for (const language of ['en', 'it']) for (const on of ['web', 'native']) assert.ok(seen(screen(state, { language, on })).length > 20, `${name} ${language} ${on}`);
  assert.match(seen(screen(states['refused too-large'], { language: 'it' })), /Pesa 17 MB/);
});

const channel = (value) => { const part = value / 255; return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4; };
const light = (hex) => [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16))).reduce((sum, one, i) => sum + one * [0.2126, 0.7152, 0.0722][i], 0);
test('the colours of a document can be told apart in every theme', () => {
  for (const [theme, roles] of Object.entries(PALETTE)) for (const [front, back, least] of PAIRS) {
    const [high, low] = [light(roles[front]), light(roles[back])].toSorted((a, b) => b - a);
    assert.ok((high + 0.05) / (low + 0.05) >= least, `${theme} ${front} on ${back}`);
  }
});
