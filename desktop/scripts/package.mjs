#!/usr/bin/env node
/**
 * Builds the unsigned app for this computer's own system into out/, and sets Electron's fuses:
 * the switches inside the binary that no command line or environment variable can turn back on.
 * https://www.electronjs.org/docs/latest/tutorial/fuses, read 2026-12-24.
 */
import { flipFuses, FuseV1Options, FuseVersion } from '@electron/fuses';
import { packager } from '@electron/packager';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = fileURLToPath(new URL('../', import.meta.url));
const manifest = JSON.parse(readFileSync(path.join(APP, 'package.json'), 'utf8'));
/** Only these go into the package; everything else in desktop/ stays out. */
const SHIPPED = /^$|^\/package\.json$|^\/src($|\/)/;

const FUSES = {
  version: FuseVersion.V1,
  [FuseV1Options.RunAsNode]: false,
  [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
  [FuseV1Options.EnableNodeCliInspectArguments]: false,
  [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
  [FuseV1Options.OnlyLoadAppFromAsar]: true,
  [FuseV1Options.GrantFileProtocolExtraPrivileges]: false,
};

/** The file the fuses live in, and what a person starts. */
export function programIn(directory, platform = process.platform) {
  const name = manifest.productName;
  if (platform === 'darwin') return path.join(directory, `${name}.app`, 'Contents', 'MacOS', name);
  return path.join(directory, platform === 'win32' ? `${name}.exe` : name);
}

export const outputDirectory = () => path.join(APP, 'out', `${manifest.productName}-${process.platform}-${process.arch}`);

export function resourcesDirectory() {
  const beside = path.dirname(programIn(outputDirectory()));
  return process.platform === 'darwin' ? path.join(beside, '..', 'Resources') : path.join(beside, 'resources');
}

/**
 * Starts the finished app and answers with its exit code: null when it had to be stopped, text when it
 * did not start. Its temporary files go to a folder of their own, which is removed afterwards.
 */
export async function startPackage(args, { env = {}, budgetMs }) {
  const temporary = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-desktop-package-'));
  const code = await new Promise((resolve) => {
    const child = spawn(programIn(outputDirectory()), args, { env: { ...process.env, TMPDIR: temporary, TEMP: temporary, TMP: temporary, ...env }, stdio: 'ignore' });
    const timer = setTimeout(() => child.kill('SIGKILL'), budgetMs);
    child.on('error', (error) => { clearTimeout(timer); resolve(error.code); });
    child.on('exit', (exit) => { clearTimeout(timer); resolve(exit); });
  });
  await rm(temporary, { recursive: true, force: true, maxRetries: 5 });
  return code;
}

async function build() {
  const [directory] = await packager({
    dir: APP, out: path.join(APP, 'out'), overwrite: true, asar: true, prune: true, quiet: true,
    platform: process.platform, arch: process.arch, name: manifest.productName, executableName: manifest.productName,
    appBundleId: 'io.github.fedcal.emberdoor-desktop', electronVersion: manifest.devDependencies.electron,
    ignore: (file) => !SHIPPED.test(file),
  });
  // On Apple silicon a changed binary needs a new ad-hoc signature, or the system will not start it.
  await flipFuses(programIn(directory), { ...FUSES, resetAdHocDarwinSignature: process.platform === 'darwin' && process.arch === 'arm64' });
  for (const [from, to] of [['../LICENSE', 'LICENSE.emberdoor.txt'], ['THIRD-PARTY-NOTICES.md', 'THIRD-PARTY-NOTICES.md']]) await cp(path.join(APP, from), path.join(directory, to));
  console.log(`built ${path.relative(APP, directory)}, unsigned`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await build();
