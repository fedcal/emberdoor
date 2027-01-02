/** The written permission for active security tests (ROADMAP M34, first slice). Documentation addresses only (RFC 5737, RFC 3849). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import * as ip from '../../emberdoor-core/lib/parse/index.mjs';
import { kernelPlaces, loadKernel } from '../lib/kernel.mjs';
import { judge as judgeOne } from '../../emberdoor-core/lib/test-authorization/authorisation.mjs';
import { judgeTargets, parseTarget } from '../../emberdoor-core/lib/test-authorization/targets.mjs';
import { systemsIn } from '../../emberdoor-core/lib/test-authorization/words.mjs';
import { run } from '../scripts/check-test-authorisation.mjs';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shipped = (id) => JSON.parse(fs.readFileSync(path.join(PLUGIN, '..', 'emberdoor-core', 'registers', `${id}.json`), 'utf8'));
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
    ...(auths ? { '.emberdoor/registers/test-authorisations.json': { register: 'test-authorisations', rows: auths } } : {}),
    ...(tests ? { '.emberdoor/registers/security-tests.json': { register: 'security-tests', rows: tests } } : {}),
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
async function refused(rule, setup, { code = 1, ...opts } = {}) {
  const r = await check(setup, opts);
  assert.equal(r.code, code, r.text);
  assert.deepEqual(r.rules, [rule], r.text);
  assert.ok(r.report.results.some((x) => !x.covered), r.text);
  return r;
}
/** Nobody could tell: 2, for exactly this reason. */
const unsure = (rule, setup, opts) => refused(rule, setup, { code: 2, ...opts });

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
  assert.equal((await check({ files: { '.emberdoor/registers/test-authorisations.json': '{ "register": ' } })).code, 2, 'unreadable file');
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
  await unsure('hours-not-clear', { auths: [auth({ allowedHours: '09:00-09:00' })] });
});

test('a time zone is an area and a city, or UTC: a short form answers 2', async () => {
  for (const timeZone of ['BST', 'IST', 'EST', 'CET', 'GMT', 'EST5EDT', 'Etc/GMT+1', 'Etc/UTC', 'US/Eastern', 'Europe/Nowhere', 'europe/rome']) {
    await unsure('time-zone-not-clear', { auths: [auth({ timeZone })] });
  }
  // The case of the review: 04:00 in London, with hours that open at 09:00.
  const july = { validTo: '2027-07-30T17:00:00Z' };
  const tests = [planned({ startsAt: '2027-07-13T03:00:00Z', endsAt: '2027-07-13T04:00:00Z' })];
  await unsure('time-zone-not-clear', { auths: [auth({ ...july, timeZone: 'BST' })], tests });
  await refused('outside-allowed-hours', { auths: [auth({ ...july, timeZone: 'Europe/London' })], tests });
  for (const timeZone of ['UTC', 'America/Argentina/Buenos_Aires']) assert.equal((await check({ auths: [auth({ timeZone, allowedHours: '00:00-24:00' })] })).code, 0, timeZone);
});

test('a sitting longer than seven days is refused, also when every hour is allowed', async () => {
  const auths = [auth({ validTo: '2027-02-28T17:00:00Z', allowedHours: '00:00-24:00', allowedDays: AUTH.fields.allowedDays.of.values })];
  assert.equal((await check({ auths, tests: [planned({ endsAt: '2027-01-19T09:00:00Z' })] })).code, 0, 'seven days');
  await refused('sitting-too-long', { auths, tests: [planned({ endsAt: '2027-01-19T09:00:01Z' })] });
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
  // A withdrawal date closes the permission whatever the state says, on its own day too.
  for (const withdrawnOn of ['2027-01-07', '2027-01-08']) await refused('withdrawn-but-in-force', { auths: [auth({ withdrawnOn })] });
  const alone = judgeOne({ test: planned(), authorisation: auth({ withdrawnOn: '2027-01-07' }), now: BEFORE }, await loadKernel());
  assert.deepEqual(alone.reasons.map((r) => r.rule), ['not-in-force'], 'also without the rule of the register');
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

test('one document recorded twice, or two names that differ in letter case, do not give a second life', async () => {
  for (const other of [{ state: 'withdrawn', withdrawnOn: '2027-01-07' }, { state: 'ended' }, { state: 'in-force', withdrawnOn: '2027-01-07' }]) {
    await refused('not-in-force', { auths: [auth({ id: 'old', ...other, document: { path: DOC, sha256: sha(SIGNED).toUpperCase() } }), auth()] });
  }
  assert.equal((await check({ auths: [auth({ id: 'copy' }), auth()] })).code, 0, 'both in force');
  const second = 'docs/second.pdf';
  await unsure('authorisation-ambiguous', { auths: [auth(), auth({ id: 'AUTH-2027-01', document: { path: second, sha256: sha('b') } })], files: { [second]: 'b' } });
});

test('a withdrawal with no fingerprint withdraws every row of that file', async () => {
  const gone = (document, more = {}) => auth({ id: 'old', state: 'withdrawn', withdrawnOn: '2027-01-07', document, ...more });
  for (const document of [DOC, { path: DOC }, `./${DOC}`, { path: DOC.toUpperCase() }]) {
    await refused('not-in-force', { auths: [gone(document), auth()] });
    await refused('not-in-force', { auths: [gone(document, { state: 'in-force' }), auth()] });
  }
  // Another file, or an older version of this one with its own fingerprint, withdraws nothing here.
  assert.equal((await check({ auths: [gone('docs/other.pdf'), auth()], files: { 'docs/other.pdf': 'x' } })).code, 0);
  assert.equal((await check({ auths: [gone({ path: DOC, sha256: sha('the version before') }), auth()] })).code, 0);
  // A withdrawal that names no file could be of any of them.
  for (const document of [{ command: 'x', output: 'y', on: '2026-12-20' }, 'https://example.com/authorisation.pdf', '../elsewhere/authorisation.pdf']) await unsure('withdrawal-not-clear', { auths: [gone(document), auth()] });
  // Work that simply ended is no withdrawal: an old row with only a link must not stop every later test.
  assert.equal((await check({ auths: [auth({ id: 'old', state: 'ended', document: 'https://example.com/authorisation.pdf' }), auth()] })).code, 0);
});

test('an exclusion written in another row of the same document, or in words, wins too', async () => {
  const extra = (outOfScope) => auth({ id: 'copy', outOfScope });
  await refused('target-excluded', { auths: [extra(['path:/shop/catalogue']), auth()] });
  await unsure('scope-not-clear', { auths: [extra(['the catalogue']), auth()] });
  const words = (prohibited) => ({ auths: [auth({ prohibited })] });
  for (const text of ['Never touch staging.example.com.', 'Not (https://staging.example.com/shop/catalogue), please', 'leave 192.0.2.3 alone', 'not staging.example.com\u2019s pages', 'not \u00abstaging.example.com\u00bb', 'host=staging.example.com|other']) await refused('target-excluded', words(text));
  for (const text of ['Never touch 192.0.2.1-20', 'not staging.example.*', 'not http://3221225985/', 'Ask ada@example.com first', 'Not www.example.org']) await unsure('scope-not-clear', words(text));
  assert.equal((await check(words('No more than 2.5 requests per second, before 18:00, in at most 3 sittings.'))).code, 0);
});

const BLOCK = ['198.51.100.0/24'];
/** What the words of `prohibited` do to a target in the middle of a block, beside these exclusions. */
const inWords = (prohibited, outOfScope = [], target = '198.51.100.7', inScope = BLOCK, addresses = []) => judgeTargets({ inScope, outOfScope, prohibited: [prohibited], targets: [target], addresses }, ip).reasons.map((r) => r.rule);
const ANSWERED = ['198.51.100.0/24 = none'];

test('a range, a block or a pattern written in words is never read as its ends', async () => {
  const spellings = [
    '198.51.100.5 - 198.51.100.9', '198.51.100.5-198.51.100.9', '198.51.100.5 \u2010 198.51.100.9', '198.51.100.5 \u2011 198.51.100.9', '198.51.100.5 \u2013 198.51.100.9', '198.51.100.5\u2013198.51.100.9',
    '198.51.100.5 \u2014 198.51.100.9', '198.51.100.5 \u2212 198.51.100.9', '198.51.100.5 ~ 198.51.100.9', '198.51.100.5 -> 198.51.100.9', '198.51.100.5->198.51.100.9', '198.51.100.5 \u2192 198.51.100.9',
    '198.51.100.5 .. 198.51.100.9', '198.51.100.5 ... 198.51.100.9', '198.51.100.5... 198.51.100.9', '198.51.100.5 \u2026 198.51.100.9', '198.51.100.5 : 198.51.100.9', '198.51.100.5: 198.51.100.9', '198.51.100.5=198.51.100.9',
    '198.51.100.5 to 198.51.100.9', 'from 198.51.100.5 to 198.51.100.9', 'from 198.51.100.5, to 198.51.100.9', 'between 198.51.100.5 and 198.51.100.9', '198.51.100.5 through 198.51.100.9', '198.51.100.5 a 198.51.100.9',
    'da 198.51.100.5 a 198.51.100.9', 'dal 198.51.100.5 al 198.51.100.9', 'tra 198.51.100.5 e 198.51.100.9', 'von 198.51.100.5 bis 198.51.100.9', 'de 198.51.100.5 \u00e0 198.51.100.9',
    '198.51.100.5 198.51.100.9', '198.51.100.5\n198.51.100.9', '198.51.100.5 & 198.51.100.9', '198.51.100.5/198.51.100.9', '198.51.100.5 , 198.51.100.9', // a dash can be lost in copying
    '198.51.100.5\nto\n198.51.100.9', '198.51.100.5 to 9', '198.51.100.5 and .7', '198.51.100.5, .7', '198.51.100.5, 7', '198.51.100.5, and the next ten', '198.51.100.5. And the next ten.', '198.51.100.5 and above', '198.51.100.5+',
    '198.51.100.0 / 28', '198.51.100.0 /28', '198.51.100.0/ 28', '198.51.100.0 slash 28', '198.51.100.0 with mask 255.255.255.240', '198.51.100.0 255.255.255.240', 'the block 198.51.100.0', '198.51.100.0/28-ish',
    '198.51.100.*', '198.51.100.x', '198.51.100.#', '198.51.100.0-255', '198.51.100.[5-9]', '198.51.100', '198.51.100.', '198.51.*.*', '198.51.x.x', '198.x.x.x', 'the .7 machine', '192.168 network', '10/8',
    '\uff11\uff19\uff18.51.100.5 - \uff11\uff19\uff18.51.100.9', '198\u300251\u3002100\u3002200 or so', '198.51.\u00ad100.200 up', '198 . 51 . 100 . 7', '198[.]51[.]100[.]7', '0xC6336407', '3325256711', 'hxxp://198.51.100.200',
    '2001:db8::5 - 2001:db8::9', '2001:db8::5 to 2001:db8::9', '2001:db8::5 to ::9', '2001:db8:0:0:0:0:0:5 and up', '2001:db8:: / 64', '2001:db8::*', 'the 2001:db8 prefix', '[2001:db8::5]-[2001:db8::9]',
    '*.example.org', 'www*.example.org', 'www?.example.org', 'www[1-9].example.org', 'web*', '*web*', 'www1.example.org - www9.example.org', 'www1.example.org to www9.example.org', 'any host of example.org',
    'shop[.]example[.]org', 'shop(dot)example(dot)org', 'shop dot example dot org', 'example.org/admin', 'Keep away from /payments', 'root@pay.example.org',
  ];
  for (const text of spellings) {
    for (const sentence of [text, `Do not touch ${text}.`]) {
      assert.deepEqual(inWords(sentence), ['scope-not-clear'], sentence);
      // The two ends written as exclusions say nothing of what lies between them.
      assert.deepEqual(inWords(sentence, ['address:198.51.100.5', 'address:198.51.100.9', 'address:198.51.100.0', 'address:2001:db8::5', 'address:2001:db8::9'], undefined, undefined, ANSWERED), ['scope-not-clear'], `${sentence}, with its ends excluded`);
    }
  }
  for (const text of ['www1.example.org - www9.example.org', 'www1.example.org to www9.example.org', 'www1.example.org ... www9.example.org']) {
    assert.deepEqual(inWords(text, ['host:www1.example.org', 'host:www9.example.org'], 'www5.example.org', ['www5.example.org']), ['scope-not-clear'], text);
  }
  const whole = { auths: [auth({ inScope: BLOCK, prohibited: 'Do not touch 198.51.100.5 - 198.51.100.9.' })], tests: [planned({ activity: 'network-scanning', targets: ['198.51.100.7'] })] };
  assert.equal((await unsure('scope-not-clear', whole)).report.results[0].covered, false);
});

test('a block with no other address does not make its machines one machine', () => {
  const at = (target) => judgeTargets({ inScope: BLOCK, outOfScope: ['address:198.51.100.5'], targets: [target], addresses: ANSWERED }, ip).reasons.map((r) => r.rule);
  assert.deepEqual([at('198.51.100.7'), at('198.51.100.5')], [[], ['target-excluded']]);
});

test('words settle nothing alone: what they name must be in outOfScope too, and be read in one way', () => {
  assert.deepEqual(inWords('Do not touch 198.51.100.200.'), ['scope-not-clear']);
  assert.deepEqual(inWords('Do not touch 198.51.100.200.', ['address:198.51.100.200']), []);
  assert.deepEqual(inWords('Do not touch 198.51.100.200, 198.51.100.201 or pay.example.org.', ['range:198.51.100.200/31', 'host:example.org']), ['same-machine-not-known'], 'only the usual question about a name and an address');
  assert.deepEqual(inWords('Do not touch 198.51.100.200, 198.51.100.202.', ['address:198.51.100.200']), ['scope-not-clear'], 'one of the two is missing');
  assert.deepEqual(inWords('Do not touch 198.51.100.192/28.', ['address:198.51.100.192']), ['scope-not-clear'], 'only a part of it');
  assert.deepEqual(inWords('Non toccare mai gli host 198.51.100.200 e 198.51.100.201', ['range:198.51.100.200/31']), []);
  const web = (words, out) => inWords(words, out, 'https://www.example.org/shop', ['www.example.org']);
  for (const out of ['path:/admin', 'path:https://www.example.org/admin']) assert.deepEqual(web('Never https://www.example.org/admin/users.', [out]), [], out);
  for (const out of ['path:/adm', 'path:https://pay.example.org/admin']) assert.deepEqual(web('Never https://www.example.org/admin/users.', [out]), ['scope-not-clear'], out);
  assert.deepEqual(web('Never pay.example.org.', ['host:pay.example.org']), []);
  // A certain hit is a refusal, also when the words around it cannot be read.
  for (const text of ['198.51.100.7 - 198.51.100.9', 'the block 198.51.100.0/28', 'nothing except 198.51.100.7']) assert.deepEqual(inWords(text), ['target-excluded'], text);
});

test('a permission lasts at most 366 days, and a longer one is a doubt', async () => {
  const lasting = (validTo) => ({ auths: [auth({ validFrom: '2027-01-11T08:00:00Z', validTo })] });
  assert.equal((await check(lasting('2028-01-12T08:00:00Z'))).code, 0);
  for (const validTo of ['2028-01-12T08:00:01Z', '2097-01-15T17:00:00Z']) {
    const r = await unsure('permission-too-long', lasting(validTo));
    assert.match(r.report.results[0].reasons[0].message, /366 days/);
  }
});

test('a sentence gives up every name and address in it, and no ordinary word', () => {
  const rows = [
    ['Not 10.0.0.0/8, [2001:db8::1], 2001:db8::5. Nor ::1!', ['10.0.0.0/8', '[2001:db8::1]', '2001:db8::5', '::1']],
    ['PAY.example.com:8443 and pay.example.com/admin', ['PAY.example.com:8443', 'pay.example.com/admin']],
    ['b\u00fccher.example, \u043f\u0440\u0438\u043c\u0435\u0440.\u0440\u0444, shop.xn--p1ai', ['b\u00fccher.example', '\u043f\u0440\u0438\u043c\u0435\u0440.\u0440\u0444', 'shop.xn--p1ai']],
    ['No more than 2.5 requests/second, e.g. at 22:00, i.e. late. Ask ada@example.com. Perch\u00e9? Cos\u00ec.', []],
  ];
  for (const [sentence, found] of rows) assert.deepEqual(systemsIn(sentence), found, sentence);
});

test('an empty document signs nothing, and only a named tester runs the test', async () => {
  await refused('document-empty', { auths: [auth({ document: { path: DOC, sha256: sha('') } })], files: { [DOC]: '' } });
  await refused('tester-not-named', { tests: [planned({ tester: 'Mallory Example' })] });
  assert.equal((await check({ auths: [auth({ testers: ['Mallory Example'] })], tests: [planned({ tester: 'mallory  example' })] })).code, 0);
});

test('the stop rule, the emergency contact, the prohibitions and the exclusions are printed, also with --json', async () => {
  const { report } = await check();
  assert.deepEqual(report.results[0].respect, {
    stopWhen: 'A service stops answering, or real customer data appears.', emergencyContact: 'Grace Example', emergencyReach: 'oncall@example.com',
    prohibited: 'Nothing that can stop a service, no message to real customers.', outOfScope: AUTH.example[0].outOfScope,
  });
  let text = '';
  await run(['--root', project()], { now: BEFORE, out: (s) => { text += s; } });
  for (const line of [/stop at once when: A service stops/, /if something breaks call Grace Example/, /forbidden in words.*: Nothing that can stop/, /not to be touched: address:192\.0\.2\.10/]) assert.match(text, line);
  const open = await check({ auths: [auth({ outOfScope: undefined, prohibited: undefined })] });
  assert.equal(open.report.results[0].respect.prohibited, null);
  assert.match(open.report.results[0].notes.join(), /Nothing is written as out of scope/);
});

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

const judge = (inScope, outOfScope, target, more = {}) => judgeTargets({ inScope, outOfScope, targets: [target], ...more }, ip).reasons.map((r) => r.rule);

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
    [['192.0.2.0/24'], ['address:192.0.2.10'], '192.0.2.10'], [['192.0.2.0/24'], ['address: 192.0.2.10'], '192.0.2.0/28'],
    [['192.0.2.0/24'], ['range:192.0.2.8/29'], 'http://192.0.2.10/'],
    [['a.example.com'], ['path:https://a.example.com/admin'], 'http://a.example.com:8080/ADMIN/users'],
    [['a.example.com'], ['path:https://a.example.com/admin/'], 'https://a.example.com/admin'],
    [['a.example.com'], ['path:https://a.example.com/admin'], 'https://a.example.com/admin./x'],
    [['a.example.com'], ['path:https://a.example.com/admin'], 'a.example.com'],
    [['https://a.example.com'], ['path:https://a.example.com/admin'], 'https://a.example.com/'],
    [['a.example.com'], ['host:a.example.com'], 'https://a.example.com/x'],
    [['192.0.2.0/24'], ['path:http://192.0.2.10/admin'], '192.0.2.0/24'],
    // The case of the review: a path in words, on whatever web target.
    [['a.example.com'], ['path:/payments'], 'https://a.example.com/payments'], [['a.example.com'], ['path:/payments'], 'https://a.example.com/'],
    [['a.example.com'], ['path:/payments'], 'a.example.com'],
    // An excluded name takes the names below it along.
    [['www.example.com'], ['host:example.com'], 'www.example.com'], [['www.example.com'], ['path:https://example.com/admin'], 'https://www.example.com/admin'],
  ];
  for (const [scope, out, target] of cases) assert.deepEqual(judge(scope, out, target), ['target-excluded'], `${target} against ${out}`);
  assert.deepEqual(judge(['a.example.com'], ['path:https://a.example.com/admin'], 'https://a.example.com/administration'), []);
  assert.deepEqual(judge(['a.example.com'], ['path:/payments'], 'https://a.example.com/shop'), []);
  assert.deepEqual(judge(['example.com'], ['host:www.example.com', 'host:other-example.com'], 'example.com'), []);
});

test('an excluded path does not stop a scan of ports, and the person is told', () => {
  const scan = (activity) => judgeTargets({ inScope: ['192.0.2.0/28'], outOfScope: ['path:/payments'], targets: ['192.0.2.0/28'], activity }, ip);
  assert.deepEqual(scan('network-scanning').reasons, []);
  assert.match(scan('network-scanning').notes.join(), /must send none/);
  for (const activity of ['web-scanning', 'credential-testing', 'exploitation', 'post-exploitation']) assert.equal(scan(activity).reasons[0].rule, 'target-excluded', activity);
});

test('an exclusion says what it is, and is written that way', () => {
  const wrong = [
    'payments', '192.0.2.10', 'a.example.com', 'https://a.example.com/admin', 'name:a.example.com', 'host:', 'host:payments', 'host:192.0.2.10', 'host:https://a.example.com/',
    'address:192.0.2.8/29', 'address:a.example.com', 'range:192.0.2.10', 'range:192.0.2.1-20', 'path:payments', 'path:a.example.com', 'path:/a/../b', 'path:/%61', 'path:/a?b=1', 'path:/a*', 'path:https://a.example.com/x?y=1',
  ];
  for (const x of wrong) assert.deepEqual(judge(['192.0.2.0/24'], [x], '192.0.2.1'), ['scope-not-clear'], x);
});

test('what can be read in two ways answers 2, as a target and as a scope', async () => {
  const odd = [
    // Hosts that a reader turns into another address: decimal, octal, hexadecimal, short, percent-encoded, with a user part.
    'http://192.0.2.010/', 'http://3221225985/', 'http://0xC0.0.2.1/', 'http://0xc0000201/', 'http://192.0.513/', 'http://192.0.2.1%30/', 'https://a%2eexample.com/', 'http://192.0.2.1@a.example.com/',
    'http://192.0.2.10./', 'http://a.example.com:/', 'http://[::ffff:192.0.2.1]/', 'http://[2002:c000:20a::1]/', '2002:c000:20a::1', '2002::/16', 'intranet', 'http://localhost:3000/',
    'https://a.example.com/%c0%ae%c0%ae/admin', 'https://a.example.com/%ef%bc%8e%ef%bc%8e/admin',
    '*.example.com', '192.0.2.1-20', '192.0.2.*', '192.0.2.5/24', '0.0.0.0/0', '::/0', '0.0.0.0/1', '128.0.0.0/1', '64.0.0.0/3', '2000::/3', '010.0.0.1', '3221225985', '0x7f000001', '127.1',
    '::ffff:192.0.2.1', '64:ff9b::192.0.2.1', 'example.com:8443', 'ftp://example.com/', 'https://user@example.com/', 'example.com, example.org',
    'https://a.example.com/app/../admin', 'https://a.example.com/app/%2e%2e/admin', 'https://a.example.com/%61dmin', 'https://a.example.com/app//x',
    'https://a.example.com/app/..;/admin', 'https://a.example.com\\admin', 'ex\u0430mple.com', 'the test server', 'https://', '-example.com',
  ];
  for (const text of odd) {
    assert.ok(parseTarget(text, ip).unclear, `${text} must not be read as one thing`);
    assert.ok(judge(['192.0.2.0/24', 'a.example.com'], [], text).includes('target-not-clear'), text);
    assert.ok(judge([text], [], '192.0.2.1').includes('scope-not-clear'), text);
    for (const kind of ['host', 'address', 'range', 'path']) assert.ok(judge(['192.0.2.0/24'], [`${kind}:${text}`], '192.0.2.1').includes('scope-not-clear'), `an exclusion nobody can read: ${kind}:${text}`);
  }
  assert.deepEqual(judge(['https://a.example.com/app?x=1'], [], 'https://a.example.com/app'), ['scope-not-clear', 'target-not-in-scope']);
  assert.deepEqual(judge(['a.example.com'], [], 'https://a.example.com/caf%C3%A9'), [], 'an accent is not a doubt');
  await unsure('target-not-clear', { auths: [auth({ inScope: ['192.0.2.0/24'] })], tests: [planned({ targets: ['http://192.0.2.010/'] })] });
  await unsure('scope-not-clear', { auths: [auth({ outOfScope: ['payments'] })] });
});

test('a name and an excluded address answer 2 until the reply of the owner is recorded', async () => {
  const base = { inScope: ['a.example.com'], outOfScope: ['address:192.0.2.10'], addresses: undefined };
  const tests = [planned({ targets: ['https://a.example.com/x'] })];
  const asked = await unsure('same-machine-not-known', { auths: [auth(base)], tests });
  assert.match(asked.text, /Ask the owner and record the reply in addresses/);
  const told = await check({ auths: [auth({ ...base, addresses: ['a.example.com = 192.0.2.3, 2001:db8::3'] })], tests });
  assert.equal(told.code, 0, told.text);
  assert.match(told.report.results[0].notes.join(), /Addresses as stated by Ada Example/);
  assert.doesNotMatch(told.report.results[0].notes.join(), /signs the permission and does the test/);
  const own = await check({ auths: [auth({ ...base, addresses: ['a.example.com = 192.0.2.3'], authoriser: tests[0].tester })], tests });
  assert.match(own.report.results[0].notes.join(), /signs the permission and does the test/);
  await refused('target-excluded', { auths: [auth({ ...base, addresses: ['a.example.com = 192.0.2.10'] })], tests });
  for (const field of ['addressesConfirmedBy', 'addressesReply']) await refused('addresses-without-reply', { auths: [auth({ ...base, addresses: ['a.example.com = 192.0.2.3'], [field]: undefined })], tests });
  await unsure('scope-not-clear', { auths: [auth({ ...base, addresses: ['a.example.com = 192.0.2.3', 'b.example.com is elsewhere'] })], tests });
});

test('what cannot be compared is a doubt in every direction, and the reply settles it', () => {
  const [name, four, six] = ['a.example.com', '192.0.2.0/28', '2001:db8::/64'];
  const cases = [
    // [scope and target, exclusion, a reply that keeps them apart, a reply that joins them]
    [name, 'address:192.0.2.10', 'a.example.com = 192.0.2.3', 'a.example.com = 192.0.2.8/29'],
    [four, 'host:b.example.com', 'b.example.com = 198.51.100.1', 'b.example.com = 192.0.2.3'],
    [four, 'path:https://b.example.com/admin', 'b.example.com = 198.51.100.1', 'b.example.com = 192.0.2.3'],
    [six, 'address:198.51.100.10', '2001:db8::/64 = none', '2001:db8::/48 = 198.51.100.0/24'],
    [four, 'address:2001:db8::7', '2001:db8::7 = none', '2001:DB8::7 = 192.0.2.5'],
  ];
  for (const [target, out, apart, joined] of cases) {
    const at = (addresses) => judge([target], [out], target, { addresses });
    assert.deepEqual(at([]), ['same-machine-not-known'], `${target}, ${out}`);
    assert.deepEqual(at([apart]), [], `${apart}`);
    assert.deepEqual(at([joined]), ['target-excluded'], `${joined}`);
    assert.deepEqual(at(['c.example.com = 192.0.2.99']), ['same-machine-not-known'], 'a reply about something else');
  }
  // The reply itself says that the excluded machine is inside the target, in one step or through others.
  const through = [
    ['2001:db8::/64', 'host:pay.example.org', ['pay.example.org = 198.51.100.10', '2001:db8::3 = 198.51.100.10']],
    ['192.0.2.0/24', 'host:pay.example.org', ['pay.example.org = 2001:db8::9', '192.0.2.7 = 2001:db8::9']],
    ['www.example.org', 'address:2001:db8::7', ['www.example.org = 198.51.100.5', '198.51.100.5 = 2001:db8::7']],
    ['www.example.org', 'address:203.0.113.9', ['203.0.113.9 = 2001:db8::7', 'www.example.org = 198.51.100.5', '198.51.100.5 = 2001:db8::7']],
    ['192.0.2.0/24', 'host:example.org', ['example.org = 198.51.100.1', 'www.example.org = 192.0.2.3']],
    ['www.example.org', 'host:pay.example.com', ['www.example.org = 192.0.2.3', '192.0.2.3 = 192.0.2.4', 'pay.example.com = 192.0.2.4']],
  ];
  for (const [target, out, addresses] of through) for (const order of [addresses, [...addresses].reverse()]) assert.deepEqual(judge([target], [out], target, { addresses: order }), ['target-excluded'], `${target}, ${out}`);
  assert.deepEqual(judge([six], ['address:198.51.100.99'], six, { addresses: ['2001:db8::3 = 198.51.100.10'] }), ['same-machine-not-known'], 'a reply about one address of the block');
  // Two names: apart by default with a note, and joined when the owner says they share an address.
  const two = (addresses) => judgeTargets({ inScope: [name], outOfScope: ['host:b.example.com'], targets: [name], addresses }, ip);
  assert.deepEqual(two([]).reasons, []);
  assert.match(two([]).notes.join(), /Two different names are taken as two different systems/);
  assert.equal(two(['a.example.com = 192.0.2.3', 'b.example.com = 192.0.2.3']).reasons[0].rule, 'target-excluded');
  assert.deepEqual(judge([name], ['path:http://192.0.2.10/admin'], 'https://a.example.com/shop'), [], 'different pages, whatever the machine');
  for (const reply of ['a.example.com = none', 'a.example.com =', '= 192.0.2.3', 'a.example.com = b.example.com', 'https://a.example.com/ = 192.0.2.3', 'a.example.com = 010.0.0.1']) {
    assert.deepEqual(judge([name], [], name, { addresses: [reply] }), ['scope-not-clear'], reply);
  }
});

test('an excluded path stops the same path in capital letters, also with accents', () => {
  const scope = ['https://a.example.com/'];
  assert.deepEqual(judge(scope, ['path:/caf%C3%A9'], 'https://a.example.com/CAF%C3%89/menu'), ['target-excluded']);
  assert.deepEqual(judge(scope, ['path:/caf%C3%A9'], 'https://a.example.com/cafe'), []);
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
  const [validFrom, validTo] = [-30, 30].map((d) => new Date(Date.now() + d * 86_400_000).toISOString());
  const wide = auth({ signedOn: '2020-01-01', validFrom, validTo, allowedHours: '00:00-24:00', allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], emergencyReach: 'one\nline' });
  const [startsAt, endsAt] = [1, 2].map((h) => new Date(Date.now() + h * 3_600_000).toISOString());
  const yes = spawn(['--root', project({ auths: [wide], tests: [planned({ startsAt, endsAt })] })]);
  assert.equal(yes.status, 0, yes.stdout + yes.stderr);
  assert.match(yes.stdout, /if something breaks call Grace Example, one\\nline/);
});

test('the kernel is found on PATH when the plugins are installed apart, and its absence is an error', async () => {
  const bin = path.resolve(PLUGIN, '..', 'emberdoor-core', 'bin');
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
