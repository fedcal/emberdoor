/** design-controls: the keyboard of the reference, and the other checks it must pass. No page is needed. */
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SKILLS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills');
const TEMPLATES = path.join(SKILLS, 'design-controls', 'templates');
const read = (f) => fs.readFileSync(path.join(TEMPLATES, f), 'utf8');
await import('../skills/design-controls/templates/controls.js');
const { menuKey, comboboxKey, roomFor } = globalThis.EmberdoorControls;

describe('a menu of actions, by the Menu Button pattern', () => {
  const labels = ['Archive', 'Copy', 'Cancel', 'Delete'];
  const at = (active, key, more = {}) => menuKey(key, { active, labels, ...more });
  test('arrows go round, Home and End jump', () => {
    assert.deepEqual([at(0, 'ArrowDown'), at(3, 'ArrowDown'), at(0, 'ArrowUp'), at(2, 'Home'), at(0, 'End')].map((r) => r.active), [1, 0, 3, 0, 3]);
  });
  test('Escape closes and gives the focus back; Tab closes and goes on', () => {
    assert.deepEqual(at(1, 'Escape'), { close: true, back: true });
    assert.deepEqual(at(1, 'Tab'), { close: true, native: true });
  });
  test('Enter and Space do the action: a row that is not a button makes no click of its own', () => {
    assert.deepEqual([at(1, 'Enter'), at(1, ' ')], [{ act: true }, { act: true }]);
  });
  test('letters find an item: one letter goes on, several narrow down, none found stays', () => {
    assert.equal(at(0, 'c').active, 1);
    assert.equal(at(1, 'c').active, 2);
    assert.equal(at(1, 'a', { typed: 'c' }).active, 2);
    assert.equal(at(1, 'z').active, 1);
  });
  test('a shortcut of the browser is left to the browser', () => assert.deepEqual(menuKey('c', { active: 0, labels }, { metaKey: true }), { native: true }));
});

describe('a combobox, by the Combobox pattern', () => {
  const key = (k, state = {}, e) => comboboxKey(k, { open: true, active: -1, count: 3, text: 'ro', ...state }, e);
  test('Down opens on the first, Up on the last, Alt+Down opens and stays in the text', () => {
    assert.deepEqual(key('ArrowDown', { open: false }), { open: true, active: 0 });
    assert.deepEqual(key('ArrowUp', { open: false }), { open: true, active: 'last' });
    assert.deepEqual(key('ArrowDown', { open: false }, { altKey: true }), { open: true, active: -1 });
    assert.deepEqual(key('ArrowUp', { active: 1 }, { altKey: true }), { open: false, active: -1 });
  });
  test('past either end the person is back in the text', () => {
    assert.equal(key('ArrowDown', { active: 2 }).active, -1);
    assert.equal(key('ArrowUp', { active: 0 }).active, -1);
    assert.equal(key('ArrowDown', { count: 0 }).active, -1);
  });
  test('Enter takes the suggestion, and sends the form only when the list is closed', () => {
    assert.equal(key('Enter', { active: 1 }).pick, 1);
    assert.deepEqual(key('Enter', { open: false }), { native: true });
    assert.equal(key('Enter').pick, undefined);
  });
  test('Escape closes first and empties second; Tab leaves and takes nothing', () => {
    assert.deepEqual(key('Escape', { active: 1 }), { open: false, active: -1 });
    assert.deepEqual(key('Escape', { open: false }), { clear: true });
    assert.deepEqual(key('Escape', { open: false, text: '' }), { native: true });
    assert.equal(key('Tab', { active: 1 }).pick, undefined);
  });
  test('a key that belongs to a text being composed (Japanese, Chinese) is not ours; 229 is what Safari sends at the end', () => {
    for (const k of ['Enter', 'ArrowDown', 'Escape']) for (const e of [{ isComposing: true }, { keyCode: 229 }]) assert.deepEqual(key(k, { active: 1 }, e), { native: true }, k);
  });
  test('the keys that edit text stay with the browser', () => { for (const k of ['Home', 'End', 'ArrowLeft', 'ArrowRight', 'a', 'Backspace', ' ']) assert.equal(key(k, { active: 1 }).native, true, k); });
});

test('a list opens where there is more room, and is never higher than that room', () => {
  assert.equal(roomFor({ top: 100, bottom: 140 }, 300, 800).side, 'bottom');
  assert.equal(roomFor({ top: 600, bottom: 640 }, 300, 800).side, 'top');
  assert.equal(roomFor({ top: 100, bottom: 140 }, 900, 400).side, 'bottom');
  assert.deepEqual(roomFor({ top: 100, bottom: 144 }, 300, 256), { side: 'bottom', room: 104 }); // 400 % zoom
  assert.deepEqual(roomFor({ top: 180, bottom: 224 }, 300, 256), { side: 'top', room: 172 });
});

describe('the reference obeys the other skills', () => {
  const run = (script, ...args) => spawnSync(process.execPath, [path.join(SKILLS, script), ...args], { encoding: 'utf8' });
  test('contrast, in light and dark, with every role in every theme', () => {
    const r = run('design-tokens/scripts/check-token-contrast.mjs', path.join(TEMPLATES, 'tokens.css'), '--complete');
    assert.equal(r.status, 0, r.stdout + r.stderr);
  });
  test('hover and pressed can be told from rest, and from each other, in both themes', () => {
    const css = read('tokens.css');
    const hex = Object.fromEntries([...css.matchAll(/(--[a-z]+-\d+): (#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
    const light = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0.05);
    for (const theme of ['light', 'dark']) {
      const block = css.slice(css.indexOf(`[data-theme='${theme}'] {`)).split('}')[0];
      const role = (name) => light(hex[block.match(new RegExp(`${name}: var\\((--[a-z]+-\\d+)\\)`))[1]]);
      for (const [rest, hover, active] of [['--color-surface-default', '--color-surface-hover', '--color-surface-active'], ['--color-action-primary', '--color-action-primary-hover', '--color-action-primary-active'], ['--color-surface-danger', '--color-surface-danger-hover', '--color-surface-danger-active']]) {
        for (const [a, b] of [[rest, hover], [hover, active]]) {
          const ratio = Math.max(role(a), role(b)) / Math.min(role(a), role(b));
          assert.ok(ratio >= 1.1, `${theme}: ${a} and ${b} differ by ${ratio.toFixed(2)}:1`); // 1.1 is our own line, no standard sets one
        }
      }
    }
  });
  test('the quick accessibility scan', () => { const r = run('audit-accessibility/scripts/static-scan.mjs', TEMPLATES); assert.equal(r.status, 0, r.stdout); });
  test('forced colours give the select its arrow back', () => assert.match(read('controls.css'), /@media \(forced-colors: active\) \{\s*select\.input \{ appearance: auto; \}/));
  test('components use roles only: no colour, no primitive, no request to another site', () => {
    const css = read('controls.css').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(css.replace(/::backdrop \{[^}]*\}/, ''), /#[0-9a-f]{3,8}\b|\b(rgb|hsl|oklch)a?\(/i);
    assert.doesNotMatch(css, /var\(--(brand|neutral|red|green|amber|sky)-/);
    const used = new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
    const known = new Set([...(read('tokens.css') + css).matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
    assert.deepEqual([...used].filter((u) => !known.has(u)), []);
    for (const f of ['index.html', 'controls.css', 'controls.js', 'tokens.css']) assert.doesNotMatch(read(f), /https?:\/\/|@import|\bimport\b.*from/, f);
  });
});
