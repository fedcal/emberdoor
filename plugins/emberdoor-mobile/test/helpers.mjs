// Temporary projects for the checks, and one way to run a check as a program.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DAY = '2026-12-25';

/** A project folder holding the given files: { 'a/b.txt': 'text' | Buffer }. */
export function project(files) {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-mobile-')));
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
  return root;
}

export function gitInit(root, tracked) {
  const plain = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
  const git = (...args) => spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', env: { ...plain, GIT_CONFIG_NOSYSTEM: '1' } });
  git('init', '-q');
  git('add', '-f', '--', ...tracked);
}

export function run(script, args) {
  const r = spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', script), ...args], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout + r.stderr };
}

export function check(script, files, extra = []) {
  return run(script, [project(files), '--on', DAY, ...extra]);
}
