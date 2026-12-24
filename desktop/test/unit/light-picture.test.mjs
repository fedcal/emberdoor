import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { lightPicture, pictures, SIZE } from '../../scripts/light-picture.mjs';
import { FIELD } from '../../src/ui/aspect.mjs';

function read(bytes) {
  const width = bytes.readUInt32BE(16);
  const start = bytes.indexOf('IDAT', 0, 'latin1');
  const pixels = inflateSync(bytes.subarray(start + 4, start + 4 + bytes.readUInt32BE(start - 4)));
  return { width, at: (x, y) => [...pixels.subarray(y * (width * 4 + 1) + 1 + x * 4, y * (width * 4 + 1) + 5 + x * 4)] };
}

test('a light has the colour of the token at its centre and nothing at its edge', () => {
  const { width, at } = read(lightPicture('rgba(214, 104, 46, 0.4)'));
  assert.equal(width, SIZE);
  const [red, green, blue, strength] = at(SIZE / 2, SIZE / 2);
  assert.deepEqual([red, green, blue], [214, 104, 46]);
  assert.ok(Math.abs(strength - 0.4 * 255) <= 2, `the centre has ${strength}`);
  for (const [x, y] of [[0, 0], [SIZE - 1, 0], [0, SIZE - 1], [SIZE - 1, SIZE - 1]]) assert.equal(at(x, y)[3], 0);
});

test('it grows weaker from the centre outwards, never stronger', () => {
  const { at } = read(lightPicture('rgba(1, 2, 3, 1)', 32));
  const strengths = Array.from({ length: 16 }, (_, i) => at(16 + i, 16)[3]);
  assert.deepEqual(strengths, [...strengths].sort((a, b) => b - a));
});

test('every theme with a field gets its two lights, and high contrast gets none', () => {
  const names = pictures().map(({ name }) => name);
  const lit = Object.keys(FIELD).filter((theme) => FIELD[theme].ambient !== 'transparent');
  assert.deepEqual(names, lit.flatMap((theme) => [`light-${theme}-ambient.png`, `light-${theme}-calling.png`]));
});

test('a colour written in another way is refused and not guessed', () => {
  assert.throws(() => lightPicture('#d6682e'), /rgba/);
});
