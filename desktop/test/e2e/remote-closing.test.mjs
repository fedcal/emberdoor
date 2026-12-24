/**
 * A reading of the platform that nobody waits for any more stops: on macOS the app goes on without a window, and a page
 * that ended by itself is opened again as a new one, which did not ask.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as after } from 'node:timers/promises';
import { DELIVERY_NAME } from '../../src/core/delivery-file.mjs';
import { PRODUCT } from '../../src/core/identity.mjs';
import { followEnding } from './ending.mjs';
import { launch } from './launch.mjs';
import { NO_STAND_IN } from './start.mjs';

/** It writes down its number, answers the first question at once, and is slow with all the others. */
const SLOW = '#!/bin/sh\necho $$ >> "$HOME/gh.txt"\nfor last; do :; done\ncase "$last" in */acme/room-booking) ;; *) /bin/sleep 4;; esac\nprintf \'HTTP/2.0 200 OK\\r\\n\\r\\n{"full_name":"acme/room-booking"}\'\n';

const STARTED_MS = 30_000;

const WAYS = [
  { what: 'closing the window', skip: process.platform !== 'darwin' && 'only on macOS does the app go on without a window', leave: (window) => window.close() },
  { what: 'a page that ends by itself', skip: NO_STAND_IN, leave: (window) => window.webContents.forcefullyCrashRenderer() },
];

for (const { what, skip, leave } of WAYS) test(`${what} stops the programs that are going, and no other is started`, { skip, timeout: 90_000 }, async (t) => {
  const s = await launch({ claude: false });
  let ending = null;
  try {
    await mkdir(path.join(s.project, PRODUCT.folder), { recursive: true });
    await writeFile(path.join(s.project, PRODUCT.folder, DELIVERY_NAME), await readFile(new URL('../delivery.fixture.json', import.meta.url), 'utf8'));
    await writeFile(path.join(s.home, 'bin', 'gh'), SLOW, { mode: 0o755 });
    await s.chooseFolder(s.project);
    await s.page.locator('#choose').click();
    await s.page.locator('[data-program=node]').waitFor();
    const started = async () => (await readFile(path.join(s.home, 'gh.txt'), 'utf8').catch(() => '')).trim().split('\n').filter(Boolean).map(Number);
    const isGoing = (pid) => { try { return process.kill(pid, 0); } catch { return false; } };

    await s.page.evaluate((project) => { globalThis.emberdoor.ask('remote.ask', { project }); }, s.project);
    // With no end of its own the wait would go on after the test has failed, and the file would never finish.
    const until = Date.now() + STARTED_MS;
    while ((await started()).length < 3) { assert.ok(Date.now() < until, 'the programs of the reading were not started'); await after(50); }
    assert.ok((await started()).some(isGoing), 'a slow one is going');
    ending = await followEnding(s.app);
    await s.app.evaluate(({ BrowserWindow }, act) => { new Function('window', `(${act})(window)`)(BrowserWindow.getAllWindows()[0]); }, String(leave));
    await after(1000);
    const before = await started();
    assert.deepEqual(before.filter(isGoing), []);
    await after(4500);
    assert.deepEqual(await started(), before);
  } finally {
    if (ending) t.diagnostic(await ending());
    await s.close();
  }
});
