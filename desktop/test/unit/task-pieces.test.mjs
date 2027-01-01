/** The pieces of the task screens (slice F5), drawn without a browser. Texts, names and tasks here are invented. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';
import { translator } from '../../src/locales/index.mjs';
import { PALETTE } from '../../src/ui/palette.mjs';

const at = (name) => fileURLToPath(new URL(name, import.meta.url));
const from = (file) => JSON.stringify(at(file));
let directory;
let ui;

/** The pieces, the look and React in one script, so that there is one React and one context. */
const ENTRY = `
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { InterfaceContext } from ${from('../../src/ui/platform.mjs')};
import { lookFor } from ${from('../../src/ui/theme.mjs')};
export * from ${from('../../src/ui/task-pieces.jsx')};
export * from ${from('../../src/ui/theme/index.mjs')};
export const draw = (Piece, props, { width = 1280, language = 'en', dark = false, motion = false, translate } = {}) => {
  const platform = {
    semantics: ({ describedBy, language, data, level, controls, sweeping }) => ({ 'aria-describedby': describedBy, 'aria-level': level, 'aria-controls': controls, lang: language, dataSet: sweeping ? { sweeping: 'yes' } : data }),
    Radio: ({ id, checked }) => createElement('input', { type: 'radio', id, checked, readOnly: true }),
    Select: () => null, Icon: () => null, monospace: 'monospace', focus() {},
  };
  const look = lookFor({ dark, width, settings: { density: 'comfortable' }, less: { motion } });
  return renderToStaticMarkup(createElement(InterfaceContext.Provider, { value: { ...look, platform, t: translate, state: {} } }, createElement(Piece, props)));
};
`;

before(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'task-pieces-'));
  const entry = path.join(directory, 'entry.mjs');
  await writeFile(entry, ENTRY);
  const modules = [at('../../node_modules')];
  const bundle = await rolldown({ input: entry, platform: 'node', resolve: { alias: { 'react-native': 'react-native-web' }, modules: [...modules, 'node_modules'] }, transform: { define: { 'process.env.NODE_ENV': '"production"' } }, onLog: () => {} });
  await bundle.write({ file: path.join(directory, 'out.mjs'), format: 'esm', codeSplitting: false });
  await bundle.close();
  ui = await import(pathToFileURL(path.join(directory, 'out.mjs')).href);
});
after(() => rm(directory, { recursive: true, force: true }));

const draw = (piece, props, given = {}) => ui.draw(ui[piece], props, { translate: translator(given.language ?? 'en'), ...given });
const wordsOf = (markup) => [...markup.matchAll(/>([^<]+)</g)].map((m) => m[1].replaceAll('&quot;', '"').replaceAll('&#x27;', "'")).join('\n');
const count = (markup, pattern) => [...markup.matchAll(pattern)].length;
const HOSTILE = '<img src=x onerror=alert(1)> [click](javascript:alert(1))';

const STEPS = [['todo', 'done'], ['analysis', 'done'], ['development', 'wait'], ['merge', 'todo'], ['trial', 'todo']]
  .map(([id, state]) => ({ id, state, name: id.toUpperCase(), say: `say ${state}` }));

test('the strip is a named list in order, and each step says its name and where it is in words and in a sign', () => {
  const page = draw('TaskStrip', { steps: STEPS, label: 'The steps' });
  assert.match(page, /role="list"[^>]*aria-label="The steps"|aria-label="The steps"[^>]*role="list"/);
  assert.equal(count(page, /role="listitem"/g), STEPS.length);
  assert.match(wordsOf(page), /✓\nTODO\nsay done[\s\S]*3\nDEVELOPMENT\nsay wait\n4\nMERGE/);
  const signs = ['done', 'wait', 'run', 'stop', 'blind', 'todo'].map((state) => ui.signOf(state, 2));
  assert.deepEqual(signs, ['✓', '3', '3', '‖', '?', '3']);
});

test('a mark of an agent, of what is not known and of what is not enforced has a shape, a character and its word', () => {
  for (const language of ['en', 'it']) {
    const t = translator(language);
    for (const [sign, word, character] of [['agent', 'Agent', 'i'], ['not-known', t('plugins.unknown'), '?'], ['not-enforced', t('approvals.not-enforced'), '!']]) {
      const seen = wordsOf(draw('Sign', { sign, children: word }, { language }));
      assert.equal(seen, `${character}\n${word}`);
    }
  }
});

test('each state of a page has its own sign, title and words, and a failure is announced at once', () => {
  const drawn = Object.fromEntries(['loading', 'empty', 'error', 'offline', 'unknown'].map((kind) => [kind, draw('PageState', { id: kind, kind, title: `The ${kind}`, kept: 'Nothing changed.', children: 'Why it is so.' })]));
  for (const [kind, page] of Object.entries(drawn)) assert.match(wordsOf(page), new RegExp(`The ${kind}\\nWhy it is so\\.\\nNothing changed\\.`), kind);
  assert.match(drawn.loading, /aria-label="The loading"[^>]*role="progressbar"|role="progressbar"[^>]*aria-label="The loading"/, 'the bar has the name of what is being waited for');
  assert.doesNotMatch(drawn.loading, /aria-valuenow|%<|role="status"/, 'no amount is given when none is known, and the one live region is that of the frame');
  assert.match(drawn.error, /role="alert"/);
  assert.match(drawn.offline, /role="alert"/);
  for (const kind of ['empty', 'unknown', 'loading']) assert.doesNotMatch(drawn[kind], /role="(?:alert|status)"/);
  const signs = ['empty', 'error', 'offline', 'unknown'].map((kind) => wordsOf(drawn[kind]).split('\n')[0]);
  assert.deepEqual(signs, ['–', '✕', '!', '?'], 'no two states look alike without their colour');
});

test('a state can say its kind in a word beside the sign, so that it does not rest on a sign that is not read', () => {
  const page = draw('PageState', { id: 'e', kind: 'error', word: 'Not done', title: 'No answer' });
  assert.match(wordsOf(page), /✕\nNot done\nNo answer/);
});

test('a stopped step is neutral, as approved: it is no failure', () => {
  const { nodeHalt } = ui.taskStyles({ colour: (role) => role });
  assert.deepEqual([nodeHalt.backgroundColor, nodeHalt.borderColor], ['surface-neutral', 'border-neutral']);
  assert.ok(ui.PAIRS.some(([front, back]) => front === 'text-on-neutral' && back === 'surface-neutral'));
});

test('a box inside a page is a named group and no landmark of its own', () => {
  for (const page of [draw('WriteReview', { id: 'w', title: 'Write' }), draw('ByWhom', { id: 'b', title: 'Who', items: [] })]) {
    assert.match(page, /role="group"/);
    assert.doesNotMatch(page, /role="region"|<section/);
  }
});

test('less motion asked for, nothing moves from side to side', () => {
  const still = draw('PageState', { id: 'a', kind: 'loading', title: 'Reading' }, { motion: true });
  const moving = draw('PageState', { id: 'a', kind: 'loading', title: 'Reading' });
  assert.match(moving, /data-sweeping/);
  assert.doesNotMatch(still, /data-sweeping/);
});

test('a text of a task is shown as plain text only, and a long one is cut where the person is told', () => {
  const short = draw('LongText', { id: 'x', text: HOSTILE, more: 'Show all', less: 'Show less' });
  assert.doesNotMatch(short, /<img|href=|<a[ >]/);
  assert.match(short, /&lt;img src=x/);
  assert.doesNotMatch(short, /Show all/);
  const long = draw('LongText', { id: 'x', text: `${'a'.repeat(50)}END`, limit: 40, more: 'Show all', less: 'Show less' });
  assert.match(long, /aria-expanded="false"/);
  assert.match(wordsOf(long), new RegExp(`${'a'.repeat(40)}…\\nShow all`));
  assert.doesNotMatch(long, /END/);
  const near = draw('LongText', { id: 'x', text: `${'a'.repeat(90)}END`, from: 90, limit: 40, more: 'Show all', less: 'Show less' });
  assert.match(near, /id="x"[^>]*>…a{10}END</);
  assert.match(near, /Show all/);
  assert.deepEqual([ui.cutAt('abcdefghij', 4, 5), ui.cutAt('abcdefghij', 4, 9), ui.cutAt('abcdefghij', 4, 99), ui.cutAt('abcdefghij', 4, 3), ui.cutAt('abcdefghij', 4, 4), ui.cutAt('abcd', 4, 3)], ['…efgh…', '…ij', '…j', 'abcd…', '…defg…', null], 'from a little before the place, when the beginning does not reach it');
  assert.deepEqual([ui.cutAt('abc', 3), ui.cutAt('abcd', 3), ui.cutAt('ab😀d', 3)], [null, 'abc…', 'ab😀…']);
});

const ROWS = [{ key: 'a', cells: ['PRE-70 · Move a booking', 'In analysis'] }, { key: 'b', cells: [HOSTILE, 'To do'] }];

test('the list of tasks is a table with headers, and in a narrow window each row is a small card that names each value', () => {
  const wide = draw('TaskList', { label: 'Tasks', columns: ['Task', 'Step'], rows: ROWS });
  assert.match(wide, /role="table"/);
  assert.equal(count(wide, /role="columnheader"/g), 2);
  assert.equal(count(wide, /role="rowheader"/g), 2);
  assert.doesNotMatch(wide, /<img/);
  const narrow = draw('TaskList', { label: 'Tasks', columns: ['Task', 'Step'], rows: ROWS }, { width: 480 });
  assert.match(narrow, /aria-label="Tasks" role="table"|role="table"[^>]*aria-label="Tasks"/);
  assert.match(wordsOf(narrow), /Task\nPRE-70 · Move a booking\nStep\nIn analysis/);
  assert.match(narrow, /role="rowgroup"[^>]*position:absolute/);
});

test('a line has its title, a sentence under it and what can be done at its end', () => {
  const page = draw('Line', { title: HOSTILE, under: 'Stopped this morning.', end: 'Open' });
  assert.match(wordsOf(page), /Stopped this morning\.\nOpen/);
  assert.doesNotMatch(page, /<img/);
});

test('a table gives way to cards as soon as a column would be too thin for a mark and its words', () => {
  assert.deepEqual([[580, 4], [700, 4], [580, 3], [500, 3]].map(([width, columns]) => ui.tooNarrow(width, columns)), [true, false, false, true]);
});

const WRITE = {
  id: 'w', title: 'What will be written on the platform', what: 'Two fields, with your account.', columns: ['Field', 'Before', 'After'], unknown: 'Not known', blank: 'Nothing',
  rows: [{ key: 's', field: 'Status', before: 'To Do', after: 'In Progress' }, { key: 'o', field: 'Owner', before: null, after: '' }],
  adds: { title: 'It adds:', items: [HOSTILE] }, facts: [['To go back', 'Write the old value again.']], note: 'After the write the app reads again.',
};

test('a write is shown before and after, and a value nobody knows or an empty one is never a blank', () => {
  const page = draw('WriteReview', WRITE);
  assert.match(wordsOf(page), /Status\nTo Do\nIn Progress\nOwner\n\?\nNot known\nNothing/);
  assert.match(page, /<h3 [^>]*id="w-title"/);
  assert.match(wordsOf(page), /It adds:[\s\S]*To go back\nWrite the old value again\.\nAfter the write/);
  assert.doesNotMatch(page, /<img/);
  const done = draw('WriteReview', { ...WRITE, done: 'Read again: In Progress' });
  assert.match(wordsOf(done), /✓\nRead again: In Progress/);
  assert.doesNotMatch(done, /After the write the app reads again/);
});

test('who does a step is a mark with a word for an agent, a person, or what is missing', () => {
  const page = draw('ByWhom', { id: 'who', title: 'Who does this step', items: [{ key: 'a', kind: 'agent', word: 'Agent', say: 'Writes the draft.' }, { key: 'p', kind: 'person', word: 'Person', say: 'Reads it.' }, { key: 'm', kind: 'agent', word: 'Not known', missing: true, say: 'Nobody yet.' }], details: { title: 'Details', pairs: [['Writes the draft.', 'some-agent']] } });
  assert.match(wordsOf(page), /i\nAgent\nWrites the draft\.\n!\nPerson\nReads it\.\n\?\nNot known\nNobody yet\./);
  assert.match(page, /aria-expanded="false"/);
  assert.doesNotMatch(page, /some-agent/);
});

test('the facts of a task are newest first, and the older ones wait behind a button that counts them', () => {
  const items = [1, 2, 3, 4].map((n) => ({ key: String(n), when: `day ${n}`, title: `fact ${n}`, tone: 'info' }));
  const page = draw('Timeline', { items, first: 2, earlier: 'Show 2 earlier facts', none: 'No fact yet.' });
  assert.match(wordsOf(page), /fact 4[\s\S]*fact 3\nShow 2 earlier facts/);
  assert.doesNotMatch(page, /fact 2/);
  assert.equal(items[0].title, 'fact 1', 'the list that was given is not turned');
  assert.equal(wordsOf(draw('Timeline', { items: [], first: 2, none: 'No fact yet.' })), 'No fact yet.');
});

const TICKS = [{ id: 'a', label: 'The note', help: 'It stays here unless ticked.' }, { id: 'b', label: 'The picture' }];

test('a list to tick is a named group of check boxes, and a tick is a character and not a colour alone', () => {
  const page = draw('TickList', { id: 'send', label: 'What to send', items: TICKS, chosen: ['a'], onChange() {} });
  assert.match(page, /role="group"/);
  assert.equal(count(page, /role="checkbox"/g), 2);
  assert.match(page, /aria-checked="true"[\s\S]*✓[\s\S]*aria-checked="false"/);
  assert.equal(count(page, /✓/g), 1);
  assert.match(page, /aria-describedby="send-a-help"/);
  assert.equal(count(page, /tabindex="0"/g), 2);
});

test('ticking gives a new list and leaves the old one as it was', () => {
  const chosen = Object.freeze(['a']);
  assert.deepEqual(ui.toggled(chosen, 'b'), ['a', 'b']);
  assert.deepEqual(ui.toggled(chosen, 'a'), []);
});

test('each point to try has its choice, asks for a note only when the answer says so, and reads as a mark when closed', () => {
  const answers = [{ value: 'y', text: 'Yes', tone: 'success' }, { value: 'n', text: 'No', tone: 'danger', asks: true }, { value: 'u', text: 'Not tried', tone: 'unmeasured' }];
  const points = [{ id: 'c1', text: 'It moves.', how: 'Open and move.', answer: 'n', note: 'It did not.' }, { id: 'c2', text: 'It stays.', answer: 'u' }];
  const open = draw('Criteria', { name: 'try', points, answers, noteLabel: 'What did you see?', onAnswer() {}, onNote() {} });
  assert.equal(count(open, /role="radiogroup"/g), 2);
  assert.equal(count(open, /What did you see\?/g), 1);
  const closed = draw('Criteria', { name: 'try', points, answers, readOnly: true });
  assert.doesNotMatch(closed, /radiogroup|<input|<textarea/);
  assert.match(wordsOf(closed), /1\. It moves\.[\s\S]*✕\nNo\nIt did not\.\n2\. It stays\.\n\?\nNot tried/);
});

test('progress has its name, its value and words, and the words are not the bar alone', () => {
  const page = draw('Progress', { label: 'Tasks read', value: 30, max: 120, say: '30 of 120' });
  assert.match(page, /role="progressbar"/);
  assert.match(page, /aria-valuenow="30"/);
  assert.match(page, /aria-valuemax="120"/);
  assert.match(wordsOf(page), /Tasks read\n30 of 120/);
});

const luminance = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

test('the colours the new drawings add have contrast enough in every theme (WCAG 2.2, 1.4.3 and 1.4.11)', () => {
  assert.ok(ui.PAIRS.length >= 5);
  for (const [theme, roles] of Object.entries(PALETTE)) for (const [front, back, least] of ui.PAIRS) assert.ok(ratio(roles[front], roles[back]) >= least, `${theme} ${front} on ${back}: ${ratio(roles[front], roles[back]).toFixed(2)}, at least ${least}`);
});

test('a target of the list to tick is at least 24 high', () => {
  assert.ok(ui.taskStyles({ colour: () => 'red' }).tick.minHeight >= 24);
});

test('the preview asks for none of these pieces', async () => {
  const kit = await readFile(at('../../src/ui/kit.jsx'), 'utf8');
  assert.doesNotMatch(kit, /task-pieces|theme\/index/);
});
