/**
 * The workspace in the real window, under the real policy of the page: the figures are drawn, a movement starts from news
 * alone, and a stop ends it. The desks are given in place of the engine, which no test starts.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ON } from '../../src/parts/index.mjs';
import { loadAxe, runAxe } from './axe.mjs';
import { goTo, launch } from './launch.mjs';
import { NO_STAND_IN } from './start.mjs';

const skip = ON.engine ? NO_STAND_IN : 'the switch of the engine is off';
const [DEVELOPER, REVIEWER] = ['emberdoor-dev:spring-engineer', 'emberdoor-dev:appsec-reviewer'];
const now = (ago = 0) => `${new Date(Date.now() - ago).toISOString().slice(0, 19)}Z`;
const desk = (id, agent, state, more = {}) => ({ id, key: `${id}-r-1-t-1-1`, taskId: 'github:example/orders#70', agent, state, status: null, document: null, at: now(), walk: null, fresh: false, left: false, ...more });

describe('the workspace', { skip }, () => {
  let s;
  const refused = [];
  /** Answers with these desks from now on, and tells the window that something has changed, as the computer's side does. */
  async function tell(desks, programs = []) {
    await s.app.evaluate(({ ipcMain, BrowserWindow }, data) => {
      ipcMain.removeHandler('workspace.read');
      ipcMain.handle('workspace.read', () => ({ ok: true, data }));
      globalThis.told = (globalThis.told ?? 0) + 1;
      BrowserWindow.getAllWindows()[0].webContents.send('news', 'workspace', globalThis.told);
    }, { desks, last: null, programs, asks: [] });
    const shown = programs.length ? '#workspace-program' : '#workspace-empty-title';
    await s.page.locator(desks.length ? `[data-desk="${desks.at(-1).id}"][data-state="${desks.at(-1).state}"]` : shown).waitFor();
  }
  const moving = () => s.script("document.getAnimations().filter((one) => one instanceof CSSAnimation && one.effect.target?.closest?.('.fg') && one.playState === 'running').length");
  before(async () => {
    s = await launch();
    s.page.on('console', (message) => { if (/Content Security Policy|Trusted/.test(message.text())) refused.push(message.text()); });
    await s.page.emulateMedia({ reducedMotion: 'no-preference' });
    await s.chooseFolder(s.project);
    await s.page.locator('#choose').press('Enter');
    await goTo(s.page, 'workspace');
  });
  after(() => s?.close());

  test('without desks the house is dark, and nothing moves', async () => {
    await s.page.locator('#workspace-empty-title').waitFor();
    assert.equal(await moving(), 0);
  });

  test('a program without an agent is a sentence with its phase and since when, and no figure', async () => {
    await tell([], [{ taskId: 'github:example/orders#70', phase: 'analysis', since: now(125_000), state: 'running', agents: 'none-yet' }]);
    const said = await s.page.locator('main').innerText();
    assert.match(said, /Claude Code is working on the analysis, for 2 minutes\. No agent has a desk yet\./);
    assert.doesNotMatch(said, /dark|Nobody is at work/);
    assert.equal(await s.script("document.querySelectorAll('.fg-desk').length"), 0);
    await loadAxe(s);
    assert.deepEqual((await runAxe(s)).wrong, []);
    if (process.env.PICTURES) await s.page.screenshot({ path: `${process.env.PICTURES}/workspace-program.png` });
    await tell([]);
  });

  test('the sheet of the figures is accepted by the policy, and a worker that starts moves', async () => {
    await tell([desk('desk-1', DEVELOPER, 'working', { walk: 'sit', fresh: true })]);
    assert.ok(await moving() > 5);
    assert.equal(await s.script("getComputedStyle(document.querySelector('.fg-svg')).display"), 'block');
    assert.deepEqual(refused, []);
  });

  test('who is at rest without news does not move, and neither does a silence', async () => {
    await tell([desk('desk-1', DEVELOPER, 'working', { at: now(61_000) }), desk('desk-2', REVIEWER, 'seated', { at: null })]);
    assert.equal(await moving(), 0);
  });

  test('the button stops every movement, and its release starts none until there is news', async () => {
    await tell([desk('desk-1', DEVELOPER, 'working', { at: now(1000), fresh: true })]);
    assert.ok(await moving() > 0);
    await s.page.locator('#workspace-motion').press('Enter');
    await s.page.locator('main [data-motion=none]').waitFor();
    assert.equal(await moving(), 0);
    await s.page.locator('#workspace-motion').press('Enter');
    await s.page.locator('main [data-motion=none]').waitFor({ state: 'detached' });
    assert.equal(await moving(), 0);
  });

  test('forty desks have no sideways scroll at 320 wide, and nothing that a program can find is wrong', async () => {
    await tell(Array.from({ length: 40 }, (_, i) => desk(`desk-${i + 10}`, i % 2 ? DEVELOPER : REVIEWER, i % 3 ? 'delivered' : 'asking', { document: 'docs/tasks/70/guide.md' })));
    await loadAxe(s);
    assert.deepEqual((await runAxe(s)).wrong, []);
    await s.page.setViewportSize({ width: 320, height: 700 });
    assert.ok(await s.script('document.documentElement.scrollWidth <= innerWidth'));
  });
});
