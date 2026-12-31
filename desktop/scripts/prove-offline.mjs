/**
 * With the network off, in the built app: every guide of the shared file opens in both languages, and one page has the
 * links to the repository, to the author's site, to the contributors, to the documentation, to the licences and to the
 * privacy notice. Nothing is opened for real: the addresses handed to the system are collected.
 */
import path from 'node:path';
import { extractFile } from '@electron/asar';
import { resourcesDirectory } from './package.mjs';
import assert from 'node:assert/strict';
import { AUTHOR, PRODUCT } from '../src/core/identity.mjs';

const LANGUAGES = ['en', 'it'];
/** The app opens no more than five addresses in ten seconds (core/limit.mjs): a person reads in between, and so does this. */
const BETWEEN_MS = 10_500;

async function guides(s, language, ids) {
  const { page } = s;
  await page.locator('#view-connect').click();
  const said = new Map();
  for (const id of ids) {
    const toggle = page.locator(`#toggle-${id}`);
    if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
    const steps = (await page.locator(`#guide-${id} [data-part=steps]`).innerText()).trim();
    assert.ok(steps.length > 0, `${language}: the guide of ${id} shows no step`);
    said.set(id, steps);
  }
  return said;
}

/** The click is answered before the address reaches the system: it is waited for, a few seconds at most. */
async function handed(watched, address) {
  for (let tries = 0; tries < 50 && (await watched.opened()).at(-1) !== address; tries += 1) await new Promise((resolve) => { setTimeout(resolve, 100); });
  return (await watched.opened()).at(-1);
}

async function links(s, watched, language) {
  const { page } = s;
  await page.locator('#view-about').click();
  await new Promise((resolve) => { setTimeout(resolve, BETWEEN_MS); });
  const wanted = {
    source: PRODUCT.source, author: `${AUTHOR.page}${language}/`, documentation: `${PRODUCT.documentation}${language}/`,
    privacy: `${PRODUCT.documentation}${language}/project/app-privacy/`,
  };
  for (const [id, address] of Object.entries(wanted)) {
    await page.locator(`#about-${id}`).click();
    assert.equal(await handed(watched, address), address, `${language}: ${id}`);
  }
  const notices = page.locator('#toggle-notices');
  if (await notices.getAttribute('aria-expanded') !== 'true') await notices.click();
  // Read when the app starts, shown a moment after the press.
  await page.locator('main').getByText(/react-native-web/).first().waitFor().catch(async () => assert.fail(`${language}: the licences are not shown: ${(await page.locator('main').innerText()).slice(-200).replaceAll('\n', ' ')}`));
  await page.locator('#about-contributors').click();
  await page.locator('[data-contributor]').first().waitFor();
}

export async function proveOffline(s, watched) {
  // As the program under trial has it: with a package that was there already, nothing was copied into the sources.
  const shared = JSON.parse(extractFile(path.join(resourcesDirectory(), 'app.asar'), path.join('src', 'data', 'guides.json')).toString('utf8'));
  const ids = shared.platforms.map((one) => one.id);
  assert.ok(ids.length > 0, 'the shared file has guides');
  await s.app.evaluate(({ session }) => { session.defaultSession.enableNetworkEmulation({ offline: true }); session.fromPartition('updates').enableNetworkEmulation({ offline: true }); });
  const said = {};
  for (const language of LANGUAGES) {
    await s.page.locator('#view-settings').click();
    await s.page.locator(`#language-${language}`).click();
    await s.page.locator(`html[lang=${language}]`).waitFor();
    said[language] = await guides(s, language, ids);
    await links(s, watched, language);
  }
  for (const id of ids) assert.notEqual(said.it.get(id), said.en.get(id), `the guide of ${id} is the same in both languages`);
  await s.app.evaluate(({ session }) => { session.defaultSession.disableNetworkEmulation(); session.fromPartition('updates').disableNetworkEmulation(); });
}
