/** scripts/flash-count.mjs on pictures made here, with their moments: what is a flash, how many, and over what area. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIELD, flashCounter, MOST_CHANGES } from '../../scripts/flash-count.mjs';

const BLACK = [0, 0, 0];
const WHITE = [255, 255, 255];
const picture = (width, height, colour) => Uint8Array.from({ length: width * height * 4 }, (_, i) => (i % 4 === 3 ? 255 : colour[i % 4]));

/** Turns between two colours, one picture each `every` milliseconds, for two seconds. */
function turning(every, [width, height] = [2, 2], colours = [BLACK, WHITE]) {
  const counter = flashCounter(width, height, [[0, 0, width, height]]);
  const pictures = colours.map((colour) => picture(width, height, colour));
  for (let i = 0; i * every <= 2000; i += 1) counter.look(pictures[i % 2], i * every);
  return { ...counter.told()[0], field: counter.field() };
}

test('three flashes in a second pass, four do not', () => {
  assert.ok(turning(170).most <= MOST_CHANGES);
  assert.equal(turning(170).area, 0);
  assert.ok(turning(125).most > MOST_CHANGES);
  assert.equal(turning(125).area, 4);
});

test('a small change of light is no flash, and two bright colours are none either', () => {
  assert.equal(turning(100, [2, 2], [[120, 120, 120], [135, 135, 135]]).most, 0);
  assert.equal(turning(100, [2, 2], [[235, 235, 235], WHITE]).most, 0);
});

test('a saturated red that comes and goes is counted by its colour', () => {
  assert.ok(turning(100, [2, 2], [[255, 0, 0], [0, 110, 200]]).mostRed > MOST_CHANGES);
});

test('the area that counts is that of one field of view, wherever it lies', () => {
  assert.equal(FIELD.most, 21_824);
  assert.ok(turning(125, [100, 100]).field <= FIELD.most);
  assert.ok(turning(125, [341, 256]).field > FIELD.most);
});
