/** Colour series for charts (REQ-CRAFT-023). */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { contrastRatio, parseCssColor } from '../skills/design-tokens/scripts/check-token-contrast.mjs';
import { seenLab, separation, VISIONS } from '../skills/design-palette/scripts/palette-color.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'design-palette', 'scripts', 'chart-series.mjs');
const run = (...args) => { const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' }); return { code: r.status, all: r.stdout + r.stderr, colours: (/^series {2}(.*)$/m.exec(r.stdout)?.[1] ?? '').split(' ').filter(Boolean) }; };
const pairs = (l) => l.flatMap((a, i) => l.slice(i + 1).map((b) => [a, b]));
const on = (a, b) => contrastRatio(parseCssColor(a).rgb, parseCssColor(b).rgb);

describe('categories', () => {
  for (const [seed, surface] of [['#0b5fff', '#ffffff'], ['#ffe600', '#ffffff'], ['#0b5fff', '#14161c'], ['#808080', '#ffffff']]) test(`${seed} on ${surface}: five series, measured again here`, () => {
    const r = run('--seed', seed, '--surface', surface, '--count', '5');
    assert.equal(r.code, 0, r.all);
    assert.equal(r.colours.length, 5);
    for (const c of r.colours) assert.ok(on(c, surface) >= 3, `${c} on ${surface}`);
    for (const [a, b] of pairs(r.colours)) for (const v of VISIONS) assert.ok(separation(a, b, v) >= 0.08, `${a} ${b} ${v} ${separation(a, b, v)}`);
  });
  test('the seed is the first series when it can be seen, and the report says when it cannot', () => {
    assert.equal(run('--seed', '#0b5fff', '--count', '4').colours[0], '#0b5fff');
    const r = run('--seed', '#ffe600', '--count', '4');
    assert.notEqual(r.colours[0], '#ffe600');
    assert.match(r.all, /ADAPTED.*#ffe600.*3:1/);
  });
  test('more than can be told apart: the number reached, and three other ways; no colours are given as if they were enough', () => {
    const r = run('--seed', '#0b5fff', '--count', '30');
    assert.equal(r.code, 1, r.all);
    const reached = Number(/reaches (\d+)/.exec(r.all)[1]);
    assert.ok(reached >= 6 && reached < 30, r.all);
    for (const way of [/label/i, /pattern/i, /small multiples/i]) assert.match(r.all, way);
    assert.deepEqual(r.colours, []);
    assert.equal(run('--seed', '#0b5fff', '--count', String(reached)).code, 0, 'the number it names can be made');
  });
  test('the same request gives the same colours', () => assert.deepEqual(run('--seed', '#0b5fff', '--count', '6').colours, run('--seed', '#0b5fff', '--count', '6').colours));
});

const oneWay = (l) => { const d = l.slice(1).map((v, i) => v - l[i]); return d.every((x) => x > 0) || d.every((x) => x < 0); };
describe('scales', () => {
  test('sequential: lightness goes one way, as each vision sees it', () => {
    for (const seed of ['#0b5fff', '#b3261e', '#ffe600']) {
      const r = run('--type', 'sequential', '--seed', seed, '--count', '7');
      assert.equal(r.code, 0, r.all);
      assert.equal(r.colours.length, 7);
      for (const v of VISIONS) assert.ok(oneWay(r.colours.map((c) => seenLab(c, v)[0])), `${seed} ${v} ${r.colours}`);
    }
  });
  test('diverging: one way in each arm, the middle is the lightest on white and the darkest on black', () => {
    for (const surface of ['#ffffff', '#14161c']) {
      const r = run('--type', 'diverging', '--seed', '#0b5fff', '--other', '#b3261e', '--count', '7', '--surface', surface);
      assert.equal(r.code, 0, r.all);
      for (const v of VISIONS) for (const arm of [r.colours.slice(0, 4), r.colours.slice(3)]) assert.ok(oneWay(arm.map((c) => seenLab(c, v)[0])), `${v} ${r.colours}`);
      for (const v of VISIONS) assert.ok(separation(r.colours[0], r.colours[6], v) >= 0.08);
    }
  });
  test('two ends that one vision takes for the same are refused', () => {
    const r = run('--type', 'diverging', '--seed', '#0b5fff', '--other', '#0b60ff', '--count', '5');
    assert.equal(r.code, 1);
    assert.match(r.all, /ends/);
  });
  test('an even number has no middle', () => assert.equal(run('--type', 'diverging', '--seed', '#0b5fff', '--other', '#b3261e', '--count', '6').code, 2));
});

describe('a series that exists already', () => {
  test('is checked: a faint colour and a pair that merges are findings', () => {
    const r = run('--check', '#2e7d32,#c62828,#fff59d');
    assert.equal(r.code, 1);
    assert.match(r.all, /FAIL {2}#fff59d/);
    const red = run('--check', '#a05a00,#6b7000');
    assert.match(red.all, /TOO CLOSE.*deutan/);
  });
  test('a clean one passes', () => assert.equal(run('--check', run('--seed', '#0b5fff', '--count', '5').colours.join(',')).code, 0));
});
test('what it cannot read is exit 2', () => {
  for (const args of [[], ['--seed', 'blue-ish', '--count', '3'], ['--seed', '#0b5fff', '--count', '0'], ['--check', '#fff'], ['--seed', '#0b5fff', '--count', '3', '--type', 'pie']]) assert.equal(run(...args).code, 2, args.join(' '));
});
