/** What moves in the real app: the bar of a loading, one for each work and read with its sentence, and the change under the pointer. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { goTo, launch } from './launch.mjs';
import { NO_STAND_IN } from './start.mjs';

let s;
const bars = () => s.page.evaluate(() => [...document.querySelectorAll('[role=progressbar]')]
  .filter((bar) => !bar.closest('[aria-hidden=true]'))
  .map((bar) => ({ name: bar.getAttribute('aria-label'), amount: bar.getAttribute('aria-valuenow'), inPage: bar.closest('main') !== null, moves: bar.getAnimations({ subtree: true }).length })));

before(async () => { s = await launch(); });
after(() => s?.close());

test('the page that waits has the one bar, its sentence is heard, and it goes away with the work', { skip: NO_STAND_IN }, async () => {
  const program = path.join(s.home, 'bin', 'claude');
  const usual = await readFile(program, 'utf8');
  await writeFile(program, usual.replace('case "$*" in', '/bin/sleep 3\ncase "$*" in'));
  try {
    await goTo(s.page, 'plugins');
    await s.page.locator('main [role=progressbar]').waitFor();
    const [bar, ...others] = await bars();
    assert.deepEqual(others, [], 'the strip above the foot does not show the same work again');
    assert.deepEqual([bar.inPage, bar.amount, bar.moves], [true, null, 1]);
    assert.ok((await s.page.locator('#status').innerText()).includes(bar.name), 'a screen reader hears the sentence');
    await s.page.locator('[data-plugin]').first().waitFor({ timeout: 30_000 });
    assert.deepEqual(await bars(), []);
  } finally { await writeFile(program, usual); }
});

test('the change is gradual under the pointer, and a new theme is there at once, never half done', { skip: NO_STAND_IN }, async () => {
  await goTo(s.page, 'settings');
  const seen = await s.page.evaluate(async () => {
    const frame = () => new Promise(requestAnimationFrame);
    const wait = (ms) => new Promise((go) => { setTimeout(go, ms); });
    const button = document.querySelector('#theme-dark').closest('main').querySelector('[role=button]') ?? document.querySelector('nav [role=button], nav [role=link]');
    const look = () => { const { backgroundColor, borderTopColor, boxShadow, transitionDuration } = getComputedStyle(button); return { now: [backgroundColor, borderTopColor, boxShadow].join(' '), transitionDuration }; };
    const before = getComputedStyle(document.documentElement).getPropertyValue('--text');
    document.querySelector('#theme-dark').click();
    while (getComputedStyle(document.documentElement).getPropertyValue('--text') === before) await frame();
    const first = look();
    await wait(400);
    return { first: first.now, last: look().now, lasts: first.transitionDuration };
  });
  assert.equal(seen.first, seen.last);
  assert.match(seen.lasts, /^0\.2s/);
});

test('work started from a button has its bar in the strip that is always in sight, and stands still when asked', { skip: NO_STAND_IN }, async () => {
  await goTo(s.page, 'settings');
  await s.page.locator('#motion-none').click();
  await goTo(s.page, 'project');
  await s.chooseFolder(s.project);
  await s.page.locator('#open-project, #choose').first().click();
  await s.page.locator('[data-program=emberdoor]').waitFor({ timeout: 30_000 });
  const go = await s.holdChecks();
  try {
    await s.page.locator('#run-doctor').click();
    await s.page.locator('[role=progressbar][aria-label]').waitFor();
    const [bar, ...others] = await bars();
    assert.deepEqual(others, []);
    assert.deepEqual([bar.inPage, bar.amount, bar.moves], [false, null, 0]);
    assert.equal(await s.page.locator('#run-doctor').getAttribute('aria-busy'), 'true');
    const cursor = await s.page.locator('#run-doctor').evaluate((button) => getComputedStyle(button).cursor);
    assert.equal(cursor, 'default', 'a button that works has no hand');
  } finally { await go(); }
});
