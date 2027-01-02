/** Throwaway projects for the tests of `emberdoor inventory`. Every value in them is invented. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpDir, materialise } from './scan-helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'emberdoor.mjs');
export const HOME = tmpDir('inventory-home-');
export const ENV = {
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(GIT_|CLAUDE_|EMBERDOOR_)/i.test(k))),
  HOME, USERPROFILE: HOME, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(HOME, 'none'),
  GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@example.invalid', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@example.invalid',
};
export const git = (root, ...args) => execFileSync('git', ['-C', root, ...args], { env: ENV, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

/** A project of these files, committed unless `commit` is false; with `add: false` git tracks none of them. */
export function project(files, { repository = true, add = true, commit = add, base } = {}) {
  const root = materialise(tmpDir('inventory-', base), { '.emberdoor/config.json': {}, ...files });
  if (repository) { git(root, 'init', '-q'); if (add) git(root, 'add', '-A'); if (commit) git(root, 'commit', '-qm', 'one'); }
  return root;
}

/** Runs `emberdoor inventory` with these arguments. A last one that is an object holds more environment variables. */
export function run(root, ...given) {
  const more = typeof given.at(-1) === 'object' ? given.at(-1) : {};
  const args = given.filter((a) => a !== more);
  const r = spawnSync(process.execPath, [CLI, 'inventory', ...args], { cwd: root, env: { ...ENV, ...more, EMBERDOOR_PROJECT_DIR: root }, encoding: 'utf8', timeout: 60_000, maxBuffer: 1 << 28 });
  return { code: r.status, out: r.stdout, err: r.stderr, all: r.stdout + r.stderr };
}

export const rawInventory = (root) => fs.readFileSync(path.join(root, '.emberdoor', 'inventory', 'inventory.json'), 'utf8');
export const stored = (root) => JSON.parse(rawInventory(root));
export const entry = (inv, p) => inv.entries.find((e) => e.path === p);
export const variables = (inv) => inv.environment.variables.map((v) => v.name).sort();
export const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
/** Everything the command says about a project: what it wrote and what each of its commands prints. */
export function everythingSaid(root, ...build) {
  const built = run(root, 'build', ...build);
  const views = [['status'], ['show'], ['show', '--json'], ...['env', 'reading', 'files', 'modules'].flatMap((v) => [['show', v], ['show', v, '--json']])];
  return { built, text: [built.all, rawInventory(root), ...views.map((v) => run(root, ...v).all)].join('\n') };
}
