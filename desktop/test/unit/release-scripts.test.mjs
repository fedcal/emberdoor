import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { generateKeyPairSync } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, readlink, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { control, debArchitecture, debVersion, INSTALL_DIRECTORY, layOut, POSTINST } from '../../scripts/release/deb.mjs';
import { isShipped, PAPERS, strays } from '../../scripts/package.mjs';
import { STORE_LOGOS, systemIcon, WINDOW_ICON } from '../../scripts/icons.mjs';
import { LOGOS } from '../../scripts/release/msix.mjs';
import { APP } from '../../src/core/identity.mjs';
import { markOf } from '../../scripts/release/mark.mjs';
import { changeManifest, newManifest, withdrawnBefore } from '../../scripts/release/manifest.mjs';
import { signManifest } from '../../scripts/release/sign.mjs';
import { checkVersion, readNotes } from '../../scripts/release/version.mjs';
import { createVerify } from '../../src/computer/update/verify.mjs';
import { readManifest } from '../../src/core/update/manifest.mjs';

const tags = ['desktop-v0.1.0', 'desktop-v0.2.0-beta.1', 'v0.3.4'];
const check = (tag, packaged = tag.replace('desktop-v', '')) => checkVersion({ tag, packaged, tags });

test('a release tag agrees with package.json and is later than every earlier one of the app', () => {
  assert.deepEqual(check('desktop-v0.2.0'), { version: '0.2.0', channel: 'stable' });
  assert.equal(check('desktop-v0.2.0-beta.2').channel, 'beta');
  for (const wrong of ['v0.2.0', 'desktop-v0.2', 'desktop-v0.1.0', 'desktop-v0.0.9', 'desktop-v0.2.0-beta.0']) assert.throws(() => check(wrong), wrong);
  assert.throws(() => check('desktop-v0.3.0', '0.2.9'), /package\.json/);
  assert.throws(() => readNotes('99.0.0'), /missing or empty/);
});

const notes = { en: 'Fixes.', it: 'Correzioni.' };
async function folderWith(...names) {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-release-'));
  for (const name of names) await writeFile(path.join(folder, name), 'bytes');
  return folder;
}

test('the manifest lists the signed packages that are there, and reads back as the app reads it', async () => {
  const folder = await folderWith('Emberdoor-0.2.0-mac-arm64.zip', 'emberdoor_0.2.0_amd64.deb', 'SHA256SUMS');
  const manifest = await newManifest({ version: '0.2.0', folder, notes, rollout: 10 });
  assert.deepEqual(Object.keys(manifest.files), ['darwin-arm64', 'linux-x64']);
  assert.equal(readManifest(JSON.stringify(manifest), 'stable').rollout, 10);
  assert.equal((Date.parse(manifest.expires) - Date.parse(manifest.released)) / 86_400_000, 60);
  await rm(folder, { recursive: true, force: true });
});

test('a package marked unsigned is never offered, and an empty folder measures nothing', async () => {
  const marked = await folderWith('emberdoor_0.2.0_amd64.deb', 'Emberdoor-0.2.0-win-x64-UNSIGNED.zip');
  await assert.rejects(newManifest({ version: '0.2.0', folder: marked, notes }), /unsigned/);
  const empty = await folderWith();
  await assert.rejects(newManifest({ version: '0.2.0', folder: empty, notes }), /no package/);
  await Promise.all([marked, empty].map((folder) => rm(folder, { recursive: true, force: true })));
});

test('withdrawing and widening a release keep what was withdrawn and move the date on', () => {
  const first = { withdrawn: ['0.1.0'], rollout: 10, released: '2027-01-01T00:00:00.000Z' };
  const next = changeManifest(first, { withdraw: '0.2.0', now: new Date('2027-01-02T00:00:00Z') });
  assert.deepEqual([next.withdrawn, next.rollout, next.released], [['0.1.0', '0.2.0'], 10, '2027-01-02T00:00:00.000Z']);
  assert.equal(next.expires, '2027-03-03T00:00:00.000Z');
  assert.deepEqual(changeManifest(next, { now: new Date('2027-03-01T00:00:00Z') }), { ...next, released: '2027-03-01T00:00:00.000Z', expires: '2027-04-30T00:00:00.000Z' }, 'with nothing to change it only says that the list still holds');
  assert.equal(changeManifest(first, { rollout: 100 }).rollout, 100);
  assert.equal(first.rollout, 10);
});

test('a build says who delivers it, or is not marked at all', () => {
  const run = spawnSync(process.execPath, [fileURLToPath(new URL('../../scripts/release/mark.mjs', import.meta.url))]);
  assert.equal(run.status, 2);
  const now = new Date('2027-01-02T00:00:00Z');
  assert.deepEqual(markOf(['direct'], { platform: 'linux', now }), { release: true, distribution: 'direct', install: 'notice', built: '2027-01-02T00:00:00.000Z' });
  assert.equal(markOf(['direct', 'auto'], { platform: 'darwin' }).install, 'auto');
  for (const [given, platform] of [[['direct', 'auto'], 'linux'], [['store', 'auto'], 'win32'], [['store', 'auto'], 'darwin']]) assert.throws(() => markOf(given, { platform }), { exit: 1 }, `${given} ${platform}`);
});

test('a new release still says which versions were withdrawn before it', async () => {
  const site = await folderWith();
  assert.deepEqual(withdrawnBefore('0.3.0', site), [], 'the first release has nothing before it');
  const folder = await folderWith('emberdoor_0.2.0_amd64.deb', 'emberdoor_0.3.0_amd64.deb');
  const before = await newManifest({ version: '0.2.0', folder, notes, withdrawn: ['0.1.0'] });
  await writeFile(path.join(site, 'stable.json'), JSON.stringify(before));
  assert.deepEqual([withdrawnBefore('0.3.0', site), withdrawnBefore('0.3.0-beta.1', site)], [['0.1.0'], []]);
  assert.deepEqual((await newManifest({ version: '0.3.0', folder, notes, published: site })).withdrawn, ['0.1.0']);
  await writeFile(path.join(site, 'stable.json'), '{');
  assert.throws(() => withdrawnBefore('0.3.0', site), /cannot be read/);
  await Promise.all([site, folder].map((one) => rm(one, { recursive: true, force: true })));
});

test('release notes with characters that nobody sees are refused', async () => {
  const app = await folderWith();
  await mkdir(path.join(app, 'release-notes'));
  for (const [text, good] of [['Two\nlines', true], ['Two\u202elines', false]]) {
    for (const language of ['en', 'it']) await writeFile(path.join(app, 'release-notes', `1.0.0.${language}.md`), text);
    if (good) assert.equal(readNotes('1.0.0', app).en, text); else assert.throws(() => readNotes('1.0.0', app), /not seen/);
  }
  await rm(app, { recursive: true, force: true });
});

test('a manifest is signed only with a key the app trusts', () => {
  const pair = () => generateKeyPairSync('ed25519');
  const [mine, second, other] = [pair(), pair(), pair()];
  const pinned = [mine, second].map(({ publicKey }) => publicKey.export({ format: 'der', type: 'spki' }).toString('base64'));
  const pem = ({ privateKey }) => privateKey.export({ format: 'pem', type: 'pkcs8' });
  const first = signManifest('text', pem(mine), pinned);
  assert.match(first.text, /^[A-Za-z0-9+/=]+\n$/);
  assert.deepEqual([first.missing, createVerify(pinned)('text', first.text)], [1, false]);
  const both = signManifest('text', pem(second), pinned, first.text);
  assert.deepEqual([both.missing, both.text.trim().split('\n').length, createVerify(pinned)('text', both.text)], [0, 2, true]);
  assert.equal(signManifest('text', pem(mine), pinned, both.text).text.trim().split('\n').length, 2, 'signing again adds nothing');
  assert.deepEqual(signManifest('a new text', pem(mine), pinned, both.text).missing, 1, 'the signatures of the text before are dropped');
  assert.equal(signManifest('text', pem(other), pinned), null);
});

test('the Debian package keeps the sandbox and orders a beta before its release', () => {
  assert.equal(debVersion('0.2.0-beta.1'), '0.2.0~beta.1');
  assert.deepEqual(['x64', 'arm64'].map(debArchitecture), ['amd64', 'arm64']);
  assert.match(control('0.2.0', 100, 'A <a@example.com>'), /^Package: emberdoor\nVersion: 0\.2\.0\n/);
  assert.match(POSTINST, /chmod 4755 .*chrome-sandbox/);
  assert.doesNotMatch(POSTINST, /no-sandbox/);
});

/** The entry, the icon and the window have to carry the same name, or the system shows a window that belongs to nobody. */
test('the Debian package puts the app, its entry, its icons and its licences where the system looks', { skip: process.platform === 'win32' && 'a package is made on Linux' }, async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-deb-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const [built, out] = [path.join(root, 'built'), path.join(root, 'out')];
  await mkdir(built);
  await writeFile(path.join(built, APP.name), 'program');
  await layOut({ built, root: out, version: '0.2.0-beta.1', maintainer: 'A <a@example.com>' });
  const at = (...names) => path.join(out, ...names);
  const entry = await readFile(at('usr/share/applications', `${APP.id}.desktop`), 'utf8');
  assert.match(entry, new RegExp(`^Icon=${APP.id}$[\\s\\S]*^StartupWMClass=${APP.id}$`, 'm'));
  assert.ok(existsSync(at(/^Exec="(.+)"$/m.exec(entry)[1])));
  assert.equal(await readlink(at('usr/bin', APP.slug)), `${INSTALL_DIRECTORY}/${APP.name}`);
  const sizes = await readdir(at('usr/share/icons/hicolor'));
  assert.ok(['16x16', '48x48', '256x256', '512x512', 'scalable'].every((size) => sizes.includes(size)));
  for (const size of sizes) assert.deepEqual(await readdir(at('usr/share/icons/hicolor', size, 'apps')), [`${APP.id}.${size === 'scalable' ? 'svg' : 'png'}`]);
  assert.ok((await readFile(at('usr/share/doc', APP.slug, 'copyright'), 'utf8')).startsWith(APP.name));
  assert.match(await readFile(at('DEBIAN/control'), 'utf8'), /^Version: 0\.2\.0~beta\.1$/m);
  assert.match(await readFile(new URL('../../src/main/main.mjs', import.meta.url), 'utf8'), /setDesktopName\(`\$\{APP\.id\}\.desktop`\)/);
});

test('everyone can read what the Debian package installs, whatever the modes were where it was built', { skip: process.platform === 'win32' && 'a package is made on Linux' }, async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-deb-'));
  const usual = process.umask(0o077);
  t.after(async () => { process.umask(usual); await rm(root, { recursive: true, force: true }); });
  const [built, out] = [path.join(root, 'built'), path.join(root, 'out')];
  await mkdir(path.join(built, 'resources'), { recursive: true });
  for (const name of [APP.name, 'chrome-sandbox', 'chrome_crashpad_handler', 'libffmpeg.so', 'resources/app.asar', `resources/${APP.name}`]) await writeFile(path.join(built, name), '');
  await layOut({ built, root: out, version: '0.2.0', maintainer: 'A <a@example.com>' });
  const modes = Object.fromEntries((await readdir(out, { recursive: true, withFileTypes: true })).filter((e) => !e.isSymbolicLink())
    .map((e) => path.join(e.parentPath, e.name)).map((file) => [path.relative(out, file), [statSync(file).isDirectory(), (statSync(file).mode & 0o7777).toString(8)]]));
  const special = { [`opt/${APP.slug}/${APP.name}`]: '755', [`opt/${APP.slug}/chrome_crashpad_handler`]: '755', [`opt/${APP.slug}/chrome-sandbox`]: '4755', 'DEBIAN/postinst': '755' };
  for (const [file, [folder, mode]] of Object.entries(modes)) assert.equal(mode, special[file] ?? (folder ? '755' : '644'), file);
  assert.deepEqual(Object.keys(special).filter((file) => !(file in modes)), []);
  assert.equal((statSync(out).mode & 0o777).toString(8), '755');
});

test('a package can be asked for another system, and for no other than the three', () => {
  const ask = (...given) => spawnSync(process.execPath, ['--input-type=module', '-e', "const p = await import('./scripts/package.mjs'); console.log(JSON.stringify([p.TARGET, p.programIn(p.outputDirectory())]));", '--', ...given], { cwd: new URL('../../', import.meta.url), encoding: 'utf8' });
  const [target, program] = JSON.parse(ask('--platform=win32', '--arch=x64').stdout);
  assert.deepEqual([target, path.basename(program), path.basename(path.dirname(program))], [{ platform: 'win32', arch: 'x64' }, `${APP.name}.exe`, `${APP.name}-win32-x64`]);
  assert.match(ask('--platform=beos').stderr, /no app is built for beos/);
});

test('every icon and every paper that a package takes is there', () => {
  for (const file of [systemIcon('darwin'), systemIcon('win32'), WINDOW_ICON, ...LOGOS.map((name) => path.join(STORE_LOGOS, name))]) assert.ok(existsSync(file), file);
  assert.equal(systemIcon('linux'), undefined);
  for (const [from] of PAPERS) assert.ok(existsSync(new URL(`../../${from}`, import.meta.url)), from);
  assert.deepEqual(['/build/icon.png', '/build/window/app.js', '/build/packages.json', '/NOTICE', '/build/iconXpng'].map(isShipped), [true, true, false, false, false]);
  const inside = ['/src/core/.env', '/src/.DS_Store', '/src/main/key.pem', '/src/core/a.mjs.orig', '/src/parts/x/screen.jsx', '/src/parts/x', '/src/preload/preload.cjs', '/src/data/update.json'];
  assert.deepEqual(inside.map(isShipped), [false, false, false, false, false, true, true, true]);
  assert.equal(isShipped('/src/core/next-step.mjs'), false, 'the window has it in its own file already');
  assert.deepEqual(strays(['/src/core', '/src/core/a.mjs', '/src/core/secrets.json', '/src/core/id_rsa', '/src/data/guides.json', '/build/icon.png'], ['/src/core/a.mjs']), ['/src/core/secrets.json', '/src/core/id_rsa']);
});

test('notes that cover the Store do not say of every copy that it tells about newer versions', async () => {
  const app = await folderWith();
  await mkdir(path.join(app, 'release-notes'));
  const put = async (en, it) => { for (const [language, text] of [['en', en], ['it', it]]) await writeFile(path.join(app, 'release-notes', `1.0.0.${language}.md`), text); };
  const store = { en: 'For Windows, from the Microsoft Store.', it: 'Per Windows, dal Microsoft Store.' };
  const looks = { en: 'It tells you when a newer version is listed.', it: 'Ti avvisa quando nell’elenco c’è una versione nuova.' };
  const byInstall = { en: 'The Linux package tells you when a newer version is listed. The Microsoft Store updates the Store copy.', it: 'Il pacchetto per Linux ti avvisa quando nell’elenco c’è una versione nuova. La copia del Microsoft Store la aggiorna lo Store.' };
  for (const language of ['en', 'it']) {
    await put(`${store.en}\n${looks.en}`, `${store.it}\n${looks.it}`);
    assert.throws(() => readNotes('1.0.0', app), /name the Linux package/);
    await put(`${store.en}\n${language === 'en' ? looks.en : byInstall.en}`, `${store.it}\n${language === 'it' ? looks.it : byInstall.it}`);
    assert.throws(() => readNotes('1.0.0', app), new RegExp(`1\\.0\\.0\\.${language}\\.md`));
  }
  await put(`${store.en}\n${byInstall.en}`, `${store.it}\n${byInstall.it}`);
  assert.equal(Object.keys(readNotes('1.0.0', app)).length, 2);
  await put(looks.en, looks.it);
  assert.equal(readNotes('1.0.0', app).en, looks.en, 'notes for Linux alone keep the sentence as it is');
  await rm(app, { recursive: true, force: true });
});
