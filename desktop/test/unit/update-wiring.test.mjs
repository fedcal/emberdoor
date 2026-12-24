/** The updater as the app holds it: its commands, its texts, the organisation's file and the Mac feed. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { squirrelFeed } from '../../src/computer/update/squirrel.mjs';
import { createBucket, organisationFile, organisationForbids, replaceable } from '../../src/computer/update/system.mjs';
import { allowHosts } from '../../src/computer/update/transport.mjs';
import { createVerify } from '../../src/computer/update/verify.mjs';
import { offReason } from '../../src/core/update/off.mjs';
import { updateWords, UPDATE_TEXTS } from '../../src/locales/updates.mjs';
import { countRunning, installMode, updateCommands } from '../../src/main/updates.mjs';

const source = (name) => readFile(new URL(`../../src/${name}`, import.meta.url), 'utf8');

test('the bridge offers exactly the commands of the updater', async () => {
  const offered = [.../UPDATE_COMMANDS = \[([^\]]+)\]/.exec(await source('preload/preload.cjs'))[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(offered, Object.keys(updateCommands({}, {})));
});

test('a restart is refused unless the window says that nothing is unsaved', async () => {
  const asked = [];
  const commands = updateCommands({ restart: async (input) => { asked.push(input.unsaved); } }, {});
  for (const input of [undefined, {}, { unsaved: 'no' }, { unsaved: true }, { unsaved: false }]) await commands['updates.restart'](input);
  assert.deepEqual(asked, [true, true, true, true, false]);
});

test('a command that is running is counted until it ends, however it ends', async () => {
  const handlers = new Map();
  const { ipc, busy } = countRunning({ handle: (name, handler) => handlers.set(name, handler) });
  let finish;
  ipc.handle('slow', () => new Promise((resolve) => { finish = resolve; }));
  ipc.handle('broken', async () => { throw new Error('no'); });
  const running = handlers.get('slow')();
  assert.equal(busy(), true);
  finish();
  await running;
  await assert.rejects(handlers.get('broken')());
  assert.equal(busy(), false);
});

test('the reasons to stay as installed, the organisation first', () => {
  const all = { organisation: false, packaged: true, store: false, release: true, keys: ['k'] };
  assert.equal(offReason(all), null);
  assert.equal(offReason({ ...all, organisation: true, packaged: false }), 'organisation');
  assert.equal(offReason({ ...all, packaged: false }), 'development');
  assert.equal(offReason({ ...all, store: true }), 'store');
  assert.equal(offReason({ ...all, release: false }), 'unsigned-build');
  assert.equal(offReason({ ...all, keys: [] }), 'no-key');
});

test('the organisation can switch updates off, and a file that cannot be read does so too', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'foundry-policy-'));
  const file = path.join(directory, 'policy.json');
  assert.equal(await organisationForbids(file), false);
  for (const [text, forbidden] of [['{"updates":"disabled"}', true], ['{"updates":"enabled"}', false], ['{', true], ['{}', true]]) {
    await writeFile(file, text);
    assert.equal(await organisationForbids(file), forbidden, text);
  }
  await rm(directory, { recursive: true, force: true });
  assert.match(organisationFile('linux', {}), /^\/etc\//);
  assert.match(organisationFile('win32', { ProgramData: 'D:\\Data' }), /^D:\\Data\\Foundry Desktop\\/);
});

test('an app on a disk image or moved aside by the system cannot be replaced', async () => {
  assert.equal(await replaceable('/Volumes/Foundry/Foundry Desktop.app/Contents/MacOS/Foundry Desktop'), false);
  assert.equal(await replaceable('/private/var/folders/x/AppTranslocation/1/d/Foundry Desktop.app/Contents/MacOS/x'), false);
  assert.equal(await replaceable('/nowhere/Foundry Desktop.app/Contents/MacOS/x'), false);
});

test('the share of an installation stays the same for a release and is a number from 0 to 99', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'foundry-bucket-'));
  const file = path.join(directory, 'name.json');
  const [first, again] = [await createBucket(file), await createBucket(file)];
  assert.equal(first(['1.0.0']), again(['1.0.0']));
  assert.ok(first(['1.0.0']) >= 0 && first(['1.0.0']) < 100);
  await rm(directory, { recursive: true, force: true });
});

test('a build installs by itself only when it was built to', () => {
  assert.equal(installMode({ release: true }, true), 'notice');
  assert.equal(installMode({ install: 'auto' }, true), 'restart');
  assert.equal(installMode({ install: 'auto' }, false), 'manual');
});

test('the Mac feed names the verified file on this disk', () => {
  const feed = squirrelFeed('/data/updates/a b.zip', '1.1.0');
  assert.equal(feed.currentRelease, '1.1.0');
  assert.equal(feed.releases[0].updateTo.url, 'file:///data/updates/a%20b.zip');
});

test('what is shipped points at this repository over https, and its keys can be read', async () => {
  const config = JSON.parse(await source('data/update.json'));
  const allow = allowHosts(config.hosts);
  for (const address of [config.feedBase, config.downloadBase, config.page]) assert.ok(allow(address), address);
  assert.match(config.downloadBase, /github\.com\/fedcal\/foundry\/releases\/download\/$/);
  assert.doesNotThrow(() => createVerify(config.keys));
});

test('the panel has the same texts in both languages, and one for every reason it can be given', async () => {
  const { en, it } = UPDATE_TEXTS;
  assert.deepEqual(Object.keys(en).sort(), Object.keys(it).sort());
  const code = (await Promise.all(['core/update/check.mjs', 'core/update/updater.mjs', 'computer/update/transport.mjs', 'computer/update/downloads.mjs', 'core/update/manifest.mjs'].map(source))).join('\n');
  const failures = [...code.matchAll(/UpdateProblem\('([a-z-]+)'|[A-Z]: '([a-z-]+)'|: '(unexpected)'/g)].map((m) => `failed.${m[1] ?? m[2] ?? m[3]}`);
  const off = [...(await source('core/update/off.mjs')).matchAll(/'([a-z-]+)'/g)].map((m) => `off.${m[1]}`);
  const refused = [...code.matchAll(/refused: '([a-z-]+)'/g)].map((m) => `refused.${m[1]}`);
  assert.ok(failures.length > 8 && off.length === 5 && refused.length === 3);
  for (const key of [...failures, ...off, ...refused, 'blocked.read-only']) assert.ok(key in en, key);
  assert.equal(updateWords('it')('check'), 'Controlla ora');
  assert.equal(updateWords('xx')('installed', { version: '1' }), 'Installed version: 1');
});
