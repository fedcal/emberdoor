import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanWindow, MINIMUM, OPENING, placeWindow } from '../../src/core/window-rules.mjs';
import { createWheelSteps, isZoom, nextZoom, zoomKey, ZOOMS } from '../../src/core/zoom.mjs';
import { createWindowControl } from '../../src/main/window.mjs';
import { createWindowMemory } from '../../src/services/window-memory.mjs';
import { createMemoryStore } from '../memory-store.mjs';

const LARGE = { x: 0, y: 25, width: 1920, height: 1055 };
const SMALL = { x: 0, y: 0, width: 911, height: 485 }; // 1366 x 768 at 150%, without the bar of the system
const RIGHT = { x: 1920, y: 0, width: 2560, height: 1400 };
const inside = (b, a) => b.x >= a.x && b.y >= a.y && b.x + b.width <= a.x + a.width && b.y + b.height <= a.y + a.height;

describe('where the window opens', () => {
  test('the first time it is 1280 by 800, in the middle, and no smaller than 960 by 640', () => {
    assert.deepEqual([OPENING, MINIMUM], [{ width: 1280, height: 800 }, { width: 960, height: 640 }]);
    assert.deepEqual(placeWindow(null, [LARGE]), { bounds: { x: 320, y: 153, width: 1280, height: 800 }, minimum: MINIMUM });
  });

  test('it is never larger than the screen, and its minimum shrinks with it', () => {
    const { bounds, minimum } = placeWindow(null, [SMALL]);
    assert.deepEqual([bounds, minimum], [SMALL, { width: 911, height: 485 }]);
    assert.deepEqual(placeWindow({ x: 0, y: 0, width: 5000, height: 5000 }, [LARGE]).bounds, LARGE);
    assert.deepEqual(placeWindow({ x: 10, y: 30, width: 200, height: 100 }, [LARGE]).bounds, { x: 10, y: 30, ...MINIMUM });
  });

  test('it comes back where it was, on the screen where it was', () => {
    const saved = { x: 2000, y: 100, width: 1500, height: 900 };
    assert.deepEqual(placeWindow(saved, [LARGE, RIGHT]).bounds, saved);
  });

  test('a place on a screen that is no longer there becomes a visible one', () => {
    const saved = { x: 2000, y: 100, width: 1500, height: 900 };
    const { bounds } = placeWindow(saved, [LARGE]);
    assert.deepEqual([bounds.width, bounds.height, inside(bounds, LARGE)], [1500, 900, true]);
    for (const at of [{ x: -3000, y: 0 }, { x: 0, y: -5000 }, { x: 1919, y: 1079 }]) assert.ok(inside(placeWindow({ ...at, width: 1000, height: 700 }, [LARGE]).bounds, LARGE), JSON.stringify(at));
  });

  test('a value that cannot be right falls back to the default', () => {
    const usual = { zoom: 100, bounds: null, maximized: false, fullScreen: false };
    for (const raw of [null, 7, 'x', [], { zoom: 137, bounds: { x: 1 } }, { zoom: '200', bounds: { x: 0, y: 0, width: NaN, height: 5 } }, { zoom: 1e9, bounds: { x: 0, y: 0, width: -5, height: 700 }, maximized: 'yes', fullScreen: 1 }, { bounds: { x: 1e12, y: 0, width: 900, height: 700 } }]) assert.deepEqual(cleanWindow(raw), usual, JSON.stringify(raw));
    const good = { zoom: 150, bounds: { x: 1, y: 2, width: 1000, height: 700 }, maximized: true, fullScreen: false };
    assert.deepEqual(cleanWindow({ ...good, other: 1 }), good);
  });
});

describe('the zoom', () => {
  test('goes through the eight steps and stops at the ends', () => {
    assert.deepEqual(ZOOMS, [80, 90, 100, 110, 125, 150, 175, 200]);
    assert.deepEqual([nextZoom(100, 'in'), nextZoom(100, 'out'), nextZoom(200, 'in'), nextZoom(80, 'out'), nextZoom(175, 'reset'), nextZoom(100, 125)], [110, 90, 200, 80, 100, 125]);
  });

  test('refuses what is not on the list', () => {
    for (const wrong of [99, 0, -100, 500, 1.25, '125', null, undefined, NaN, Infinity, {}, [100], 'constructor', '__proto__']) assert.equal(nextZoom(100, wrong), null, String(wrong));
    assert.equal(isZoom('100'), false);
  });

  /** `key` and `code` as a browser gives them for each layout. */
  const KEYS = [
    ['in', 'US, without Shift', { key: '=', code: 'Equal' }], ['in', 'US, with Shift', { key: '+', code: 'Equal', shift: true }], ['in', 'Italian', { key: '+', code: 'BracketRight' }],
    ['in', 'keypad', { key: '+', code: 'NumpadAdd' }], ['out', 'US', { key: '-', code: 'Minus' }], ['out', 'Italian', { key: '-', code: 'Slash' }], ['out', 'keypad', { key: '-', code: 'NumpadSubtract' }],
    ['reset', 'US and Italian', { key: '0', code: 'Digit0' }], ['reset', 'French', { key: 'à', code: 'Digit0' }], ['reset', 'keypad', { key: '0', code: 'Numpad0' }], ['reset', 'keypad without Num Lock', { key: 'Insert', code: 'Numpad0' }],
    [null, 'Italian, Shift and 0 is an equals sign', { key: '=', code: 'Digit0', shift: true }], [null, 'a letter', { key: 'a', code: 'KeyA' }],
  ];
  test('has the same keys on every keyboard', () => {
    for (const [expected, what, key] of KEYS) {
      assert.equal(zoomKey({ type: 'keyDown', control: true, ...key }, 'win32'), expected, what);
      assert.equal(zoomKey({ type: 'keyDown', meta: true, ...key }, 'darwin'), expected, `${what}, macOS`);
    }
    const plus = { type: 'keyDown', key: '+', code: 'BracketRight' };
    for (const [platform, held] of [['win32', {}], ['win32', { meta: true }], ['win32', { control: true, alt: true }], ['darwin', { control: true }], ['linux', { control: true, type: 'keyUp' }]]) assert.equal(zoomKey({ ...plus, ...held }, platform), null, JSON.stringify([platform, held]));
  });

  test('a notch of the wheel is one step, and a pinch adds up to one', () => {
    const notch = createWheelSteps();
    assert.deepEqual([notch(-120, 0), notch(-120, 50), notch(100, 100)], ['in', 'in', 'out']);
    const pinch = createWheelSteps();
    assert.deepEqual([4, 8, 12, 9].map((delta, i) => pinch(-delta, i * 16)), [null, null, null, 'in']);
    assert.equal(pinch(-20, 100), null);
    assert.equal(pinch(-20, 2000), null, 'a movement from before is forgotten');
    assert.equal(pinch(20, 2010), null, 'so is one the other way');
  });
});

describe('what is remembered', () => {
  test('is written once after many changes, and at once when asked', async () => {
    const { store } = createMemoryStore();
    let writes = 0;
    store.subscribe(() => { writes += 1; });
    const memory = createWindowMemory(store, { delay: 5 });
    await memory.load();
    for (const x of [1, 2, 3]) memory.change({ bounds: { x, y: 0, width: 1000, height: 700 } });
    memory.change({ zoom: 125 });
    await memory.flush();
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    assert.equal(writes, 1);
    const again = createWindowMemory(store);
    assert.deepEqual(await again.load(), { zoom: 125, bounds: { x: 3, y: 0, width: 1000, height: 700 }, maximized: false, fullScreen: false });
    await again.flush();
    assert.equal(writes, 1, 'nothing changed, so nothing is written');
  });

  test('a file from a newer app is not touched, and the window works', async () => {
    const { store, plant, raw } = createMemoryStore();
    await plant('window', undefined, '{"format":9,"value":{"zoom":125}}');
    const problems = [];
    const memory = createWindowMemory(store, { onProblem: (error) => problems.push(error.constructor.name) });
    assert.equal((await memory.load()).zoom, 100);
    memory.change({ zoom: 150 });
    await memory.flush();
    assert.deepEqual([memory.get().zoom, await raw('window', undefined), problems], [150, '{"format":9,"value":{"zoom":125}}', ['NewerFormat']]);
  });

  test('damaged text is the default', async () => {
    const { store, plant } = createMemoryStore();
    await plant('window', undefined, '{"zoom": ');
    assert.deepEqual(await createWindowMemory(store).load(), { zoom: 100, bounds: null, maximized: false, fullScreen: false });
  });
});

/** A window and a screen that only write down what they were told. */
function setup({ saved = {}, areas = [LARGE], platform = 'win32' } = {}) {
  const handlers = {};
  const contentHandlers = {};
  const told = [];
  const did = [];
  let memory = cleanWindow(saved);
  const screen = { areas, on: (name, f) => { handlers[name] = f; }, getPrimaryDisplay: () => ({ workArea: screen.areas[0] }), getAllDisplays: () => screen.areas.map((workArea) => ({ workArea })) };
  const window = {
    bounds: { x: 100, y: 100, width: 1280, height: 800 }, full: false, large: false,
    on: (name, f) => { handlers[name] = f; }, isDestroyed: () => false, isFullScreen: () => window.full, isMaximized: () => window.large, getNormalBounds: () => window.bounds,
    setFullScreen: (on) => { did.push(['full', on]); window.full = on; handlers[on ? 'enter-full-screen' : 'leave-full-screen'](); }, maximize: () => { window.large = true; },
    setMinimumSize: (...size) => did.push(['minimum', ...size]), setBounds: (bounds) => { did.push(['bounds', bounds]); window.bounds = bounds; },
    webContents: { on: (name, f) => { contentHandlers[name] = f; }, setZoomFactor: (factor) => did.push(['zoom', factor]), setVisualZoomLevelLimits: async () => {} },
  };
  const control = createWindowControl({ screen, platform, memory: { get: () => memory, change: (part) => { memory = { ...memory, ...part }; }, flush: async () => {} }, tell: (...what) => { assert.deepEqual(what, [], 'news never says what changed'); told.push(control.read()); } });
  return { control, window, screen, handlers, contentHandlers, told, did, memory: () => memory };
}

describe('the window and its commands', () => {
  test('the zoom is applied to each page that loads, changed by steps or by value, remembered and told', () => {
    const { control, window, contentHandlers, did, told, memory } = setup({ saved: { zoom: 125 } });
    control.attach(window);
    contentHandlers['dom-ready']();
    assert.deepEqual(did, [['zoom', 1.25]]);
    assert.equal(control.change({ zoom: 'in' }).zoom, 150);
    assert.equal(control.change({ zoom: 80 }).zoom, 80);
    assert.deepEqual([did.slice(1), memory().zoom, told.map((s) => s.zoom)], [[['zoom', 1.5], ['zoom', 0.8]], 80, [150, 80]]);
  });

  test('anything else is refused and changes nothing', () => {
    const { control, window, did, told } = setup();
    control.attach(window);
    for (const wrong of [undefined, null, {}, { zoom: 1000 }, { zoom: '125' }, { fullScreen: 'yes' }, { zoom: 125, fullScreen: true }, { bounds: {} }, 'in']) assert.equal(control.change(wrong), null, JSON.stringify(wrong));
    assert.deepEqual([did, told], [[], []]);
  });

  test('the keys change the zoom and go no further, and other keys pass', () => {
    const { control, window, contentHandlers, memory } = setup();
    control.attach(window);
    let stopped = 0;
    const press = (input) => contentHandlers['before-input-event']({ preventDefault: () => { stopped += 1; } }, { type: 'keyDown', control: true, ...input });
    press({ key: '+', code: 'BracketRight' });
    press({ key: 'c', code: 'KeyC' });
    assert.deepEqual([memory().zoom, stopped], [110, 1]);
  });

  test('full screen is told both ways, whoever asked for it', () => {
    const { control, window, handlers, told, memory } = setup();
    control.attach(window);
    control.change({ fullScreen: true });
    assert.deepEqual([control.read().fullScreen, memory().fullScreen, told.at(-1).fullScreen], [true, true, true]);
    window.full = false;
    handlers['leave-full-screen']();
    assert.deepEqual([control.read().fullScreen, memory().fullScreen, told.at(-1).fullScreen], [false, false, false]);
  });

  test('what it was when it closed is kept: the normal size, not the large one', () => {
    const { control, window, handlers, memory } = setup();
    control.attach(window);
    window.bounds = { x: 5, y: 30, width: 1000, height: 700 };
    window.large = true;
    handlers.maximize();
    window.full = true;
    window.large = false;
    handlers.resize();
    handlers.close();
    window.full = false;
    handlers['leave-full-screen']();
    assert.deepEqual(memory(), { zoom: 100, bounds: { x: 5, y: 30, width: 1000, height: 700 }, maximized: true, fullScreen: true });
  });

  test('when a screen goes or changes, the window comes back to a visible place and fits it', () => {
    const { control, window, screen, handlers, did } = setup({ areas: [LARGE, RIGHT] });
    control.attach(window);
    window.bounds = { x: 2500, y: 100, width: 1280, height: 800 };
    screen.areas = [SMALL];
    handlers['display-removed']();
    assert.deepEqual(did, [['minimum', 911, 485], ['bounds', SMALL]]);
  });

  test('it opens large or in full screen again, also when the system says that it moved before it is shown', () => {
    const { control, window, handlers, memory } = setup({ saved: { maximized: true, fullScreen: true } });
    control.attach(window);
    handlers.move();
    handlers.resize();
    assert.equal(memory().maximized, true);
    control.restore();
    assert.deepEqual([window.large, window.full], [true, true]);
    window.full = false;
    window.large = false;
    handlers.unmaximize();
    assert.equal(memory().maximized, false, 'what a person does is kept');
  });
});
