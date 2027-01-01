/** An app that was stopped, not closed, says so at its next start: on the page, and as a line of what it did. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { goTo, launch } from './launch.mjs';
import { endApp } from './start.mjs';

const SAID = /did not close in the usual way/;

test('a run that was stopped is told once, and one that was closed is not', async () => {
  const first = await launch({ claude: false });
  let last = first;
  try {
    assert.doesNotMatch(await first.page.locator('body').innerText(), SAID);
    // As a crash of the program does: no code of the app runs.
    const gone = once(first.app.process(), 'exit');
    // On Windows the process is a shell with the app under it (start.mjs): the shell alone would leave the app going.
    endApp(first.app.process());
    await gone;

    last = await launch({ claude: false, again: first.home });
    await last.page.getByText(SAID).waitFor();
    await goTo(last.page, 'about');
    await last.page.locator('[data-log=failed]', { hasText: 'The run before' }).waitFor();
    assert.notEqual(await last.stop(), null, 'it closed by itself');

    last = await launch({ claude: false, again: first.home });
    assert.doesNotMatch(await last.page.locator('body').innerText(), SAID);
  } finally { await last.close(); }
});
