/**
 * From the workspace to one worker and to the passages (E-31, E-32, E-33) in the real window, under the real policy of the
 * page. The desks are given in place of the engine, which no test starts. The documents are real ones, in a real repository,
 * and the program of the plugin reads them. `PICTURES` names a folder for a picture of each page, for a person to look at.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmod, rename, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { writeHandoff } from '../../../plugins/emberdoor-core/lib/task-trace.mjs';
import { placeIn, project, tempDir, WORK } from '../../../plugins/emberdoor-core/test/task-trace-fixtures.mjs';
import { ON } from '../../src/parts/index.mjs';
import { loadAxe, runAxe } from './axe.mjs';
import { goTo, launch } from './launch.mjs';
import { NO_STAND_IN } from './start.mjs';

const skip = ON.engine ? NO_STAND_IN : 'the switch of the engine is off';
const KEY = 'PRE-70';
const TASK = `jira:example.atlassian.net/PRE#${KEY}`;
const [ANALYST, DEVELOPER] = ['emberdoor-pmo:requirements-analyst', 'emberdoor-dev:spring-engineer'];
const now = () => `${new Date().toISOString().slice(0, 19)}Z`;
const nameOf = (number) => `.emberdoor/blackboard/tasks/${KEY}/000${number}.json`;
const desk = (id, agent, state, more = {}) => ({ id, key: `${id}-r-1-t-1-1`, taskId: TASK, agent, state, status: null, tool: null, caller: null, document: null, at: now(), walk: null, fresh: false, left: false, ...more });
const DESKS = () => [desk('desk-1', ANALYST, 'delivered', { document: nameOf(1) }), desk('desk-2', DEVELOPER, 'working', { tool: 'Edit', caller: ANALYST, fresh: true })];
const PAGES = ['workspace', 'worker', 'handoffs'];
const MOST_TABS = 60;

describe('from a desk to its worker and to the passages', { skip }, () => {
  let s;
  let root;
  const refused = [];
  const hand = (more) => writeHandoff(root, { ...WORK, ...more }, { ordered: KEY, run: 'r-1' });
  const main = () => s.page.locator('main').innerText();
  const focused = () => s.script('document.activeElement.id');
  const moving = () => s.script("document.getAnimations().filter((one) => one instanceof CSSAnimation && one.effect.target?.closest?.('.fg') && one.playState === 'running').length");
  /** The session, as launch.mjs finds it: for a setting, whose own page has a test of its own. */
  const choose = (name, value) => s.page.evaluate(([setting, chosen]) => {
    const it = document.getElementById('root');
    return it[Object.keys(it).find((key) => key.startsWith('__reactContainer$'))].child.memoizedProps.session.changeSetting(setting, chosen);
  }, [name, value]);
  /** News as the computer's side sends it: from the main process, through the real preload. */
  const send = (name) => s.app.evaluate(({ BrowserWindow }, said) => {
    globalThis.told = (globalThis.told ?? 0) + 1;
    BrowserWindow.getAllWindows()[0].webContents.send('news', said, globalThis.told);
  }, name);
  async function sit(desks) {
    await s.app.evaluate(({ ipcMain }, data) => {
      ipcMain.removeHandler('workspace.read');
      ipcMain.handle('workspace.read', () => ({ ok: true, data }));
    }, { desks, last: null, programs: [], asks: [] });
    await send('workspace');
  }
  /** Presses Tab as a person does, until this control has the keyboard. */
  async function tabTo(id) {
    for (let i = 0; i < MOST_TABS; i += 1) {
      await s.page.keyboard.press('Tab');
      if (await focused() !== id) continue;
      const isSeen = await s.script('(() => { const it = document.activeElement; const { left, top, width, height } = it.getBoundingClientRect(); return it.contains(document.elementFromPoint(left + width / 2, top + height / 2)); })()');
      assert.ok(isSeen, `${id} has the keyboard and is under something else`);
      return;
    }
    assert.fail(`the keyboard never comes to ${id}`);
  }
  const READY = { workspace: '#open-desk-1', worker: '#worker-delivered', handoffs: '#handoff-paper' };
  async function openPage(view) {
    if (view === 'worker') {
      await goTo(s.page, 'workspace');
      await s.page.locator('#open-desk-1').click();
    } else await goTo(s.page, view);
    await s.page.locator(READY[view]).waitFor();
  }

  /** The page is drawn again for its new width a moment later: in a narrow window the menu is behind a button. */
  async function resize(width, height = 800) {
    await s.page.setViewportSize({ width, height });
    await s.page.locator('#open-menu').waitFor({ state: width < 640 ? 'attached' : 'detached' });
  }
  /** The page scrolls inside the window, so the whole of it is seen only in a tall one. */
  async function picture(name, width) {
    await resize(width, 2400);
    await s.page.screenshot({ path: path.join(process.env.PICTURES, `${name}.png`) });
    await resize(width);
  }

  before(async () => {
    root = project({ keys: [KEY] });
    hand({ producedBy: 'requirements-analyst', to: ['spring-engineer'], wave: 'analysis', artifacts: [{ path: `docs/tasks/${KEY}/conditions.md` }], summary: 'Five conditions.' });
    hand({ producedBy: 'spring-engineer', to: ['appsec-reviewer'], wave: 'code', artifacts: [{ path: 'src/bookings/move.java' }], summary: 'The code of the move.' });
    s = await launch();
    // The app of the test finds only its own programs, and the one that reads the passages needs the real git.
    const git = path.join(s.home, 'bin', 'git');
    await writeFile(git, `#!/bin/sh\nexec "${execFileSync('/bin/sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim()}" "$@"\n`);
    await chmod(git, 0o755);
    s.page.on('console', (message) => { if (/Content Security Policy|Trusted/.test(message.text())) refused.push(message.text()); });
    await s.page.emulateMedia({ reducedMotion: 'no-preference' });
    await s.chooseFolder(root);
    await s.page.locator('#choose').press('Enter');
    await goTo(s.page, 'workspace');
    await sit(DESKS());
    await s.page.locator('#open-desk-2').waitFor();
  });
  after(() => s?.close());

  test('with the keyboard alone: from a desk to its worker, to what it delivered, and back to the workspace', async () => {
    await tabTo('open-desk-1');
    await s.page.keyboard.press('Enter');
    await s.page.locator('#worker-delivered').waitFor();
    assert.equal(await focused(), 'title');
    assert.match(await main(), /Requirements analyst[\s\S]*conditions\.md[\s\S]*Only that its form is valid/);
    await tabTo('open-handoff');
    await s.page.keyboard.press('Enter');
    await s.page.locator('#handoff-paper').waitFor();
    assert.equal(await focused(), 'title');
    assert.match(await main(), /Five conditions\.[\s\S]*move\.java/);
    await tabTo('passage-0002');
    await s.page.keyboard.press('Enter');
    await s.page.getByText('The code of the move.').waitFor();
    await s.page.waitForFunction(() => document.activeElement.id === 'handoff-paper');
    await tabTo('from-handoffs-workspace');
    await s.page.keyboard.press('Enter');
    await s.page.locator('#open-desk-1').waitFor();
    assert.equal(await focused(), 'title');
    await tabTo('open-desk-2');
    await s.page.keyboard.press('Enter');
    await s.page.locator('#worker-will').waitFor();
    await tabTo('from-worker-workspace');
    await s.page.keyboard.press('Enter');
    await s.page.locator('#open-desk-2').waitFor();
  });

  test('the sheet of the figures is accepted by the policy on the page of a worker too', async () => {
    await openPage('worker');
    assert.equal(await s.script("getComputedStyle(document.querySelector('main .fg-svg')).display"), 'block');
    assert.deepEqual(refused, []);
  });

  for (const theme of ['light', 'dark']) for (const width of [1280, 320]) {
    test(`${theme}, ${width} wide: no sideways scroll, and nothing that a program can find is wrong`, async () => {
      await choose('theme', theme);
      await resize(width);
      try {
        for (const view of PAGES) {
          await openPage(view);
          if (process.env.PICTURES) await picture(`${view}-${theme}-${width}`, width);
          await loadAxe(s);
          assert.deepEqual((await runAxe(s)).wrong, [], view);
          assert.ok(await s.script('document.documentElement.scrollWidth <= innerWidth'), view);
          const cut = await s.script("[...document.querySelectorAll('main *')].filter((one) => { const { left, right, width } = one.getBoundingClientRect(); return width > 0 && !one.closest('svg') && (left < -1 || right > innerWidth + 1); }).map((one) => one.id || one.textContent.slice(0, 40))");
          assert.deepEqual(cut, [], `${view}: something is outside the window`);
        }
      } finally { await resize(1280); await choose('theme', 'system'); }
    });
  }

  test('"Nothing moves" stops the figure of a worker, and "Always on" moves it also when the system asks for less', async () => {
    let pieces = 0;
    /** Another piece of work each time, with a key of its own: news that is not new starts nothing again. */
    async function works() {
      pieces += 1;
      const key = `piece-${pieces}`;
      await goTo(s.page, 'workspace');
      await sit([desk('desk-2', DEVELOPER, 'working', { key, tool: 'Edit', fresh: true })]);
      await s.page.locator(`main .fg-svg[data-key="${key}"]`).waitFor();
      await s.page.locator('#open-desk-2').click();
      await s.page.locator('#worker-will').waitFor();
    }
    try {
      await works();
      assert.ok(await moving() > 0, 'as the system, which asks for nothing');
      await choose('motion', 'none');
      await works();
      assert.equal(await moving(), 0);
      await s.page.emulateMedia({ reducedMotion: 'reduce' });
      await choose('motion', 'system');
      await works();
      assert.equal(await moving(), 0);
      assert.match(await main(), /asks for less motion/);
      await choose('motion', 'on');
      await works();
      assert.ok(await moving() > 0, 'always on');
      assert.doesNotMatch(await main(), /asks for less motion/);
      await s.page.locator('#workspace-motion').press('Enter');
      await s.page.locator('main [data-motion=none]').waitFor();
      assert.equal(await moving(), 0);
    } finally {
      await choose('motion', 'system');
      await s.page.emulateMedia({ reducedMotion: 'no-preference' });
      await sit(DESKS());
    }
  });

  test('news of a new passage comes through the preload, and what is open stays open', async () => {
    await openPage('handoffs');
    await s.page.locator('#passage-0001').press('Enter');
    await s.page.getByText('Five conditions.').waitFor();
    hand({ producedBy: 'appsec-reviewer', to: ['release-engineer'], wave: 'review', artifacts: [{ path: 'review.txt' }], summary: 'Nothing serious.' });
    await send('handoffs');
    await s.page.locator('#passage-0003').waitFor();
    assert.match(await main(), /Five conditions\./);
    assert.match(await main(), /handed over for PRE-70: 3\./);
  });

  test('a passage that by now is a link that leads out opens nothing and says so, and its worker has not delivered', async () => {
    await openPage('handoffs');
    const [file, outside] = [path.join(placeIn(root, KEY), '0001.json'), path.join(tempDir('outside'), 'other.json')];
    await rename(file, outside);
    await symlink(outside, file);
    await s.page.locator('#passage-0001').press('Enter');
    await s.page.locator('#handoff-refused-title').waitFor();
    assert.equal(await focused(), 'handoff-paper');
    assert.doesNotMatch(await main(), /Five conditions/);
    await goTo(s.page, 'workspace');
    await s.page.locator('#open-desk-1').click();
    await s.page.locator('#worker-refused').waitFor();
    assert.doesNotMatch(await main(), /^(?:Delivered|Has delivered)$/m);
    assert.deepEqual(refused, []);
  });
});
