/** The protections a release and an installed copy rely on: each test fails when its protection goes. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { assemble } from '../../scripts/release/assemble.mjs';
import { guard } from '../../scripts/release/guard.mjs';
import { PACKAGES } from '../../scripts/release/manifest.mjs';
import { readNotes } from '../../scripts/release/version.mjs';
import { dataDirectory, organisationFile } from '../../src/computer/update/system.mjs';
import { allowHosts, createTransport } from '../../src/computer/update/transport.mjs';
import { APP } from '../../src/core/identity.mjs';
import { commands } from '../../src/parts/updates/computer.mjs';
import { testHost } from '../host.mjs';
import { HERE, inKernel } from '../repository.mjs';

const temporary = async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'foundry-guards-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
};
const HOSTS = ['fedcal.github.io', 'github.com'];

/** The app's updater started on a folder of its own, with an Electron that only keeps what it was told. */
async function started(t, { keys = [], policy = null } = {}) {
  const root = await temporary(t);
  await mkdir(path.join(root, 'data'));
  await writeFile(path.join(root, 'data', 'update.json'), JSON.stringify({ hosts: HOSTS, keys, feedBase: 'https://fedcal.github.io/x/', downloadBase: 'https://github.com/x/', page: 'https://github.com/x' }));
  await writeFile(path.join(root, 'data', 'build.json'), '{"release":true,"distribution":"direct"}');
  const organisationPath = path.join(root, 'policy.json');
  if (policy) await writeFile(organisationPath, policy);
  const seen = {};
  const own = {
    setPermissionRequestHandler: () => {}, setUserAgent: (agent) => { seen.agent = agent; },
    webRequest: { onBeforeRequest: (hook) => { seen.request = hook; }, onBeforeSendHeaders: (hook) => { seen.headers = hook; } },
    fetch: async () => { throw new Error('no network'); },
  };
  const electron = { app: { isPackaged: true, getPath: () => root, getVersion: () => '0.1.0' }, session: { fromPartition: () => own }, shell: {}, autoUpdater: {} };
  const read = commands(testHost({ electron, source: root, checking: true, organisationPath }))['updates.read'];
  await read();
  return { ...seen, state: read };
}
const answer = (hook, details) => { let said; hook(details, (value) => { said = value; }); return said; };

test('the updater’s session cancels every address but those of its hosts', async (t) => {
  const { request } = await started(t);
  assert.equal(answer(request, { url: 'https://evil.example/' }).cancel, true);
  assert.equal(answer(request, { url: 'http://github.com/x' }).cancel, true);
  for (const host of HOSTS) assert.equal(answer(request, { url: `https://${host}/x` }).cancel, false);
});

test('the language of the computer is not sent', async (t) => {
  const { headers, agent } = await started(t);
  const sent = answer(headers, { requestHeaders: { 'Accept-Language': 'it', 'accept-language': 'it', 'User-Agent': agent } });
  assert.deepEqual(Object.keys(sent.requestHeaders), ['User-Agent']);
});

test('the organisation’s file reaches the app, and a build with no key says so', async (t) => {
  assert.equal((await (await started(t, { policy: '{"updates":"disabled"}' })).state()).reason, 'organisation');
  assert.equal((await (await started(t)).state()).reason, 'no-key');
});

test('a manifest larger than one could be is refused', async () => {
  const fetch = async () => ({ ok: true, status: 200, url: '', body: [Buffer.alloc(65 * 1024, 'a')] });
  const transport = createTransport({ fetch, feedBase: 'https://github.com/', downloadBase: 'https://github.com/', allow: allowHosts(HOSTS) });
  await assert.rejects(() => transport.feed('stable'), { reason: 'bad-manifest' });
});

/** git and gh as a release finds them; each option breaks one of the things the guard checks. */
function computer({ onMain = true, kind = 'tag', reviewers = '1' } = {}) {
  const calls = [];
  return {
    calls,
    run(program, args) {
      calls.push([program, ...args].join(' '));
      if (args.includes('merge-base') && !onMain) throw new Error('not an ancestor');
      if (args.includes('cat-file')) return `${kind}\n`;
      if (program === 'gh') { if (reviewers === null) throw new Error('404'); return reviewers; }
      return '';
    },
  };
}
const guarded = (machine, over = {}) => guard({ releasing: true, refName: 'desktop-v0.1.0-beta.1', packaged: '0.1.0-beta.1', sha: 'abc', repository: 'a/b', run: machine.run, warn: () => {}, ...over });

test('a release stops off main, on a lightweight tag, and without a required reviewer', () => {
  assert.equal(guarded(computer()).release, true);
  assert.throws(() => guarded(computer({ onMain: false })), /not on main/);
  assert.throws(() => guarded(computer({ kind: 'commit' })), /annotated/);
  for (const reviewers of ['0', '', null]) assert.throws(() => guarded(computer({ reviewers })), /required reviewer/, String(reviewers));
});

test('a dry run goes through the same checks on a tag it keeps to itself', () => {
  const machine = computer();
  const said = guarded(machine, { releasing: false, refName: 'main' });
  assert.deepEqual([said.release, said.approval, said.version, said.channel], [false, true, '0.1.0-beta.1', 'beta']);
  for (const step of ['tag -f -a desktop-v0.1.0-beta.1', 'merge-base', 'cat-file', 'gh api']) assert.ok(machine.calls.some((call) => call.includes(step)), step);
  assert.ok(!machine.calls.some((call) => call.includes(' push ')));
  assert.equal(guarded(computer({ onMain: false, reviewers: null }), { releasing: false }).approval, false);
});

const debOf = PACKAGES[1][1];

test('a dry run rehearses manifest and signature with a key of its own, and offers nothing', async (t) => {
  const folder = await temporary(t);
  await writeFile(path.join(folder, debOf('0.1.0-beta.1').replace('.deb', '-UNSIGNED.deb')), 'bytes');
  const notes = path.join(await temporary(t), 'notes.md');
  const said = await assemble({ version: '0.1.0-beta.1', folder, releasing: false, keys: [], notesOut: notes });
  assert.deepEqual(said, { manifest: false, rehearsed: true });
  assert.deepEqual((await readdir(folder)).filter((name) => name.endsWith('.json') || name.endsWith('.sig')), []);
});

test('with no key pinned a release has no manifest and its notes say so; with one it has', async (t) => {
  const folder = await temporary(t);
  await writeFile(path.join(folder, debOf('0.1.0-beta.1')), 'bytes');
  const notesOut = path.join(await temporary(t), 'notes.md');
  assert.equal((await assemble({ version: '0.1.0-beta.1', folder, releasing: true, keys: [], notesOut })).manifest, false);
  assert.match(await readFile(notesOut, 'utf8'), /does not tell you about newer versions/);
  assert.equal(existsSync(path.join(folder, 'beta.json')), false);
  const key = generateKeyPairSync('ed25519').publicKey.export({ format: 'der', type: 'spki' }).toString('base64');
  assert.equal((await assemble({ version: '0.1.0-beta.1', folder, releasing: true, keys: [key], notesOut })).manifest, true);
  assert.ok(existsSync(path.join(folder, 'beta.json')));
});

const text = (name) => readFileSync(new URL(`../../${name}`, import.meta.url), 'utf8');

test('the name of the app is written in one place, and its data folder does not follow it', () => {
  const manifest = JSON.parse(text('package.json'));
  assert.deepEqual([manifest.name, manifest.productName, APP.id], [APP.slug, APP.name, 'dev.federicocalo.emberdoor']);
  assert.equal(dataDirectory('/data'), path.join('/data', 'dev.federicocalo.emberdoor'));
  assert.match(text('src/main/main.mjs'), /dataDirectory\(app\.getPath\('appData'\)\)/);
  assert.ok(organisationFile('linux', {}).includes(APP.slug));
  const named = ['scripts/release/deb.mjs', 'scripts/release/msix.mjs', 'scripts/release/sign-mac.mjs', 'scripts/release/manifest.mjs', 'scripts/package.mjs', 'src/computer/update/system.mjs', 'src/computer/update/assemble.mjs', 'src/parts/updates/words.mjs', '../.github/workflows/desktop-release.yml', 'release-notes/0.1.0-beta.1.en.md', 'release-notes/0.1.0-beta.1.it.md'];
  for (const file of named) assert.doesNotMatch(text(file).replace(/^\s*(?:#|\*|\/\*\*|\/\/).*$/gm, ''), /Emberdoor|emberdoor|Foundry Desktop|Foundry-Desktop|foundry-desktop(?!-(?:check|package|deb|release)\b)|FoundryDesktop(?![\w])/, file);
  assert.match(readNotes('0.1.0-beta.1').en, new RegExp(APP.name));
  for (const language of ['en', 'it']) assert.deepEqual([...new Set(text(`../site/src/content/docs/${language}/how-to/install-desktop-app.md`).match(/dev\.federicocalo\.\w+/g))], [APP.id]);
});

test('a release fetches the tags again before it looks at what kind its tag is', () => {
  const machine = computer();
  guarded(machine);
  const at = (step) => machine.calls.findIndex((call) => call.includes(step));
  assert.ok(at('fetch --force --tags origin') >= 0 && at('fetch --force --tags origin') < at('cat-file'));
});

test('with nothing said otherwise, the organisation’s file is the system’s own', () => {
  assert.equal(organisationFile('darwin', {}), `/Library/Application Support/${APP.name}/policy.json`);
  assert.equal(organisationFile('linux', {}), `/etc/${APP.slug}/policy.json`);
  assert.equal(organisationFile('win32', { ProgramData: 'D:\\Data' }), `D:\\Data\\${APP.name}\\policy.json`);
  assert.match(text('src/computer/update/assemble.mjs'), /organisationForbids\(organisationPath \?\? organisationFile\(process\.platform, process\.env\)\)/);
});

/** The addresses installed copies will keep: a repository renamed and not followed here would cut them off. */
function addressesOf(repository) {
  const [owner, name] = repository.split('/');
  return {
    feedBase: `https://${owner.toLowerCase()}.github.io/${name}/desktop/`,
    downloadBase: `https://github.com/${owner}/${name}/releases/download/`,
    page: `https://github.com/${owner}/${name}/releases?q=desktop-v`,
  };
}

test('the updater’s addresses are those of this repository', () => {
  const config = JSON.parse(text('src/data/update.json'));
  const declared = new URL(JSON.parse(readFileSync(inKernel('.claude-plugin/plugin.json'), 'utf8')).repository).pathname.slice(1);
  // In CI GitHub says where this runs, which a rename changes before any file does.
  for (const repository of [declared, process.env.GITHUB_REPOSITORY].filter(Boolean)) {
    const { feedBase, downloadBase, page } = config;
    assert.deepEqual({ feedBase, downloadBase, page }, addressesOf(repository), repository);
    assert.ok(config.hosts.includes(new URL(feedBase).hostname));
    assert.equal(HERE.source, `https://github.com/${repository}`);
  }
});
