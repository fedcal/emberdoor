/** Colour conversion and simulation against published values (REQ-CRAFT-001, REQ-CRAFT-005). */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { xyzToOklab, parseCssColor, contrastRatio } from '../skills/design-tokens/scripts/check-token-contrast.mjs';
import { toHex, toOklch, fromOklch, simulate, separation, VISIONS } from '../skills/design-palette/scripts/palette-color.mjs';

const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const near = (a, b, eps) => assert.ok(a.every((v, i) => Math.abs(v - b[i]) <= eps), `${a} is not ${b}`);

describe('OKLab against the table Ottosson publishes', () => {
  // https://bottosson.github.io/posts/oklab/ , "Table of example XYZ and Oklab pairs", read 2026-12-17
  for (const [xyz, lab] of [
    [[0.950, 1.000, 1.089], [1.000, 0.000, 0.000]],
    [[1, 0, 0], [0.450, 1.236, -0.019]],
    [[0, 1, 0], [0.922, -0.671, 0.263]],
    [[0, 0, 1], [0.153, -1.415, -0.449]],
  ]) test(`XYZ ${xyz}`, () => near(xyzToOklab(xyz), lab, 0.00101));
});

describe('sRGB to OKLCH and back', () => {
  test('the cube corners and a grid of 729 colours return unchanged', () => {
    const steps = [0, 32, 64, 96, 128, 160, 192, 224, 255];
    for (const r of steps) for (const g of steps) for (const b of steps) {
      const hex = toHex([r, g, b]);
      assert.equal(fromOklch(toOklch(hex)).hex, hex);
    }
  });
  test('a colour outside sRGB keeps its hue and lightness, loses chroma and says so', () => {
    const asked = { l: 0.6, c: 0.4, h: 150 };
    const got = fromOklch(asked);
    assert.equal(got.mapped, true);
    const back = toOklch(got.hex);
    assert.ok(Math.abs(back.l - asked.l) < 0.005 && Math.abs(back.h - asked.h) < 1.5 && back.c < asked.c, JSON.stringify(back));
    assert.equal(fromOklch({ l: 0.6, c: 0.05, h: 150 }).mapped, false);
  });
});

describe('simulated colour vision', () => {
  test('tritan vision reproduces the published reference pictures, colour for colour', () => {
    const { pairs } = JSON.parse(fs.readFileSync(new URL('./fixtures/colour/tritan-reference.json', import.meta.url), 'utf8'));
    assert.equal(pairs.length, 729);
    for (const [colour, seen] of pairs.map((p) => p.split(' '))) near(parseCssColor(simulate(`#${colour}`, 'tritan')).rgb, parseCssColor(`#${seen}`).rgb, 1.001);
  });
  test('greys stay grey: each published row sums to one', () => {
    for (const v of VISIONS) near(parseCssColor(simulate('#808080', v)).rgb, [128, 128, 128], 1);
  });
  test('typical vision changes nothing', () => assert.equal(simulate('#c0392b', 'typical'), '#c0392b'));
  test('the matrices work on linear light: pure red for protanopia', () => {
    // First column of the published severity 1.0 protan matrix, encoded to sRGB, the negative clamped.
    const enc = (c) => 255 * (1.055 * Math.max(0, c) ** (1 / 2.4) - 0.055);
    near(parseCssColor(simulate('#ff0000', 'protan')).rgb, [enc(0.152286), enc(0.114503), 0], 0.6);
  });
  test('red and green of equal lightness come close for deutan vision and not for typical vision', () => {
    const red = fromOklch({ l: 0.58, c: 0.15, h: 28 }).hex;
    const green = fromOklch({ l: 0.58, c: 0.15, h: 142 }).hex;
    assert.ok(separation(red, green, 'typical') > 0.2);
    assert.ok(separation(red, green, 'deutan') < 0.08, String(separation(red, green, 'deutan')));
  });
  test('a colour has no distance from itself, and the order does not matter', () => {
    assert.equal(separation('#123456', '#123456', 'tritan'), 0);
    assert.equal(separation('#123456', '#abcdef', 'protan'), separation('#abcdef', '#123456', 'protan'));
  });
});

test('the plugin holds one implementation of the contrast ratio', () => {
  const owners = fs.readdirSync(PLUGIN, { recursive: true })
    .map(String).filter((f) => f.endsWith('.mjs') && !f.startsWith('test'))
    .filter((f) => /0\.7152/.test(fs.readFileSync(path.join(PLUGIN, f), 'utf8')));
  assert.deepEqual(owners.map((f) => path.basename(f)), ['check-token-contrast.mjs']);
  assert.ok(contrastRatio([0, 0, 0], [255, 255, 255]) > 20.99);
});
