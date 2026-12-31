/** The example: opened by the person, with nothing else installed, and said to be an example wherever one goes. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { INNER_VIEWS, MORE_VIEWS, VIEWS } from '../../src/parts/index.mjs';
import { goTo, launch } from './launch.mjs';

describe('the example with nothing else installed', () => {
  let s;
  before(async () => { s = await launch({ claude: false }); });
  after(() => s?.close());

  test('it opens from the first page a person meets and is named on every page', async () => {
    await goTo(s.page, 'approvals');
    await s.page.locator('#open-example').click();
    await s.page.locator('#example').waitFor();
    const silent = [];
    for (const view of [...VIEWS, ...MORE_VIEWS, ...INNER_VIEWS]) {
      await goTo(s.page, view);
      await s.page.locator('h1').first().waitFor();
      if (!/\bexample\b/i.test(await s.page.locator('body').innerText())) silent.push(view);
    }
    assert.deepEqual(silent, []);
  });
});
