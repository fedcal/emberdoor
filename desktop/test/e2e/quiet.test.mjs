import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './launch.mjs';
import { watchFront } from '../quiet/front.mjs';

describe('the tests leave the computer to who is using it', () => {
  let s;
  let front;
  before(async () => {
    if (process.platform === 'darwin') front = watchFront();
    s = await launch({ claude: false });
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

  test('a dialog that no test answers is refused, not shown', async () => {
    await assert.rejects(s.app.evaluate(({ dialog }) => dialog.showOpenDialog({})), /no test has answered/);
  });

  test('on macOS it is never the front process, from before it starts', { skip: process.platform !== 'darwin' }, async () => {
    const { looked, unread, front: seen } = await front.stop();
    assert.ok(looked > 10 && unread === 0, `looked ${looked} times, ${unread} unreadable`);
    const pid = s.app.process().pid;
    assert.ok(!seen.includes(pid), `${pid} was in front`);
  });
});
