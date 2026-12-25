/** The figures of the agents, brand/source/figures: every movement has a reason, and every state is told without one. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PALETTE } from '../../../brand/source/palette.mjs';
import { desk, face, figureStyle, marksOf, MOVEMENTS, portrait, poseAfter, sheet, STATES, TRADES, tradeOf, walkAfter } from '../../../brand/source/figures/index.mjs';
import { cleanPreferences, defaultPreferences, isMoving } from '../../src/core/preferences.mjs';
import { LOOKS } from '../../../brand/source/figures/people.mjs';

const at = (name) => fileURLToPath(new URL(`../../../${name}`, import.meta.url));
const SOURCE = at('brand/source/figures');
/** Drawn before their agent is joined. Once it is, the line can go; a figure of nobody else is accepted. */
const AWAITED = ['emberdoor-dev:typescript-engineer'];
const SHIPPED = readdirSync(at('plugins')).flatMap((plugin) => {
  const folder = at(`plugins/${plugin}/agents`);
  return existsSync(folder) ? readdirSync(folder).filter((file) => file.endsWith('.md')).map((file) => `${plugin}:${file.slice(0, -3)}`) : [];
});
const INTERFACE = readFileSync(at('docs/requirements/app-tasks-interfaces.md'), 'utf8');
const EVENTS = JSON.parse(/"kind": \{ "enum": (\["ready"[^\]]+\])/.exec(INTERFACE)[1]);
const SEATS = [...INTERFACE.matchAll(/"kind": \{ "const": "(seat-\w+)" \}/g)].map(([, kind]) => kind);
const KINDS = [...EVENTS, ...SEATS];
const AGENTS = [...new Set([...SHIPPED, ...AWAITED])];
/** These concern a phase or a run, and no worker. */
const OF_NO_WORKER = ['ready', 'phase-ended', 'run-ended'];
const THEMES = { dark: '[data-look=dark]', hc: '[data-look=hc]', 'hc-dark': '[data-look=hc-dark]' };
const CSS = figureStyle({ themes: THEMES });
const SEATED = Object.keys(STATES).filter((state) => state !== 'empty');
/** The rules of each movement, and what is left without them: the still poses. */
const groups = Object.fromEntries([...CSS.matchAll(/\/\* ([\w-]+) \*\/([\s\S]*?)(?=\n\/\*|\n\[data-motion)/g)].map(([, name, rules]) => [name, rules]));
const STILL = Object.values(groups).reduce((css, rules) => (rules ? css.replace(rules, '') : css), CSS);
const withoutKeyframes = (css) => css.replace(/@keyframes [\w-]+\{(?:[^{}]*\{[^{}]*\})*\}/g, '');
const KIB = 1024;
const SINCE = '2026-12-25T10:12:03Z';

test('every agent of the plugins has a figure, and no figure is of an agent that is neither there nor awaited', () => {
  assert.ok(SHIPPED.length > 0);
  assert.deepEqual(AGENTS.filter((agent) => !tradeOf(agent)), []);
  assert.deepEqual(Object.keys(TRADES).sort(), AGENTS.map((agent) => agent.split(':')[1]).sort());
});

test('in a department no two agents have the same face', () => {
  const faces = Object.values(TRADES).map(({ department, look }) => `${department} ${look}`);
  assert.equal(new Set(faces).size, faces.length);
  assert.ok(Object.values(TRADES).every(({ look }) => LOOKS[look]));
});

test('an agent that is not told, or not known, gets no invented figure', () => {
  for (const agent of [null, undefined, '', 'emberdoor-dev:nobody', 'constructor']) {
    assert.equal(face({ agent, word: 'agent', state: 'working' }), null);
  }
});

test('every movement has the name of an event of interface 3, or of a seat taken or freed, and none is missing', () => {
  assert.deepEqual(SEATS, ['seat-taken', 'seat-freed']);
  assert.deepEqual(Object.keys(MOVEMENTS).sort(), KINDS.filter((kind) => !OF_NO_WORKER.includes(kind)).sort());
  for (const [name, { poses }] of Object.entries(MOVEMENTS)) assert.ok(poses.length > 0 && poses.every((pose) => Object.hasOwn(STATES, pose)), name);
});

test('there is no animation outside the list of movements', () => {
  assert.deepEqual(Object.keys(groups).sort(), Object.keys(MOVEMENTS).sort());
  assert.doesNotMatch(withoutKeyframes(STILL).replaceAll('animation:none!important;transition:none!important', ''), /animation|transition/);
  // A hand that goes down has no gesture of its own: the pose changes at once.
  assert.deepEqual(Object.keys(groups).filter((name) => !groups[name]), ['question-closed']);
  // The sheet between two desks is the one movement that a program makes.
  const calls = readdirSync(SOURCE).flatMap((file) => [...readFileSync(`${SOURCE}/${file}`, 'utf8').matchAll(/\.animate\(/g)].map(() => file));
  assert.deepEqual(calls, ['motion.mjs']);
  const made = [...CSS.matchAll(/@keyframes ([\w-]+)/g)].map(([, name]) => name);
  const used = new Set(Object.values(groups).flatMap((rules) => [...rules.matchAll(/(?<![\w.-])([fw]-[a-z0-9]+)\b/g)].map(([, name]) => name)));
  assert.deepEqual(made.filter((name) => !used.has(name)), []);
  assert.deepEqual([...used].filter((name) => !made.includes(name)), []);
});

test('each piece that a tool moves has its keyframes and a turn that divides 60 seconds', () => {
  const pieces = AGENTS.flatMap((agent) => [...desk({ agent, word: 'agent', state: 'working' }).matchAll(/class="f-w a-([\w-]+) s(\d)"/g)]);
  assert.ok(pieces.length >= AGENTS.length);
  assert.deepEqual(pieces.filter(([, name, seconds]) => !CSS.includes(`@keyframes ${name}{`) || !'56'.includes(seconds)), []);
});

test('only transform and opacity move, and nothing goes on for more than 60 seconds', () => {
  const steps = [...CSS.matchAll(/@keyframes [\w-]+\{((?:[^{}]*\{[^{}]*\})*)\}/g)].flatMap(([, inner]) => [...inner.matchAll(/\{([^}]*)\}/g)].map(([, step]) => step));
  assert.ok(steps.length > 0);
  assert.deepEqual(steps.flatMap((step) => step.split(';')).map((rule) => rule.split(':')[0].trim()).filter((name) => name && !['transform', 'opacity', 'animation-timing-function'].includes(name)), []);
  assert.doesNotMatch(CSS, /infinite/);
  for (const [, seconds, rest] of CSS.matchAll(/animation:[\w-]+ ([\d.]+)s ([^;}]*)/g)) {
    const laps = Number(/ (\d+) (?:both|backwards|forwards)/.exec(rest)[1]);
    assert.ok(Number(seconds) * laps <= 60, `${seconds} s, ${laps} times`);
  }
});

test('a worker that ends stays seated, and gets up only when its seat is freed', () => {
  const ended = (before, status) => poseAfter({ kind: 'worker-ended', status }, before);
  assert.equal(ended('delivered', 'completed'), 'delivered');
  assert.equal(ended('working', 'completed'), 'resting');
  assert.deepEqual(['failed', 'stopped', 'not-known', undefined].map((status) => ended('delivered', status)), ['stopped', 'stopped', 'unknown', 'unknown']);
  for (const kind of KINDS) for (const before of SEATED) for (const status of ['completed', 'failed', 'stopped', 'not-known']) {
    const news = { kind, status, handoff: { file: 'a', valid: true } };
    const after = poseAfter(news, before);
    assert.equal(after === 'empty', kind === 'seat-freed', `${kind} after ${before}`);
    assert.ok(after === before || MOVEMENTS[kind].poses.includes(after), `${kind} gives a pose that its movement does not have`);
    assert.equal(walkAfter(news, before), kind === 'seat-freed' ? 'leave' : null, `${kind} after ${before}`);
  }
});

test('a worker comes to its desk once: with its seat, or with its start when it never had one', () => {
  const arrives = (kind) => [poseAfter({ kind }, 'empty'), walkAfter({ kind }, 'empty')];
  assert.deepEqual(arrives('seat-taken'), ['resting', 'sit']);
  assert.deepEqual(arrives('worker-started'), ['working', 'sit']);
  assert.deepEqual(KINDS.filter((kind) => walkAfter({ kind }, 'empty') === 'sit').sort(), ['seat-taken', 'worker-started']);
  assert.deepEqual([poseAfter({ kind: 'worker-started' }, 'resting'), walkAfter({ kind: 'worker-started' }, 'resting')], ['working', null]);
  assert.equal(poseAfter({ kind: 'seat-taken' }, 'delivered'), 'delivered');
});

test('a document is shown only when it is valid, and an event of no worker changes nobody', () => {
  assert.equal(poseAfter({ kind: 'handoff', handoff: { file: 'a', valid: true } }, 'working'), 'delivered');
  assert.equal(poseAfter({ kind: 'handoff', handoff: { file: 'a', valid: false } }, 'working'), 'working');
  assert.deepEqual(['question', 'question-closed', 'waiting-for-service', 'quiet'].map((kind) => poseAfter({ kind }, 'working')), ['asking', 'working', 'waiting', 'unknown']);
  for (const kind of OF_NO_WORKER) for (const before of Object.keys(STATES)) assert.equal(poseAfter({ kind }, before), before);
});

test('every figure has a still pose for every state, and each differs from the others with no colour', () => {
  // What the drawing has, and what the still style does to it, with every colour taken away.
  const plain = (text) => text.replace(/#[0-9a-f]{3,6}\b|rgba?\([^)]*\)/gi, '');
  const styled = (state) => [...withoutKeyframes(STILL).matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, who, rule]) => who.includes(`[data-w=${state}]`) && /transform|opacity/.test(rule)).map(([, who, rule]) => `${who.split(']').at(-1)}${/(?:transform|opacity):[^;]+/.exec(rule)[0]}`);
  // These have a head of their own, and two of them differ from the others in little else.
  for (const state of ['working', 'waiting', 'stopped']) assert.ok(styled(state).some((rule) => rule.startsWith(' .f-head')), state);
  assert.ok(styled('unknown').some((rule) => /opacity/.test(rule)));
  for (const agent of AGENTS) {
    const poses = Object.keys(STATES).map((state) => plain(desk({ agent, word: 'agent', state }).replace(/data-w="\w+"/, '')) + styled(state));
    assert.ok(poses.every((pose) => pose.includes('<svg')), agent);
    assert.equal(new Set(poses).size, poses.length, agent);
  }
});

test('the button and the setting of the computer both leave no movement', () => {
  const none = '{animation:none!important;transition:none!important}';
  assert.ok(CSS.includes(`[data-motion=none] .fg *,.fg[data-motion=none] *,[data-motion=none] .fg-sheet${none}`));
  assert.ok(CSS.includes(`@media (prefers-reduced-motion:reduce){.fg:not([data-motion=on],[data-motion=on] *) *,.fg-sheet:not([data-motion=on] *)${none}}`));
  assert.match(figureStyle({ still: '.calm' }), /\n\.calm \.fg \*/);
});

test('without a choice the figures move, and what a person chose for the app counts more than the computer', () => {
  const look = (motion, less) => isMoving(cleanPreferences({ motion }, defaultPreferences('en')), { motion: less });
  assert.deepEqual([look(null, false), look(null, true)], [true, false]);
  assert.deepEqual([look('on', true), look('on', false)], [true, true]);
  assert.deepEqual([look('none', true), look('none', false)], [false, false]);
});

test('light, dark and more contrast take the colours of the app', () => {
  const colours = { light: /\.fg\{([^}]*)\}/.exec(CSS)[1], ...Object.fromEntries(Object.entries(THEMES).map(([theme, mark]) => [theme, CSS.slice(CSS.indexOf(`:is(${mark} .fg`)).split('}')[0]])) };
  for (const [theme, rule] of Object.entries(colours)) for (const role of ['text-default', 'border-default', 'surface-raised']) assert.ok(rule.includes(PALETTE[theme][role]), `${theme} ${role}`);
  assert.equal(new Set(Object.values(colours)).size, 4);
});

test('a late word of a run never takes the sheet from who has delivered', () => {
  for (const kind of ['quiet', 'question-closed']) assert.equal(poseAfter({ kind }, 'delivered'), 'delivered', kind);
  // It is only about the sheet: a new start, and an end that did not go well, still count.
  assert.equal(poseAfter({ kind: 'worker-started' }, 'delivered'), 'working');
  assert.equal(poseAfter({ kind: 'quiet' }, 'working'), 'unknown');
});

test('a movement always says of which news it is, and of which desk', () => {
  for (const mark of [{ live: true }, { fresh: true }, { move: 'sit' }]) {
    for (const since of [undefined, 'yesterday', '']) assert.throws(() => marksOf({ state: 'working', ...mark, since }), /the time of its news/);
    assert.throws(() => desk({ agent: AGENTS[0], word: 'agent', state: 'working', ...mark, since: SINCE }), /needs its key/);
  }
  assert.throws(() => sheet({ from: 'a', to: 'b' }), /the time of its news/);
  assert.match(sheet({ from: 'a', to: 'b', since: SINCE, turn: 1234 }), /data-wait="4"/);
  assert.throws(() => sheet({ from: 'a', to: 'b', since: SINCE, turn: -1 }), /whole number/);
});

test('no movement and no news is written on a figure unless it is told', () => {
  assert.equal(marksOf({ state: 'working' }), 'data-w="working"');
  assert.equal(marksOf({ state: 'working', live: true, fresh: true, move: 'sit', since: SINCE }), 'data-w="working" data-live="" data-new="" data-move="sit" data-since="1798193523000"');
  assert.equal(marksOf({ state: 'delivered', move: 'leave', gone: true, since: SINCE }), 'data-w="delivered" data-move="leave" data-since="1798193523000" data-gone=""');
  // Who is not heard, and an empty chair, do not breathe whatever the page says.
  for (const state of ['unknown', 'empty']) assert.equal(marksOf({ state, live: true }), `data-w="${state}"`);
  assert.throws(() => marksOf({ state: 'dancing' }), /no such state/);
  assert.throws(() => marksOf({ state: 'working', move: 'dance', since: SINCE }), /no such movement/);
});

test('every figure says that it is an agent, and what comes from outside stays text', () => {
  const worker = { agent: 'emberdoor-ops:release-engineer', state: 'working', word: 'agente' };
  for (const draw of [face, desk, portrait]) {
    assert.match(draw(worker), />agente<\/span>/);
    assert.match(draw(worker), /aria-hidden="true"/);
    for (const word of [undefined, ' ']) assert.throws(() => draw({ ...worker, word }), /the word that says it is an agent/);
  }
  assert.throws(() => desk({ ...worker, turn: -1 }), /whole number/);
  assert.match(desk({ ...worker, turn: 23 }), /class="fg-svg o3"/);
  const evil = '"><img src=x>';
  assert.doesNotMatch(desk({ ...worker, word: evil, key: evil }) + sheet({ from: evil, to: evil, since: SINCE }), /<img/);
});

test('it is drawn here: no photograph, no address, no name of a person, and no style that the app refuses', () => {
  const drawn = AGENTS.flatMap((agent) => Object.keys(STATES).map((state) => portrait({ agent, word: 'agent', state }))).join('') + sheet({ from: 'a', to: 'b', since: SINCE });
  assert.doesNotMatch(drawn, /<(?:image|img|foreignObject|script|use)\b|href|url\(|data:|https?:|style=|\son\w+=|undefined|NaN/);
  assert.doesNotMatch(CSS, /url\(|@import|https?:/);
  assert.deepEqual(readdirSync(SOURCE).filter((file) => !file.endsWith('.mjs')), []);
  // How somebody looks has only words of drawing: no field could hold who they are.
  const FIELDS = ['skin', 'cut', 'hair', 'build', 'old', 'beard', 'glasses', 'aid', 'cloth', 'wheels'];
  assert.deepEqual([...new Set(LOOKS.flatMap((look) => Object.keys(look)))].filter((field) => !FIELDS.includes(field)), []);
});

test('the workflow starts when an agent, the interface or a figure changes', () => {
  const lines = readFileSync(at('.github/workflows/desktop.yml'), 'utf8').split('\n').filter((line) => /^\s+paths: /.test(line));
  assert.equal(lines.length, 2);
  for (const line of lines) for (const path of ['plugins/*/agents/**', 'docs/requirements/app-tasks-interfaces.md', 'brand/source/figures/**', 'brand/source/palette.mjs']) assert.ok(line.includes(`'${path}'`), path);
});

test('the figures stay small', () => {
  const source = readdirSync(SOURCE).reduce((sum, file) => sum + statSync(`${SOURCE}/${file}`).size, 0);
  assert.ok(source <= 72 * KIB, `the sources are ${source} bytes`);
  assert.ok(CSS.length <= 24 * KIB, `the style is ${CSS.length} bytes`);
  const largest = Math.max(...AGENTS.flatMap((agent) => Object.keys(STATES).map((state) => desk({ agent, word: 'agent', state }).length)));
  assert.ok(largest <= 9 * KIB, `the largest figure is ${largest} bytes`);
});
