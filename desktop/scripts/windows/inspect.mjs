#!/usr/bin/env node
/**
 * Looks at the built win32-x64 package without running it: its files, what the .exe says of itself, the fuses, the
 * archive's integrity and the paths Windows would refuse. Exit 0: all as expected. 1: something is not. 2: it could
 * not measure.
 */
import { extractFile, getRawHeader, listPackage } from '@electron/asar';
import { FuseState, FuseV1Options, getCurrentFuseWire } from '@electron/fuses';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import * as ResEdit from 'resedit';
import { APP, COPYRIGHT } from '../../src/core/identity.mjs';
import { systemIcon } from '../icons.mjs';
import { isShipped, PAPERS, strays } from '../package.mjs';

const HERE = new URL('../../', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('package.json', HERE), 'utf8'));
const OUT = new URL(`out/${APP.file}-win32-x64/`, HERE).pathname;
const MAX_PATH = 260;
/** A long, ordinary place: a user name of 20 characters, the longest a local account can have. */
const INSTALL = `C:\\Users\\${'u'.repeat(20)}\\AppData\\Local\\Programs\\${APP.name}\\`;
const RESERVED = /^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(?:\.|$)/i;
const REFUSED = /[<>:"|?*\\\u0000-\u001f]|[. ]$/;

const wrong = [];
const expect = (what, good, seen = '') => {
  if (!good) wrong.push(what);
  console.log(`${good ? 'ok   ' : 'WRONG'} ${what}${seen === '' ? '' : ` [${seen}]`}`);
};

const walk = (directory, under = '') => readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
  const name = `${under}${entry.name}`;
  return entry.isDirectory() ? [name, ...walk(path.join(directory, entry.name), `${name}/`)] : [name];
});

function refusedByWindows(where, names) {
  const bad = names.filter((name) => name.split('/').some((part) => RESERVED.test(part) || REFUSED.test(part)));
  expect(`${where}: no reserved name, refused character or final dot or space`, bad.length === 0, bad.slice(0, 5).join(' '));
  const seen = new Map();
  for (const name of names) seen.set(name.toLowerCase(), [...(seen.get(name.toLowerCase()) ?? []), name]);
  const collide = [...seen.values()].filter((group) => group.length > 1);
  expect(`${where}: no two names that differ only in case`, collide.length === 0, collide.slice(0, 3).join(' '));
}

function looksAtFiles() {
  const files = walk(OUT);
  const needed = [`${APP.file}.exe`, 'resources/app.asar', 'icudtl.dat', 'resources.pak', 'ffmpeg.dll', 'locales/en-US.pak', 'LICENSE', 'LICENSES.chromium.html', ...PAPERS.map(([, name]) => name)];
  expect('every file that must be there is there', needed.every((f) => files.includes(f)), needed.filter((f) => !files.includes(f)).join(' '));
  const foreign = files.filter((f) => /(?:\.so(?:\.\d+)*|\.dylib|\.app|\.sh|\.map|\.pdb|\.pem|\.pfx|\.p12)$|(?:^|\/)(?:\.[^/]+|chrome-sandbox|node_modules|electron\.exe|default_app\.asar)$/i.test(f));
  expect('nothing of another system, nothing hidden, no key, no default app', foreign.length === 0, foreign.join(' '));
  refusedByWindows('the package', files);
  const longest = files.reduce((a, b) => (a.length >= b.length ? a : b));
  expect(`every path fits in ${MAX_PATH - 1} characters from ${INSTALL}`, INSTALL.length + longest.length < MAX_PATH, `${INSTALL.length + longest.length}: ${longest}`);
  return files;
}

async function looksAtArchive() {
  const archive = path.join(OUT, 'resources', 'app.asar');
  const inside = listPackage(archive, {}).map((f) => f.replaceAll('\\', '/'));
  expect('the archive holds only the files on the list', inside.every(isShipped), inside.filter((f) => !isShipped(f)).join(' '));
  const tracked = execFileSync('git', ['ls-files', '-z', 'src'], { cwd: HERE, encoding: 'utf8' }).split('\0').map((f) => `/${f}`);
  expect('nothing inside that nobody committed', strays(inside, tracked).length === 0, strays(inside, tracked).join(' '));
  refusedByWindows('the archive', inside.map((f) => f.slice(1)));
  expect('the archive names no runtime dependency', JSON.parse(extractFile(archive, 'package.json').toString('utf8')).dependencies === undefined);
  return createHash('sha256').update(getRawHeader(archive).headerString).digest('hex');
}

/** The offsets of the PE format, for a 64-bit program. */
function looksAtHeader(bytes) {
  const pe = bytes.readUInt32LE(0x3c);
  const optional = pe + 24;
  expect('the program is for x64', bytes.readUInt16LE(pe + 4) === 0x8664 && bytes.readUInt16LE(optional) === 0x20b);
  expect('it opens no console window', bytes.readUInt16LE(optional + 68) === 2);
  expect('it carries no signature (this build is unsigned)', bytes.readUInt32LE(optional + 112 + 4 * 8 + 4) === 0);
}

function looksAtResources(bytes, headerHash) {
  const resources = ResEdit.NtExecutableResource.from(ResEdit.NtExecutable.from(bytes, { ignoreCert: true }));
  const [info] = ResEdit.Resource.VersionInfo.fromEntries(resources.entries);
  const [language] = info.getAllLanguagesForStringValues();
  const strings = info.getStringValues(language);
  console.log(`note  the version resource says ${JSON.stringify(strings)}`);
  expect('the product has its name', strings.ProductName === APP.name, strings.ProductName);
  expect('the description is the name', strings.FileDescription === APP.name, strings.FileDescription);
  expect('the version is that of package.json', strings.ProductVersion?.startsWith(manifest.version.split('-')[0]), `${strings.ProductVersion}, file ${strings.FileVersion}, packaged ${manifest.version}`);
  expect('the copyright is ours', strings.LegalCopyright === COPYRIGHT, strings.LegalCopyright);
  const borrowed = Object.entries(strings).filter(([, value]) => /electron|github/i.test(value));
  expect('no text still speaks of Electron or GitHub', borrowed.length === 0, borrowed.map(([k, v]) => `${k}=${v}`).join('; '));

  const approved = ResEdit.Data.IconFile.from(readFileSync(systemIcon('win32'))).icons.map((i) => Buffer.from(i.data.isRaw() ? i.data.bin : i.data.generate()));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(resources.entries);
  const carried = resources.entries.filter((e) => e.type === 3).map((e) => Buffer.from(e.bin));
  const missing = approved.filter((icon) => !carried.some((c) => c.equals(icon))).length;
  expect('the icon in the program is the approved one, in every size', groups.length === 1 && missing === 0, `${groups.length} group(s), ${approved.length - missing}/${approved.length} sizes`);

  const integrity = resources.entries.find((e) => e.type === 'INTEGRITY' && e.id === 'ELECTRONASAR');
  const said = integrity ? JSON.parse(Buffer.from(integrity.bin).toString('utf8')) : [];
  expect('the program carries the hash of its archive', said.some((s) => s.file?.toLowerCase() === 'resources\\app.asar' && s.value === headerHash), integrity ? `${said.length} entry` : 'no INTEGRITY resource');
}

async function looksAtFuses() {
  const wire = await getCurrentFuseWire(path.join(OUT, `${APP.file}.exe`));
  const on = ['OnlyLoadAppFromAsar', 'EnableEmbeddedAsarIntegrityValidation', 'WasmTrapHandlers'];
  const off = ['RunAsNode', 'EnableNodeOptionsEnvironmentVariable', 'EnableNodeCliInspectArguments', 'GrantFileProtocolExtraPrivileges', 'EnableCookieEncryption', 'LoadBrowserProcessSpecificV8Snapshot'];
  for (const name of on) expect(`fuse ${name} is on`, wire[FuseV1Options[name]] === FuseState.ENABLE);
  for (const name of off) expect(`fuse ${name} is off`, wire[FuseV1Options[name]] === FuseState.DISABLE);
}

try {
  if (!existsSync(OUT)) throw new Error(`there is no package at ${OUT}`);
  const bytes = readFileSync(path.join(OUT, `${APP.file}.exe`));
  looksAtFiles();
  const headerHash = await looksAtArchive();
  looksAtHeader(bytes);
  looksAtResources(bytes, headerHash);
  await looksAtFuses();
  process.exitCode = wrong.length === 0 ? 0 : 1;
} catch (error) {
  console.error(`could not measure: ${error.stack}`);
  process.exitCode = 2;
}
