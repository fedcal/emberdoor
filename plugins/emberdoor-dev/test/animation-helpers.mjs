// Shared by the two test files of the animation budget.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after } from 'node:test';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findBrowser } from '../skills/check-rendered-page/scripts/browser.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(HERE, '..', 'skills', 'apply-visual-style', 'scripts', 'measure-blur.mjs');
const PAGES = path.join(HERE, 'fixtures', 'animation');
export const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-animation-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
let n = 0;
export const put = (name, text) => { const f = path.join(dir, `${n += 1}-${name}`); fs.writeFileSync(f, text); return f; };
export const NONE = { layoutOrPaint: 0, running: 0, animatedShare: 0, endless: 0, notStoppedByReducedMotion: 0 };
export const ROOMY = { layoutOrPaint: 0, running: 5, animatedShare: 0.5, endless: 0, notStoppedByReducedMotion: 0 };
export const run = (file, budget, env = {}) => {
  const out = path.join(dir, `${n += 1}.json`);
  const r = spawnSync(process.execPath, [SCRIPT, file, '--json', out, ...(budget ? ['--budget', put('b.json', JSON.stringify(budget))] : [])], { encoding: 'utf8', timeout: 110_000, env: { ...process.env, ...env } });
  return { code: r.status, all: r.stdout + r.stderr, err: r.stderr, json: fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : null };
};
export const fixture = (name) => path.join(PAGES, name);
export const variant = (name, from, to) => put(name, fs.readFileSync(fixture(name), 'utf8').replace(from, to));
export const skip = findBrowser({}).error ? 'no browser on this machine' : false;

export const html = (body) => put('x.html', `<!doctype html><meta name="viewport" content="width=device-width"><title>x</title>${body}`);
