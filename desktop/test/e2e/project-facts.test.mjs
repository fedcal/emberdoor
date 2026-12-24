/** A project with a delivery file: what the app shows is the project's, and nothing is invented under it. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadAxe, runAxe } from './axe.mjs';
import { launch } from './launch.mjs';

const FIXTURE = fileURLToPath(new URL('../delivery.fixture.json', import.meta.url));

describe('a project that has a delivery file', () => {
  let s;
  let file;
  before(async () => {
    s = await launch({ claude: false });
    file = path.join(s.project, '.foundry', 'delivery.json');
    await mkdir(path.dirname(file), { recursive: true });
    await cp(FIXTURE, file);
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
    await s.page.locator('#open-runs').click();
    await s.page.locator('#open-produzione').click();
    await s.page.locator('#status', { hasText: 'Opened' }).waitFor();
    assert.deepEqual((await s.opened()).slice(-2), ['https://github.com/acme/room-booking/actions', 'https://rooms.example.com']);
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

  test('Home says that releases are not read, and leads to where they are', async () => {
    await s.page.locator('#view-project').click();
    const text = await s.page.locator('main').innerText();
    assert.match(text, /Not measured[\s\S]*Releases and decisions are on GitHub[\s\S]*Version not read/);
    await s.page.locator('#open-deployments').click();
    await s.page.locator('#status', { hasText: 'Opened' }).waitFor();
    assert.equal((await s.opened()).at(-1), 'https://github.com/acme/room-booking/deployments');
    assert.match(await s.page.locator('#foot').innerText(), /Project file read at \d/);
  });

  test('a check starts only from its button, and its end is what the card says', { skip: process.platform === 'win32' }, async () => {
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
      for (const view of ['project', 'approvals', 'cycle', 'connect', 'settings']) {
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

  test('the configuration proposes them, and a change of the file is offered, not imposed', async () => {
    const names = () => s.page.locator('[id^="environments."][id$=".name"]').evaluateAll((all) => all.map((e) => e.value ?? "").filter(Boolean));
    await s.page.locator('#view-config').click();
    await s.page.getByText('The environments come from').waitFor();
    assert.deepEqual(await names(), ['sviluppo', 'Collaudo clienti', 'produzione']);
    await s.page.locator('[id="tenant.name"]').fill('Rooms');
    await s.page.locator('#approvers').click();
    await s.page.locator('[id="approvers.0.name"]').fill('Bianca Neri');
    await s.page.locator('[id="approvers.0.contact"]').fill('bianca@example.com');
    await s.page.locator('#save').click();
    await s.page.locator('#status', { hasText: 'Saved' }).waitFor();
    const before = await readFile(file, 'utf8');
    await writeFile(file, before.replace('"id": "sviluppo"', '"id": "prove"'));
    await s.page.locator('#view-cycle').click();
    await s.page.locator('[data-environment=prove]').waitFor();
    await s.page.locator('#view-config').click();
    assert.equal((await names())[0], 'sviluppo', 'what was saved stays');
    await s.page.locator('#use-environments').click();
    assert.equal((await names())[0], 'prove');
    assert.deepEqual(await readdir(path.dirname(file)), ['delivery.json'], 'the app writes nothing in the project');
  });

  test('a configuration that this version does not know whole is said, and the old file stays', async () => {
    const folder = path.join(s.data, 'projects');
    const [name] = await readdir(folder);
    const old = JSON.parse(await readFile(path.join(folder, name), 'utf8'));
    await writeFile(path.join(folder, name), JSON.stringify({ ...old, value: { ...old.value, region: 'eu' } }));
    const loaded = await s.configuration();
    assert.equal(loaded.data.state, 'more');
    const reply = await s.script(`window.foundry.ask('app.state').then((r) => window.foundry.ask('config.save', { project: r.data.project.path, config: ${JSON.stringify(loaded.data.config)} }))`);
    assert.deepEqual(reply.data, { errors: [], kept: true });
    const kept = (await readdir(folder)).filter((n) => n.endsWith('.kept'));
    assert.equal(kept.length, 1);
    assert.match(await readFile(path.join(folder, kept[0]), 'utf8'), /"region":"eu"/);
  });
});
