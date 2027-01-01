/** What the updater adds to the app: a session of its own, and a folder that keeps its place. No other computer is asked. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readUpdateConfig } from '../../src/computer/update/assemble.mjs';
import { APP } from '../../src/core/identity.mjs';
import { SIGNATURES } from '../../src/core/update/off.mjs';
import { goTo, launch } from './launch.mjs';

const { hosts, feedBase, keys } = readUpdateConfig(fileURLToPath(new URL('../../src/', import.meta.url)));

describe('the updater in the app', { skip: process.platform === 'win32' && 'the folder of a person cannot be moved there' }, () => {
  let s;
  before(async () => { s = await launch({ claude: false, usualData: true }); });
  after(() => s?.close());

  test('the app keeps its data in the folder named after its id, and nowhere else', async () => {
    const used = await realpath(await s.app.evaluate(({ app }) => app.getPath('userData')));
    assert.equal(path.basename(used), APP.id);
    assert.ok(used.startsWith(s.home + path.sep), used);
    await goTo(s.page, 'settings');
    await s.page.locator('#theme-dark').click();
    await s.page.locator('html[data-theme=dark]').waitFor();
    assert.match(await readFile(path.join(used, 'settings.json'), 'utf8'), /"dark"/);
    await assert.rejects(access(path.join(path.dirname(used), APP.name)), 'no second folder with the name');
  });

  /** Asked of this computer's memory only, never of the network: a name that may be looked up would not be in it, one that may not is refused. */
  test('with the keys pinned only the name of the list can be looked up, and no other', async () => {
    const answers = await s.app.evaluate(async ({ session }, names) => Object.fromEntries(await Promise.all(names.map(async (name) => [name, await session.fromPartition('updates').resolveHost(name, { source: 'localOnly' }).then(() => 'known', (error) => error.message)]))), [...hosts, 'example.com', `not.${hosts[0]}`]);
    assert.equal(hosts.length, 1, 'a copy that downloads nothing has the list alone to reach');
    assert.ok(keys.length >= SIGNATURES, 'with fewer no name would be known, and this test would say nothing');
    for (const [name, answer] of Object.entries(answers)) {
      if (hosts.includes(name)) assert.doesNotMatch(answer, /ERR_NAME_NOT_RESOLVED/, name);
      else assert.match(answer, /ERR_NAME_NOT_RESOLVED/, name);
    }
  });

  test('the window cannot use those names, and the updater nothing else', async () => {
    const seen = await s.app.evaluate(async ({ session }, name) => {
      const ask = (own, address) => own.fetch(address).then(() => 'reached', (error) => error.message);
      return { window: await ask(session.defaultSession, `https://${name}/`), other: await ask(session.fromPartition('updates'), 'https://other.invalid/'), open: await ask(session.fromPartition('updates'), `http://${name}/`) };
    }, hosts[0]);
    for (const [who, answer] of Object.entries(seen)) assert.match(answer, /ERR_BLOCKED_BY_CLIENT/, who);
  });

  test('the About page of a copy that asks nobody says so, and names nobody who is asked', async () => {
    await s.page.locator('#view-about').click();
    const said = await s.page.locator('main').innerText();
    assert.ok(!said.includes(new URL(feedBase).hostname), said);
    assert.match(said, /development copy/);
    assert.equal(await s.page.locator('#updates-check').count(), 0);
    const [page] = await s.opening(() => s.page.locator('#updates-page').click());
    assert.match(page, /^https:\/\/github\.com\/.+\/releases/);
  });
});
