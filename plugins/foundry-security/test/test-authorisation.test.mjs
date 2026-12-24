/** The written permission for active security tests (ROADMAP M34, first slice). Documentation addresses only (RFC 5737, RFC 3849). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import * as ip from '../../foundry-core/lib/parse/index.mjs';
import { kernelPlaces, loadKernel } from '../lib/kernel.mjs';
import { judgeTargets, parseTarget } from '../lib/targets.mjs';
import { run } from '../scripts/check-test-authorisation.mjs';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shipped = (id) => JSON.parse(fs.readFileSync(path.join(PLUGIN, 'registers', `${id}.json`), 'utf8'));
const [AUTH, TESTS] = [shipped('test-authorisations'), shipped('security-tests')];
const DOC = 'docs/security/authorisation-2027-01.pdf';
const SIGNED = 'the signed text';
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const BEFORE = new Date('2027-01-08T10:00:00Z');
const made = [];
after(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

const auth = (change = {}) => JSON.parse(JSON.stringify({ ...AUTH.example[0], document: { path: DOC, sha256: sha(SIGNED) }, ...change }));
const planned = (change = {}) => JSON.parse(JSON.stringify({ ...TESTS.example[0], ...change }));

function project({ auths = [auth()], tests = [planned()], files = {} } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'auth-'));
  made.push(root);
  const all = {
    [DOC]: SIGNED,
    ...(auths ? { '.foundry/registers/test-authorisations.json': { register: 'test-authorisations', rows: auths } } : {}),
    ...(tests ? { '.foundry/registers/security-tests.json': { register: 'security-tests', rows: tests } } : {}),
    ...files,
  };
  for (const [rel, body] of Object.entries(all)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return root;
}

async function check(setup = {}, { now = BEFORE, args = [], root = project(setup) } = {}) {
  let text = '';
  const code = await run(['--root', root, '--json', ...args], { now, out: (s) => { text += s; } });
  const report = text.startsWith('{') ? JSON.parse(text) : { results: [], unmeasured: [text] };
  return { code, report, rules: [...new Set(report.results.flatMap((r) => r.reasons.map((x) => x.rule)))].sort(), text };
}
/** Refused, for exactly this reason. */
async function refused(rule, setup, opts) {
  const r = await check(setup, opts);
  assert.equal(r.code, 1, r.text);
  assert.deepEqual(r.rules, [rule], r.text);
}

test('a test inside a complete permission is covered, before its time and during it', async () => {
  const early = await check();
  assert.equal(early.code, 0, early.text);
  assert.equal(early.report.results[0].startsNow, false);
  const during = await check({}, { now: new Date('2027-01-12T09:30:00Z') });
  assert.equal(during.code, 0);
  assert.equal(during.report.results[0].startsNow, true);
});

test('no permission, no test, or no register at all is 2, never 0', async () => {
  for (const setup of [{ auths: null }, { auths: [] }, { tests: null }, { tests: [] }, { auths: null, tests: null }]) {
    const r = await check(setup);
    assert.equal(r.code, 2, JSON.stringify(setup));
    assert.ok(r.report.results.every((x) => !x.covered));
  }
  assert.equal((await check({ tests: [planned({ state: 'done' })] })).code, 2, 'nothing planned');
  assert.equal((await check({}, { args: ['--test', 'another'] })).code, 2, 'no such test');
  assert.equal((await check({ files: { '.foundry/registers/test-authorisations.json': '{ "register": ' } })).code, 2, 'unreadable file');
});

test('a test that names a permission nobody recorded is refused', () => refused('unknown-reference', { tests: [planned({ authorisation: 'auth-x' })] }));

test('an expired permission is refused from the second after its end, whatever the test row says', async () => {
  const auths = [auth({ validTo: '2027-01-12T11:00:00Z' })];
  const last = await check({ auths }, { now: new Date('2027-01-12T10:59:59Z') });
  assert.equal(last.code, 0, last.text);
  const after1s = await check({ auths }, { now: new Date('2027-01-12T11:00:01Z') });
  assert.equal(after1s.code, 1);
  assert.deepEqual(after1s.rules, ['authorisation-expired', 'test-time-passed']);
  // A test planned later than the end, asked about days after it.
  const later = await check({ auths, tests: [planned({ startsAt: '2027-01-14T09:00:00Z', endsAt: '2027-01-14T10:00:00Z' })] }, { now: new Date('2027-01-13T10:00:00Z') });
  assert.equal(later.code, 1);
  assert.deepEqual(later.rules, ['authorisation-expired']);
});

test('a test that begins before the permission or ends after it is refused', async () => {
  await refused('outside-window', { auths: [auth({ validFrom: '2027-01-12T09:30:00Z' })] });
  await refused('outside-window', { auths: [auth({ validTo: '2027-01-12T10:59:00Z' })] });
});

test('hours and days are those of the place, across midnight and a change of clock', async () => {
  // 09:00 in Rome is 08:00Z in January and 07:00Z in July.
  await refused('outside-allowed-hours', { tests: [planned({ startsAt: '2027-01-12T07:59:00Z' })], auths: [auth({ validFrom: '2027-01-11T00:00:00Z' })] });
  const july = { auths: [auth({ validTo: '2027-07-30T17:00:00Z' })], tests: [planned({ startsAt: '2027-07-13T07:00:00Z', endsAt: '2027-07-13T08:00:00Z' })] };
  assert.equal((await check(july)).code, 0, '07:00Z is 09:00 in July');
  await refused('outside-allowed-hours', { tests: [planned({ endsAt: '2027-01-12T17:01:00Z' })] });
  assert.equal((await check({ tests: [planned({ endsAt: '2027-01-12T17:00:00Z' })] })).code, 0, 'the last allowed minute');
  await refused('outside-allowed-hours', { auths: [auth({ allowedDays: ['mon'] })] });
  const night = { allowedHours: '22:00-06:00', allowedDays: ['tue'] };
  const at = (startsAt, endsAt) => ({ auths: [auth(night)], tests: [planned({ startsAt, endsAt })] });
  assert.equal((await check(at('2027-01-12T21:00:00Z', '2027-01-13T05:00:00Z'))).code, 0, 'the night of Tuesday runs into Wednesday');
  await refused('outside-allowed-hours', at('2027-01-13T21:00:00Z', '2027-01-13T22:00:00Z'));
  // Closed hours in the middle of a sitting that begins and ends in allowed ones.
  await refused('outside-allowed-hours', { tests: [planned({ endsAt: '2027-01-13T09:00:00Z' })] });
  await refused('time-zone-unknown', { auths: [auth({ timeZone: 'Europe/Nowhere' })] });
  await refused('hours-not-clear', { auths: [auth({ allowedHours: '09:00-09:00' })] });
});

test('the signed document must be there, unchanged and with its fingerprint', async () => {
  await refused('evidence-changed', { files: { [DOC]: 'another text' } });
  await refused('evidence-missing', { auths: [auth({ document: { path: 'docs/none.pdf', sha256: sha(SIGNED) } })] });
  for (const document of [DOC, { path: DOC }, 'https://example.com/signed.pdf', { command: 'x', output: 'y', on: '2026-12-20' }]) {
    await refused('document-without-fingerprint', { auths: [auth({ document })] });
  }
});

test('an activity the document does not name is refused', () => refused('activity-not-allowed', { tests: [planned({ activity: 'credential-testing' })] }));

test('a withdrawn or ended permission covers nothing, and a test already done is not planned', async () => {
  await refused('not-in-force', { auths: [auth({ state: 'withdrawn', withdrawnOn: '2027-01-07' })] });
  await refused('not-in-force', { auths: [auth({ state: 'ended' })] });
  await refused('not-planned', { tests: [planned({ state: 'done' })] }, { args: ['--test', 'test-1'] });
});

test('every contact, the stop rule and the last day are required, and the provider must have been told', async () => {
  for (const field of ['authoriser', 'validTo', 'validFrom', 'inScope', 'allowedActivities', 'haltingCriteria', 'ownerContact', 'ownerReach', 'emergencyContact', 'emergencyReach', 'testerContact', 'dataHandling']) {
    await refused('missing-field', { auths: [auth({ [field]: undefined })] });
  }
  await refused('provider-not-told', { auths: [auth({ providerNotice: undefined })] });
  await refused('not-a-person', { auths: [auth({ authoriser: 'Claude' })] });
  await refused('signed-after-start', { auths: [auth({ validFrom: '2026-12-01T08:00:00Z' })] });
});

test('two permissions with one name cover nothing', () => refused('duplicate-id', { auths: [auth(), auth({ allowedActivities: ['credential-testing'] })] }));

test('a row of the wrong shape is refused and never judged further', async () => {
  for (const change of [{ inScope: 'https://staging.example.com' }, { allowedHours: 'always' }, { allowedDays: ['every day'] }, { validTo: '2099' }]) {
    await refused('wrong-value', { auths: [auth(change)] });
  }
  await refused('unknown-field', { auths: [auth({ anyTarget: true })] });
});

test('one uncovered test among several makes the answer 1, and --test asks about one', async () => {
  const tests = [planned(), planned({ id: 'test-2', targets: ['198.51.100.7'] })];
  await refused('target-not-in-scope', { tests });
  assert.equal((await check({ tests }, { args: ['--test', 'test-1'] })).code, 0);
});

const judge = (inScope, outOfScope, target) => judgeTargets({ inScope, outOfScope, targets: [target] }, ip).reasons.map((r) => r.rule);

test('a target is covered only when all of it is inside something written', () => {
  const covered = [
    ['192.0.2.0/28', '192.0.2.3'], ['192.0.2.0/28', '192.0.2.0/29'], ['192.0.2.0/28', 'http://192.0.2.3:8080/a'],
    ['2001:db8::/64', '2001:DB8::5'], ['2001:db8::/64', 'https://[2001:db8::5]/'],
    ['shop.example.com', 'SHOP.example.com.'], ['shop.example.com', 'https://shop.example.com:8443/a?b=1'],
    ['https://a.example.com/app', 'https://a.example.com/app'], ['https://a.example.com/app', 'https://a.example.com/app/x?y=1'],
    ['https://a.example.com', 'https://a.example.com/app'],
  ];
  for (const [scope, target] of covered) assert.deepEqual(judge([scope], [], target), [], `${target} in ${scope}`);
  const outside = [
    ['192.0.2.0/28', '192.0.2.16'], ['192.0.2.0/28', '192.0.2.0/24'], ['192.0.2.0/28', '2001:db8::1'],
    ['example.com', 'www.example.com'], ['example.com', 'example.com.evil.example'], ['example.com', 'notexample.com'],
    ['https://a.example.com/app', 'https://a.example.com/application'], ['https://a.example.com/app', 'https://a.example.com/'],
    ['https://a.example.com/app', 'http://a.example.com/app'], ['https://a.example.com/app', 'https://a.example.com:8443/app'],
    ['https://a.example.com/app', 'a.example.com'], ['192.0.2.0/28', 'a.example.com'],
  ];
  for (const [scope, target] of outside) assert.deepEqual(judge([scope], [], target), ['target-not-in-scope'], `${target} in ${scope}`);
});

test('an exclusion wins, in both directions and whatever the scheme, port or letter case', () => {
  const cases = [
    [['192.0.2.0/24'], ['192.0.2.10'], '192.0.2.10'], [['192.0.2.0/24'], ['192.0.2.10'], '192.0.2.0/28'],
    [['192.0.2.0/24'], ['192.0.2.8/29'], 'http://192.0.2.10/'],
    [['a.example.com'], ['https://a.example.com/admin'], 'http://a.example.com:8080/ADMIN/users'],
    [['a.example.com'], ['https://a.example.com/admin/'], 'https://a.example.com/admin'],
    [['a.example.com'], ['https://a.example.com/admin'], 'a.example.com'],
    [['https://a.example.com'], ['https://a.example.com/admin'], 'https://a.example.com/'],
    [['a.example.com'], ['a.example.com'], 'https://a.example.com/x'],
    [['192.0.2.0/24'], ['http://192.0.2.10/admin'], '192.0.2.0/24'],
  ];
  for (const [scope, out, target] of cases) assert.deepEqual(judge(scope, out, target), ['target-excluded'], `${target} against ${out}`);
  assert.deepEqual(judge(['a.example.com'], ['https://a.example.com/admin'], 'https://a.example.com/administration'), []);
});

test('what can be read in two ways is refused as a target and as a scope', () => {
  const odd = [
    '*.example.com', '192.0.2.1-20', '192.0.2.*', '192.0.2.5/24', '0.0.0.0/0', '::/0', '010.0.0.1', '3221225985', '0x7f000001', '127.1',
    '::ffff:192.0.2.1', '64:ff9b::192.0.2.1', 'example.com:8443', 'ftp://example.com/', 'https://user@example.com/', 'example.com, example.org',
    'https://a.example.com/app/../admin', 'https://a.example.com/app/%2e%2e/admin', 'https://a.example.com/%61dmin', 'https://a.example.com/app//x',
    'https://a.example.com/app/..;/admin', 'https://a.example.com\\admin', 'ex\u0430mple.com', 'the test server', 'https://', '-example.com',
  ];
  for (const text of odd) {
    assert.ok(parseTarget(text, ip).unclear, `${text} must not be read as one thing`);
    assert.ok(judge(['192.0.2.0/24', 'a.example.com'], [], text).includes('target-not-clear'), text);
    assert.ok(judge([text], [], '192.0.2.1').includes('scope-not-clear'), text);
    assert.ok(judge(['192.0.2.0/24'], [text], '192.0.2.1').includes('scope-not-clear'), `an exclusion nobody can read: ${text}`);
  }
  assert.deepEqual(judge(['https://a.example.com/app?x=1'], [], 'https://a.example.com/app'), ['scope-not-clear', 'target-not-in-scope']);
});

test('a name against an excluded address is a question for a person, not a silent pass', () => {
  const r = judgeTargets({ inScope: ['a.example.com'], outOfScope: ['192.0.2.10'], targets: ['a.example.com'] }, ip);
  assert.deepEqual(r.reasons, []);
  assert.match(r.notes.join(), /Names are not looked up/);
});

test('both registers name the same kinds of activity', () => {
  assert.deepEqual(TESTS.fields.activity.values, AUTH.fields.allowedActivities.of.values);
  assert.equal(TESTS.fields.activity.values.length, 6);
});

const SCRIPT = path.join(PLUGIN, 'scripts', 'check-test-authorisation.mjs');
const spawn = (args, env = process.env) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', env });

test('the program answers with its exit code, says what it does not say, and has no option to choose the day', () => {
  const none = spawn(['--root', project({ auths: null, tests: null })]);
  assert.equal(none.status, 2);
  assert.match(none.stdout, /this is not a permission/);
  assert.match(none.stdout, /a person reads the signed document/);
  assert.match(none.stdout, /Notice: /);
  for (const option of ['--on', '--at', '--now']) assert.equal(spawn(['--root', project(), option, '2027-01-12']).status, 2, option);
  const wide = auth({ signedOn: '2020-01-01', validFrom: '2020-01-02T00:00:00Z', validTo: '2099-01-01T00:00:00Z', allowedHours: '00:00-24:00', allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], emergencyReach: 'one\nline' });
  const [startsAt, endsAt] = [1, 2].map((h) => new Date(Date.now() + h * 3_600_000).toISOString());
  const yes = spawn(['--root', project({ auths: [wide], tests: [planned({ startsAt, endsAt })] })]);
  assert.equal(yes.status, 0, yes.stdout + yes.stderr);
  assert.match(yes.stdout, /if something breaks call Grace Example, one line/);
});

test('the kernel is found on PATH when the plugins are installed apart, and its absence is an error', async () => {
  const bin = path.resolve(PLUGIN, '..', 'foundry-core', 'bin');
  const places = kernelPlaces({ pluginRoot: path.join(os.tmpdir(), 'elsewhere', 'plugin'), env: { PATH: ['relative', bin].join(path.delimiter) } });
  assert.equal(places.length, 2);
  assert.ok(fs.existsSync(path.join(places[1], 'registers.mjs')));
  const none = await loadKernel({ pluginRoot: path.join(os.tmpdir(), 'elsewhere', 'plugin'), env: { PATH: '' } });
  assert.match(none.error, /was not found/);
});

test('no file of this plugin opens a connection or resolves a name', () => {
  const code = ['lib', 'scripts'].flatMap((d) => fs.readdirSync(path.join(PLUGIN, d)).map((f) => fs.readFileSync(path.join(PLUGIN, d, f), 'utf8'))).join('\n');
  assert.doesNotMatch(code, /node:(net|dns|http|https|tls|dgram|child_process)|\bfetch\(/);
});
