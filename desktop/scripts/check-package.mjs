#!/usr/bin/env node
/**
 * Starts the packaged app and checks the hardening that exists only there. It reads exit codes and
 * files: a Windows program with a window has no reliable output.
 */
import { extractFile, listPackage } from '@electron/asar';
import { FuseState, FuseV1Options, getCurrentFuseWire } from '@electron/fuses';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { copyOf, SOURCE } from './bundle-contributors.mjs';
import { COPYRIGHT } from '../src/core/identity.mjs';
import { EMPTY_LIST, LIST_FILES, SWITCHES } from '../src/core/switches.mjs';
import { PAGES } from '../src/main/protocol.mjs';
import { COMMITTED, isShipped, outputDirectory, PAPERS, programIn, resourcesDirectory, startPackage, startsCopy, strays } from './package.mjs';

const BUDGET_MS = 60_000;
/** Limits a change should not pass unseen. Measured on macOS arm64, 2026-12-24, with room for the other systems. */
const MAX_INSTALLED_MIB = 400;
/**
 * 897 KiB measured with the Plugins page inside, and 5 percent. 557 are the window, most of it React, 74 the guides. It was 1128
 * until scripts/slim.mjs took out what was there for nobody. A limit that follows every measure protects nothing: before it
 * is raised again, find what grew and take out what is not needed. Then somebody else decides, not who is
 * stopped by it.
 *
 * 2027-01-02: 971 KiB with everything of the first preview joined (927 before, 940 the limit). 5 KiB are the page of a project
 * that nobody set up, 39 the buttons of the Plugins page (27 in the window, 12 in the main process): all of it is used.
 * 1 KiB that only the task pages import went under their switch, which leaves 970. The limit is less than 2 percent above.
 * Not taken: renaming the local names of the main process too would give back about 54 KiB (scripts/slim.mjs renames none).
 */
const MAX_OWN_KIB = 985;
const MAX_START_MS = 15_000;
const program = programIn(outputDirectory());
const run = (args, env) => startPackage(args, { env, budgetMs: BUDGET_MS });
const start = async (args, env) => (await run(args, env)).code;
const resources = resourcesDirectory();

const problems = [];
const expect = (what, actual, expected) => {
  const good = actual === expected;
  if (!good) problems.push(what);
  console.log(`${good ? 'ok  ' : 'FAIL'} ${what}${good ? '' : `: ${actual}, expected ${expected}`}`);
};

const wire = await getCurrentFuseWire(program);
for (const [name, state] of [
  ['RunAsNode', FuseState.DISABLE], ['EnableNodeOptionsEnvironmentVariable', FuseState.DISABLE], ['EnableNodeCliInspectArguments', FuseState.DISABLE],
  ['GrantFileProtocolExtraPrivileges', FuseState.DISABLE], ['OnlyLoadAppFromAsar', FuseState.ENABLE], ['EnableEmbeddedAsarIntegrityValidation', FuseState.ENABLE],
  ['EnableCookieEncryption', FuseState.DISABLE], ['LoadBrowserProcessSpecificV8Snapshot', FuseState.DISABLE], ['WasmTrapHandlers', FuseState.ENABLE],
]) expect(`fuse ${name}`, wire[FuseV1Options[name]], state);

const archive = path.join(resources, 'app.asar');
const files = listPackage(archive, {}).map((f) => f.replaceAll('\\', '/'));
expect('only the files on the list are inside', files.filter((f) => !isShipped(f)).join(' '), '');
// What a switch that is off holds is not on the list above; here, that the choice and the lists say the same.
const inSrc = (file) => extractFile(archive, path.join('src', ...file.split('/')));
expect('the switches inside are the committed ones', inSrc('data/switches.json').equals(readFileSync(new URL('../src/data/switches.json', import.meta.url))), true);
for (const name of SWITCHES.filter((one) => !COMMITTED[one])) expect(`the list of ${name}, which is off, is empty`, inSrc(LIST_FILES[name]).toString('utf8'), EMPTY_LIST);
const root = new URL('../', import.meta.url);
if (existsSync(new URL('../.git', root))) {
  const tracked = execFileSync('git', ['ls-files', '-z', 'src'], { cwd: root, encoding: 'utf8' }).split('\0').map((file) => `/${file}`);
  expect('nothing inside that nobody committed', strays(files, tracked).join(' '), '');
} else console.log('note this is a copy without git: nobody looked for files that were not committed');
expect('the window has its own files and no other', files.filter((f) => f.startsWith('/build/window/')).map((f) => f.slice('/build/window'.length)).sort().join(' '), [...PAGES].sort().join(' '));
const built = readFileSync(new URL('../build/window/app.js', import.meta.url));
expect('the window inside is the one just built', extractFile(archive, path.join('build', 'window', 'app.js')).equals(built), true);
if (process.platform === 'darwin') {
  const list = JSON.parse(execFileSync('/usr/bin/plutil', ['-convert', 'json', '-o', '-', path.join(resources, '..', 'Info.plist')], { encoding: 'utf8' }));
  expect('it asks macOS for no camera, microphone, Bluetooth or open network', Object.keys(list).filter((k) => /UsageDescription$|TransportSecurity$/.test(k)).join(' '), '');
  expect('macOS says whose it is', list.NSHumanReadableCopyright, COPYRIGHT);
}
if (process.platform === 'win32') {
  // Windows keeps the texts of a program in it, two bytes a character.
  const bytes = readFileSync(program);
  const says = (text) => bytes.includes(Buffer.from(text, 'utf16le'));
  expect('Windows says whose it is, and does not name the makers of Electron', says(COPYRIGHT) && !says('GitHub, Inc.'), true);
}
const people = copyOf(SOURCE);
const inside = files.includes('/src/data/contributors.json') ? extractFile(archive, path.join('src', 'data', 'contributors.json')).toString('utf8') : null;
expect('the contributors inside are those of the shared file', inside === people, true);
expect('nobody who asked to be left out is inside', Boolean(inside?.includes('leftOut')), false);
expect('no runtime dependency inside', JSON.parse(extractFile(archive, 'package.json').toString('utf8')).dependencies, undefined);
for (const file of ['LICENSE', 'LICENSES.chromium.html', ...PAPERS.map(([, name]) => name)]) expect(`${file} is beside the app`, existsSync(path.join(outputDirectory(), file)), true);

expect('NOTICE.txt says whose it is', readFileSync(path.join(outputDirectory(), 'NOTICE.txt'), 'utf8').includes(COPYRIGHT), true);

/** Links are not followed: a macOS framework points at its own files, and they would count twice. */
const sizeOf = (directory) => readdirSync(directory, { withFileTypes: true }).reduce((sum, entry) => {
  const file = path.join(directory, entry.name);
  return sum + (entry.isDirectory() ? sizeOf(file) : entry.isFile() ? statSync(file).size : 0);
}, 0);
const atMost = (what, actual, limit, unit) => expect(`${what}: ${actual} ${unit}, at most ${limit}`, actual <= limit, true);
atMost('size installed', Math.round(sizeOf(outputDirectory()) / 1024 ** 2), MAX_INSTALLED_MIB, 'MiB');
atMost('size of what is ours', Math.round(statSync(archive).size / 1024), MAX_OWN_KIB, 'KiB');

if (startsCopy) console.log('note it starts a copy that does not come to the front; in CI the finished app itself');
const first = await run(['--self-check']);
expect('it starts, shows its page and leaves', first.code, 0);
atMost('time to start, show its page and leave', first.ms, MAX_START_MS, 'ms');
expect('it refuses a debugger port', await start(['--remote-debugging-port=0', '--self-check']), 3);
expect('it refuses a switch that nobody listed', await start(['--a-switch-nobody-knows', '--self-check']), 3);
expect('it refuses the same with one dash', await start(['-remote-debugging-port=0', '--self-check']), 3);
expect('it refuses a dash alone', await start(['-', '--self-check']), 3);
for (const argument of [' --remote-debugging-port=0', '\t--a-switch-nobody-knows', ' --no-sandbox', '--no-sandbox', 'a-file']) expect(`it refuses ${JSON.stringify(argument)}`, await start([argument, '--self-check']), 3);
expect('it does not run as plain Node.js', await start(['--self-check'], { ELECTRON_RUN_AS_NODE: '1' }), 0);

if (problems.length > 0) { console.error(`${problems.length} problem(s)`); process.exitCode = 1; }
