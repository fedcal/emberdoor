/** What is pressed, in each of its states, and the one bar of a loading (ui/loading.jsx), drawn without a browser. The sentences are invented. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';
import { CONTROL, MOTION, NO_MOTION, TYPE, WAIT } from '../../src/ui/look.mjs';
import { composite, contrastRatio, parseCssColor } from '../../../plugins/emberdoor-dev/skills/design-tokens/scripts/check-token-contrast.mjs';

const at = (name) => fileURLToPath(new URL(name, import.meta.url));
const from = (file) => JSON.stringify(at(file));
let directory;
let ui;

const ENTRY = `
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { InterfaceContext } from ${from('../../src/ui/platform.mjs')};
import { lookFor } from ${from('../../src/ui/theme.mjs')};
export * from ${from('../../src/ui/loading.jsx')};
export * from ${from('../../src/ui/controls.jsx')};
export { default as Home } from ${from('../../src/parts/project/screen.jsx')};
export { lookFor };
/** Stands in for the web adapter, which needs a window. */
const platform = {
  semantics: ({ working, sweeping }) => ({ 'aria-busy': working, 'aria-disabled': working, dataSet: sweeping ? { sweeping: 'yes' } : undefined }),
  Icon: ({ size }) => createElement('svg', { width: size, height: size }),
};
export const draw = (Piece, props, { motion = false, state = {} } = {}) => {
  const look = lookFor({ dark: false, width: 1280, settings: { density: 'comfortable' }, less: { motion } });
  return renderToStaticMarkup(createElement(InterfaceContext.Provider, { value: { ...look, platform, t: (key) => key, state, session: {} } }, createElement(Piece, props)));
};
`;

before(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'loading-'));
  const entry = path.join(directory, 'entry.mjs');
  await writeFile(entry, ENTRY);
  const bundle = await rolldown({ input: entry, platform: 'node', resolve: { alias: { 'react-native': 'react-native-web' }, modules: [at('../../node_modules'), 'node_modules'] }, transform: { define: { 'process.env.NODE_ENV': '"production"' } } });
  await bundle.write({ file: path.join(directory, 'out.mjs'), format: 'esm', codeSplitting: false });
  await bundle.close();
  ui = await import(pathToFileURL(path.join(directory, 'out.mjs')).href);
});
after(() => rm(directory, { recursive: true, force: true }));

const draw = (piece, props, given) => ui.draw(ui[piece], props, given);
const rgb = (value) => parseCssColor(value).rgb;
const count = (markup, pattern) => [...markup.matchAll(pattern)].length;
const bar = (markup) => /<div[^>]*role="progressbar"[^>]*>/.exec(markup)?.[0];

test('a loading says what is going on, and its bar has the same words as its name', () => {
  const page = draw('Loading', { title: 'Reading the list' });
  assert.match(page, />Reading the list</);
  assert.equal(count(page, /role="progressbar"/g), 1);
  assert.match(bar(page), /aria-label="Reading the list"/);
});

test('an amount is shown only when both numbers are true', () => {
  assert.match(bar(draw('Bar', { label: 'Files', value: 3, max: 12, say: '3 of 12' })), /aria-valuemin="0"[^>]*aria-valuemax="12"[^>]*aria-valuenow="3"[^>]*aria-valuetext="3 of 12"/);
  for (const given of [{}, { value: 3 }, { max: 12 }, { value: 0, max: 0 }, { value: NaN, max: 12 }, { value: 3, max: Infinity }]) {
    assert.doesNotMatch(bar(draw('Bar', { label: 'Files', ...given })), /aria-value/, JSON.stringify(given));
  }
  assert.match(bar(draw('Bar', { label: 'Files', value: 15, max: 12 })), /aria-valuenow="12"/, 'never beyond the end');
});

test('with less motion the bar is still, in equal pieces that do not look like an amount', () => {
  assert.equal(count(draw('Bar', { label: 'Files' }), /data-sweeping/g), 1);
  const still = draw('Bar', { label: 'Files' }, { motion: true });
  assert.doesNotMatch(still, /data-sweeping|aria-value/);
  assert.equal(count(still, /<div/g), 1 + WAIT.still);
});

test('the shape of what arrives is not read out, and does not move', () => {
  for (const of of ['lines', 'cards', 'tiles']) {
    const shape = draw('Shape', { of });
    assert.match(shape, /^<div[^>]*aria-hidden="true"/, of);
    assert.doesNotMatch(shape, /data-sweeping|role=/, of);
  }
});

test('a button that works keeps its words, says that it works, and has one sign only', () => {
  for (const icon of [undefined, 'M0 0h9']) {
    const given = { children: 'Read', starts: 'a.command', icon };
    const [rest, working] = [[], ['a.command']].map((going) => draw('Button', given, { state: { working: going } }));
    for (const page of [rest, working]) assert.match(page, />Read</);
    assert.deepEqual([count(rest, /<svg/g), count(rest, /role="progressbar"/g)], [icon ? 1 : 0, 0]);
    assert.equal(count(working, /role="progressbar"/g), 1, 'the turning sign, in the place of the icon when there is one');
    assert.match(working, /aria-busy="true"/);
    assert.match(working, /aria-hidden="true"[^>]*><div[^>]*role="progressbar"/, 'the sign is not read: the button says it');
  }
});

test('no page draws a loading of its own: a turning sign is only in a button', async () => {
  const files = (await readdir(at('../../src'), { recursive: true })).filter((name) => /\.(?:jsx|mjs)$/.test(name));
  const own = [];
  for (const name of files) if (/ActivityIndicator|role="progressbar"/.test(await readFile(at(`../../src/${name}`), 'utf8'))) own.push(name.replaceAll('\\', '/'));
  assert.deepEqual(own.sort(), ['ui/controls.jsx', 'ui/loading.jsx']);
});

/** The looks a person can have: both themes, each also with more contrast. */
const looks = () => [false, true].flatMap((dark) => [false, true].map((contrast) => [`${dark ? 'dark' : 'light'}${contrast ? ', more contrast' : ''}`, ui.lookFor({ dark, width: 1280, settings: { density: 'comfortable' }, less: { contrast } })]));
const KINDS = [['primary', 'text-on-accent'], ['secondary', 'text-default'], ['danger', 'text-on-danger']];

test('every kind of button answers to the pointer and to the press with a step that is seen, and its words stay readable', () => {
  for (const [name, { styles, colour }] of looks()) for (const [kind, words] of KINDS) {
    const [rest, over, down] = ['', 'Over', 'Down'].map((state) => rgb(styles[`${kind}${state}`].backgroundColor));
    for (const [state, fill, before] of [['over', over, rest], ['down', down, over]]) {
      assert.ok(contrastRatio(fill, before) >= 1.15, `${name} ${kind} ${state} ${contrastRatio(fill, before)}`);
      assert.ok(contrastRatio(rgb(colour(words)), fill) >= 4.5, `${name} ${kind} ${state} words ${contrastRatio(rgb(colour(words)), fill)}`);
    }
  }
});

test('links, the menu and the foot answer too, and their words stay readable on what is behind them', () => {
  for (const [name, { styles, colour }] of looks()) for (const state of ['linkOver', 'linkDown']) {
    const { alpha, rgb: ink } = parseCssColor(styles[state].backgroundColor);
    for (const surface of ['surface-default', 'surface-raised', 'surface-overlay', 'surface-sunken']) {
      const behind = rgb(colour(surface));
      const fill = composite(ink, alpha, behind);
      assert.ok(contrastRatio(fill, behind) >= 1.15, `${name} ${state} ${surface} ${contrastRatio(fill, behind)}`);
      for (const words of ['text-default', 'text-link']) assert.ok(contrastRatio(rgb(colour(words)), fill) >= 4.5, `${name} ${state} ${words} on ${surface} ${contrastRatio(rgb(colour(words)), fill)}`);
    }
  }
  for (const [name, { styles }] of looks()) for (const style of ['linkOver', 'linkDown', 'navOver', 'navDown', 'navCurrentOver', 'footOver', 'footDown']) assert.ok(styles[style], `${name} ${style}`);
});

test('a control keeps its size under the pointer: nothing beside it moves', () => {
  const SIZES = /^(?:border\w*Width|padding|margin|width|height|min|max|flex|transform|fontSize|fontWeight)/;
  for (const [name, { styles }] of looks()) for (const style of ['primaryOver', 'primaryDown', 'secondaryOver', 'secondaryDown', 'dangerOver', 'dangerDown', 'linkOver', 'linkDown', 'navOver', 'navDown', 'footOver', 'footDown']) {
    assert.deepEqual(Object.keys(styles[style]).filter((key) => SIZES.test(key)), [], `${name} ${style}`);
  }
});

test('the icon of a button is a little larger than its letters, and the sign of work leaves the width as it was', () => {
  const ratio = CONTROL.buttonIcon / TYPE.label.size;
  assert.ok(ratio >= 1.1 && ratio <= 1.4, `${ratio}`);
  assert.ok(CONTROL.iconSide < CONTROL.side && CONTROL.iconGap >= 6);
  const [[, { styles }]] = looks();
  assert.equal(2 * styles.withBusy.paddingHorizontal + CONTROL.busy + CONTROL.iconGap, 2 * CONTROL.side);
  assert.ok(styles.withBusy.paddingHorizontal >= 8, 'the sign does not touch the edge');
  assert.equal(styles.icon.flexShrink, 0, 'an icon is not squeezed when the words take more lines');
});

test('on Home only the two buttons that the work starts from have an icon', () => {
  const settings = { language: 'en' };
  const withIcon = (state) => [...draw('Home', {}, { state: { settings, working: [], ...state } }).matchAll(/<button[^>]*id="([^"]+)"[^>]*>(.*?)<\/button>/g)].filter(([, , inside]) => inside.includes('<svg')).map(([, id]) => id);
  assert.deepEqual(withIcon({ project: null }), ['choose']);
  const project = { name: 'payments', path: '/work/payments' };
  assert.deepEqual(withIcon({ project }), ['run-doctor'], 'the button that changes the folder has none');
});

test('the bar of a loading is seen on its track and on what is around it (WCAG 2.2, 1.4.11)', () => {
  assert.ok(WAIT.height >= 8 && WAIT.part > 0 && WAIT.part < 1 && WAIT.still > 2);
  for (const [name, { styles }] of looks()) {
    const lit = rgb(styles.waitLit.backgroundColor);
    assert.ok(contrastRatio(lit, rgb(styles.waitBar.backgroundColor)) >= 3, `${name} ${contrastRatio(lit, rgb(styles.waitBar.backgroundColor))}`);
  }
});

test('the change is gradual, at once when nothing may move, and the hand is only on what can be pressed', async () => {
  const css = await readFile(at('../../src/web/base.css'), 'utf8');
  assert.ok(MOTION.quick > 0 && MOTION.quick < MOTION.normal && MOTION.normal <= 300);
  assert.deepEqual([NO_MOTION.quick, NO_MOTION.normal, NO_MOTION.sweep], [0, 0, 0]);
  const rule = /\[role='button'\][^{]*\{ transition: ([^}]*)\}/.exec(css)[1];
  for (const changed of ['background-color', 'border-color', 'box-shadow']) assert.match(rule, new RegExp(`${changed} var\\(--normal\\)`));
  assert.match(css, /\[aria-disabled='true'\] \{ cursor: default; \}/);
});
