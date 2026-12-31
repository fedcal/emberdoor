/** Starts a script of this repository on invented files, with nothing of the machine that runs the test. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PRODUCT_NAMES } from '../../lib/names.mjs';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-start-'));
const AT_ONCE = 6;
const TIME_LIMIT = 60_000;
export const cleanUp = () => fs.rmSync(WORK, { recursive: true, force: true });

/** A new folder with these files: text as it is, anything else as JSON. */
export function folder(files = {}) {
  const dir = fs.mkdtempSync(path.join(WORK, 'case-'));
  for (const [name, value] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), typeof value === 'string' ? value : JSON.stringify(value));
  }
  return dir;
}

const OURS = ['claude', ...PRODUCT_NAMES];
/** No plugin data, no project of the session, an empty home. */
const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !OURS.some((n) => k.toLowerCase().startsWith(n)))), HOME: folder(), USERPROFILE: folder() };

export const start = (script, args, cwd) => new Promise((done) => {
  const child = spawn(process.execPath, [path.join(REPO, script), ...args], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], timeout: TIME_LIMIT });
  let text = '';
  for (const s of [child.stdout, child.stderr]) s.setEncoding('utf8').on('data', (d) => { text += d; });
  child.on('close', (code, signal) => done({ code, signal, text }));
});

export async function each(items, work) {
  const queue = [...items];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => { while (queue.length) await work(queue.shift()); }));
}
