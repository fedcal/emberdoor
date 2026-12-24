import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CYCLE_CARD, LEAST_STEP, MENU_WIDTH, MOST, SHORT, spacing, SPACING, SPANS, standsUpright, TITLES, widthClassOf, WIDTHS, windowButtons } from '../../src/ui/layout.mjs';
import { DENSITY, TARGET, TYPE } from '../../src/ui/look.mjs';

const CLASSES = Object.keys(WIDTHS);
const grows = (values) => assert.deepEqual(values, [...values].sort((a, b) => a - b));

test('each width has one class, from the smallest window at 200% to a very wide screen', () => {
  const seen = Object.fromEntries([0, 480, 639, 640, 960, 1199, 1200, 1280, 1599, 1600, 3440].map((width) => [width, widthClassOf(width)]));
  assert.deepEqual(seen, { 0: 'narrow', 480: 'narrow', 639: 'narrow', 640: 'medium', 960: 'medium', 1199: 'medium', 1200: 'wide', 1280: 'wide', 1599: 'wide', 1600: 'widest', 3440: 'widest' });
  assert.equal(widthClassOf(-1), 'narrow');
});

test('every table knows every class, and spaces and titles grow with the width', () => {
  for (const table of [SPACING, TITLES, MENU_WIDTH, SPANS]) assert.deepEqual(Object.keys(table), CLASSES);
  for (const name of Object.keys(SPACING.wide)) grows(CLASSES.map((c) => SPACING[c][name]));
  for (const name of Object.keys(TITLES.wide)) grows(CLASSES.map((c) => TITLES[c][name].size));
  for (const c of CLASSES) for (const { size, line } of Object.values(TITLES[c])) assert.ok(line >= size && size > TYPE.body.size, c);
});

test('compact takes less room, keeps even numbers and never closes a space', () => {
  for (const c of CLASSES) {
    const [comfortable, compact] = Object.keys(DENSITY).map((density) => spacing(c, density));
    assert.deepEqual(comfortable, SPACING[c]);
    for (const name of Object.keys(comfortable)) assert.ok(compact[name] < comfortable[name] && compact[name] >= 8 && compact[name] % 2 === 0, `${c} ${name}`);
  }
});

test('the main and the side panel fill the twelve columns where they stand side by side', () => {
  assert.equal(SPANS.wide.main + SPANS.wide.side, 12);
  assert.equal(SPANS.widest.main + SPANS.widest.side + SPANS.widest.third, 12);
});

test('the main card has room for five steps in the smallest window and at the least width of the larger classes', () => {
  for (const [c, width] of [['medium', 960], ['wide', WIDTHS.wide], ['widest', WIDTHS.widest]]) {
    const { page, gap, card } = SPACING[c];
    const content = width - MENU_WIDTH[c] - 2 * page;
    const main = SPANS[c].main === 12 ? content : (content + gap) * (SPANS[c].main / 12) - gap;
    assert.equal(standsUpright(main - 2 * card, 5), false, `${c} ${main}`);
  }
  assert.equal(standsUpright(LEAST_STEP * 5 - 1, 5), true);
  assert.ok(LEAST_STEP >= 2 * TARGET.main && CYCLE_CARD <= WIDTHS.medium && MOST.text <= MOST.choice && SHORT < WIDTHS.medium);
});

test('room for the buttons of the window only when macOS draws them over the app', () => {
  const none = { width: 0, height: 0 };
  assert.ok(windowButtons({ macOS: true, titleBarHidden: true, fullScreen: false }).width > 0);
  for (const window of [{ macOS: true, titleBarHidden: true, fullScreen: true }, { macOS: true, titleBarHidden: false, fullScreen: false }, { macOS: false, titleBarHidden: true, fullScreen: false }]) assert.deepEqual(windowButtons(window), none);
});
