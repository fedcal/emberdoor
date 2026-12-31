/**
 * Screen E-34 in the real app, hidden. First the computer's side as it is: a real repository and the plugin's own
 * program, for a task whose analysis nobody approved. A yes counts only with a main branch of a platform, which no test
 * has, so the page of an assigned task is then given in place of the computer's side, judged by the plugin's library.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, symlink } from 'node:fs/promises';
import path from 'node:path';
import { createJsonStore } from '../../src/computer/json-store.mjs';
import { createDigest } from '../../src/computer/tasks/digest.mjs';
import { viewOf } from '../../src/core/engine/team.mjs';
import { ON } from '../../src/parts/index.mjs';
import { createStore } from '../../src/services/tasks/store.mjs';
import { changeTeam, checkTeam, loadTeamRules, proposeTeam } from '../../../plugins/emberdoor-core/lib/task-team.mjs';
import { repository } from '../tasks/analysis-repo.mjs';
import { whole } from '../tasks/analysis-text.mjs';
import { taskFrom } from '../tasks/platform.mjs';
import { loadAxe, runAxe } from './axe.mjs';
import { goTo, launch } from './launch.mjs';
import { NO_STAND_IN } from './start.mjs';

const skip = ON.engine ? NO_STAND_IN : 'the switch of the engine is off';
const ID = 'github:acme/room-booking#1';
/** The version that the page was drawn from, which every press gives back. */
const SEEN = { tip: 'a'.repeat(40), analysis: `sha256:${'a'.repeat(64)}` };
const WRITER = 'emberdoor-research:technical-writer';

function assigned() {
  const rules = loadTeamRules();
  const installed = Object.entries(rules.departments).map(([plugin, agents]) => ({ plugin, enabled: true, agents }));
  const touches = { code: { answer: 'yes', point: 'C1', kinds: ['go'] }, documents: { answer: 'yes', point: 'C2' } };
  const proposal = proposeTeam({ touches }, { rules, installed });
  const team = changeTeam(proposal).team;
  const check = { ...checkTeam(proposal, team.map(({ id }) => id), []), refused: [] };
  const view = viewOf({ answer: { proposal, change: null, check }, saved: { state: 'absent', saved: null }, analysis: 'x', touches });
  return { ...view, choices: [], seen: SEEN, stage: 'assigned', analysisTeam: [{ id: 'emberdoor-core:context-broker', available: 'yes' }] };
}

/** An action of the session, as a page would call it. */
const act = (page, name, argument) => page.evaluate(([method, value]) => {
  const root = document.getElementById('root');
  const { child } = root[Object.keys(root).find((key) => key.startsWith('__reactContainer$'))];
  return child.memoizedProps.session[method](value);
}, [name, argument]);

describe('the team of a task', { skip }, () => {
  let s;
  let repo;
  const running = () => s.script("document.getAnimations().filter((one) => one.playState === 'running').length");
  /** What still moves after the entrance of a page, which is 420 ms and once. What never ends is still counted after two seconds. */
  const moving = async () => {
    for (let left = 20; left > 0 && await running() > 0; left -= 1) await new Promise((resolve) => { setTimeout(resolve, 100); });
    return running();
  };
  const focused = () => s.script('document.activeElement?.id ?? null');
  const press = (id) => s.page.locator(`[id="${id}"]`).press('Enter');
  const calls = () => s.app.evaluate(() => globalThis.changes);

  before(async () => {
    repo = await repository();
    await repo.commit('analysis/1', { 'docs/tasks/1/analysis.md': whole() });
    s = await launch();
    await mkdir(path.join(s.home, 'bin'), { recursive: true });
    await symlink(path.join(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), 'git'), path.join(s.home, 'bin', 'git'));
    const store = createStore({ dataStore: createJsonStore(s.data), project: { folder: () => repo.folder, need: () => repo.folder }, digest: createDigest() });
    await store.save([taskFrom({ sourceId: '1', place: 'acme/room-booking', title: 'Move a booking', state: 'open' })]);
    await s.page.emulateMedia({ reducedMotion: 'no-preference' });
    await s.chooseFolder(repo.folder);
    await s.page.locator('#choose').click();
    await goTo(s.page, 'workspace');
    await act(s.page, 'openTask', ID);
    await act(s.page, 'show', 'team');
    await loadAxe(s);
  });
  after(async () => {
    await s?.close();
    await repo?.done();
  });

  test('before the analysis is approved there is who writes it, asked of the plugin, and no choice is written', async () => {
    await s.page.locator('[data-analyst="emberdoor-core:context-broker"]').waitFor();
    assert.equal(await s.page.locator('#team-members').count(), 0);
    const refs = repo.git('for-each-ref', '--format=%(refname) %(objectname)');
    const reply = await s.script(`window.emberdoor.ask('team.change', ${JSON.stringify({ project: repo.folder, id: ID, act: 'add', agent: WRITER })})`);
    assert.deepEqual(reply.data, { outcome: 'refused', reason: 'not-assigned' });
    assert.equal(repo.git('for-each-ref', '--format=%(refname) %(objectname)'), refs);
    assert.equal(await moving(), 0);
  });

  test('by keyboard: a removal is confirmed on its panel, and keeping writes nothing', async () => {
    await s.app.evaluate(({ ipcMain }, view) => {
      globalThis.changes = [];
      ipcMain.removeHandler('team.read');
      ipcMain.handle('team.read', () => ({ ok: true, data: view }));
      ipcMain.removeHandler('team.change');
      ipcMain.handle('team.change', (_event, request) => { globalThis.changes.push(request); return { ok: true, data: { outcome: 'saved' } }; });
    }, assigned());
    await act(s.page, 'readTeam');
    await press(`team-remove-${WRITER}`);
    await s.page.locator('#team-panel').waitFor();
    assert.equal(await focused(), 'team-panel');
    assert.deepEqual((await runAxe(s)).wrong, []);
    await press('team-remove-no');
    await s.page.locator('#team-panel').waitFor({ state: 'detached' });
    assert.equal(await focused(), `team-remove-${WRITER}`);
    assert.deepEqual(await calls(), []);
    await press(`team-remove-${WRITER}`);
    await s.page.keyboard.press('Tab');
    assert.equal(await focused(), 'team-remove-yes');
    await s.page.keyboard.press('Enter');
    await s.page.locator('#team-panel').waitFor({ state: 'detached' });
    assert.deepEqual((await calls()).map(({ act: what, agent }) => [what, agent]), [['remove', WRITER]]);
    assert.deepEqual((await calls())[0].seen, SEEN);
    await s.page.waitForFunction(() => document.activeElement?.id === 'title');
    assert.equal(await moving(), 0);
  });

  test('nobody is chosen beforehand for code that has no writer', async () => {
    await press('team-gap-no-writer-go');
    assert.equal(await focused(), 'team-panel');
    assert.equal(await s.page.locator('[id="team-pick-yes"]').getAttribute('aria-disabled'), 'true');
    assert.equal(await s.page.locator('select#team-pick').inputValue(), '');
    assert.deepEqual((await runAxe(s)).wrong, []);
    await s.page.locator('select#team-pick').selectOption('emberdoor-dev:python-engineer');
    await press('team-pick-yes');
    await s.page.locator('#team-panel').waitFor({ state: 'detached' });
    assert.deepEqual((await calls()).at(-1).agent, 'emberdoor-dev:python-engineer');
    assert.equal(await moving(), 0);
  });

  test('by keyboard: the departments that were not called open, and each says why', async () => {
    await press('team-not-called');
    await s.page.locator('[data-not-called]').first().waitFor();
    assert.equal(await s.page.getByText('Reason not known.').count(), 0);
    assert.deepEqual((await runAxe(s)).wrong, []);
  });

  for (const [width, scheme] of [[1280, 'light'], [1280, 'dark'], [320, 'light'], [320, 'dark']]) {
    test(`at ${width} wide, ${scheme}: nothing a program can find is wrong, nothing sticks out, nothing moves`, async () => {
      await s.page.emulateMedia({ colorScheme: scheme, reducedMotion: 'no-preference' });
      await s.page.setViewportSize({ width, height: 900 });
      await s.page.locator('#team-members').waitFor();
      assert.deepEqual((await runAxe(s)).wrong, []);
      assert.ok(await s.script('document.documentElement.scrollWidth <= innerWidth'));
      assert.equal(await moving(), 0);
      if (process.env.TEAM_SHOTS) await s.page.screenshot({ path: path.join(process.env.TEAM_SHOTS, `team-${width}-${scheme}.png`), fullPage: true });
    });
  }

  test('the departments, read by the computer\'s side: by keyboard, at both widths, light and dark, and still', async () => {
    await act(s.page, 'show', 'departments');
    const agents = 'emberdoor-research:technical-writer';
    await s.page.locator('#department-research').waitFor();
    assert.equal(await s.page.getByText(agents).count(), 0);
    await press('department-research-agents');
    await s.page.getByText(`Who writes the documents · ${agents}`).waitFor();
    for (const [width, scheme] of [[1280, 'light'], [1280, 'dark'], [320, 'light'], [320, 'dark']]) {
      await s.page.emulateMedia({ colorScheme: scheme, reducedMotion: 'no-preference' });
      await s.page.setViewportSize({ width, height: 900 });
      assert.deepEqual((await runAxe(s)).wrong, [], `${width} ${scheme}`);
      assert.ok(await s.script('document.documentElement.scrollWidth <= innerWidth'), `${width} ${scheme}`);
      // A change of theme fades the colours once; nothing may go on after it.
      await s.page.waitForFunction(() => document.getAnimations().every((one) => one.playState !== 'running'), null, { timeout: 2000 })
        .catch(async () => assert.fail(`still moving: ${await s.script("JSON.stringify(document.getAnimations().map((one) => [one.constructor.name, one.animationName ?? one.transitionProperty, one.effect.target?.id, one.effect.target?.className]))")}`));
    }
  });
});
