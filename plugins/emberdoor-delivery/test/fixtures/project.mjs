/**
 * Throwaway projects and a runner for the tests of emberdoor-delivery. The command is started as a real
 * process through the kernel's own `emberdoor` binary, because that is what a person and a pipeline run.
 * HOME points to an empty directory, so the settings of the machine that runs the tests never matter.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const PLUGIN = path.resolve(HERE, '..', '..');
export const CORE = path.resolve(PLUGIN, '..', 'emberdoor-core');
export const EMBERDOOR = path.join(CORE, 'bin', 'emberdoor.mjs');
export const EXAMPLE = path.join(PLUGIN, 'examples', 'spring-boot-angular', 'delivery.json');

// Assembled at run time: a credential shape written out would trip the repository's own scan.
export const MARKER_TOKEN = ['ghp_', 'a1B2c3D4'.repeat(5)].join('');
export const MARKER_AWS = ['AKIA', '1234567890ABCDEF'].join('');

const temps = [];
export function tempDir(prefix = 'emberdoor-delivery-') {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
  temps.push(dir);
  return dir;
}
export function cleanTemps() {
  for (const d of temps.splice(0)) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5 });
}

/** A fresh copy of the example tenant, changed by `edit` when given. */
export function tenant(edit = (t) => t) {
  const t = JSON.parse(fs.readFileSync(EXAMPLE, 'utf8'));
  return edit(t) ?? t;
}

/** The same project with its code platform alone. Its automations are for a person to look at, so with them no online check is clean by itself. */
export const codeOnly = (t) => { const { tracker: _, chat: __, ...rest } = t; return rest; };

/** Everything the example names, as empty folders and files. */
const NAMED = { folders: ['backend', 'frontend'], files: ['ci/e2e.mjs', 'ci/functional.mjs', 'deploy/deploy.mjs', 'deploy/observe.mjs', 'deploy/smoke.mjs', '.emberdoor/runbooks/rollback-orders.md'] };

/**
 * What settle() needs to judge each step with the delivery file of the commit it names, for files that
 * are given here from the oldest to the newest. The new steps are written with the newest.
 */
export function files(...tenants) {
  const commits = tenants.map((_, i) => String(i + 1).repeat(40));
  return {
    tenant: tenants.at(-1),
    actor: { kind: 'engine', tenantFileCommit: commits.at(-1) },
    fileOf: (commit) => {
      const i = commits.indexOf(commit);
      return i < 0 ? { status: 'could-not-measure', reason: 'not on the default branch' } : { status: 'ok', tenant: tenants[i], place: tenants.length - 1 - i };
    },
  };
}

export const STATE_DIR = '.emberdoor';
export const CONFIG_FILE = `${STATE_DIR}/config.json`;
/** The switch of the cycle, as a person turns it on. */
export const ON = JSON.stringify({ delivery: { experimental: true } });

/** A project directory holding `file` (an object or raw text) as .emberdoor/delivery.json, and what the example names. */
export function project(file, { files: named = true, on = true, settings = {} } = {}) {
  const dir = tempDir();
  fs.mkdirSync(path.join(dir, STATE_DIR));
  if (on) fs.writeFileSync(path.join(dir, ...CONFIG_FILE.split('/')), JSON.stringify({ delivery: { experimental: true, ...settings } }));
  if (named) {
    for (const f of NAMED.folders) fs.mkdirSync(path.join(dir, f));
    for (const f of NAMED.files) {
      const at = path.join(dir, ...f.split('/'));
      fs.mkdirSync(path.dirname(at), { recursive: true });
      fs.writeFileSync(at, '');
    }
  }
  if (file !== undefined) {
    fs.writeFileSync(path.join(dir, '.emberdoor', 'delivery.json'), typeof file === 'string' ? file : JSON.stringify(file, null, 2));
  }
  return dir;
}

/** An environment with nothing of the machine's settings and no credential in it. */
export function cleanEnv(extra = {}) {
  const home = tempDir('emberdoor-home-');
  const keep = Object.fromEntries(['PATH', 'Path', 'SystemRoot', 'ComSpec', 'PATHEXT', 'TEMP', 'TMP', 'TMPDIR']
    .filter((k) => process.env[k] !== undefined).map((k) => [k, process.env[k]]));
  return { ...keep, HOME: home, USERPROFILE: home, ...extra };
}

/** Run `emberdoor delivery ...` in `dir`. */
export function emberdoor(dir, args, { env = {}, input } = {}) {
  const r = spawnSync(process.execPath, [EMBERDOOR, 'delivery', ...args], {
    cwd: dir, env: cleanEnv({ EMBERDOOR_PROJECT_DIR: dir, ...env }), encoding: 'utf8', input, timeout: 60_000,
  });
  return { status: r.status, out: r.stdout, err: r.stderr, all: `${r.stdout}\n${r.stderr}` };
}
export function emberdoorJson(dir, args, opts) {
  const r = emberdoor(dir, [...args, '--json'], opts);
  let data = null;
  try { data = JSON.parse(r.out); } catch { /* the assertion on data says so */ }
  return { ...r, data };
}
