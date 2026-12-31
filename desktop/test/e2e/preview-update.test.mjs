/** A preview says that there is a newer version and never downloads it: proven on what it asks the network, not on what a page says. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { APP } from '../../src/core/identity.mjs';
import { QUIET, quietEngine } from '../quiet/engine.mjs';

const PROGRAM = fileURLToPath(new URL('preview-update-app.mjs', import.meta.url));
const noOpenssl = spawnSync('openssl', ['version']).status !== 0;
const LIST = ['feed.example.test/stable.json', 'feed.example.test/stable.json.sig'];
/** What Chromium puts in a request that says nothing about who asks. */
const PLAIN = /^(?:host|connection|user-agent|accept|accept-encoding|cache-control|pragma|priority|sec-fetch-(?:site|mode|dest))$/;

test('a preview asks for the signed list and nothing else, ever', { skip: noOpenssl && 'there is no openssl to make a certificate with' }, async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-preview-'));
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 5 }));
  const made = spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=example.test', '-keyout', path.join(root, 'key.pem'), '-out', path.join(root, 'cert.pem')], { encoding: 'utf8' });
  assert.equal(made.status, 0, made.stderr);
  const { stdout } = await promisify(execFile)(await quietEngine(), ['-r', QUIET, PROGRAM, `--user-data-dir=${path.join(root, 'chromium')}`, '--use-mock-keychain', ...(process.platform === 'linux' ? ['--ozone-platform=x11'] : [])], { env: { ...process.env, PREVIEW_ROOT: root }, timeout: 120_000 });
  const cases = Object.fromEntries(stdout.split('\n').filter((line) => line.startsWith('{')).map((line) => JSON.parse(line)).map((one) => [one.name, one]));
  const asked = (name) => cases[name].heard.map((one) => one.asked);
  const seen = (name) => [cases[name].phase, cases[name].reason, cases[name].file, cases[name].left];

  assert.deepEqual(cases.names.names, ['feed.example.test'], 'the app can look up no name a file could come from');
  assert.deepEqual([asked('newer'), seen('newer'), cases.newer.version], [LIST, ['available', null, null, []], '1.1.0']);
  assert.deepEqual([asked('older than one seen'), seen('older than one seen')], [LIST, ['failed', 'stale', null, []]]);
  assert.deepEqual([asked('wrong signature'), seen('wrong signature')], [LIST, ['failed', 'bad-signature', null, []]]);
  assert.deepEqual([asked('turned off'), cases['turned off'].phase], [[], 'idle']);

  const sent = (name) => cases[name].heard.map(({ method, headers }) => ({ method, ...headers }));
  assert.deepEqual(sent('another installation'), sent('newer'), 'two installations ask in the very same words');
  for (const { method, 'user-agent': agent, method: _again, ...headers } of sent('newer')) {
    assert.deepEqual([method, agent], ['GET', APP.name.replaceAll(' ', '')]);
    for (const name of Object.keys(headers)) assert.match(name, PLAIN);
  }
});
