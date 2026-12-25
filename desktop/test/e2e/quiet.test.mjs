import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { launch } from './launch.mjs';
import { watchFront } from '../quiet/front.mjs';
import unseen from '../quiet/unseen.cjs';

const UNSEEN = unseen.isUnseen();
const visible = (s) => s.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.isVisible()));
/** On its own: how many windows are shown to someone who starts the app with these variables. */
async function shownWith(surroundings) {
  const s = await launch({ claude: false, surroundings });
  try {
    await s.app.evaluate(({ BrowserWindow }) => { for (const name of ['show', 'showInactive', 'focus', 'maximize']) BrowserWindow.getAllWindows()[0][name](); });
    await new Promise((resolve) => { setTimeout(resolve, 500); });
    return await visible(s);
  } finally { await s.close(); }
}

describe('the tests leave the computer to who is using it', () => {
  let s;
  let front;
  before(async () => {
    if (process.platform === 'darwin') front = watchFront();
    s = await launch({ claude: false, surroundings: { UNSEEN_DISPLAY: undefined } });
  });
  after(() => s?.close());

  const windows = () => s.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => [w.isVisible(), w.isFocused()]));

  test('no window is shown, whatever the app or a test asks for', async () => {
    assert.deepEqual(await windows(), [[false, false]]);
    await s.page.locator('#view-about').click();
    await s.page.locator('#view-about[aria-current=page]').waitFor();
    await s.page.keyboard.press('Tab');
    await s.app.evaluate(({ app, BrowserWindow }) => {
      const [w] = BrowserWindow.getAllWindows();
      for (const name of ['show', 'showInactive', 'focus', 'moveTop', 'maximize', 'unmaximize', 'minimize', 'restore']) w[name]();
      w.setFullScreen(true);
      w.setFullScreen(false);
      app.emit('second-instance');
      app.focus({ steal: true });
    });
    await new Promise((resolve) => { setTimeout(resolve, 500); });
    assert.deepEqual(await windows(), [[false, false]]);
  });

  test('with the variable a window is shown only on a display that xvfb-run has started above the tests', async () => {
    assert.deepEqual(await shownWith({ UNSEEN_DISPLAY: '1' }), [UNSEEN]);
  });

  test('a display that somebody else started may be a person\'s: the variable shows nothing there', { skip: !UNSEEN && 'only beside a display that xvfb-run has started for the tests' }, async () => {
    const other = spawn('Xvfb', [':77'], { stdio: 'ignore' });
    try {
      for (let i = 0; i < 100 && !existsSync('/tmp/.X11-unix/X77'); i += 1) await new Promise((resolve) => { setTimeout(resolve, 50); });
      assert.ok(existsSync('/tmp/.X11-unix/X77'), 'the other display is there');
      assert.deepEqual(await shownWith({ UNSEEN_DISPLAY: '1', DISPLAY: ':77', XAUTHORITY: undefined }), [false]);
      assert.deepEqual(await shownWith({ UNSEEN_DISPLAY: '1', WAYLAND_DISPLAY: 'wayland-0' }), [false], 'nor beside a Wayland one');
    } finally { other.kill(); }
  });

  test('a dialog that no test answers is refused, not shown', async () => {
    await assert.rejects(s.app.evaluate(({ dialog }) => dialog.showOpenDialog({})), /no test has answered/);
  });

  test('on macOS it is never the front process, from before it starts', { skip: process.platform !== 'darwin' }, async (t) => {
    const { looked, unread, said, front: seen } = await front.stop();
    const pid = s.app.process().pid;
    assert.ok(!seen.includes(pid), `${pid} was in front`);
    assert.ok(looked > 10, `looked only ${looked} times`);
    // No answer at all is a computer where this cannot be measured: that is said, and is not a pass.
    if (unread === looked) return t.skip(`not measured: none of ${looked} looks named a process; the first said: ${said}`);
    assert.equal(unread, 0, `looked ${looked} times, ${unread} unreadable; the first said: ${said}`);
  });
});
