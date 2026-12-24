/**
 * What only a window on the screen can show: `npm run test:shown`. It takes the keyboard and the whole screen
 * for about a minute, so on a person's computer it is run only when that person has agreed.
 *
 *   1. the system's own full screen, both ways, is told to the page, and Escape leaves it
 *   2. Escape closes an open list of choices and leaves full screen alone
 *   3. the system's own maximise is remembered, not its size as the usual one
 *   4. a window closed in full screen opens in full screen
 *   5. a second start of the app brings its window in front of another
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from '../e2e/launch.mjs';

const first = (s, name) => s.app.evaluate(({ BrowserWindow }, n) => BrowserWindow.getAllWindows()[0][n](), name);
const full = (s, on) => s.script(`window.foundry.ask('display.change', { fullScreen: ${on} })`);
const until = async (what, wanted) => {
  for (let i = 0; i < 100; i += 1) {
    if ((await what()) === wanted) return;
    await new Promise((resolve) => { setTimeout(resolve, 100); });
  }
  assert.fail(`never became ${wanted}`);
};

describe('on the screen', () => {
  let s;
  before(async () => { s = await launch({ claude: false, shown: true }); });
  after(() => s?.close());

  test('full screen is the system\'s, is told to the page, and Escape leaves it', async () => {
    await full(s, true);
    await until(() => first(s, 'isFullScreen'), true);
    await s.page.keyboard.press('Escape');
    await until(() => first(s, 'isFullScreen'), false);
  });

  test('Escape closes an open list of choices and leaves full screen alone', async () => {
    await s.chooseFolder(s.project);
    await s.page.locator('#choose').click();
    await s.page.locator('#view-config').click();
    await full(s, true);
    await until(() => first(s, 'isFullScreen'), true);
    await s.page.locator('[id="tools.repository.credential.store"]').click();
    await s.page.keyboard.press('Escape');
    await new Promise((resolve) => { setTimeout(resolve, 1500); });
    assert.equal(await first(s, 'isFullScreen'), true);
    await full(s, false);
    await until(() => first(s, 'isFullScreen'), false);
  });

  test('a window made large keeps the size it had', async () => {
    const { width, height } = await first(s, 'getBounds');
    await first(s, 'maximize');
    await until(() => first(s, 'isMaximized'), true);
    const normal = await first(s, 'getNormalBounds');
    assert.deepEqual([normal.width, normal.height], [width, height]);
    await first(s, 'unmaximize');
  });

  test('a second start brings the window in front of another', async () => {
    await s.app.evaluate(({ BrowserWindow }) => { globalThis.other = new BrowserWindow({ width: 300, height: 200 }); });
    await s.app.evaluate(() => { globalThis.other.focus(); });
    await until(() => s.app.evaluate(() => globalThis.other.isFocused()), true);
    await s.app.evaluate(({ app }) => { app.emit('second-instance'); });
    await until(() => s.app.evaluate(() => globalThis.other.isFocused()), false);
    await s.app.evaluate(() => { globalThis.other.destroy(); });
  });
});

test('a window closed in full screen opens in full screen', async () => {
  const s = await launch({ claude: false, shown: true });
  let last = s;
  try {
    await full(s, true);
    await until(() => first(s, 'isFullScreen'), true);
    await s.stop();
    last = await launch({ claude: false, shown: true, again: s.home });
    await until(() => first(last, 'isFullScreen'), true);
  } finally { await last.close(); }
});
