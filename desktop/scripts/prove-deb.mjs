#!/usr/bin/env node
/**
 * `prove` on a .deb that is there already: its files are taken out into a temporary folder, and nothing is built.
 * Exit 0: all well. 1: something is wrong. 2: could not measure. Only where `dpkg-deb` is, so on Linux.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP as IDENTITY } from '../src/core/identity.mjs';

function cannot(why) { console.log(`could not measure: ${why}`); process.exit(2); }

const [file] = process.argv.slice(2);
if (!file || !existsSync(file)) cannot('say which .deb: npm run prove:deb -- <file.deb>');
const folder = mkdtempSync(path.join(os.tmpdir(), 'emberdoor-deb-'));
let code = 2;
try {
  const taken = spawnSync('dpkg-deb', ['--extract', path.resolve(file), folder], { stdio: 'inherit' });
  const inside = path.join(folder, 'opt', IDENTITY.slug);
  if (taken.error) console.log('could not measure: there is no dpkg-deb on this computer');
  else if (taken.status !== 0 || !existsSync(inside)) console.log('could not measure: the file is not a package of this app');
  else {
    const prove = fileURLToPath(new URL('prove.mjs', import.meta.url));
    code = spawnSync(process.execPath, [prove], { stdio: 'inherit', env: { ...process.env, EMBERDOOR_PACKAGE: inside } }).status ?? 2;
  }
} finally { rmSync(folder, { recursive: true, force: true }); }
process.exit(code);
