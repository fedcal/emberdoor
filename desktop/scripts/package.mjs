#!/usr/bin/env node
/**
 * Builds the unsigned app for this computer's own system into out/, and sets Electron's fuses:
 * the switches inside the binary that no command line or environment variable can turn back on.
 * https://www.electronjs.org/docs/latest/tutorial/fuses, read 2026-12-24.
 */
import { flipFuses, FuseV1Options, FuseVersion } from '@electron/fuses';
import { packager } from '@electron/packager';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readGuides } from '../src/core/guides.mjs';
import { APP as APP_IDENTITY, COPYRIGHT } from '../src/core/identity.mjs';
import { EMPTY_LIST, holdersOf, idsOf, isLeftOut, LIST_FILES, readSwitches, SWITCHES } from '../src/core/switches.mjs';
import { SWITCHED } from '../src/parts/index.mjs';
import { refuseInvented } from './check-example.mjs';
import { systemIcon } from './icons.mjs';
import { waitsForAnswer } from './release/guard.mjs';
import { slimDown } from './slim.mjs';

const APP = fileURLToPath(new URL('../', import.meta.url));
const manifest = JSON.parse(readFileSync(path.join(APP, 'package.json'), 'utf8'));
/** Only these go into the package; everything else in desktop/ stays out. The screens are in build/window. */
const SHIPPED = /^$|^\/(?:package\.json|THIRD-PARTY-NOTICES\.md|src|build)$|^\/src\/(?:main|preload|core|services|computer|locales|data|parts)($|\/)|^\/build\/(?:icon\.png$|window($|\/))/;
/** Only the window uses them, and it has them inside its own file. If the rest of the app needs one, it does not start and the check says so. */
const IN_THE_WINDOW = new Set(['form-places', 'next-step', 'when'].map((name) => `/src/core/${name}.mjs`));
/** The switches of a package are the committed ones, whatever a developer chose for a run of the sources. */
const committedIn = (app) => readSwitches(JSON.parse(readFileSync(path.join(app, 'src', 'data', 'switches.json'), 'utf8')));
export const COMMITTED = committedIn(APP);
/** The code that fetches and installs an update goes only into a build marked to install its own: a preview does not hold it. */
const FETCHING = new Set(['downloads', 'squirrel'].map((name) => `/src/computer/update/${name}.mjs`));
export function keptOut(file, app = APP) {
  const mark = path.join(app, 'src', 'data', 'build.json');
  return FETCHING.has(file) && !(existsSync(mark) && JSON.parse(readFileSync(mark, 'utf8')).install === 'auto');
}
/** By the name alone: no hidden file, and no kind of file that the app does not read. A name without an ending is a folder. */
export const shippedWith = (on, ids) => (file) => !isLeftOut(file, on, ids) && SHIPPED.test(file) && !IN_THE_WINDOW.has(file) && !/\/\./.test(file) && (!file.startsWith('/src/') || /^(?:|\.mjs|\.cjs|\.json)$/.test(path.posix.extname(file)));
export const isShipped = shippedWith(COMMITTED, idsOf(SWITCHED));

/** Every file of src, as its path in the package would be. */
export const filesOfSrc = () => readdirSync(path.join(APP, 'src'), { recursive: true, withFileTypes: true }).filter((one) => one.isFile())
  .map((one) => `/${path.relative(APP, path.join(one.parentPath, one.name)).split(path.sep).join('/')}`).sort();
/** Said when a package is made: which files a switch that is off kept out of it, by name. */
export function leftOut(files, on = COMMITTED, ids = idsOf(SWITCHED)) {
  return SWITCHES.filter((name) => !on[name]).flatMap((name) => {
    const held = files.filter((file) => holdersOf(file, ids).find((one) => !on[one]) === name);
    return held.length === 0 ? [] : [`the switch ${name} is off and leaves out ${held.length} files:`, ...held.map((file) => `  ${file}`)];
  });
}

/** `src` is the copy that is packed:the list of a switch that is off names folders that are not in it. */
export async function emptyLists(src, on) {
  await Promise.all(SWITCHES.filter((name) => !on[name]).map((name) => writeFile(path.join(src, LIST_FILES[name]), EMPTY_LIST)));
}

/** A package is made from the committed switches only: no choice of a developer, and a window built with them. */
export function refuseOwnChoice(app = APP) {
  if (existsSync(path.join(app, 'out', 'switches.json'))) throw new Error('there is a choice of switches of your own in out/switches.json: remove it, then package');
  const built = path.join(app, 'build', 'switches.json');
  const on = existsSync(built) ? readSwitches(JSON.parse(readFileSync(built, 'utf8'))) : null;
  if (!on || SWITCHES.some((name) => on[name] !== committedIn(APP)[name])) throw new Error('the window was not built with the committed switches: run `npm run window`');
}
/** Made when the app is built, so git does not have them. */
const MADE = ['/src/data/guides.json', '/src/data/contributors.json', '/src/data/build.json'];
/** What is inside `src` and nobody committed: `inside` are the paths in the package, `tracked` those that git has. */
export function strays(inside, tracked) {
  const known = new Set([...tracked, ...MADE]);
  return inside.filter((file) => file.startsWith('/src/') && !known.has(file) && !inside.some((other) => other.startsWith(`${file}/`)));
}
/** Put beside the app: from here, and with which name there. Electron adds its own LICENSE and LICENSES.chromium.html. */
export const PAPERS = Object.freeze([['../LICENSE', `LICENSE.${APP_IDENTITY.slug}.txt`], ['NOTICE', 'NOTICE.txt'], ['THIRD-PARTY-NOTICES.md', 'THIRD-PARTY-NOTICES.md']]);
/** Before anything is built: what is made to be given to others waits for the same answer as a release. */
export function refuseToPackage(argv, app = APP) {
  const waiting = argv.includes('--distribute') ? waitsForAnswer(app) : null;
  if (waiting) throw new Error(waiting);
  refuseOwnChoice(app);
}
/** The system the app is built for: this computer's, or `--platform=win32 --arch=x64`. Only a Mac can build for a Mac. */
function targetOf(argv) {
  const given = (name, usual) => argv.find((one) => one.startsWith(`--${name}=`))?.slice(name.length + 3) ?? usual;
  const target = { platform: given('platform', process.platform), arch: given('arch', process.arch) };
  if (!['darwin', 'linux', 'win32'].includes(target.platform) || !['x64', 'arm64'].includes(target.arch)) throw new Error(`no app is built for ${target.platform} ${target.arch}`);
  return Object.freeze(target);
}
export const TARGET = targetOf(process.argv);
/** What Electron's own app asks macOS for, and this one never uses. */
const NOT_NEEDED = ['NSAppTransportSecurity', 'NSAudioCaptureUsageDescription', 'NSBluetoothAlwaysUsageDescription', 'NSBluetoothPeripheralUsageDescription', 'NSCameraUsageDescription', 'NSMicrophoneUsageDescription'];

const FUSES = {
  version: FuseVersion.V1,
  // A fuse that a later Electron adds has to be decided here before the app can be built.
  strictlyRequireAllFuses: true,
  [FuseV1Options.RunAsNode]: false,
  [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
  [FuseV1Options.EnableNodeCliInspectArguments]: false,
  [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
  [FuseV1Options.OnlyLoadAppFromAsar]: true,
  [FuseV1Options.GrantFileProtocolExtraPrivileges]: false,
  // The app keeps no cookies, and encrypting none would still ask for the system's keychain.
  [FuseV1Options.EnableCookieEncryption]: false,
  [FuseV1Options.LoadBrowserProcessSpecificV8Snapshot]: false,
  // Electron's own setting: WebAssembly checks its memory with the processor's help.
  [FuseV1Options.WasmTrapHandlers]: true,
};

/** The file the fuses live in, and what a person starts. */
export function programIn(directory, platform = TARGET.platform) {
  const name = manifest.productName;
  if (platform === 'darwin') return path.join(directory, `${name}.app`, 'Contents', 'MacOS', name);
  return path.join(directory, platform === 'win32' ? `${name}.exe` : name);
}

/** Where the built app is. `prove-deb.mjs` points it at the files of a package that is there already. */
export const outputDirectory = () => process.env.EMBERDOOR_PACKAGE || path.join(APP, 'out', `${manifest.productName}-${TARGET.platform}-${TARGET.arch}`);

export function resourcesDirectory() {
  const beside = path.dirname(programIn(outputDirectory()));
  return TARGET.platform === 'darwin' ? path.join(beside, '..', 'Resources') : path.join(beside, 'resources');
}

/**
 * On macOS a program comes to the front when it starts, even with no window. On a person's own computer the checks
 * start a copy that says it is an agent: its Info.plist and its signature differ from the finished one, and nothing
 * else. In CI nobody is there, and the finished one itself is started.
 */
export const startsCopy = process.platform === 'darwin' && !process.env.CI;

function quietCopy(directory) {
  const bundle = path.join(outputDirectory(), `${manifest.productName}.app`);
  execFileSync('/bin/cp', ['-Rc', bundle, directory]);
  const copy = path.join(directory, path.basename(bundle));
  execFileSync('/usr/bin/plutil', ['-replace', 'LSUIElement', '-bool', 'true', path.join(copy, 'Contents', 'Info.plist')]);
  execFileSync('/usr/bin/codesign', ['--force', '--sign', '-', copy], { stdio: 'pipe' });
  return programIn(directory);
}

/**
 * Starts the finished app. `code` is how it ended: null when it had to be stopped, text when it did not start; `ms` is
 * how long it ran, without what was prepared for it. Its temporary files go to a folder of their own, which is removed afterwards.
 */
export async function startPackage(args, { env = {}, budgetMs }) {
  const temporary = await mkdtemp(path.join(os.tmpdir(), `${APP_IDENTITY.slug}-desktop-package-`));
  const program = startsCopy ? quietCopy(temporary) : programIn(outputDirectory());
  const from = Date.now();
  const code = await new Promise((resolve) => {
    const child = spawn(program, args, { env: { ...process.env, TMPDIR: temporary, TEMP: temporary, TMP: temporary, ...env }, stdio: 'ignore' });
    const timer = setTimeout(() => child.kill('SIGKILL'), budgetMs);
    child.on('error', (error) => { clearTimeout(timer); resolve(error.code); });
    child.on('exit', (exit) => { clearTimeout(timer); resolve(exit); });
  });
  const ms = Date.now() - from;
  await rm(temporary, { recursive: true, force: true, maxRetries: 5 });
  return { code, ms };
}

/** Removed before the fuses are set, because that signs the app again. */
function askForLess(directory) {
  const list = path.join(directory, `${manifest.productName}.app`, 'Contents', 'Info.plist');
  for (const key of NOT_NEEDED) execFileSync('/usr/bin/plutil', ['-remove', key, list]);
}

/**
 * On Apple silicon a changed program needs a new signature with no identity, or the system does not start it. The
 * fuse tool can make it, but finds the app by the first `.app` in the whole path, which may be a folder above.
 */
function signAgain(directory) {
  execFileSync('/usr/bin/codesign', ['--sign', '-', '--force', '--preserve-metadata=entitlements,requirements,flags,runtime', '--deep', path.join(directory, `${manifest.productName}.app`)], { stdio: 'pipe' });
}

/** `--distribute` refuses the examples, and guides this app cannot show: they are for development. */
async function build() {
  refuseToPackage(process.argv);
  const guides = path.join(APP, 'src', 'data', 'guides.json');
  if (process.argv.includes('--distribute') && (!existsSync(guides) || readGuides(JSON.parse(readFileSync(guides, 'utf8'))).newer)) throw new Error('the real integration guides are not here, or this app cannot show them');
  if (process.argv.includes('--distribute') && !existsSync(path.join(APP, 'src', 'data', 'contributors.json'))) throw new Error('the real list of contributors is not here');
  const [directory] = await packager({
    dir: APP, out: path.join(APP, 'out'), overwrite: true, asar: true, prune: true, quiet: true,
    platform: TARGET.platform, arch: TARGET.arch, name: manifest.productName, executableName: manifest.productName,
    appBundleId: APP_IDENTITY.id, appCopyright: COPYRIGHT, electronVersion: manifest.devDependencies.electron,
    icon: systemIcon(TARGET.platform), ignore: (file) => !isShipped(file) || keptOut(file),
    afterCopy: [async ({ buildPath }) => {
      await slimDown(path.join(buildPath, 'src'));
      await emptyLists(path.join(buildPath, 'src'), COMMITTED);
      // Read as it will be given: after the slimming, before it is closed into its archive.
      if (process.argv.includes('--distribute')) await refuseInvented(buildPath);
    }],
  });
  if (TARGET.platform === 'darwin') askForLess(directory);
  await flipFuses(programIn(directory), { ...FUSES, resetAdHocDarwinSignature: false });
  if (TARGET.platform === 'darwin') signAgain(directory);
  for (const [from, to] of PAPERS) await cp(path.join(APP, from), path.join(directory, to));
  console.log([...leftOut(filesOfSrc()), `built ${path.relative(APP, directory)}, unsigned`].join('\n'));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await build();
