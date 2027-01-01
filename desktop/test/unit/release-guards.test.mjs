/** The protections a release and an installed copy rely on: each test fails when its protection goes. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPublicKey, generateKeyPairSync } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assemble } from '../../scripts/release/assemble.mjs';
import { guard, guardEnvironment } from '../../scripts/release/guard.mjs';
import { newManifest } from '../../scripts/release/manifest.mjs';
import { signManifest } from '../../scripts/release/sign.mjs';
import { PACKAGES } from '../../src/core/update/packages.mjs';
import { readNotes } from '../../scripts/release/version.mjs';
import { createVerify } from '../../src/computer/update/verify.mjs';
import { readManifest } from '../../src/core/update/manifest.mjs';
import { readUpdateConfig } from '../../src/computer/update/assemble.mjs';
import { dataDirectory, organisationFile } from '../../src/computer/update/system.mjs';
import { allowHosts, createTransport } from '../../src/computer/update/transport.mjs';
import { APP } from '../../src/core/identity.mjs';
import { commands } from '../../src/parts/updates/computer.mjs';
import { testHost } from '../host.mjs';
import { HERE, inKernel } from '../repository.mjs';
import { until } from '../wait.mjs';

const temporary = async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-guards-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
};
const HOSTS = ['fedcal.github.io', 'github.com'];

/** The app's updater started on a folder of its own, with an Electron that only keeps what it was told. */
async function started(t, { keys = [], policy = null } = {}) {
  const root = await temporary(t);
  await mkdir(path.join(root, 'data'));
  await writeFile(path.join(root, 'data', 'update.json'), JSON.stringify({ keys, feedBase: 'https://fedcal.github.io/x/', downloadBase: 'https://github.com/x/', page: 'https://github.com/x' }));
  await writeFile(path.join(root, 'data', 'build.json'), '{"release":true,"distribution":"direct"}');
  const organisationPath = path.join(root, 'policy.json');
  if (policy) await writeFile(organisationPath, policy);
  const seen = { count: 0 };
  const own = {
    setPermissionRequestHandler: () => {}, setUserAgent: (agent) => { seen.agent = agent; },
    webRequest: { onBeforeRequest: (hook) => { seen.request = hook; }, onBeforeSendHeaders: (hook) => { seen.headers = hook; } },
    fetch: async () => { seen.count += 1; throw new Error('no network'); },
  };
  const electron = { app: { isPackaged: true, getPath: () => root, getVersion: () => '0.1.0' }, session: { fromPartition: () => own }, shell: {}, autoUpdater: {} };
  const all = commands(testHost({ electron, source: root, checking: true, organisationPath }));
  await all['updates.read']();
  return { ...seen, state: all['updates.read'], check: all['updates.check'], asked: () => seen.count };
}
const answer = (hook, details) => { let said; hook(details, (value) => { said = value; }); return said; };

test('the updater’s session cancels every address but those of its hosts', async (t) => {
  const { request } = await started(t);
  assert.equal(answer(request, { url: 'https://evil.example/' }).cancel, true);
  assert.equal(answer(request, { url: 'http://github.com/x' }).cancel, true);
  // What is shipped downloads nothing: of the hosts of this repository it reaches the one of the list, and no other.
  for (const host of HOSTS) assert.equal(answer(request, { url: `https://${host}/x` }).cancel, host !== HOSTS[0], host);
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

test('with fewer than two keys the app asks the network nothing, whoever asks for it', async (t) => {
  const pinned = () => generateKeyPairSync('ed25519').publicKey.export({ format: 'der', type: 'spki' }).toString('base64');
  for (const keys of [[], [pinned()]]) {
    const { state, check, asked } = await started(t, { keys });
    await check();
    assert.deepEqual([(await state()).phase, (await state()).reason, asked()], ['off', 'no-key', 0]);
  }
  const { check, asked } = await started(t, { keys: [pinned(), pinned()] });
  await check();
  await until('the app asks the network', () => asked() > 0);
});

/** Public halves only, made on 2027-01-01, in this order: of the release workflow, of the person, the spare one. */
const DELIVERED = Object.freeze([
  'MCowBQYDK2VwAyEAFMN3LHZPZcF+2/g4ixdHkmAVehEKuvmAdyKn8bqjSng=',
  'MCowBQYDK2VwAyEAovxlAQtxXmiHeiMCduR159NLATGeYe9fai5tyExEwhE=',
  'MCowBQYDK2VwAyEACl+xQgjtP6mDCU7kkHZEcauxW9CaOw+oVXl0DJWYquE=',
]);

test('with the keys pinned, the privacy page says what is asked, in the words of the app, in both languages', async () => {
  const { default: words } = await import('../../src/parts/updates/words.mjs');
  const { hostname } = new URL(JSON.parse(text('src/data/update.json')).feedBase);
  const plain = (page) => page.replaceAll('`', '').replaceAll('’', "'").replace(/\s+/g, ' ');
  for (const language of ['en', 'it']) {
    const page = plain(text(`../site/src/content/docs/${language}/project/app-privacy.md`));
    assert.ok(page.includes(plain(words[language]['updates.what-is-asked'].replace('{feed}', hostname).replace('{app}', APP.name))), language);
    assert.doesNotMatch(page, /makes no network request|non fa richieste di rete|holds no key|non contiene la chiave/, language);
  }
});

test('the app is delivered with these three keys, each a different ed25519 public key', () => {
  const { keys } = JSON.parse(text('src/data/update.json'));
  assert.deepEqual(keys, DELIVERED);
  assert.equal(new Set(keys).size, 3);
  for (const key of keys) assert.equal(createPublicKey({ key: Buffer.from(key, 'base64'), format: 'der', type: 'spki' }).asymmetricKeyType, 'ed25519');
});

/** Every list in this folder has the signatures that an installed app asks for, and is one that it can read. */
function believed(folder, keys) {
  for (const channel of ['stable', 'beta']) {
    const file = path.join(folder, `${channel}.json`);
    if (!existsSync(file)) continue;
    assert.ok(createVerify(keys)(readFileSync(file, 'utf8'), readFileSync(`${file}.sig`, 'utf8')), `${channel}: signed by too few of the pinned keys`);
    readManifest(readFileSync(file, 'utf8'), channel);
  }
}

/** Empty until the first list is there: it needs the second signature, which a person makes, before it is merged. */
test('a list on the site is one that an installed app believes', () => {
  believed(fileURLToPath(new URL('../../../site/public/desktop/', import.meta.url)), JSON.parse(text('src/data/update.json')).keys);
  // And the workflow that runs this test starts for a change of the list alone, on a pull request and on main.
  assert.equal(text('../.github/workflows/desktop.yml').match(/paths: \[.*'site\/public\/desktop\/\*\*'.*\]/g).length, 2);
});

test('a list with one signature, or none, does not pass for one that is believed', async (t) => {
  const folder = await temporary(t);
  await writeFile(path.join(folder, debOf('0.1.0')), 'bytes');
  const pairs = [1, 2].map(() => generateKeyPairSync('ed25519'));
  const keys = pairs.map(({ publicKey }) => publicKey.export({ format: 'der', type: 'spki' }).toString('base64'));
  const list = JSON.stringify(await newManifest({ version: '0.1.0', folder, notes: { en: 'n', it: 'n' }, withdrawn: [] }));
  await writeFile(path.join(folder, 'stable.json'), list);
  assert.throws(() => believed(folder, keys), { code: 'ENOENT' });
  let signed = '';
  for (const [index, { privateKey }] of pairs.entries()) {
    signed = signManifest(list, privateKey.export({ format: 'pem', type: 'pkcs8' }), keys, signed).text;
    await writeFile(path.join(folder, 'stable.json.sig'), signed);
    if (index === 0) assert.throws(() => believed(folder, keys), /stable: signed by too few/); else believed(folder, keys);
  }
});

test('a manifest larger than one could be is refused', async () => {
  const fetch = async () => ({ ok: true, status: 200, url: '', body: [Buffer.alloc(65 * 1024, 'a')] });
  const transport = createTransport({ fetch, feedBase: 'https://github.com/', downloadBase: 'https://github.com/', allow: allowHosts(HOSTS) });
  await assert.rejects(() => transport.feed('stable'), { reason: 'bad-manifest' });
});

/** git and gh as a release finds them; each option breaks one of the things the guard checks. */
function computer({ onMain = true, kind = 'tag', reviewers = '1', limited = 'true', mayUse = 'tag desktop-v*\nbranch main\n' } = {}) {
  const calls = [];
  return {
    calls,
    run(program, args) {
      calls.push([program, ...args].join(' '));
      if (args.includes('merge-base') && !onMain) throw new Error('not an ancestor');
      if (args.includes('cat-file')) return `${kind}\n`;
      if (program === 'gh') { if (reviewers === null) throw new Error('404'); return args[1].endsWith('/deployment-branch-policies') ? mayUse : args.at(-1).includes('custom_branch_policies') ? limited : reviewers; }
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

test('neither a release nor a change of a manifest goes on when other branches could use the key', () => {
  const open = [{ limited: 'null' }, { limited: 'false' }, { mayUse: '' }, { mayUse: 'branch main\n' }, { mayUse: 'branch *\nbranch main\ntag desktop-v*' }, { mayUse: 'branch main\nbranch desktop-v*' }];
  for (const given of open) {
    assert.throws(() => guarded(computer(given)), /is not limited to/, JSON.stringify(given));
    assert.throws(() => guardEnvironment({ repository: 'a/b', run: computer(given).run }), /is not limited to/);
  }
  assert.throws(() => guardEnvironment({ repository: 'a/b', run: computer({ reviewers: '0' }).run }), /required reviewer/);
  guardEnvironment({ repository: 'a/b', run: computer().run });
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

test('with too few keys pinned a release has no manifest and its notes are the approved text alone; with two it has', async (t) => {
  const folder = await temporary(t);
  await writeFile(path.join(folder, debOf('0.1.0-beta.1')), 'bytes');
  const notesOut = path.join(await temporary(t), 'notes.md');
  const keys = [1, 2].map(() => generateKeyPairSync('ed25519').publicKey.export({ format: 'der', type: 'spki' }).toString('base64'));
  for (const few of [[], keys.slice(1)]) {
    assert.equal((await assemble({ version: '0.1.0-beta.1', folder, releasing: true, keys: few, notesOut })).manifest, false);
    assert.equal(await readFile(notesOut, 'utf8'), `${readNotes('0.1.0-beta.1').en}\n`);
    assert.equal(existsSync(path.join(folder, 'beta.json')), false);
  }
  assert.equal((await assemble({ version: '0.1.0-beta.1', folder, releasing: true, keys, notesOut })).manifest, true);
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
  // Comments may say it, and an import names a file, which may be called after the product.
  for (const file of named) assert.doesNotMatch(text(file).replace(/^\s*(?:#|\*|\/\*\*|\/\/|import ).*$/gm, ''), /Emberdoor|emberdoor|Emberdoor Desktop|Emberdoor-Desktop|emberdoor-desktop(?!-(?:check|package|deb|release)\b)|EmberdoorDesktop(?![\w])/, file);
  for (const notes of Object.values(readNotes('0.1.0-beta.1'))) { assert.match(notes, new RegExp(APP.name)); assert.match(notes, /emberdoor doctor/); assert.doesNotMatch(notes, /[{}]/); }
  // The page of the site comes out with the first version, not before it.
  const pages = ['en', 'it'].map((language) => `../site/src/content/docs/${language}/how-to/install-desktop-app.md`).filter((page) => existsSync(new URL(`../../${page}`, import.meta.url)));
  assert.ok([0, 2].includes(pages.length), 'in both languages or in none');
  for (const page of pages) assert.deepEqual([...new Set(text(page).match(/dev\.federicocalo\.\w+/g))], [APP.id]);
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
  return {
    feedBase: `${HERE.documentation}desktop/`,
    downloadBase: `https://github.com/${repository}/releases/download/`,
    page: `https://github.com/${repository}/releases?q=desktop-v`,
  };
}

test('the updater’s addresses are those of this repository', () => {
  const config = readUpdateConfig(fileURLToPath(new URL('../../src/', import.meta.url)));
  const declared = new URL(JSON.parse(readFileSync(inKernel('.claude-plugin/plugin.json'), 'utf8')).repository).pathname.slice(1);
  // In CI GitHub says where this runs, which a rename changes before any file does.
  for (const repository of [declared, process.env.GITHUB_REPOSITORY].filter(Boolean)) {
    const { feedBase, downloadBase, page } = config;
    assert.deepEqual({ feedBase, downloadBase, page }, addressesOf(repository), repository);
    assert.deepEqual(config.hosts, [new URL(feedBase).hostname]);
    // Where a build that installs its own updates is sent on, when it downloads.
    assert.deepEqual(JSON.parse(readFileSync(new URL('../../src/data/update.json', import.meta.url), 'utf8')).sentTo, ['release-assets.githubusercontent.com']);
    assert.equal(HERE.source, `https://github.com/${repository}`);
  }
});
