#!/usr/bin/env node
/**
 * Lays out the Windows app as an MSIX package and packs it, for the Microsoft Store, which signs it.
 * The identity is the one Partner Center gives the app; the logos are the approved ones (../icons.mjs), one file for
 * each size that Windows asks for, which an index (resources.pri, made by MakePri) lets it find.
 *
 *   MSIX_IDENTITY_NAME=… MSIX_PUBLISHER=… MSIX_PUBLISHER_NAME=… msix.mjs
 *
 * Exit 0: packed. 1: something it needs is missing. 2: could not measure.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP as IDENTITY_OF_APP } from '../../src/core/identity.mjs';
import { isVersion } from '../../src/core/update/version.mjs';
import { STORE_LOGOS, STORE_SIZES } from '../icons.mjs';
import { Broken } from './version.mjs';

const APP = fileURLToPath(new URL('../../', import.meta.url));
export const LOGOS = Object.freeze(['StoreLogo.png', 'Square44x44Logo.png', 'Square150x150Logo.png']);
const IDENTITY = ['MSIX_IDENTITY_NAME', 'MSIX_PUBLISHER', 'MSIX_PUBLISHER_NAME'];
const FINAL = 99;

/**
 * The Store wants four numbers, the first not 0 and the last 0, and it has no pre-releases:
 * X.Y.Z-beta.N becomes (X+1).Y.(Z*100+N).0, and X.Y.Z itself ends in 99, after its betas.
 * https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/app-package-requirements
 */
export function storeVersion(version) {
  if (!isVersion(version)) throw new Broken(`'${version}' is not a version`);
  const [core, pre] = version.split('-');
  const [major, minor, patch] = core.split('.').map(Number);
  const beta = pre === undefined ? FINAL : Number(pre.split('.')[1]);
  if (beta < 1 || (pre !== undefined && beta >= FINAL)) throw new Broken(`the Store number holds beta.1 to beta.${FINAL - 1}`);
  const parts = [major + 1, minor, patch * 100 + beta];
  if (parts.some((part) => part > 65535)) throw new Broken(`${version} is too large: no number may pass 65535`);
  return `${parts.join('.')}.0`;
}

const escape = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).replaceAll('&#38;', '&amp;');

export function appxManifest({ version, env }) {
  const missing = IDENTITY.filter((name) => !env[name]);
  if (missing.length > 0) throw new Broken(`not set: ${missing.join(', ')} (Partner Center, product identity)`);
  const [name, publisher, shown] = IDENTITY.map((key) => escape(env[key]));
  return `<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
  xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
  xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
  IgnorableNamespaces="uap rescap">
  <Identity Name="${name}" Publisher="${publisher}" Version="${storeVersion(version)}" ProcessorArchitecture="x64" />
  <Properties>
    <DisplayName>${IDENTITY_OF_APP.name}</DisplayName>
    <PublisherDisplayName>${shown}</PublisherDisplayName>
    <Logo>Assets\\StoreLogo.png</Logo>
  </Properties>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.17763.0" MaxVersionTested="10.0.26100.0" />
  </Dependencies>
  <Resources>
    <Resource Language="en-us" />
    <Resource Language="it-it" />
  </Resources>
  <Applications>
    <Application Id="App" Executable="${IDENTITY_OF_APP.name}.exe" EntryPoint="Windows.FullTrustApplication">
      <uap:VisualElements DisplayName="${IDENTITY_OF_APP.name}" Description="Desktop app to open a project, run its checks and fill in its delivery file."
        BackgroundColor="transparent" Square150x150Logo="Assets\\Square150x150Logo.png" Square44x44Logo="Assets\\Square44x44Logo.png" />
    </Application>
  </Applications>
  <Capabilities>
    <rescap:Capability Name="runFullTrust" />
  </Capabilities>
</Package>
`;
}

/** The files of `sizes` that are one of the logos the manifest names, at a scale or at a size in pixels. */
export const sizedLogos = (names) => names.filter((name) => LOGOS.some((logo) => name.startsWith(logo.replace(/png$/, '')) && /\.(?:scale|targetsize)-[\w-]+\.png$/.test(name)));

export async function layOut({ version, env, app, assets, sizes, out }) {
  const manifest = appxManifest({ version, env });
  const missing = LOGOS.filter((name) => !existsSync(path.join(assets, name)));
  if (missing.length > 0) throw new Broken(`the logos are not all there: ${missing.join(', ')}`);
  if (!existsSync(app)) throw new Error(`no packaged app at ${app}`);
  await cp(app, out, { recursive: true });
  await mkdir(path.join(out, 'Assets'), { recursive: true });
  for (const name of LOGOS) await cp(path.join(assets, name), path.join(out, 'Assets', name));
  for (const name of sizes ? sizedLogos(await readdir(sizes)) : []) await cp(path.join(sizes, name), path.join(out, 'Assets', name));
  await writeFile(path.join(out, 'AppxManifest.xml'), manifest);
}

/** The settings MakePri writes would put each size in a file of its own, which only a bundle of packages reads. */
export const onePriFile = (config) => config.replace(/\s*<packaging>[\s\S]*?<\/packaging>/, '');

/** Writes resources.pri of the logos alone: nothing else of the app is looked up by size or language through Windows. */
async function indexLogos(out, makePri) {
  const work = await mkdtemp(path.join(os.tmpdir(), 'store-pri-'));
  try {
    const [root, config] = [path.join(work, 'root'), path.join(work, 'priconfig.xml')];
    await cp(path.join(out, 'Assets'), path.join(root, 'Assets'), { recursive: true });
    execFileSync(makePri, ['createconfig', '/o', '/cf', config, '/dq', 'en-US'], { stdio: 'inherit' });
    await writeFile(config, onePriFile(readFileSync(config, 'utf8')));
    execFileSync(makePri, ['new', '/o', '/pr', root, '/cf', config, '/mn', path.join(out, 'AppxManifest.xml'), '/of', path.join(out, 'resources.pri')], { stdio: 'inherit' });
  } finally { await rm(work, { recursive: true, force: true }); }
}

/** The newest tool of this name in the Windows SDK on this computer. */
function sdkTool(name) {
  const bin = path.join(process.env['ProgramFiles(x86)'] ?? '', 'Windows Kits', '10', 'bin');
  const found = (existsSync(bin) ? readdirSync(bin) : [])
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).reverse()
    .map((sdk) => path.join(bin, sdk, 'x64', name)).find(existsSync);
  if (!found) throw new Error(`${name} is not here: the Windows SDK is needed`);
  return found;
}

async function main() {
  try {
    const { version } = JSON.parse(readFileSync(path.join(APP, 'package.json'), 'utf8'));
    const out = path.join(APP, 'out', 'msix');
    await layOut({ version, env: process.env, app: path.join(APP, 'out', `${IDENTITY_OF_APP.name}-win32-x64`), assets: STORE_LOGOS, sizes: STORE_SIZES, out });
    await indexLogos(out, sdkTool('makepri.exe'));
    execFileSync(sdkTool('makeappx.exe'), ['pack', '/o', '/d', out, '/p', path.join(APP, 'out', `${IDENTITY_OF_APP.file}-${version}.msix`)], { stdio: 'inherit' });
    return 0;
  } catch (error) {
    console.error(error.message);
    return error instanceof Broken ? 1 : 2;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = await main();
