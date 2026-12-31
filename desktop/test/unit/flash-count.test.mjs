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

/** Turns the given rectangles of a picture of 600 x 500 pixels between black and white, eight times a second. */
function flashing(rectangles, box = [0, 0, 600, 500]) {
  const counter = flashCounter(600, 500, [box]);
  const [dark, lit] = [picture(600, 500, BLACK), picture(600, 500, BLACK)];
  for (const [x, y, width, height] of rectangles) for (let row = y; row < y + height; row += 1) lit.fill(255, (row * 600 + x) * 4, (row * 600 + x + width) * 4);
  for (let i = 0; i <= 7; i += 1) counter.look(i % 2 ? lit : dark, i * 125);
  return counter.field();
}

test('a field that lies across the cells of any grid is counted whole', () => {
  const corners = [[85, 64], [341, 64], [85, 230], [341, 230]].map(([x, y]) => [x, y, 85, 90]);
  assert.equal(flashing(corners), 4 * 85 * 90);
});

test('at the limit it passes and one pixel over it fails, wherever the field lies', () => {
  for (const [x, y] of [[100, 100], [259, 244]]) {
    const most = [x, y, 341, FIELD.most / 341];
    assert.equal(flashing([most]), FIELD.most);
    assert.equal(flashing([most, [x, y + FIELD.most / 341, 1, 1]]), FIELD.most + 1);
  }
});

test('what flashes outside every box counts for the area too', () => {
  assert.equal(flashing([[300, 300, 200, 150]], [0, 0, 10, 10]), 200 * 150);
});

test('each thing told apart has the worst field inside its own box, of the size that is asked for', () => {
  const counter = flashCounter(200, 100, [[0, 0, 100, 100], [100, 0, 100, 100]], { width: 40, height: 20 });
  const [dark, lit] = [picture(200, 100, BLACK), picture(200, 100, BLACK)];
  for (let row = 10; row < 60; row += 1) lit.fill(255, (row * 200 + 70) * 4, (row * 200 + 130) * 4);
  for (let i = 0; i <= 7; i += 1) counter.look(i % 2 ? lit : dark, i * 125);
  assert.deepEqual(counter.told().map((one) => one.field), [30 * 20, 30 * 20]);
  assert.equal(counter.field(), 40 * 20);
});
