/**
 * Jira in the real app, hidden: it is connected on its page, the tasks are read, one is taken, and it is disconnected. The program of
 * the product that speaks with Jira is the real one; only Jira and the key are invented. In the installed plugin stands a small
 * program that hands the question over to this test, on this computer, and prints the answer.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import http from 'node:http';
import { mkdir, readdir, readFile, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createJsonStore } from '../../src/computer/json-store.mjs';
import { DELIVERY_NAME } from '../../src/core/delivery-file.mjs';
import { PRODUCT } from '../../src/core/identity.mjs';
import { ON } from '../../src/parts/index.mjs';
import { deliveryText } from '../named-there.mjs';
import { fileOf, KEY, ME, SIGN_IN, SITE } from '../tasks/jira.mjs';
import { ALLOWED, answers, issue, listOf } from '../tasks/jira-pages.mjs';
import { drop, stand } from '../../../plugins/emberdoor-pmo/test/jira-stand-in.mjs';
import { loadAxe, runAxe } from './axe.mjs';
import { CUT, setSize, setTheme, stopsOf } from './drawn.mjs';
import { goTo, launch } from './launch.mjs';
import { NO_STAND_IN } from './start.mjs';

const skip = ON.tasks ? NO_STAND_IN : 'the switch of the tasks is off';
const EMAIL = 'luca@example.com';
const OTHER = 'other.atlassian.net';
const OTHER_EMAIL = 'luca.other@example.com';
const PASTED = 'ATATT3xFfGF0pastedpastedpastedpasted';
const MAP = { provider: 'jira', stepStates: { 'to-do': 'To Do', 'in-analysis': 'In Progress' } };

/** The program in the plugin, written out whole: it runs apart from the test. */
async function program(port) {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const answer = await (await fetch(`http://127.0.0.1:${port}`, { method: 'POST', body: Buffer.concat(chunks) })).json();
  process.stdout.write(`${JSON.stringify(answer)}\n`);
  process.exitCode = { ok: 0, done: 0, partial: 3, unknown: 3 }[answer.call?.outcome ?? answer.state] ?? 2;
}

/** The invented Jira, and the door through which the program asks it. */
async function openJira() {
  const site = await stand({ ...ALLOWED, ...listOf(issue(70)) });
  Object.defineProperty(site.jira, 'now', { get: () => Date.now() });
  const asked = [];
  /** While it is held nobody answers: the program waits. */
  let held = null;
  const door = http.createServer(async (req, res) => {
    let text = '';
    for await (const part of req) text += part;
    asked.push(text);
    if (held) { held.push(res); return; }
    res.end(JSON.stringify(await site.run(JSON.parse(text))));
  });
  await new Promise((up) => { door.listen(0, '127.0.0.1', up); });
  return { site, asked, port: door.address().port, hold() { held = []; }, release() { held.forEach((res) => res.destroy()); held = null; }, close() { door.closeAllConnections(); door.close(); site.close(); } };
}

/** The plugin with that program, beside the one that is there already. */
async function installProgram(s, port) {
  const installPath = path.join(s.home, '.claude', 'plugins', 'cache', PRODUCT.marketplace, 'emberdoor-pmo', '0.0.1');
  await mkdir(path.join(installPath, 'scripts'), { recursive: true });
  await writeFile(path.join(installPath, 'scripts', 'jira-task.mjs'), `${program}\nawait program(${port});\n`);
  const list = path.join(s.home, 'plugins.json');
  const others = JSON.parse(await readFile(list, 'utf8'));
  await writeFile(list, JSON.stringify([...others, { id: `emberdoor-pmo@${PRODUCT.marketplace}`, version: '99.0.0', scope: 'user', enabled: true, installPath }]));
}

/** What counts for the states is the main branch, so the project is a repository. */
async function withFiles(s) {
  const git = (...args) => execFileSync('git', ['-C', s.project, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } });
  await mkdir(path.join(s.project, PRODUCT.folder), { recursive: true });
  await writeFile(path.join(s.project, PRODUCT.folder, DELIVERY_NAME), JSON.stringify({ ...JSON.parse(deliveryText()), ...JSON.parse(fileOf()) }));
  await writeFile(path.join(s.project, PRODUCT.folder, 'tracker.json'), JSON.stringify(MAP));
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-q', '-m', 'files');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  git('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
  await symlink(path.join(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), 'git'), path.join(s.home, 'bin', 'git'));
}

describe('the tasks of Jira', { skip }, () => {
  let s;
  let jira;
  /** What broke in the window, and what the app wrote where a log would be. */
  const broken = [];
  let written = '';
  /** Waits for it, and says what was on the page when it does not come. */
  const shows = (locator) => locator.waitFor().catch(async (cause) => { throw new Error(`${cause.message}\non the page: ${await s.page.locator('main').innerText()}`, { cause }); });
  before(async () => {
    s = await launch();
s.page.on('pageerror', (error) => broken.push(error.stack));
    for (const stream of [s.app.process().stdout, s.app.process().stderr]) stream?.on('data', (text) => { written += text; });
    jira = await openJira();
    await installProgram(s, jira.port);
    await withFiles(s);
    await s.chooseFolder(s.project);
    await s.page.locator('#choose').click();
    await loadAxe(s);
  });
  after(async () => { jira?.close(); await s?.close(); });

  const at = (id) => s.page.locator(`#${id}`);
  const text = () => s.page.locator('#page').innerText();
  /** Without the card: before Jira answered, its button asks and does not open the page. */
  const openDirectly = async () => { await goTo(s.page, 'jira'); await shows(at('title')); };
  /** The whole page, also below the fold, as pictures one after the other: the page scrolls inside the window, so one picture has only what is in sight. */
  async function pictures(name) {
    if (!process.env.PICTURES) return;
    const page = s.page.locator('#page');
    const { whole, seen } = await page.evaluate((e) => ({ whole: e.scrollHeight, seen: e.clientHeight }));
    for (let part = 0; part * seen < whole; part += 1) {
      await page.evaluate((e, top) => { e.scrollTop = top; }, part * seen);
      await s.page.screenshot({ path: path.join(process.env.PICTURES, `${name}-${part + 1}.png`), scale: 'css' });
    }
    await page.evaluate((e) => { e.scrollTop = 0; });
  }
  const openPage = async (button = 'next-jira') => { await goTo(s.page, 'connect'); await at(button).press('Enter'); await shows(at('title')); };
  async function setLanguage(language) {
    await goTo(s.page, 'settings');
    await at(`language-${language}`).click();
    await s.page.locator(`html[lang=${language}]`).waitFor();
  }
  /** In both themes and languages, wide and narrow: nothing is cut and no program finds a barrier. `show` brings the page back after those were changed. */
  async function drawn(state, show) {
    for (const [theme, language] of [['light', 'en'], ['dark', 'it']]) {
      await setTheme(s, theme);
      await setLanguage(language);
      await show();
      for (const [width, height] of [[1280, 800], [320, 640]]) {
        await setSize(s, width, height);
        const what = `${state}, ${theme}, ${width}`;
        assert.deepEqual(await s.script(CUT), [], what);
        assert.deepEqual((await runAxe(s)).wrong, [], what);
        await pictures(`${state}-${width}-${theme}`);
      }
      await setSize(s, 1280, 800);
    }
    await setLanguage('en');
    await show();
  }
  /** Every file of the app and of the project. */
  async function filesIn(folder) {
    const names = (await readdir(folder, { recursive: true, withFileTypes: true })).filter((one) => one.isFile()).map((one) => path.join(one.parentPath, one.name));
    return Promise.all(names.map(async (name) => [name, await readFile(name, 'latin1').catch(() => '')]));
  }

  test('without the name of a key the page says so, and nothing is asked', async () => {
    await goTo(s.page, 'taskImport');
    await shows(s.page.getByText('The app does not know under which name you keep your key for this site.'));
    assert.deepEqual(jira.asked, []);
    assert.deepEqual((await runAxe(s)).wrong, []);
  });

  test('the card of the connections leads to the page, and Jira is not asked by looking', async () => {
    await goTo(s.page, 'connect');
    await shows(s.page.locator('[data-platform=jira][data-connection=normal]'));
    await drawn('card', () => goTo(s.page, 'connect'));
    await openPage();
    await drawn('connect', openPage);
    assert.deepEqual(jira.asked, []);
  });

  test('a key that is pasted by mistake leaves the field at once, and is in no file', async () => {
    await openPage();
    for (const field of ['email', 'name-store']) {
      await at(field).fill(PASTED);
      await shows(at('key-pasted'));
      assert.equal(await at(field).inputValue(), '', field);
      await at(field).press('ControlOrMeta+z');
      assert.equal(await at(field).inputValue(), '', `${field}, after an undo`);
    }
    await drawn('pasted', async () => { await openPage(); await at('email').fill(PASTED); await shows(at('key-pasted')); });
    assert.equal(await at('connect-link').getAttribute('aria-disabled'), 'true');
    for (const [name, inside] of [...await filesIn(s.data), ...await filesIn(s.project)]) assert.ok(!inside.includes(PASTED), name);
  });

  test('the keyboard goes through the form, and nothing covers where it is', async () => {
    await openPage();
    await at('email').fill(EMAIL);
    await at('name-store').fill('jira-example');
    await shows(at('copy-command'));
    await at('title').focus();
    const stops = await stopsOf(s);
    assert.deepEqual(stops.filter(({ free }) => !free), []);
    const ids = stops.map(({ id }) => id);
    for (const [first, second] of [['change-site', 'email'], ['email', 'name-store'], ['name-store', 'copy-command'], ['copy-command', 'connect-link'], ['connect-link', 'open-atlassian']]) assert.ok(ids.indexOf(first) >= 0 && ids.indexOf(first) < ids.indexOf(second), `${first}, ${second}: ${ids}`);
    await drawn('filled', async () => { await openPage(); await shows(at('copy-command')); });
  });

  test('a key that Jira refuses is said, with what to do, and what was typed stays', async () => {
    await openPage();
    await at('email').fill(EMAIL);
    await at('key-place-env').click();
    await at('name-env').fill(SIGN_IN.key.split(':')[1]);
    await s.answerDialogs(1);
    jira.site.jira.faults['GET /myself'] = answers({}, 401);
    await at('connect-link').press('Enter');
    await shows(at('link-not-made-title'));
    delete jira.site.jira.faults['GET /myself'];
    assert.match(await text(), /Jira does not accept the key/);
    assert.equal(await at('email').inputValue(), EMAIL);
    const { message, detail, buttons } = await s.asked();
    assert.deepEqual([message, buttons], ['Use this key for Jira?', ['Not now', 'Use it']]);
    for (const said of [SITE, EMAIL, SIGN_IN.key.split(':')[1]]) assert.ok(detail.includes(said), said);
    await drawn('refused', openPage);
  });

  test('a check that takes long can be stopped, and nothing is said of the key', async () => {
    await openPage();
    jira.hold();
    try {
      await at('connect-link').press('Enter');
      await shows(at('stop-check'));
      await drawn('checking', async () => { await openDirectly(); await shows(at('stop-check')); });
      await at('stop-check').press('Enter');
      await shows(at('connect-link'));
    } finally { jira.release(); }
    assert.equal(await at('link-not-made-title').count(), 0);
    await drawn('card-unchecked', () => goTo(s.page, 'connect'));
    await openDirectly();
    assert.equal(await at('email').inputValue(), EMAIL);
  });

  test('a Jira that does not answer is not a key that is wrong', async () => {
    jira.site.jira.faults['GET /myself'] = drop;
    try {
      await at('connect-link').press('Enter');
      await shows(at('link-not-made-title'));
    } finally { delete jira.site.jira.faults['GET /myself']; }
    assert.match(await text(), /Jira did not answer[\s\S]*I do not know yet whether the key is right/);
    await drawn('silent', async () => { await openDirectly(); await shows(at('link-not-made-title')); });
  });

  test('a yes asks Jira once, and the page says who answered and what this account may do', async () => {
    await openDirectly();
    const before = jira.asked.length;
    await at('connect-link').press('Enter');
    await shows(at('who-answered'));
    assert.equal(jira.asked.length, before + 1);
    assert.match(await text(), /Mia[\s\S]*Change the state[\s\S]*Can/);
    await drawn('linked', openPage);
    await goTo(s.page, 'connect');
    await shows(s.page.locator('[data-platform=jira][data-connection=connected]'));
    await drawn('card-linked', () => goTo(s.page, 'connect'));
    assert.equal(jira.asked.length, before + 1, 'it is shown again without asking');
  });

  test('an account that may only read, and one that does not see the project, are said', async () => {
    const { faults } = jira.site.jira;
    const allowed = faults['GET /mypermissions'];
    const none = { havePermission: false };
    try {
      await openPage();
      faults['GET /mypermissions'] = answers({ permissions: { BROWSE_PROJECTS: { havePermission: true }, TRANSITION_ISSUES: none, ASSIGN_ISSUES: none, ADD_COMMENTS: none, CREATE_ISSUES: none } });
      await at('check-link').press('Enter');
      await shows(s.page.getByText('this account can only read'));
      await drawn('read-only', openPage);
      faults['GET /mypermissions'] = answers({}, 404);
      await at('check-link').press('Enter');
      await shows(at('no-project-title'));
      assert.equal(await at('bring-tasks').count(), 0);
      await drawn('blind', openPage);
    } finally { faults['GET /mypermissions'] = allowed; }
    await at('check-link').press('Enter');
    await shows(at('bring-tasks'));
  });

  test('the tasks are read and nothing is written; the program is given the name of the key and never the key', async () => {
    await openPage();
    await at('bring-tasks').press('Enter');
    await s.page.locator('#import').press('Enter');
    await shows(s.page.locator('#open-imported'));
    assert.equal(jira.site.writes(), 0);
    assert.ok(jira.asked.length > 0);
    for (const text of jira.asked) assert.equal(JSON.parse(text).key, SIGN_IN.key);
    assert.ok(!jira.asked.join('').includes(KEY));
    assert.deepEqual((await runAxe(s)).wrong, []);
  });

  test('a yes to each question gives it to me and moves it, once each', async () => {
    await s.page.locator('#open-imported').press('Enter');
    await shows(s.page.locator('#take'));
    assert.match(await s.page.locator('#page').innerText(), /Mia[\s\S]*In Progress/);
    await s.answerDialogs(1);
    await s.page.locator('#take').press('Enter');
    await shows(s.page.getByText('Mia has it.'));
    await shows(s.page.getByText('In analysis').first());
    assert.deepEqual([jira.site.writes(), jira.site.jira.assignee, jira.site.jira.status], [2, ME, 'In Progress']);
  });

  test('a site that the project does not name is listed, and disconnected by itself; the connected one stays', async () => {
    await createJsonStore(s.data).write('jira', OTHER, { format: 1, id: OTHER, value: { email: OTHER_EMAIL, key: 'store:jira-other' } });
    await openPage();
    await shows(at('forget-other-1'));
    assert.equal(await at('forget-other-1').getAttribute('aria-label'), `Disconnect: ${OTHER}`);
    assert.match(await text(), /Sites the app still remembers[\s\S]*luca\.other@example\.com, key jira-other/);
    await drawn('others', async () => { await openPage(); await shows(at('forget-other-1')); });
    const before = jira.asked.length;
    await s.answerDialogs(1);
    await at('forget-other-1').press('Enter');
    await shows(at('other-gone'));
    assert.ok((await s.asked()).detail.includes(OTHER));
    assert.match(await text(), /Mia[\s\S]*other\.atlassian\.net is disconnected\./);
    for (const [width, height] of [[1280, 800], [320, 640]]) {
      await setSize(s, width, height);
      assert.deepEqual([await s.script(CUT), (await runAxe(s)).wrong], [[], []], `${width}`);
    }
    await setSize(s, 1280, 800);
    assert.equal(jira.asked.length, before, 'nobody was asked');
    for (const [name, inside] of await filesIn(s.data)) assert.ok(!inside.includes(OTHER_EMAIL), name);
  });

  test('disconnecting forgets the email and the name, keeps the tasks, and says where the key still is', async () => {
    await openPage();
    await s.answerDialogs(0);
    await at('forget-link').press('Enter');
    assert.deepEqual((await s.asked()).buttons, ['Leave it connected', 'Disconnect']);
    await shows(s.page.locator('#status').getByText('Nothing changed.'));
    await shows(at('who-answered'));
    await s.answerDialogs(1);
    await at('forget-link').press('Enter');
    await shows(at('link-gone'));
    assert.match(await text(), /still in the variable TEST_JIRA_KEY/);
    for (const [width, height] of [[1280, 800], [320, 640]]) {
      await setSize(s, width, height);
      assert.deepEqual([await s.script(CUT), (await runAxe(s)).wrong], [[], []], `${width}`);
      await pictures(`gone-${width}-dark`);
    }
    await setSize(s, 1280, 800);
    for (const [name, inside] of await filesIn(s.data)) assert.ok(!inside.includes(EMAIL), name);
    await goTo(s.page, 'connect');
    await shows(s.page.locator('[data-platform=jira][data-connection=normal]'));
    await goTo(s.page, 'tasks');
    await shows(s.page.getByText('Task 70').first());
  });

  test('in all of this the window never broke, and the key is in no file, no log and nothing that a program was given', async () => {
    assert.deepEqual(broken, []);
    for (const secret of [KEY, PASTED]) {
      assert.ok(!written.includes(secret), 'what the app wrote');
      for (const [name, inside] of await filesIn(s.home)) assert.ok(!inside.includes(secret), name);
    }
  });
});
