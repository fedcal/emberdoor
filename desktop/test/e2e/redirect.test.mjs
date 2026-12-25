/** Where a download really ends is known only to Electron, so the filter of the updater's session is tried there, with real redirects. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { QUIET, quietEngine } from '../quiet/engine.mjs';

const PROGRAM = fileURLToPath(new URL('redirect-app.mjs', import.meta.url));
const noOpenssl = spawnSync('openssl', ['version']).status !== 0;

test('a download, or the list, that is sent to another place is refused, and nobody there is asked', { skip: noOpenssl && 'there is no openssl to make a certificate with' }, async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-redirect-'));
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 5 }));
  const made = spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=example.test', '-keyout', path.join(root, 'key.pem'), '-out', path.join(root, 'cert.pem')], { encoding: 'utf8' });
  assert.equal(made.status, 0, made.stderr);
  const { stdout } = await promisify(execFile)(await quietEngine(), ['-r', QUIET, PROGRAM, `--user-data-dir=${path.join(root, 'chromium')}`, '--use-mock-keychain', ...(process.platform === 'linux' ? ['--ozone-platform=x11'] : [])], { env: { ...process.env, REDIRECT_ROOT: root }, timeout: 120_000 });
  const [good, ...refused] = stdout.split('\n').filter((line) => line.startsWith('{')).map((line) => JSON.parse(line));
  assert.deepEqual([good.name, good.reason, ['ready', 'downloaded'].includes(good.phase)], ['to a host on the list', null, true]);
  assert.equal(refused.length, 6);
  for (const { name, phase, reason, elsewhere } of refused) assert.deepEqual([phase, reason, elsewhere], ['failed', 'address', false], name);
});
