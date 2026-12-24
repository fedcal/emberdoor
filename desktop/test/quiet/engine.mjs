/**
 * The Electron that the tests start. On macOS a program comes to the front when it starts, even with no
 * window, unless its Info.plist says it is an agent. So the tests use a copy that says so, made once for each
 * version and kept in node_modules/.cache. Other systems need no copy.
 */
import { execFileSync } from 'node:child_process';
import { constants, existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rename, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const CACHE = fileURLToPath(new URL('../../node_modules/.cache/quiet-engine/', import.meta.url));
const PROGRAM = path.join('Electron.app', 'Contents', 'MacOS', 'Electron');

export const QUIET = fileURLToPath(new URL('quiet.cjs', import.meta.url));
export const usualEngine = () => require('electron');

async function makeCopy(directory) {
  await mkdir(CACHE, { recursive: true });
  const making = await mkdtemp(path.join(CACHE, 'making-'));
  const bundle = path.join(making, 'Electron.app');
  const from = path.join(path.dirname(require.resolve('electron/package.json')), 'dist', 'Electron.app');
  // Links inside a macOS bundle point at its own files and have to stay as they are.
  await cp(from, bundle, { recursive: true, verbatimSymlinks: true, mode: constants.COPYFILE_FICLONE });
  execFileSync('/usr/bin/plutil', ['-replace', 'LSUIElement', '-bool', 'true', path.join(bundle, 'Contents', 'Info.plist')]);
  // The signature covers Info.plist, and the system will not start a program with a broken one.
  execFileSync('/usr/bin/codesign', ['--force', '--sign', '-', bundle], { stdio: 'pipe' });
  // Another run may have finished first: its copy is as good.
  await rename(making, directory).catch(async (error) => {
    await rm(making, { recursive: true, force: true });
    if (!existsSync(path.join(directory, PROGRAM))) throw error;
  });
}

export async function quietEngine() {
  if (process.platform !== 'darwin') return usualEngine();
  const { version } = JSON.parse(await readFile(require.resolve('electron/package.json'), 'utf8'));
  const directory = path.join(CACHE, `${version}-${process.arch}`);
  if (!existsSync(path.join(directory, PROGRAM))) await makeCopy(directory);
  return path.join(directory, PROGRAM);
}
