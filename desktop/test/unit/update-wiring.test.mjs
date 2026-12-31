/** The updater as a part of the app: its commands, its texts, what it keeps, the organisation's file and the Mac feed. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { keptOut } from '../../scripts/package.mjs';
import { squirrelFeed } from '../../src/computer/update/squirrel.mjs';
import { createBucket, organisationFile, organisationForbids, replaceable } from '../../src/computer/update/system.mjs';
import { allowHosts } from '../../src/computer/update/transport.mjs';
import { createVerify } from '../../src/computer/update/verify.mjs';
import { offReason } from '../../src/core/update/off.mjs';
import { TEXTS } from '../../src/locales/index.mjs';
import { installMode, reachable, readUpdateConfig } from '../../src/computer/update/assemble.mjs';
import { createUpdateStore, updateCommands } from '../../src/parts/updates/computer.mjs';
import updates from '../../src/parts/updates/part.mjs';
import { createSession } from '../../src/core/session.mjs';
import { createMemoryStore } from '../memory-store.mjs';

const source = (name) => readFile(new URL(`../../src/${name}`, import.meta.url), 'utf8');

test('asking to look for a newer version is limited, and what the app does by itself is not', async () => {
  let [looked, at, phase] = [0, 0, 'idle'];
  const updater = { check: async () => { looked += 1; }, state: () => ({ phase }) };
  const commands = updateCommands(async () => ({ updater, config: { feedBase: 'https://a.example/', downloadBase: 'https://b.example/' } }), { now: () => at });
  assert.deepEqual((await commands['updates.check']()).asks, { feed: 'a.example', downloads: 'b.example' });
  at = 29_999;
  await assert.rejects(commands['updates.check'](), { message: 'just-checked' });
  assert.ok(TEXTS.en['error.just-checked'] && TEXTS.it['error.just-checked']);
  phase = 'downloading';
  assert.equal((await commands['updates.check']()).phase, 'downloading', 'one that is going on is enough');
  assert.equal(looked, 1);
  [at, phase] = [30_000, 'current'];
  await commands['updates.check']();
  assert.equal(looked, 2);
});

test('a page cannot change the choices without end', async () => {
  let changed = 0;
  const commands = updateCommands(async () => ({ updater: { change: async () => { changed += 1; }, state: () => ({}) }, config: { feedBase: 'https://a.example/', downloadBase: 'https://b.example/' } }), {});
  for (let i = 0; i < 5; i += 1) await commands['updates.settings']({ enabled: false });
  await assert.rejects(commands['updates.settings']({ enabled: false }), { message: 'too-often' });
  assert.equal(changed, 5);
});

test('a name is looked up only by an app that can check what it is told', () => {
  assert.deepEqual([[], ['a'], ['a', 'b']].map((keys) => reachable({ keys, hosts: ['a.example'] })), [[], [], ['a.example']]);
});

test('a file is shown only when it is still the one that was checked', async () => {
  const shown = [];
  let file = '/d/app.deb';
  const commands = updateCommands(async () => ({ updater: { file: async () => file } }), { showFile: async (one) => { shown.push(one); } });
  await commands['updates.show']();
  file = null;
  await commands['updates.show']();
  assert.deepEqual(shown, ['/d/app.deb']);
});

test('a restart is refused unless the window says that nothing is unsaved', async () => {
  const asked = [];
  const commands = updateCommands(async () => ({ updater: { restart: async (input) => { asked.push(input.unsaved); } } }), {});
  for (const input of [undefined, {}, { unsaved: 'no' }, { unsaved: true }, { unsaved: false }]) await commands['updates.restart'](input);
  assert.deepEqual(asked, [true, true, true, true, false]);
});

test('the page says what the updater refused, and the state that is news is asked for again', async () => {
  const answers = { 'updates.read': { ok: true, data: { phase: 'ready', enabled: true, channel: 'beta' } }, 'updates.restart': { ok: true, data: { refused: 'busy' } } };
  const asked = [];
  let hear;
  const session = createSession({ parts: [updates], listen: (_name, listener) => { hear = listener; }, ask: async (name, input) => { asked.push([name, input]); return answers[name] ?? { ok: false, error: 'unexpected' }; } });
  await session.start();
  assert.equal(session.getState().updates.phase, 'ready');
  await session.restartToUpdate();
  assert.deepEqual([asked.at(-1), session.getState().updateRefused], [['updates.restart', { unsaved: false }], 'busy']);
  await session.changeUpdates({ enabled: false });
  assert.deepEqual(asked.at(-1), ['updates.settings', { enabled: false, channel: 'beta' }]);
  answers['updates.read'] = { ok: true, data: { phase: 'checking' } };
  await hear();
  assert.equal(session.getState().updates.phase, 'checking');
});

test('a choice about updates that cannot be read is not taken for a yes', async () => {
  const { store: kept } = createMemoryStore();
  const { choices, name } = createUpdateStore(kept);
  assert.equal(await choices.read(), null);
  await choices.write({ enabled: true });
  await name.write({ name: 'x' });
  assert.deepEqual([await choices.read(), await name.read()], [{ enabled: true }, { name: 'x' }]);
  await kept.write('updates', undefined, { format: 1, id: null });
  assert.deepEqual(await choices.read(), { enabled: false }, 'one that says nothing');
  await kept.write('updates', undefined, { format: 99, value: { enabled: true } });
  assert.deepEqual(await choices.read(), { enabled: false });
});

test('the reasons to stay as installed, the organisation first', () => {
  const all = { organisation: false, packaged: true, store: false, release: true, keys: ['a', 'b'] };
  assert.equal(offReason(all), null);
  assert.equal(offReason({ ...all, organisation: true, packaged: false }), 'organisation');
  assert.equal(offReason({ ...all, packaged: false }), 'development');
  assert.equal(offReason({ ...all, store: true }), 'store');
  assert.equal(offReason({ ...all, release: false }), 'unsigned-build');
  for (const keys of [[], ['a']]) assert.equal(offReason({ ...all, keys }), 'no-key', 'one key could never be enough');
});

test('the organisation can switch updates off, and a file that cannot be read does so too', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-policy-'));
  const file = path.join(directory, 'policy.json');
  assert.equal(await organisationForbids(file), false);
  for (const [text, forbidden] of [['{"updates":"disabled"}', true], ['{"updates":"enabled"}', false], ['\uFEFF{"updates":"enabled"}', false], ['\uFEFF{"updates":"disabled"}', true], ['{', true], ['{}', true]]) {
    await writeFile(file, text);
    assert.equal(await organisationForbids(file), forbidden, text);
  }
  await rm(directory, { recursive: true, force: true });
  assert.match(organisationFile('linux', {}), /^\/etc\//);
  assert.match(organisationFile('win32', { ProgramData: 'D:\\Data' }), /^D:\\Data\\Emberdoor\\/);
});

test('an app on a disk image or moved aside by the system cannot be replaced', async () => {
  assert.equal(await replaceable('/Volumes/Emberdoor/Emberdoor.app/Contents/MacOS/Emberdoor'), false);
  assert.equal(await replaceable('/private/var/folders/x/AppTranslocation/1/d/Emberdoor.app/Contents/MacOS/x'), false);
  assert.equal(await replaceable('/nowhere/Emberdoor.app/Contents/MacOS/x'), false);
});

test('the share of an installation stays the same for a release and is a number from 0 to 99', async () => {
  const { name } = createUpdateStore(createMemoryStore().store);
  const [first, again] = [await createBucket(name), await createBucket(name)];
  assert.equal(first(['1.0.0']), again(['1.0.0']));
  assert.ok(first(['1.0.0']) >= 0 && first(['1.0.0']) < 100);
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
  const config = readUpdateConfig(fileURLToPath(new URL('../../src/', import.meta.url)));
  // What is shipped downloads nothing: the list is all it reaches. The other two addresses are for the page a person opens and for a build that installs.
  assert.deepEqual([config.install, config.hosts], ['notice', [new URL(config.feedBase).hostname]]);
  const allow = allowHosts([new URL(config.feedBase).hostname, 'github.com']);
  for (const address of [config.feedBase, config.downloadBase, config.page]) assert.ok(allow(address), address);
  assert.match(config.downloadBase, /github\.com\/fedcal\/emberdoor\/releases\/download\/$/);
  assert.doesNotThrow(() => createVerify(config.keys));
  assert.ok(config.keys.length === 0 || new Set(config.keys).size >= 3, 'none, or the two that sign and a spare: without one, a lost key could never be replaced');
});

test('there is a text for every reason the page can be given', async () => {
  const code = (await Promise.all(['core/update/check.mjs', 'core/update/updater.mjs', 'computer/update/transport.mjs', 'computer/update/downloads.mjs', 'core/update/checks.mjs', 'core/update/held.mjs', 'core/update/manifest.mjs'].map(source))).join('\n');
  const failures = [...code.matchAll(/UpdateProblem\('([a-z-]+)'|[A-Z]: '([a-z-]+)'|: '(unexpected)'/g)].map((m) => `failed.${m[1] ?? m[2] ?? m[3]}`);
  const off = [...(await source('core/update/off.mjs')).matchAll(/'([a-z-]+)'/g)].map((m) => `off.${m[1]}`);
  const refused = [...new Set([...code.matchAll(/refused: '([a-z-]+)'/g)].map((m) => `refused.${m[1]}`))];
  const phases = [...code.matchAll(/phase: '([a-z]+)'|\? '(ready)' : '(downloaded)'/g)].flatMap((m) => m.slice(1).filter(Boolean)).filter((phase) => !['off', 'failed', 'blocked'].includes(phase)).map((phase) => `phase.${phase}`);
  assert.ok(failures.length > 8 && off.length === 5 && refused.length === 3 && phases.length > 6);
  for (const key of [...failures, ...off, ...refused, ...phases, 'blocked.read-only']) assert.ok(`updates.${key}` in TEXTS.en, key);
});

test('a build that only says that there is a newer version holds no code that could fetch one', async () => {
  const app = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-mark-'));
  const files = ['/src/computer/update/downloads.mjs', '/src/computer/update/squirrel.mjs', '/src/computer/update/transport.mjs'];
  const out = () => files.map((file) => keptOut(file, app));
  assert.deepEqual(out(), [true, true, false], 'not marked at all');
  await mkdir(path.join(app, 'src', 'data'), { recursive: true });
  for (const [install, expected] of [['notice', [true, true, false]], ['auto', [false, false, false]]]) {
    await writeFile(path.join(app, 'src', 'data', 'build.json'), JSON.stringify({ release: true, distribution: 'direct', install }));
    assert.deepEqual(out(), expected, install);
  }
  await rm(app, { recursive: true, force: true });
  // Loaded only on the way that downloads: a static import would not start without the files.
  for (const file of ['computer/update/assemble.mjs', 'parts/updates/computer.mjs', 'main/main.mjs', 'core/update/updater.mjs']) assert.doesNotMatch(await source(file), /^import .*(?:downloads|squirrel)\.mjs/m, file);
});
