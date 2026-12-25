/** Shared by the tests: throw-away projects, and the search started as a person starts it. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after } from 'node:test';
import { fileURLToPath } from 'node:url';

export const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SEARCH = path.join(PLUGIN, 'scripts', 'find-old-editions.mjs');
export const DAY = '2026-12-24';
export const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
export const example = read(path.join(PLUGIN, 'registers', 'standards.json')).example;
export const OLD = 'We follow EXAMPLE 1:2015.\n';

const made = [];
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

/** A new folder with these files, a git project unless told otherwise. */
export function folder(files = {}, { git = true } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-standards-'));
  made.push(root);
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  }
  if (git) assert.equal(spawnSync('git', ['init', '-q', root]).status, 0);
  return root;
}
export const git = (root, ...args) => {
  const r = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
};
export const json = (r) => { try { return JSON.parse(r.stdout); } catch { throw new Error(`exit ${r.status}: ${r.stdout}${r.stderr}`); } };
export const catalogue = (rows) => path.join(folder({ 'c.json': JSON.stringify({ register: 'standards', rows }) }, { git: false }), 'c.json');

/** The raw process result: what was printed, and the exit code. */
export function start(root, { rows = example, on = DAY, more = [], timeout = 60_000 } = {}) {
  return spawnSync(process.execPath, [SEARCH, '--root', root, '--catalogue', catalogue(rows), '--on', on, ...more], { encoding: 'utf8', timeout, maxBuffer: 1 << 28 });
}
/** The same with --json, read; `exit` is the exit code. */
export function searchIn(root, { more = [], ...options } = {}) {
  const r = start(root, { ...options, more: ['--json', ...more] });
  const value = json(r);
  assert.equal(value.code, r.status, 'the code printed is the exit code');
  return { ...value, exit: r.status };
}
export const search = (files, { git: isGit = true, ...options } = {}) => searchIn(folder(files, { git: isGit }), options);
