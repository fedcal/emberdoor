// M96: what is not a credential, what is one, and how one test value is accepted.
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';

import { scan } from '../lib/scan/engine.mjs';
import { tmpDir, materialise, cleanup, FAKE, POSIX } from './scan-helpers.mjs';

after(cleanup);

const TODAY = '2027-01-10';
const plugin = (extra) => ({ '.claude-plugin/plugin.json': { name: 'cand', version: '1.0.0', description: 'd' }, ...extra });
const run = (dir, home = tmpDir()) => scan({ target: dir, home, root: tmpDir(), ...POSIX, today: TODAY });
const secrets = (files) => run(materialise(tmpDir(), plugin(files))).findings.filter((f) => f.ruleId === 'secret-literal');
// Assembled, so that no credential shape is written in this file.
const url = (user, password, host) => ['postgres', '://', user, ':', password, '@', host, '/app'].join('');
const HEADER = ['-----BEGIN ', 'PRIVATE KEY-----'].join('');

describe('text that names a credential and holds none', () => {
  const harmless = {
    'stock words for a user and a password': url('user', 'password', 'hostname'),
    'short stock words': url('user', 'pass', 'host'),
    'a compose service on the local network': url('user', 'password', 'db'),
    'a host written with x': url('user', 'pass', 'ep-xxx.cloud.test'),
    'a numbered stock password on this machine': url('user', 'password123', 'localhost'),
    'a token of one repeated word': ['sk-', 'ant-api03-', 'FAKE'.repeat(5), '00'].join(''),
    'placeholders in brackets': url('<user>', '<password>', '<host>'),
    'a search pattern': url('[^:]+', '[^@]+', 'x'),
    'a key header inside a pattern': `grep -n -- '${HEADER}' "$f"`,
    'a key header in a sentence': `Never commit a \`${HEADER}\` block.`,
    'a token of x': ['ghp_', 'x'.repeat(36)].join(''),
  };
  for (const [name, text] of Object.entries(harmless)) {
    test(name, () => assert.deepEqual(secrets({ 'skills/x/SKILL.md': `---\nname: x\ndescription: d\n---\n${text}\n` }), []));
  }
  test('a stand-in and a variable name as env values', () => {
    assert.deepEqual(secrets({ '.mcp.json': { mcpServers: { s: { command: 'srv', env: { API_KEY: 'your-api-key-here', AUTH_TOKEN: 'SERVICE_AUTH_TOKEN' } } } } }), []);
  });
});

describe('text that is one', () => {
  const real = {
    'a URL with a password of its own': url('svc', 'k9Qz2mVt', 'db.internal'),
    'a key header with a body': `${HEADER}\n${'MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKc'.repeat(2)}\n`,
    'a token': FAKE.GH,
  };
  for (const [name, text] of Object.entries(real)) {
    test(name, () => assert.equal(secrets({ 'scripts/a.sh': `echo ok\n${text}\n` }).length, 1));
  }
});

describe('the narrow acceptance of one value', () => {
  const make = (file) => materialise(tmpDir(), plugin({ [file]: `echo ${FAKE.GH}\n` }));
  const suppress = (entry) => materialise(tmpDir(), { '.emberdoor/scan-suppressions.json': { version: 2, entries: [entry] } });
  const entryFor = (dir, extra = {}) => {
    const f = run(dir).findings.find((x) => x.ruleId === 'secret-literal');
    return { ruleId: 'secret-literal', path: f.path, ...f.acceptance, owner: 'o', reason: 'invented test value', expires: '2027-03-01', ...extra };
  };

  test('in a test folder, by path, detector and digest, and it is printed', () => {
    const dir = make('test/a.sh');
    const report = run(dir, suppress(entryFor(dir)));
    assert.equal(report.exitCode, 0);
    assert.equal(report.findings.find((f) => f.ruleId === 'secret-literal').status, 'suppressed');
    assert.ok(!JSON.stringify(report).includes(FAKE.GH));
  });
  test('another value in the same place is not accepted', () => {
    const dir = make('test/a.sh');
    const home = suppress(entryFor(dir));
    materialise(dir, { 'test/a.sh': `echo ${FAKE.GH.replace('Ab3d', 'Zz9z')}\n` });
    assert.equal(run(dir, home).exitCode, 1);
  });
  test('outside a test or example folder the report offers none', () => {
    const f = run(make('scripts/a.sh')).findings.find((x) => x.ruleId === 'secret-literal');
    assert.equal(f.acceptance, undefined);
  });
  test('more than 90 days stops the scan', () => {
    const dir = make('test/a.sh');
    assert.equal(run(dir, suppress(entryFor(dir, { expires: '2027-06-01' }))).exitCode, 2);
  });
  for (const config of [{ disable: [{ rule: 'secret-literal', reason: 'r', expires: '2027-02-01' }] }, { severity: { 'secret-literal': { level: 'low', reason: 'r', expires: '2027-02-01' } } }]) {
    test(`${Object.keys(config)[0]} of secret-literal is refused`, () => {
      const report = run(make('test/a.sh'), materialise(tmpDir(), { '.emberdoor/scan.json': config }));
      assert.equal(report.exitCode, 2);
      assert.match(report.couldNotMeasure[0].reason, /secret-literal/);
    });
  }
});
