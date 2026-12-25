/** What a person reads or hears in the real window: the product has one name, the present one. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FORMER, PRODUCT } from '../../src/core/identity.mjs';
import { INNER_VIEWS, MORE_VIEWS, VIEWS } from '../../src/parts/index.mjs';
import { goTo, launch } from './launch.mjs';
import { NO_STAND_IN } from './start.mjs';

const FIXTURE = fileURLToPath(new URL('../delivery.fixture.json', import.meta.url));
const EARLIER_NAME = new RegExp(FORMER.name, 'i');

/** The texts, the names of the controls, the title, and what stands in for a picture or an empty field. */
const read = (page) => page.evaluate(() => [document.title, document.body.innerText,
  ...[...document.querySelectorAll('[aria-label], [title], [alt], [placeholder]')].flatMap((e) => ['aria-label', 'title', 'alt', 'placeholder'].map((name) => e.getAttribute(name) ?? '')),
].join('\n'));

test('a plugin that was not updated is shown as it was found, with how to update it, and nothing else has its name', { skip: NO_STAND_IN }, async () => {
  const s = await launch({ emberdoor: '0.3.4', former: true });
  try {
    const file = path.join(s.project, FORMER.folder, 'delivery.json');
    await mkdir(path.dirname(file), { recursive: true });
    await cp(FIXTURE, file);
    await s.chooseFolder(s.project);
    await s.page.locator('#choose').click();
    await s.page.locator('[data-program=emberdoor][data-state=found]').waitFor();
    const update = `claude plugin marketplace update ${FORMER.marketplace}`;
    const found = [update, FORMER.plugin, FORMER.folder, `“${FORMER.marketplace}”`];
    const project = await read(s.page);
    for (const one of [update, FORMER.plugin]) assert.ok(project.includes(one), one);
    for (const view of [...VIEWS, ...MORE_VIEWS, ...INNER_VIEWS]) {
      await goTo(s.page, view);
      assert.doesNotMatch(found.reduce((text, one) => text.replaceAll(one, ''), await read(s.page)), EARLIER_NAME, view);
    }
  } finally { await s.close(); }
});

describe('the name', () => {
  let s;
  before(async () => {
    s = await launch();
    const file = path.join(s.project, PRODUCT.folder, 'delivery.json');
    await mkdir(path.dirname(file), { recursive: true });
    await cp(FIXTURE, file);
  });
  after(() => s?.close());

  test('no page, with every guide open, has the earlier one, in either language', async () => {
    const look = async (when) => {
      for (const view of [...VIEWS, ...MORE_VIEWS, ...INNER_VIEWS]) {
        await goTo(s.page, view);
        const said = await read(s.page);
        assert.doesNotMatch(said, EARLIER_NAME, `${when}, ${view}`);
      }
    };
    for (const language of ['en', 'it']) {
      await s.page.locator('#view-settings').click();
      await s.page.locator(`#language-${language}`).click();
      await look(`${language}, no project`);
    }
    await s.chooseFolder(s.project);
    await s.page.locator('#view-project').click();
    await s.page.locator('#choose').click();
    await s.page.locator('[data-program=node]').waitFor();
    for (const language of ['en', 'it']) {
      await s.page.locator('#view-settings').click();
      await s.page.locator(`#language-${language}`).click();
      await look(`${language}, a project`);
      await s.page.locator('#view-connect').click();
      for (const id of await s.page.locator('[id^=toggle-]').evaluateAll((all) => all.map((one) => one.id))) {
        await s.page.locator(`#${id}`).click();
        assert.doesNotMatch(await read(s.page), EARLIER_NAME, `${language}, ${id}`);
      }
      const labels = await s.app.evaluate(({ Menu }) => { const all = (menu) => menu.items.flatMap((one) => [one.label, ...(one.submenu ? all(one.submenu) : [])]); return all(Menu.getApplicationMenu()).join('\n'); });
      assert.doesNotMatch(labels, EARLIER_NAME, `${language}, the menu`);
    }
  });
});
