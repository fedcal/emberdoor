/** A project with a delivery file: what the app shows is the project's, and nothing is invented under it. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DELIVERY_NAME } from '../../src/core/delivery-file.mjs';
import { FORMER } from '../../src/core/identity.mjs';
import { loadAxe, runAxe } from './axe.mjs';
import { launch } from './launch.mjs';
import { NO_STAND_IN } from './start.mjs';

const FIXTURE = fileURLToPath(new URL('../delivery.fixture.json', import.meta.url));
/** What the window under test was built with. A choice left in out/switches.json by another run says nothing about it. */
const builtWith = async () => JSON.parse(await readFile(new URL('../../build/switches.json', import.meta.url), 'utf8'));

describe('a project that has a delivery file', () => {
  let s;
  let file;
  const size = (width, height, zoom) => s.app.evaluate(({ BrowserWindow }, [w, h, z]) => { const [one] = BrowserWindow.getAllWindows(); one.setContentSize(w, h); one.webContents.setZoomFactor(z); }, [width, height, zoom]);
  /** The window opens no larger than the screen, and the width decides where things are: each test has the one it says. */
  const wide = async (width) => {
    await size(width, 800, 1);
    await s.page.waitForFunction((w) => innerWidth === w, width, { timeout: 5000 });
  };
  before(async () => {
    s = await launch({ claude: false });
    // The folder of a project that was made before the change of name.
    file = path.join(s.project, FORMER.folder, DELIVERY_NAME);
    await mkdir(path.dirname(file), { recursive: true });
    await cp(FIXTURE, file);
    await wide(1280);
    await s.chooseFolder(s.project);
    await s.page.locator('#choose').click();
    await s.page.locator('[data-program=node]').waitFor();
  });
  after(() => s?.close());

  test('its environments are shown by name, with links, and nothing invented is there', async () => {
    await s.page.locator('#see-environments').click();
    await s.page.locator('[data-environment=produzione]').waitFor();
    assert.deepEqual(await s.page.locator('[data-environment]').evaluateAll((all) => all.map((e) => e.dataset.environment)), ['sviluppo', 'collaudo', 'produzione']);
    assert.deepEqual([await s.page.locator('article').count(), await s.page.locator('[data-demo]').count()], [0, 0]);
    assert.doesNotMatch(await s.page.locator('main').innerText(), /PAY-|Dario/);
    // The first page is still on its way when the second is asked for: both are opened all the same.
    const release = await s.holdOpening();
    const asked = await s.opening(async () => {
      await s.page.locator('#open-runs').click();
      await s.page.locator('#open-produzione').click();
      await release();
    }, 2);
    assert.deepEqual(asked, ['https://github.com/acme/room-booking/actions', 'https://rooms.example.com']);
    await s.page.locator('#status', { hasText: 'Opened' }).waitFor();
  });

  test('the example takes the place of the project, and opening a project closes it', async () => {
    await s.page.locator('#open-example').click();
    await s.page.locator('article').first().waitFor();
    assert.equal(await s.page.locator('[data-environment]').count(), 0, 'the two are never on one page');
    const other = path.join(s.home, 'other');
    await mkdir(other);
    await s.chooseFolder(other);
    for (const view of ['project', 'approvals', 'cycle']) {
      await s.page.locator(`#view-${view}`).click();
      await s.page.locator('#example').waitFor();
      assert.doesNotMatch(await s.page.locator('body').innerText(), /payments|sviluppo/, `${view}: nothing of the project under invented data`);
    }
    await s.page.locator('#change-project').click();
    await s.page.locator('#change-project', { hasText: 'other' }).waitFor();
    for (const view of ['project', 'approvals', 'cycle']) {
      await s.page.locator(`#view-${view}`).click();
      await s.page.locator('#open-example').waitFor();
      assert.equal(await s.page.locator('article').count(), 0, view);
    }
    await s.chooseFolder(s.project);
    await s.page.locator('#view-project').click();
    await s.page.locator('#choose').click();
    await s.page.getByText(s.project).first().waitFor();
    await s.page.locator('#open-example').click();
    await s.page.locator('#example').waitFor();
    await s.page.locator('#change-project').click();
    await s.page.locator('#open-example').waitFor();
  });

  test('under the example Configuration changes nothing of the project, also when the page asks anyway', async () => {
    const before = await readFile(file);
    await s.page.locator('#open-example').click();
    await s.page.locator('#example').waitFor();
    await s.page.locator('#view-config').click();
    await s.page.locator('#example', { hasText: 'nothing is changed here' }).waitFor();
    for (const id of ['review-form', 'write-form']) assert.equal(await s.page.locator(`#${id}`).isDisabled(), true, id);
    assert.equal(await s.page.locator('main input, main textarea').count(), 0);
    assert.doesNotMatch(await s.page.locator('main').innerText(), /payments|sviluppo/);
    await loadAxe(s);
    assert.deepEqual((await runAxe(s)).wrong, []);
    const project = await s.page.evaluate(() => window.emberdoor.ask('app.state').then((reply) => reply.data.project.path));
    for (const command of ['config.write', 'project.startClaude', 'project.doctor']) {
      const reply = await s.page.evaluate(([name, input]) => window.emberdoor.ask(name, input), [command, { project, id: 'made-up' }]);
      assert.equal(reply.ok, false, command);
      if (command !== 'config.write') assert.equal(reply.error, 'example-open', command);
    }
    assert.deepEqual(await readFile(file), before);
    await s.page.locator('#open-own').click();
    await s.page.locator('#review-form').waitFor();
    assert.equal(await s.page.locator('#example').count(), 0);
    assert.equal(await s.page.locator('#title').evaluate((e) => e === document.activeElement), true);
    await s.page.locator('#view-project').click();
    await s.page.locator('#open-example').waitFor();
  });

  test('Home begins with what can be done, and says small what is not read and where it is', async () => {
    await s.page.locator('#view-project').click();
    const text = await s.page.locator('main').innerText();
    assert.match(text, /Check this project[\s\S]*What to connect next[\s\S]*GitHub is in the configuration\. Still to write: Code: Main branch[\s\S]*From sviluppo to produzione[\s\S]*Version not read[\s\S]*Not measured: which version runs[^\n]*You see it on GitHub/);
    const sizes = await s.page.locator('main h2').evaluateAll((all) => all.map((e) => [e.id, Number.parseFloat(getComputedStyle(e).fontSize)]));
    assert.deepEqual(sizes.filter(([, size]) => size === Math.max(...sizes.map((one) => one[1]))).map(([id]) => id), ['doctor'], 'the biggest sentence is something to do');
    await s.page.locator('#go-next').click();
    await s.page.locator('[id="forge.defaultBranch"]').waitFor();
    assert.equal(await s.page.evaluate(() => document.activeElement.id), 'forge.defaultBranch', 'it leads to the field that is missing');
    await s.page.locator('#view-project').click();
    assert.deepEqual(await s.opening(() => s.page.locator('#open-deployments').click()), ['https://github.com/acme/room-booking/deployments']);
    assert.match(await s.page.locator('#foot').innerText(), /Project file read at \d/);
  });

  test('at 200% every word of the menu stays whole, with its scroll bar there', async () => {
    await s.page.locator('#view-settings').click();
    await s.page.locator('#language-it').click();
    // The tests after this one read the window in English and at its usual size, whatever this one finds.
    try {
      await size(1280, 800, 2);
      await s.page.waitForFunction(() => innerWidth === 640, null, { timeout: 5000 });
      const lines = await s.page.locator('[id^=view-]').evaluateAll((all) => all.map((one) => { const words = [...one.querySelectorAll('*')].findLast((e) => e.children.length === 0 && e.textContent.trim() !== '' && !/^\d+$/.test(e.textContent)); return [words.textContent, Math.round(words.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(words).lineHeight))]; }));
      assert.deepEqual(lines.filter(([, count]) => count !== 1), []);
      const on = await builtWith();
      // The switches add entries to the menu: tasks one, the engine two.
      assert.equal(lines.length, 9 + (on.tasks ? 1 : 0) + (on.engine ? 2 : 0));
    } finally {
      await size(1280, 800, 1);
      await s.page.locator('#language-en').click();
    }
  });

  test('a check starts only from its button, and its end is what the card says', { skip: NO_STAND_IN }, async () => {
    // A stand-in, first on the PATH of the test: the real program would use the account of who runs this.
    const answers = async (code) => { await writeFile(path.join(s.home, 'bin', 'gh'), `#!/bin/sh\necho "$*" >> "$HOME/gh.txt"\nexit ${code}\n`, { mode: 0o755 }); };
    await answers(0);
    await s.page.locator('#view-connect').click();
    const card = s.page.locator('[data-platform=github]');
    assert.equal(await card.getAttribute('data-connection'), 'unchecked');
    await assert.rejects(readFile(path.join(s.home, 'gh.txt')), 'opening the page starts nothing');
    await s.page.locator('#check-github').press('Enter');
    await s.page.locator('[data-platform=github][data-connection=connected]').waitFor();
    assert.equal(await s.page.locator('#check-github').evaluate((e) => e === document.activeElement), true, 'focus stayed on the button');
    assert.equal(await readFile(path.join(s.home, 'gh.txt'), 'utf8'), 'auth status\n');
    await answers(1);
    await s.page.locator('#check-github').click();
    await s.page.locator('[data-platform=github][data-connection=not-connected]').waitFor();
    assert.match(await card.innerText(), /did not pass[\s\S]*Checked on/);
    assert.equal(await s.page.locator('#check-jira').count(), 0);
  });

  test('no WCAG 2.2 AA problem that a program can find with the facts of a project, in the usual look and in the plainest', async () => {
    await loadAxe(s);
    const check = async (look) => {
      for (const view of ['project', 'approvals', 'cycle', 'connect', 'config', 'settings']) {
        await s.page.locator(`#view-${view}`).click();
        const { checked, wrong } = await runAxe(s);
        assert.deepEqual(wrong, [], `${look} ${view}`);
        assert.ok(checked > 10);
      }
    };
    for (const theme of ['light', 'dark']) {
      await s.page.locator('#view-settings').click();
      await s.page.locator(`#theme-${theme}`).click();
      await s.page.locator(`html[data-theme=${theme}]`).waitFor();
      await check(theme);
      for (const choice of ['transparency-solid', 'contrast-more', 'motion-none', 'density-compact']) await s.page.locator(`#${choice}`).click();
      await check(`${theme}, plain`);
      for (const choice of ['transparency-system', 'contrast-system', 'motion-system', 'density-comfortable']) await s.page.locator(`#${choice}`).click();
    }
  });

  // Last: it leaves another project open.
  test('in a window of medium width the menu has no project button: another project is opened from Home, after the example is closed', async () => {
    await wide(1024);
    await s.page.locator('#view-project').click();
    await s.page.locator('#open-example').click();
    await s.page.locator('#close-example').click();
    const other = path.join(s.home, 'other');
    await s.chooseFolder(other);
    await s.page.locator('#choose').click();
    await s.page.getByText(other).first().waitFor();
  });
});
