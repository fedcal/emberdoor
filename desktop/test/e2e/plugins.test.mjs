/** The page of the plugins in the real app, with a stand-in for Claude Code: what it asks, what it shows, what it never does. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PRODUCT } from '../../src/core/identity.mjs';
import { loadAxe, runAxe } from './axe.mjs';
import { goTo, launch } from './launch.mjs';
import { NO_STAND_IN } from './start.mjs';

const CORE = `${PRODUCT.plugin}@${PRODUCT.marketplace}`;

describe('the plugins of Claude Code', { skip: NO_STAND_IN }, () => {
  let s;
  const main = () => s.page.locator('main').innerText();
  const listIs = (list) => writeFile(path.join(s.home, 'plugins.json'), typeof list === 'string' ? list : JSON.stringify(list));
  const lookAgain = async () => { await s.page.locator('#look-for-plugins').press('Enter'); await s.page.locator('#status', { hasText: /list of the plugins/ }).waitFor(); };
  before(async () => { s = await launch({ emberdoor: '0.0.1' }); });
  after(() => s?.close());

  test('are asked for when the page opens, also with no project, and never before', async () => {
    assert.deepEqual(await s.questions(), []);
    await goTo(s.page, 'plugins');
    await s.page.locator(`[data-plugin=${PRODUCT.plugin}]`).waitFor();
    assert.deepEqual(await s.questions(), ['--version', 'plugin list --json']);
    assert.match(await main(), /No project is open[\s\S]*Read on/);
    assert.equal(await s.page.locator(`[data-plugin=${PRODUCT.plugin}]`).getAttribute('data-state'), 'on');
  });

  test('the commands are there to copy, and none of them is run', async () => {
    await s.page.locator('#plugin-commands-0').press('Enter');
    const text = await main();
    for (const command of [`claude plugin marketplace update ${PRODUCT.marketplace}`, `claude plugin update ${CORE} --scope user`, `claude plugin disable ${CORE} --scope user`, `claude plugin uninstall ${CORE} --scope user --keep-data`]) assert.ok(text.includes(command), command);
    const chosen = await s.page.getByText(`claude plugin disable ${CORE} --scope user`).evaluate((e) => { getSelection().selectAllChildren(e); return String(getSelection()); });
    assert.equal(chosen, `claude plugin disable ${CORE} --scope user`, 'it can be selected whole');
    assert.deepEqual([...new Set(await s.questions())], ['--version', 'plugin list --json']);
  });

  test('the button of a card names its plugin, and the keyboard reaches it before what opens under it', async () => {
    await listIs([{ id: CORE, version: '99.0.0', scope: 'user', enabled: false, installPath: '/x' }]);
    await lookAgain();
    const turnOn = s.page.getByRole('button', { name: `Turn on: ${PRODUCT.plugin}`, exact: true });
    await turnOn.waitFor();
    const commands = s.page.getByRole('button', { name: `Commands and removal: ${PRODUCT.plugin}`, exact: true });
    await turnOn.focus();
    await s.page.keyboard.press('Tab');
    assert.equal(await commands.evaluate((e) => e === document.activeElement), true);
  });

  test('a list that changed is seen when the person looks again, and the button keeps the focus', async () => {
    await listIs([{ id: CORE, version: '99.0.0', scope: 'user', enabled: false, installPath: '/x' }, { id: 'formatter@tools', version: '1.2.3', scope: 'user', enabled: true, installPath: '/x' }]);
    await lookAgain();
    await s.page.locator('[data-other=formatter][data-state=on]').waitFor();
    assert.equal(await s.page.locator(`[data-plugin=${PRODUCT.plugin}]`).getAttribute('data-state'), 'off');
    assert.equal(await s.page.locator('#look-for-plugins').evaluate((e) => e === document.activeElement), true);
  });

  test('no WCAG 2.2 AA problem that a program can find, with a list and without', async () => {
    await loadAxe(s);
    assert.deepEqual((await runAxe(s)).wrong, []);
    await listIs('Installed plugins:');
    await lookAgain();
    await s.page.locator('[data-unknown=odd]').waitFor();
    assert.match(await main(), /form that this app does not know[\s\S]*9\.8\.7/);
    assert.deepEqual((await runAxe(s)).wrong, []);
  });
});

/** In an app of its own: the list can be asked for only a few times a minute. */
describe('the button that updates all', { skip: NO_STAND_IN }, () => {
  test('is the main one when something is behind, and an ordinary one when nothing is seen behind', async () => {
    const s = await launch();
    try {
      const colour = (id) => s.page.locator(`#${id}`).evaluate((e) => getComputedStyle(e).backgroundColor);
      const both = async (version) => {
        await writeFile(path.join(s.home, 'plugins.json'), JSON.stringify([CORE, `${PRODUCT.command}-ops@${PRODUCT.marketplace}`].map((id, i) => ({ id, version: i === 0 ? '99.0.0' : version, scope: 'user', enabled: true, installPath: '/x' }))));
        await goTo(s.page, 'plugins');
        await s.page.locator('#look-for-plugins').press('Enter');
        await s.page.locator(`[data-plugin=${PRODUCT.command}-ops][data-newer="${version === '99.0.0' ? 'unknown' : '99.0.0'}"]`).waitFor();
        // A button goes back to its colour little by little when its work ends.
        await s.page.waitForFunction(() => !document.querySelector('main [aria-busy=true]') && !document.getAnimations().some((change) => change instanceof CSSTransition));
        return [await colour('plugins-update-all'), await colour(`plugins-refresh-${PRODUCT.marketplace}`)];
      };
      const [all, ordinary] = await both('98.0.0');
      assert.notEqual(all, ordinary);
      assert.equal(all, await colour('plugin-1-update'), 'the same as the main button of a card');
      const [calm, beside] = await both('99.0.0');
      assert.equal(calm, beside);
    } finally { await s.close(); }
  });
});

describe('the plugin on Home', { skip: NO_STAND_IN }, () => {
  let s;
  before(async () => { s = await launch(); });
  after(() => s?.close());

  test('is not shown as on when it is off, or when nobody says, and Plugins says the same', async () => {
    const list = path.join(s.home, 'plugins.json');
    const [ours] = JSON.parse(await readFile(list, 'utf8'));
    const say = async (more, on) => {
      await writeFile(list, JSON.stringify([{ ...ours, ...more }]));
      await goTo(s.page, 'project');
      await s.page.locator('#look-again').press('Enter');
      await s.page.locator(`[data-program=emberdoor][data-on=${on}]`).waitFor();
      const home = await s.page.locator('[data-program=emberdoor]').innerText();
      await goTo(s.page, 'plugins');
      await s.page.locator('#look-for-plugins').press('Enter');
      await s.page.locator(`[data-plugin=${PRODUCT.plugin}][data-state=${on}]`).waitFor();
      return home;
    };
    await s.chooseFolder(s.project);
    await s.page.locator('#choose').click();
    await s.page.locator('[data-program=emberdoor][data-on=on]').waitFor();
    assert.match(await say({ enabled: false, projectEnabled: true }, 'off'), /switched off for this project/);
    assert.match(await say({ enabled: undefined, projectEnabled: true }, 'unknown'), /did not say whether it is on/);
    assert.doesNotMatch(await say({ enabled: true }, 'on'), /switched off|did not say/);
  });
});

describe('a Claude Code that does not answer', { skip: NO_STAND_IN }, () => {
  /** The first time it is asked for its plugins it writes down its number and stays; from then on it answers. */
  const STAYS = '#!/bin/sh\necho "$*" >> "$HOME/asked.txt"\ncase "$*" in\n  --version) echo "9.8.7 (stand-in)";;\n  *) if [ ! -e "$HOME/stays.txt" ]; then echo $$ > "$HOME/stays.txt"; exec /bin/sleep 120; fi; /bin/cat "$HOME/plugins.json";;\nesac\n';
  const LATE = { timeout: 30_000 };

  test('is not asked again while it is there, and is when the app was closed and opened again', async () => {
    let s = await launch();
    let stays = null;
    const lists = async () => (await s.questions()).filter((question) => question.startsWith('plugin')).length;
    try {
      await writeFile(path.join(s.home, 'bin', 'claude'), STAYS, { mode: 0o755 });
      await goTo(s.page, 'plugins');
      await s.page.locator('[data-unknown=timeout]').waitFor(LATE);
      assert.match(await s.page.locator('main').innerText(), /quit the app and open it again/);
      stays = Number(await readFile(path.join(s.home, 'stays.txt'), 'utf8'));
      assert.ok(process.kill(stays, 0), 'it was not stopped');
      await s.page.locator('#look-for-plugins').press('Enter');
      await s.page.locator('#status', { hasText: 'The list of the plugins is not known' }).waitFor(LATE);
      assert.equal(await lists(), 1, 'a second one was started');

      assert.notEqual(await s.stop(), null, 'the app did not leave by itself');
      assert.ok(process.kill(stays, 0), 'it ended with the app, so this proves nothing');
      s = await launch({ again: s.home });
      await goTo(s.page, 'plugins');
      await s.page.locator(`[data-plugin=${PRODUCT.plugin}]`).waitFor(LATE);
      assert.equal(await lists(), 2);
    } finally {
      if (stays) try { process.kill(stays); } catch { /* It has ended. */ }
      await s.close();
    }
  });
});
