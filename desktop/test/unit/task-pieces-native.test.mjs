/** The pieces of the task screens ask React Native for nothing it lacks (slice F5): test/native/react-native.mjs throws. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';

const at = (name) => fileURLToPath(new URL(name, import.meta.url));
const from = (file) => JSON.stringify(at(file));
let directory;
let draw;

const ENTRY = `
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { InterfaceContext } from ${from('../../src/ui/platform.mjs')};
import { lookFor } from ${from('../../src/ui/theme.mjs')};
import * as pieces from ${from('../../src/ui/task-pieces.jsx')};
export const draw = (name, props, width) => {
  const platform = { semantics: () => ({}), Radio: () => null, Select: () => null, Icon: () => null, monospace: 'monospace', focus() {} };
  const look = lookFor({ dark: true, width, settings: { density: 'compact' }, less: { motion: false } });
  return renderToStaticMarkup(createElement(InterfaceContext.Provider, { value: { ...look, platform, t: (key) => key, state: {} } }, createElement(pieces[name], props)));
};
`;

before(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'task-pieces-native-'));
  const input = path.join(directory, 'entry.jsx');
  await writeFile(input, ENTRY);
  const alias = { 'react-native': at('../native/react-native.mjs') };
  const bundle = await rolldown({ input, platform: 'node', resolve: { alias, modules: [at('../../node_modules')] }, onLog: () => {} });
  await bundle.write({ file: path.join(directory, 'out.mjs'), format: 'esm', codeSplitting: false });
  await bundle.close();
  ({ draw } = await import(pathToFileURL(path.join(directory, 'out.mjs')).href));
});
after(() => rm(directory, { recursive: true, force: true }));

const STATES = ['loading', 'empty', 'error', 'offline', 'unknown'].map((kind) => ['PageState', { id: kind, kind, title: kind, word: kind, kept: 'kept', actions: 'act' }]);
const rows = [{ key: 'a', cells: ['one', 'two'] }];
const PIECES = [
  ['TaskStrip', { label: 'l', steps: [{ id: 'a', name: 'a', say: 'b', state: 'stop' }, { id: 'b', name: 'b', say: 'c', state: 'todo' }] }],
  ['Sign', { sign: 'agent', children: 'Agent' }],
  ...STATES,
  ['LongText', { id: 'x', text: 'abcdef', limit: 2, more: 'm', less: 'l' }],
  ['Line', { title: 't', under: 'u', end: 'e' }],
  ['NextBand', { id: 'n', title: 't', say: 's', why: 'w', children: null }],
  ['TaskList', { label: 'l', columns: ['a', 'b'], rows, limit: 0 }],
  ['WriteReview', { id: 'w', title: 't', columns: ['a', 'b', 'c'], rows: [{ key: 'k', field: 'f', before: null, after: '' }], adds: { title: 'a', items: ['i'] }, facts: [['a', 'b']], done: 'd', unknown: 'u', blank: 'b' }],
  ['ByWhom', { id: 'b', title: 't', items: [{ key: 'a', kind: 'agent', word: 'w', say: 's' }], details: { title: 'd', pairs: [['a', 'b']] } }],
  ['Timeline', { items: [{ key: 'a', when: 'w', title: 't', text: 'x' }, { key: 'b', when: 'w', title: 't', tone: 'info', word: 'w' }], first: 1, earlier: 'e', none: 'n' }],
  ['TickList', { id: 's', label: 'l', items: [{ id: 'a', label: 'a', help: 'h', disabled: true }], chosen: ['a'] }],
  ['TickList', { id: 'r', label: 'l', items: [{ id: 'a', label: 'a' }, { id: 'b', label: 'b' }], chosen: [], inRow: true }],
  ['Criteria', { name: 'n', points: [{ id: 'c', text: 't', how: 'h', answer: 'n' }], answers: [{ value: 'n', text: 'No', tone: 'danger', asks: true }], noteLabel: 'n' }],
  ['Progress', { label: 'l', value: 1, max: 2, say: 's' }],
];

test('every piece is drawn by the strict stand-in, wide and narrow', () => {
  for (const [name, props] of PIECES) for (const width of [1280, 480]) assert.doesNotThrow(() => draw(name, props, width), `${name} ${props.kind ?? ''} ${width}`);
});
