// Emberdoor: what competitor-watch reads from a compared project. Apache-2.0. Node >= 22, standard library only.
// Git runs with no configuration of the user or the system, no hook, no checkout and two protocols only. What it
// returns is data: file names are cleaned and nothing is run.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TIMEOUT_MS = 120_000;

/** Text from another project on one short line, with no control or direction characters. */
export const clean = (value, max = 200) => String(value).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]+/g, ' ').trim().slice(0, max);

/** https, or a folder on this computer (a mirror). Anything git could read as an option or a helper is refused. */
export const usableAddress = (a) => typeof a === 'string' && !a.startsWith('-') && !a.includes('::')
  && (/^https:\/\/[^\s]+$/.test(a) || (path.isAbsolute(a) && fs.existsSync(a)));

function git(args) {
  const env = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: os.devNull, GIT_TERMINAL_PROMPT: '0', GIT_ALLOW_PROTOCOL: 'https:file' };
  for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY']) delete env[k];
  const r = spawnSync('git', ['-c', `core.hooksPath=${os.devNull}`, '-c', 'core.quotePath=false', ...args], { env, encoding: 'utf8', timeout: TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024 });
  return r.status === 0 ? r.stdout : null;
}

/** `{ head, files }` changed between the pin and the current version, or `{ error }`. Nothing is checked out. */
export function changedSince(address, pin) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-watch-'));
  try {
    if (git(['clone', '--quiet', '--bare', '--filter=blob:none', '--', address, dir]) === null) return { error: 'the source was not retrieved' };
    const head = git(['--git-dir', dir, 'rev-parse', 'HEAD'])?.trim();
    const diff = head && git(['--git-dir', dir, 'diff', '--name-only', '--no-renames', '--no-ext-diff', pin, head, '--']);
    if (diff === null || diff === undefined || diff === '') {
      if (head && git(['--git-dir', dir, 'cat-file', '-e', `${pin}^{commit}`]) !== null) return { head, files: [] };
      return { error: 'the pinned version is not in what was retrieved' };
    }
    return { head, files: diff.split('\n').filter(Boolean).map((f) => clean(f)) };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** Repositories a stored query finds today: `[{ name, createdAt }]`, or null when the search did not run. */
export function search(query, gh = 'gh') {
  const r = spawnSync(gh, ['search', 'repos', '--limit', '50', '--json', 'fullName,createdAt', '--', query], { encoding: 'utf8', timeout: TIMEOUT_MS });
  if (r.status !== 0) return null;
  try { return JSON.parse(r.stdout).map((x) => ({ name: clean(x.fullName), createdAt: String(x.createdAt ?? '') })); } catch { return null; }
}
