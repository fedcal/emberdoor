import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { STORE_SIZES } from '../../scripts/icons.mjs';
import { appxManifest, layOut, LOGOS, onePriFile, sizedLogos, storeVersion } from '../../scripts/release/msix.mjs';
import { entitlementsFor, readSecrets, SECRETS, signMac } from '../../scripts/release/sign-mac.mjs';

const ENV = Object.fromEntries(SECRETS.map((name) => [name, Buffer.from(`value of ${name}`).toString('base64')]));
const IDENTITY = '  1) 0123456789ABCDEF0123456789ABCDEF01234567 "Developer ID Application: A Person (TEAMID0000)"\n';

/** A computer that only writes down what it was asked to run. */
function fake({ status = 'Accepted', fail = null } = {}) {
  const calls = [];
  const signed = [];
  const run = (program, args) => {
    calls.push([path.basename(program), ...args]);
    if (args.includes(fail)) throw Object.assign(new Error(`Command failed: ${program} ${args.join(' ')}`), { status: 1 });
    if (args[0] === 'find-identity') return IDENTITY;
    if (args[0] === 'notarytool') return JSON.stringify({ status, id: 'abc' });
    return '';
  };
  return { calls, signed, run, sign: async (options) => { signed.push(options); } };
}

test('without every credential nothing is run, and the missing names are said, never a value', async () => {
  const machine = fake();
  const { APPLE_API_KEY_ID, ...rest } = ENV;
  await assert.rejects(() => signMac({ version: '1.2.3', env: rest, ...machine }), (error) => {
    assert.match(error.message, /APPLE_API_KEY_ID/);
    assert.ok(!error.message.includes(ENV.MACOS_CERTIFICATE_PASSWORD));
    return true;
  });
  assert.equal(machine.calls.length, 0);
  assert.throws(() => readSecrets({}), /MACOS_CERTIFICATE_P12_BASE64/);
});

test('signs, notarises, staples, asks the system, and only then makes the archive', async () => {
  const machine = fake();
  await signMac({ version: '1.2.3', env: ENV, ...machine });
  const steps = machine.calls.map(([program, first]) => `${program} ${first}`);
  const at = (step) => steps.indexOf(step);
  assert.ok(at('security import') < at('xcrun notarytool'));
  assert.ok(at('xcrun notarytool') < at('xcrun stapler'));
  assert.ok(at('xcrun stapler') < at('spctl --assess'));
  const last = machine.calls.filter(([program]) => program === 'ditto').at(-1);
  assert.match(last.at(-1), /Emberdoor-1\.2\.3-mac-arm64\.zip$/);
  assert.ok(at('spctl --assess') < machine.calls.indexOf(last));
  assert.equal(at('security delete-keychain') > -1, true);
  assert.equal(machine.signed[0].identity, '0123456789ABCDEF0123456789ABCDEF01234567');
});

test('an answer that is not Accepted stops it, and the key files are removed all the same', async () => {
  const machine = fake({ status: 'Invalid' });
  await assert.rejects(() => signMac({ version: '1.2.3', env: ENV, ...machine }), /Invalid/);
  assert.ok(!machine.calls.some(([program, first]) => program === 'xcrun' && first === 'stapler'));
  const key = machine.calls.find(([, first]) => first === 'notarytool');
  assert.equal(existsSync(key[key.indexOf('--key') + 1]), false);
  assert.ok(machine.calls.some(([, first]) => first === 'delete-keychain'));
});

test('a command that fails is reported without its arguments, which hold passwords', async () => {
  const machine = fake({ fail: 'import' });
  await assert.rejects(() => signMac({ version: '1.2.3', env: ENV, ...machine }), (error) => {
    assert.match(error.message, /security import/);
    assert.ok(!error.message.includes(ENV.MACOS_CERTIFICATE_PASSWORD));
    return true;
  });
});

test('the app asks macOS for compiling code while it runs, and for no device', () => {
  const app = '/x/Emberdoor.app';
  const minimal = { entitlements: ['com.apple.security.cs.allow-jit'] };
  assert.deepEqual(entitlementsFor(app), minimal);
  assert.deepEqual(entitlementsFor(`${app}/Contents/MacOS/Emberdoor`), minimal);
  assert.deepEqual(entitlementsFor(`${app}/Contents/Frameworks/Emberdoor Helper.app`), minimal);
  assert.deepEqual(entitlementsFor(`${app}/Contents/Frameworks/Emberdoor Helper (Renderer).app`), {});
});

test('the Store version never starts with 0 and keeps the order of the app versions', () => {
  assert.equal(storeVersion('0.1.0-beta.1'), '1.1.1.0');
  assert.equal(storeVersion('0.1.0'), '1.1.99.0');
  assert.equal(storeVersion('0.1.1-beta.1'), '1.1.101.0');
  assert.equal(storeVersion('2.4.6'), '3.4.699.0');
  assert.throws(() => storeVersion('1.0.0-beta.99'), /beta/);
  assert.throws(() => storeVersion('1.0.700'), /65535|large/);
});

const IDENTITY_ENV = { MSIX_IDENTITY_NAME: '12345Publisher.EmberdoorDesktop', MSIX_PUBLISHER: 'CN=00000000-0000-0000-0000-000000000000', MSIX_PUBLISHER_NAME: 'A & B' };

test('the package manifest asks for full trust only, and escapes what it is given', () => {
  const xml = appxManifest({ version: '0.1.0', env: IDENTITY_ENV });
  assert.match(xml, /Version="1\.1\.99\.0"/);
  assert.match(xml, /<PublisherDisplayName>A &amp; B</);
  assert.deepEqual([...xml.matchAll(/Capability Name="([^"]+)"/g)].map((m) => m[1]), ['runFullTrust']);
  assert.throws(() => appxManifest({ version: '0.1.0', env: {} }), /MSIX_IDENTITY_NAME/);
});

test('the layout needs real logos: without them nothing is written', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-msix-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const [app, assets, out] = ['app', 'assets', 'out'].map((name) => path.join(root, name));
  await mkdir(app);
  await mkdir(assets);
  await writeFile(path.join(app, 'Emberdoor.exe'), 'program');
  const options = { version: '0.1.0', env: IDENTITY_ENV, app, assets, out };
  await assert.rejects(() => layOut(options), new RegExp(LOGOS[0]));
  assert.equal(existsSync(out), false);
  for (const name of LOGOS) await writeFile(path.join(assets, name), 'png');
  await layOut(options);
  assert.match(await readFile(path.join(out, 'AppxManifest.xml'), 'utf8'), /runFullTrust/);
  assert.ok(existsSync(path.join(out, 'Assets', LOGOS[0])) && existsSync(path.join(out, 'Emberdoor.exe')));
});

test('the package holds the approved logos at every scale and size, and one index for them', async () => {
  const sized = sizedLogos(await readdir(STORE_SIZES));
  for (const logo of LOGOS) for (const scale of [100, 200, 400]) assert.ok(sized.includes(logo.replace('.png', `.scale-${scale}.png`)), `${logo} at ${scale}`);
  assert.ok(sized.includes('Square44x44Logo.targetsize-256_altform-unplated.png'), 'the taskbar icon with no plate behind it');
  assert.ok(!sized.some((name) => name.startsWith('Wide') || name.startsWith('Square71') || name.startsWith('Square310')), 'the manifest names no such tile');
  assert.equal(onePriFile('<resources>\n  <packaging>\n    <autoResourcePackage qualifier="Scale"/>\n  </packaging>\n  <index/>\n</resources>'), '<resources>\n  <index/>\n</resources>');
});
