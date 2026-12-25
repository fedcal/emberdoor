/**
 * Jira in the real app, hidden: the tasks are read and one is taken. The program of the product that speaks with Jira is the
 * real one; only Jira and the key are invented. In the installed plugin stands a small program that hands the question over
 * to this test, on this computer, and prints the answer.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import http from 'node:http';
import { mkdir, readFile, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createJsonStore } from '../../src/computer/json-store.mjs';
import { DELIVERY_NAME } from '../../src/core/delivery-file.mjs';
import { PRODUCT } from '../../src/core/identity.mjs';
import { ON } from '../../src/parts/index.mjs';
import { deliveryText } from '../named-there.mjs';
import { fileOf, KEY, ME, SIGN_IN, SITE } from '../tasks/jira.mjs';
import { ALLOWED, issue, listOf } from '../tasks/jira-pages.mjs';
import { stand } from '../../../plugins/emberdoor-pmo/test/jira-stand-in.mjs';
import { loadAxe, runAxe } from './axe.mjs';
import { goTo, launch } from './launch.mjs';
import { NO_STAND_IN } from './start.mjs';

const skip = ON.tasks ? NO_STAND_IN : 'the switch of the tasks is off';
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
  const door = http.createServer(async (req, res) => {
    let text = '';
    for await (const part of req) text += part;
    asked.push(text);
    res.end(JSON.stringify(await site.run(JSON.parse(text))));
  });
  await new Promise((up) => { door.listen(0, '127.0.0.1', up); });
  return { site, asked, port: door.address().port, close() { door.closeAllConnections(); door.close(); site.close(); } };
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
  /** Waits for it, and says what was on the page when it does not come. */
  const shows = (locator) => locator.waitFor().catch(async (cause) => { throw new Error(`${cause.message}\non the page: ${await s.page.locator('main').innerText()}`, { cause }); });
  before(async () => {
    s = await launch();
    jira = await openJira();
    await installProgram(s, jira.port);
    await withFiles(s);
    await s.chooseFolder(s.project);
    await s.page.locator('#choose').click();
    await loadAxe(s);
  });
  after(async () => { jira?.close(); await s?.close(); });

  test('without the name of a key the page says so, and nothing is asked', async () => {
    await goTo(s.page, 'taskImport');
    await shows(s.page.getByText('The app does not know under which name you keep your key for this site.'));
    assert.deepEqual(jira.asked, []);
    assert.deepEqual((await runAxe(s)).wrong, []);
  });

  test('with it the tasks are read and nothing is written; the program is given the name of the key and never the key', async () => {
    await createJsonStore(s.data).write('jira', SITE, { format: 1, id: SITE, value: SIGN_IN });
    await s.page.locator('#ways-again').press('Enter');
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
});
