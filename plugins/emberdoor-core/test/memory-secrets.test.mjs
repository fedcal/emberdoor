/**
 * What the write gate refuses to put in a file, the memory tools refuse to store: a fact is a
 * committed file, and a blackboard artifact is read by other agents. The refusal names the kind
 * of credential, never the value. Every value here is made up and assembled at run time.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { ensureDirs } from '../lib/emberdoor.mjs';
import { SECRETS, DOCUMENTED_EXAMPLES } from '../lib/secrets.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });

const run = (n) => 'Ab3dEf7h'.repeat(8).slice(0, n);
const VALUES = {
  'aws-access-key': ['AK', 'IA', 'ABCDEFGHIJ234567'],
  'aws-secret-key': ['aws_secret_', 'access_key = ', run(40)],
  'github-token': ['gh', 'p_', run(36)],
  'anthropic-key': ['sk-', 'ant-', run(30)],
  'openai-key': ['sk-', 'proj-', run(30)],
  'stripe-key': ['sk_', 'live_', run(24)],
  'slack-token': ['xo', 'xb-', run(20)],
  'private-key': ['-----BEGIN ', 'PRIVATE KEY-----'],
  jwt: ['ey', `J${run(20)}`, '.', run(20), '.', run(20)],
  'connection-string': ['postgres:', '//app:', run(12), '@db/app'],
};
const value = (id) => VALUES[id].join('');

function project(config = {}) {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-memory-secrets-')));
  made.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  ensureDirs(root);
  fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify(config));
  return root;
}
function call(root, name, args) {
  const env = { ...process.env, EMBERDOOR_PROJECT_DIR: root };
  const input = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } },
    { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: args } },
  ].map((m) => `${JSON.stringify(m)}\n`).join('');
  const r = spawnSync(process.execPath, [path.join(CORE, 'mcp', 'server.mjs')], { cwd: root, env, input, encoding: 'utf8' });
  return JSON.parse(r.stdout.trim().split('\n').find((l) => JSON.parse(l).id === 2)).result;
}
/** Every byte stored under .emberdoor, so nothing can keep the value by another road. */
function stored(root) {
  return fs.readdirSync(path.join(root, '.emberdoor'), { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
    .map((e) => fs.readFileSync(path.join(e.parentPath ?? e.path, e.name), 'utf8')).join('\n');
}
const fact = (extra) => ({ title: 'How staging is deployed', body: 'With a script.', type: 'domain', ...extra });
const summary = (text) => ({ wave: 'w1', agent: 'tester', schema: 'finding.v1', data: [{ id: 'f1', severity: 'low', category: 'security', title: 'A finding', summary: text, failureScenario: 'Someone reads it.', location: { file: 'a.txt' }, confidence: 'high' }] });

describe('the memory tools refuse a credential', () => {
  test('there is a value for every kind the write gate knows', () => {
    assert.deepEqual(Object.keys(VALUES).sort(), SECRETS.map((s) => s.id).sort());
    for (const s of SECRETS) assert.match(value(s.id), s.re);
  });

  for (const { id, label } of SECRETS) {
    for (const [tool, args] of [['memory_write', fact({ body: `Use ${value(id)} for it.` })], ['blackboard_write', summary(`Found ${value(id)} here`)]]) {
      test(`${tool}: ${id}`, () => {
        const root = project();
        const answer = call(root, tool, args);
        assert.equal(answer.isError, true, tool);
        assert.ok(answer.content[0].text.includes(label), `${tool} names the kind`);
        assert.ok(!JSON.stringify(answer).includes(value(id)), `${tool} repeats the value`);
        assert.ok(!stored(root).includes(value(id)), `${tool} stored the value`);
      });
    }
  }

  test('in the title, the tags and the source too', () => {
    const secret = value('github-token');
    for (const extra of [{ title: `Deploy with ${secret}` }, { tags: ['deploy', secret] }, { source: `external: ${secret}` }]) {
      const root = project();
      assert.equal(call(root, 'memory_write', fact(extra)).isError, true, Object.keys(extra)[0]);
      assert.ok(!stored(root).includes(secret));
    }
  });

  test('an ordinary artifact is still written', () => {
    assert.ok(!call(project(), 'blackboard_write', summary('Nothing secret here')).isError);
  });

  test('as the write gate: off with secretScan, silent on documented examples', () => {
    const off = project({ secretScan: false });
    assert.ok(!call(off, 'memory_write', fact({ body: value('slack-token') })).isError);
    const on = project();
    assert.ok(!call(on, 'memory_write', fact({ body: `The example ${DOCUMENTED_EXAMPLES[0]}.` })).isError);
  });
});
