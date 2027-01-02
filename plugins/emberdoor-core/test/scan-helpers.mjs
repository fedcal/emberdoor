/**
 * Fixtures for the scanner tests are materialised at run time: git cannot store a group-writable
 * mode, secret-shaped values must not exist as literals, and a committed CLAUDE.md with
 * instruction-shaped text would become live context for a later session.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { envNames } from '../lib/names.mjs';

/** The environment of a person's shell with `home` as home, and no project named under any of our names. */
export function shellEnv(home) {
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  for (const name of ['CLAUDE_PROJECT_DIR', ...envNames('PROJECT_DIR')]) delete env[name];
  return env;
}

const roots = [];
const modes = new Map();

/**
 * Where to put a project that a program must work in while it cannot be read. macOS then finds the name of the folder
 * by reading every folder above it, each time: in a temporary folder with 170,000 entries one git call took 0.2 s on
 * an idle machine, and a test of such calls minutes on a busy one. The folder that holds the temporary one is small.
 */
export function fewNeighbours() {
  const up = path.dirname(fs.realpathSync(os.tmpdir()));
  if (process.platform === 'darwin') try { fs.accessSync(up, fs.constants.W_OK | fs.constants.X_OK); return up; } catch { /* not ours to write in */ }
  return os.tmpdir();
}

export function tmpDir(prefix = 'emberdoor-scan-', base = os.tmpdir()) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(base, prefix)));
  roots.push(dir);
  return dir;
}

export function cleanup() {
  modes.clear();
  for (const r of roots.splice(0)) fs.rmSync(r, { recursive: true, force: true });
}

/** `{{GH}}`, `{{AWS}}`, `{{ANT}}`: credential-shaped values assembled here, never written out. */
export const FAKE = Object.freeze({
  GH: ['gh', 'p_', 'Ab3dEf6hIj9kLm2nOp5qRs8tUv1wXy4zA7cD'].join(''),
  AWS: ['AKIA', 'Q7RM2KD9XWPL4TZB'].join(''),
  ANT: ['sk-', 'ant-', 'Zx9Qw8Er7Ty6Ui5Op4As3Df2'].join(''),
});

const fill = (s) => s.replace(/\{\{(GH|AWS|ANT|HOME)\}\}/g, (m, k) => FAKE[k] ?? m);

/**
 * `files` maps a relative path to a string, a JSON value, or `{text|json, mode}`.
 * Modes are set explicitly (0644, directories 0755) so a caller's umask cannot decide a result.
 */
export function materialise(root, files) {
  for (const [rel, spec] of Object.entries(files)) {
    const file = path.join(root, ...rel.split('/'));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const wrapped = spec && typeof spec === 'object' && ('mode' in spec || 'text' in spec || 'json' in spec);
    const body = wrapped ? (spec.json ?? spec.text ?? '') : spec;
    fs.writeFileSync(file, fill(typeof body === 'string' ? body : JSON.stringify(body, null, 2)));
    const mode = wrapped && spec.mode !== undefined ? spec.mode : 0o644;
    fs.chmodSync(file, mode);
    modes.set(fs.realpathSync(file), mode);
  }
  const fix = (dir) => {
    fs.chmodSync(dir, 0o755);
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) if (e.isDirectory()) fix(path.join(dir, e.name));
  };
  fix(root);
  return root;
}

/**
 * A POSIX machine as the scanner sees it, on any host. Windows does not store the modes a fixture sets,
 * so they are answered from what `materialise` was asked for; the owner is always root.
 */
export const POSIX = Object.freeze({
  platform: 'linux',
  permissionsOf(file) {
    const st = fs.statSync(file);
    const mode = st.isDirectory() ? 0o755 : modes.get(fs.realpathSync(file)) ?? 0o644;
    return { mode, uid: 0, isDirectory: () => st.isDirectory() };
  },
});
