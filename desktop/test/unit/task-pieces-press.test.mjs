/** The pieces of the task screens, pressed and measured (slice F5). test/native/mounted.mjs stands in for React. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';
import { translator } from '../../src/locales/index.mjs';

const at = (name) => fileURLToPath(new URL(name, import.meta.url));
const from = (file) => JSON.stringify(at(file));
let directory;
let ui;

const ENTRY = `
export * from ${from('../../src/ui/task-pieces.jsx')};
export * from ${from('../../src/ui/theme/index.mjs')};
export { lookFor } from ${from('../../src/ui/theme.mjs')};
export { mount, styleOf } from ${from('../native/mounted.mjs')};
export { platform as webPlatform } from ${from('../../src/web/platform.jsx')};
`;

before(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'task-pieces-press-'));
  const input = path.join(directory, 'entry.jsx');
  await writeFile(input, ENTRY);
  const mounted = at('../native/mounted.mjs');
  const alias = { 'react/jsx-runtime': mounted, react: mounted, 'react-native': mounted };
  const bundle = await rolldown({ input, platform: 'node', resolve: { alias, modules: [at('../../node_modules')] }, onLog: () => {} });
  await bundle.write({ file: path.join(directory, 'out.mjs'), format: 'esm', codeSplitting: false });
  await bundle.close();
  // The adapter of the window asks the system what the person wants less of, as soon as it is read.
  globalThis.window = { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) };
  ui = await import(pathToFileURL(path.join(directory, 'out.mjs')).href);
});
after(() => rm(directory, { recursive: true, force: true }));

const interfaceAt = (width = 1280) => ({
  ...ui.lookFor({ dark: false, width, settings: { density: 'comfortable' }, less: { motion: false } }),
  platform: { semantics: (given) => given, Radio: 'Radio', Select: 'Select', Icon: 'Icon', monospace: 'monospace', focus() {} },
  t: translator('en'),
  state: {},
});
const mount = (piece, props, width) => {
  const value = interfaceAt(width);
  return { ...ui.mount(ui[piece], props, value), styles: value.styles };
};
const role = (name) => (node) => node.props?.role === name;
const type = (name) => (node) => node.type === name;
const measure = (screen, predicate, width) => screen.find(predicate)[0].props.onLayout({ nativeEvent: { layout: { width } } });

const TICKS = [{ id: 'a', label: 'The note' }, { id: 'b', label: 'The picture', disabled: true }];

test('pressing a box gives the new list, each box has its name, and one that cannot be used cannot be pressed', () => {
  const given = [];
  const screen = mount('TickList', { id: 'send', label: 'What to send', items: TICKS, chosen: ['b'], onChange: (chosen) => given.push(chosen) });
  const boxes = screen.find(role('checkbox'));
  assert.deepEqual(boxes.map((box) => [box.props['aria-label'], Boolean(box.props.disabled)]), [['The note', false], ['The picture', true]]);
  boxes[0].props.onPress();
  assert.deepEqual(given, [['b', 'a']]);
});

test('side by side the boxes are pressed as well', () => {
  const given = [];
  const screen = mount('TickList', { id: 'row', label: 'Both', items: TICKS.map(({ id, label }) => ({ id, label })), chosen: ['a'], inRow: true, onChange: (chosen) => given.push(chosen) });
  for (const box of screen.find(role('checkbox'))) box.props.onPress();
  assert.deepEqual(given, [[], ['a', 'b']]);
});

test('the band of the next step is a region with the name that stands in it, and says why its button waits', () => {
  const screen = mount('NextBand', { id: 'go', title: 'The next step', say: 'Nothing yet.', why: 'First tick somebody.' });
  const [region] = screen.find(role('region'));
  const [name] = screen.find((node) => node.props?.id === region.props['aria-labelledby']);
  assert.equal(name.props.role, 'heading');
  assert.match(screen.words(), /The next step\nNothing yet\.\nFirst tick somebody\./);
  assert.equal(screen.find((node) => node.props?.id === 'go-why').length, 1);
});

test('a long text opens and closes again, and the button stays where it is', () => {
  const screen = mount('LongText', { id: 'x', text: `${'a'.repeat(50)}END`, limit: 40, more: 'Show all', less: 'Show less' });
  const button = () => screen.find(type('Pressable'))[0];
  const place = button().path;
  button().props.onPress();
  assert.match(screen.words(), /END\nShow less/);
  assert.equal(button().props['aria-expanded'], true);
  assert.equal(button().path, place);
  button().props.onPress();
  assert.doesNotMatch(screen.words(), /END/);
});

test('a long text that nobody could read is said to be not known', () => {
  const screen = mount('LongText', { id: 'x', text: null, more: 'Show all', less: 'Show less', unknown: 'Not known' });
  assert.equal(screen.words(), '?\nNot known');
});

const LIST = { label: 'Tasks', columns: ['Task', 'Step'], rows: ['a', 'b', 'c'].map((key) => ({ key, cells: [`task ${key}`, `step ${key}`] })) };

test('measured thin, a table turns into cards where it stands: nothing in it is made anew', () => {
  const screen = mount('TaskList', LIST);
  const tree = () => screen.find((node) => node.text?.startsWith('task ') || node.text?.startsWith('step ')).map((node) => node.path);
  const wide = tree();
  const roles = () => screen.find((node) => node.props?.role).map((node) => `${node.props.role} ${node.path}`);
  const before = roles();
  assert.doesNotMatch(screen.words(), /Task\ntask a/);
  measure(screen, role('table'), 300);
  assert.match(screen.words(), /Task\ntask a\nStep\nstep a/);
  assert.deepEqual(tree(), wide, 'the same places: what had the focus keeps it');
  assert.deepEqual(roles(), before);
  assert.equal(screen.find(role('table'))[0].props['aria-label'], 'Tasks', 'the cards have a name');
  const [head] = screen.find(role('rowgroup'));
  assert.equal(ui.styleOf(head).position, 'absolute', 'the headers are still read, and not seen twice');
  measure(screen, role('table'), 900);
  assert.doesNotMatch(screen.words(), /Task\ntask a/);
});

test('a list that is too long shows its beginning, says so, and shows the rest when asked', () => {
  const screen = mount('TaskList', { ...LIST, limit: 2, more: { say: '2 of 3 shown', show: 'Show all 3', less: 'Show fewer' } });
  const button = () => screen.find(type('Pressable'))[0];
  assert.equal(screen.find(role('rowheader')).length, 2);
  assert.match(screen.words(), /2 of 3 shown\nShow all 3/);
  const place = button().path;
  button().props.onPress();
  assert.equal(screen.find(role('rowheader')).length, 3);
  assert.equal(button().path, place);
  assert.equal(button().props['aria-expanded'], true);
  assert.match(screen.words(), /Show fewer/);
  assert.equal(mount('TaskList', { ...LIST, limit: 3 }).find(type('Pressable')).length, 0);
});

const STEPS = ['todo', 'analysis', 'development', 'merge', 'trial'].map((id, i) => ({ id, name: id, say: id, state: ['done', 'done', 'wait', 'todo', 'todo'][i] }));

test('the strip stands upright where it is measured thin, and says which step is the present one', () => {
  const screen = mount('TaskStrip', { steps: STEPS, label: 'The steps' });
  const upright = () => screen.find(role('listitem')).map((node) => [node.props.style].flat().includes(screen.styles.stepUpright));
  assert.deepEqual(upright(), STEPS.map(() => false));
  measure(screen, role('list'), 200);
  assert.deepEqual(upright(), STEPS.map(() => true));
  assert.deepEqual(screen.find(role('listitem')).map((node) => node.props.current), [undefined, undefined, 'step', undefined, undefined]);
});

test('where nobody knows how far a task was, no step is said to be the present one', () => {
  const unknown = STEPS.map((step) => ({ ...step, state: 'blind' }));
  const currents = (steps) => mount('TaskStrip', { steps, label: 'The steps' }).find(role('listitem')).map((node) => node.props.current);
  assert.deepEqual(currents(unknown), STEPS.map(() => undefined));
});

test('the window says the present step as a step, and the present page as a page', () => {
  const { semantics } = ui.webPlatform;
  assert.deepEqual(['step', true, undefined].map((current) => semantics({ current })['aria-current']), ['step', 'page', undefined]);
});

const ANSWERS = [{ value: 'y', text: 'Yes', tone: 'success' }, { value: 'n', text: 'No', tone: 'danger', asks: true }];
const POINTS = [{ id: 'c1', text: 'It moves.', answer: 'n' }, { id: 'c2', text: 'It stays.', answer: 'n' }];

test('the answer of a point and its note reach the screen, and each note has its own name', () => {
  const given = [];
  const screen = mount('Criteria', { name: 'try', points: POINTS, answers: ANSWERS, noteLabel: 'What did you see?', onAnswer: (...all) => given.push(['answer', ...all]), onNote: (...all) => given.push(['note', ...all]) });
  screen.find(type('Radio'))[0].props.onPick();
  const notes = screen.find(type('TextInput'));
  notes[1].props.onChangeText('seen');
  assert.deepEqual(given, [['answer', 'c1', 'y'], ['note', 'c2', 'seen']]);
  assert.deepEqual(notes.map((note) => note.props['aria-labelledby']), ['try-c1-label try-c1-note-label', 'try-c2-label try-c2-note-label']);
});

test('the bar of the progress is filled as far as the value, and never beyond its ends', () => {
  const filled = (value) => mount('Progress', { label: 'Read', value, max: 120, say: 'some' }).find(role('progressbar'))[0].children.map((part) => ui.styleOf(part).flexGrow);
  assert.deepEqual([30, -1, 500].map(filled), [[30, 90], [0, 120], [120, 0]]);
});

test('a line gives its title room of its own, and what stands at its end may wrap', () => {
  const screen = mount('Line', { title: 'A title', end: 'Open' });
  const [, title, end] = screen.find(type('View')).map(ui.styleOf);
  assert.ok(title.flexBasis >= 200 && title.flexShrink === 1 && title.minWidth === 0, JSON.stringify(title));
  assert.deepEqual([end.flexShrink, end.maxWidth, end.flexWrap], [1, '100%', 'wrap']);
});

test('what was read after a write is announced: its place is there before it has words', () => {
  const props = { id: 'w', title: 'Write' };
  assert.equal(mount('WriteReview', props).find(role('status')).length, 1);
  const [status] = mount('WriteReview', { ...props, done: 'Read again' }).find(role('status'));
  assert.equal(status.children.length, 1);
});

test('a fact with a tone says it in a word beside its sign', () => {
  const items = [{ key: '1', when: 'today', title: 'fact', tone: 'danger', word: 'Failed' }];
  assert.match(mount('Timeline', { items, first: 2, none: 'None' }).words(), /✕\nFailed\ntoday\nfact/);
});
