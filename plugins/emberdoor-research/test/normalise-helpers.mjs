/** Throwaway repositories for the tests of `doc-normalise`, over a real inventory. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const INVENTORY = path.join(HERE, '..', '..', 'emberdoor-core', 'bin', 'emberdoor.mjs');
const SCRIPT = path.join(HERE, '..', 'skills', 'docs-site', 'scripts', 'doc-normalise.mjs');
const made = [];
export const cleanup = () => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true }));
export const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'normalise-')); made.push(d); return d; };
const HOME = tmp();
const ENV = {
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(GIT_|CLAUDE_|EMBERDOOR_)/i.test(k))),
  HOME, USERPROFILE: HOME, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(HOME, 'none'),
  GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@example.invalid', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@example.invalid',
};
export const git = (root, ...args) => execFileSync('git', ['-C', root, ...args], { env: ENV, encoding: 'utf8' }).trim();
const node = (root, ...args) => {
  const r = spawnSync(process.execPath, args, { cwd: root, env: { ...ENV, EMBERDOOR_PROJECT_DIR: root }, encoding: 'utf8', timeout: 60_000, maxBuffer: 1 << 27 });
  return { code: r.status, out: r.stdout, err: r.stderr, all: r.stdout + r.stderr };
};
export const inventory = (root) => assert.equal(node(root, INVENTORY, 'inventory', 'build').code, 0);
export const normalise = (root, what) => node(root, SCRIPT, what);
export const write = (root, rel, data) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), data); };
export const bytes = (root, rel) => fs.readFileSync(path.join(root, rel));
export const read = (root, rel) => bytes(root, rel).toString('utf8');
export const exists = (root, rel) => fs.existsSync(path.join(root, rel));
export const CONVERT = { research: { documents: { format: 'markdown' } } };
/** `before(root)` runs before the first commit, for what a plain file cannot express. */
export function project(files, { config = CONVERT, before = () => {} } = {}) {
  const root = tmp();
  for (const [rel, data] of Object.entries({ '.emberdoor/config.json': JSON.stringify(config), ...files })) write(root, rel, data);
  before(root);
  git(root, 'init', '-q'); git(root, 'add', '-A'); git(root, 'commit', '-qm', 'one');
  inventory(root);
  return root;
}
export const planAndApply = (root) => ({ plan: normalise(root, 'plan'), apply: normalise(root, 'apply') });
