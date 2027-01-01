/** Vulnerability triage (ROADMAP M37). Every CVE number, score and list below is invented for the test. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

import { loadSchema, validate } from '../../emberdoor-core/lib/emberdoor.mjs';
import { run } from '../scripts/triage-vulnerabilities.mjs';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMAS = path.resolve(PLUGIN, '..', 'emberdoor-core', 'schemas');
const shipped = (id) => JSON.parse(fs.readFileSync(path.join(PLUGIN, 'registers', `${id}.json`), 'utf8'));
const D = shipped('vulnerabilities');
const NOW = new Date('2026-12-24T12:00:00Z');
const made = [];
after(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

const reachable = (change = {}) => JSON.parse(JSON.stringify({ ...D.example[0], reachabilityEvidence: 'fw.txt', ...change }));
const unreachable = (change = {}) => JSON.parse(JSON.stringify({ ...D.example[1], reportedBy: 'report.json', ...change }));
const unknown = (change = {}) => ({ id: 'vuln-3', vulnerability: 'CVE-2099-0003', asset: 'web host', class: 'host', component: 'example-service 5', reportedBy: 'report.json', reachability: 'not-determined', state: 'open', owner: 'Ada Example', due: '2027-01-10', ...change });

const entry = (cveID, more = {}) => ({ cveID, vendorProject: 'Example', product: 'Example', vulnerabilityName: 'Example', dateAdded: '2026-12-01', shortDescription: 'x', requiredAction: 'x', dueDate: '2026-12-22', knownRansomwareCampaignUse: 'Unknown', ...more });
const kevFile = (list = [entry('CVE-2099-0001')], more = {}) => ({ catalogVersion: '2026.12.22', dateReleased: '2026-12-22T15:00:00.000Z', count: list.length, vulnerabilities: list, ...more });
const EPSS = '#model_version:v1,score_date:2026-12-24T00:00:00+0000\ncve,epss,percentile\nCVE-2099-0001,0.42,0.97\nCVE-2099-0002,0.0004,0.12\nCVE-2099-0009,0.1,0.9\n';
const copies = (change = {}) => ['kev', 'epss'].map((list) => ({
  id: list, list, file: { kev: 'kev.json', epss: 'epss.csv.gz' }[list], source: { title: list, url: 'https://example.com/', checkedOn: '2026-12-24' }, downloadedOn: '2026-12-24', expires: '2026-12-31', ...(change[list] ?? {}),
}));

/** `epss` is the text of the list and is packed here, as it is published. A Buffer is written as it is. */
function project({ rows = [reachable(), unreachable(), unknown()], snapshots = copies(), kev = kevFile(), epss = EPSS, files = {} } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vuln-'));
  made.push(root);
  const all = {
    'fw.txt': 'allow any 443', 'report.json': '{}',
    ...(kev === null ? {} : { 'kev.json': kev }), 'epss.csv.gz': Buffer.isBuffer(epss) ? epss : gzipSync(epss),
    ...(rows ? { '.emberdoor/registers/vulnerabilities.json': { register: 'vulnerabilities', rows } } : {}),
    ...(snapshots ? { '.emberdoor/registers/vulnerability-snapshots.json': { register: 'vulnerability-snapshots', rows: snapshots } } : {}),
    ...files,
  };
  for (const [rel, body] of Object.entries(all)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
  }
  return root;
}
async function check(setup, { now = NOW, json = true } = {}) {
  let text = '';
  const code = await run(['--root', project(setup), ...(json ? ['--json'] : [])], { now, out: (s) => { text += s; } });
  return { code, text, ...(json && text.startsWith('{') ? { report: JSON.parse(text) } : {}) };
}
const ids = (group) => group.map((e) => e.row.id);
const rulesOf = (r) => [...new Set(r.report.findings.map((f) => f.rule))].sort();

test('reachable, not determined and not reachable are three groups, each row in one', async () => {
  const r = await check();
  assert.equal(r.code, 0, r.text);
  const { groups } = r.report;
  assert.deepEqual([ids(groups.reachable), ids(groups.undetermined), ids(groups.unreachable)], [['vuln-1'], ['vuln-3'], ['vuln-2']]);
});

test('an answer needs evidence, a day, and for "not reachable" a reason and a day to look again', async () => {
  for (const field of ['reachabilityEvidence', 'reachabilityCheckedOn']) {
    for (const row of [reachable, unreachable]) assert.deepEqual(rulesOf(await check({ rows: [row({ [field]: undefined })] })), ['answer-without-evidence'], field);
  }
  for (const field of ['notReachableBecause', 'reviewBy']) assert.deepEqual(rulesOf(await check({ rows: [unreachable({ [field]: undefined })] })), ['unreachable-without-reason'], field);
});

test('"not reachable" with evidence that is missing, gone or too old is counted as not determined', async () => {
  const cases = [{ reachabilityEvidence: undefined }, { reachabilityEvidence: 'deleted.txt' }, { reachabilityEvidence: { path: 'fw.txt', sha256: 'a'.repeat(64) } }, { reviewBy: '2026-12-23' }, { notReachableBecause: undefined }, { reachabilityCheckedOn: undefined }];
  for (const change of cases) {
    const r = await check({ rows: [unreachable(change)] });
    assert.equal(r.code, 1, JSON.stringify(change));
    assert.deepEqual([ids(r.report.groups.undetermined), ids(r.report.groups.unreachable)], [['vuln-2'], []], JSON.stringify(change));
  }
});

test('an old "not reachable" counts for nothing also when somebody accepted the risk', async () => {
  const accepted = { state: 'accepted', acceptedBy: 'Ada Example', acceptedUntil: '2027-02-01', notes: 'replaced in January' };
  const kev = kevFile([entry('CVE-2099-0002', { knownRansomwareCampaignUse: 'Known' })]);
  assert.deepEqual((await check({ rows: [unreachable(accepted)], kev })).code, 0);
  const old = await check({ rows: [unreachable({ ...accepted, reviewBy: '2020-01-01' })], kev });
  assert.equal(old.code, 1);
  assert.deepEqual(rulesOf(old), ['exploited-and-nobody-looked', 'unreachable-review-overdue']);
  assert.deepEqual(ids(old.report.groups.undetermined), ['vuln-2']);
});

test('a row that cannot be read stops the comparison, and gives no groups', async () => {
  for (const change of [{ reachability: 'maybe' }, { vulnerability: undefined }]) {
    const r = await check({ rows: [reachable(), unreachable(change)] });
    assert.deepEqual([r.code, r.report.groups, r.report.findingV1], [1, null, []]);
  }
  assert.match((await check({ rows: [unreachable({ reachability: 'maybe' })] }, { json: false })).text, /No groups: a row holds a value that cannot be read/);
});

test('two rows for one problem are found also in other letters, and when they disagree "not reachable" does not count', async () => {
  const twin = (change) => reachable({ id: 'vuln-9', vulnerability: 'cve-2099-0002', asset: 'WEB host', component: 'example-lib 3.4', ...change });
  const r = await check({ rows: [unreachable(), twin()] });
  assert.equal(r.code, 1);
  assert.deepEqual(rulesOf(r), ['reported-twice']);
  assert.deepEqual([ids(r.report.groups.undetermined), ids(r.report.groups.unreachable)], [['vuln-2'], []]);
  assert.deepEqual((await check({ rows: [unreachable(), twin({ vulnerability: 'CVE-2099-0002', asset: 'web host' })] })).report.findings.map((f) => f.rule), ['reported-twice'], 'said once');
});

test('what looks like a CVE number and is not one is a finding, and small letters are the same number', async () => {
  for (const vulnerability of ['CVE-2099-0001.', '2099-0001', 'CVE-2099-00001', 'CVE-2099-001', 'CVE_2099_0001', 'CVE2099-0001', 'CEV-2099-0001', 'VCE-2099-0001']) {
    assert.deepEqual(rulesOf(await check({ rows: [reachable({ vulnerability })] })), ['not-a-cve-number'], vulnerability);
  }
  const small = await check({ rows: [reachable({ vulnerability: 'cve-2099-0001' })] });
  assert.equal(small.code, 0);
  const { kev, epss } = small.report.groups.reachable[0].exploitation;
  assert.deepEqual([kev, epss?.probability], ['listed', 0.42]);
  assert.equal((await check({ rows: [reachable({ vulnerability: 'CVE-2099-10001' })] })).code, 0);
});

test('a severity that says what the list does not, or makes little of a listed one, is a finding', async () => {
  const because = { severityBecause: ['known-exploited'] };
  assert.equal((await check({ rows: [reachable(because)] })).code, 0);
  assert.deepEqual(rulesOf(await check({ rows: [reachable({ ...because, vulnerability: 'CVE-2099-0002' })] })), ['not-on-the-list']);
  assert.deepEqual(rulesOf(await check({ rows: [reachable({ severity: 'info' })] })), ['exploited-and-only-info']);
});

test('nobody has looked yet is allowed with a person and a day, and not once the day has passed', async () => {
  assert.equal((await check({ rows: [unknown()] })).code, 0);
  assert.deepEqual(rulesOf(await check({ rows: [unknown({ owner: undefined })] })), ['nobody-has-it']);
  assert.deepEqual(rulesOf(await check({ rows: [unknown({ due: '2026-12-23' })] })), ['overdue']);
  assert.deepEqual(rulesOf(await check({ rows: [unknown({ state: 'not-affected' })] })), ['not-affected-without-answer']);
});

test('known to be exploited and nobody looked is a finding, also when the old answer has no evidence', async () => {
  const kev = kevFile([entry('CVE-2099-0002'), entry('CVE-2099-0003')]);
  assert.deepEqual(rulesOf(await check({ rows: [unknown()], kev })), ['exploited-and-nobody-looked']);
  assert.ok(rulesOf(await check({ rows: [unreachable({ reachabilityEvidence: undefined })], kev })).includes('exploited-and-nobody-looked'));
});

test('a stale copy of either list is 2, and nothing is compared with it', async () => {
  for (const list of ['kev', 'epss']) {
    const r = await check({ snapshots: copies({ [list]: { expires: '2026-12-23' } }) });
    assert.equal(r.code, 2, list);
    assert.match(r.report.unmeasured.join(), /snapshot-expired/);
    assert.equal(r.report.groups, null);
    assert.deepEqual(r.report.findingV1, []);
  }
  assert.equal((await check({ snapshots: copies({ kev: { expires: '2026-12-24' } }) })).code, 0, 'the last day still counts');
});

test('the date inside a list counts, not the day of its download: more than seven days is 2', async () => {
  const kevOf = (day) => ({ kev: kevFile(undefined, { dateReleased: `${day}T15:00:00Z` }) });
  const epssOf = (day) => ({ epss: EPSS.replace('2026-12-24', day) });
  for (const [name, of] of Object.entries({ kev: kevOf, epss: epssOf })) {
    assert.equal((await check(of('2026-12-17'))).code, 0, `${name}: seven days`);
    for (const day of ['2026-12-16', '2021-01-01', '2019-01-01']) {
      const r = await check(of(day));
      assert.equal(r.code, 2, `${name} ${day}`);
      assert.match(r.report.unmeasured.join(), /download a fresh copy/);
      assert.equal(r.report.groups, null);
    }
  }
  // A copy trusted for decades does not live longer than its list.
  const later = await check({ snapshots: copies({ kev: { expires: '2099-01-01' }, epss: { expires: '2099-01-01' } }) }, { now: new Date('2031-06-01T12:00:00Z') });
  assert.equal(later.code, 1, 'the rows themselves are past their day');
  assert.match(later.report.unmeasured.join(), /download a fresh copy/);
  const set = (vulnerabilityLists) => ({ files: { '.emberdoor/config.json': { security: { vulnerabilityLists } } } });
  assert.equal((await check({ ...kevOf('2026-12-10'), ...set({ maxKevAgeDays: 14 }) })).code, 0, 'the limit is a setting');
  assert.equal((await check({ ...kevOf('2026-12-22'), ...set({ maxKevAgeDays: 1 }) })).code, 2);
  assert.equal((await check({ ...epssOf('2026-12-22'), ...set({ maxEpssAgeDays: 1 }) })).code, 2);
  for (const wrong of ['14', -1, {}]) assert.equal((await check(set({ maxKevAgeDays: wrong }))).code, 2, JSON.stringify(wrong));
});

test('the example of the lists is expired, so nobody starts from a copy that is trusted', () => {
  for (const row of shipped('vulnerability-snapshots').example) {
    assert.equal(row.expires, row.downloadedOn, row.id);
    assert.match(row.notes, /expired on purpose: download a fresh copy/);
  }
});

test('an absent, cut, unreadable or misdated list is 2', async () => {
  const cases = {
    'no register of copies': { snapshots: null }, 'one list only': { snapshots: [copies()[0]] }, 'the file is gone': { kev: null },
    'kev not JSON': { kev: '{ "vulnerabilities": [' }, 'kev cut': { kev: kevFile(undefined, { count: 9 }) }, 'kev empty': { kev: kevFile([]) },
    'kev from after its download': { kev: kevFile(undefined, { dateReleased: '2026-12-30T00:00:00Z' }) },
    'kev with no date': { kev: kevFile(undefined, { dateReleased: undefined }) }, 'kev with an impossible date': { kev: kevFile(undefined, { dateReleased: '2026-99-99' }) },
    'kev entry with no number': { kev: kevFile([entry('CVE-2099-0001'), entry('')]) }, 'kev entry with no day': { kev: kevFile([entry('CVE-2099-0001', { dateAdded: '' })]) },
    'epss with no date': { epss: EPSS.replace(/^#.*\n/, '') }, 'epss unpacked': { epss: Buffer.from(EPSS) }, 'epss packed and cut': { epss: gzipSync(EPSS).subarray(0, -9) },
    'epss with other columns': { epss: 'a,b,c\n1,2,3\n' }, 'epss with no rows': { epss: 'cve,epss,percentile\n' },
    'epss cut in its last line': { epss: `${EPSS}CVE-2099-0010,0.` }, 'epss with two scores for one number': { epss: `${EPSS}CVE-2099-0001,0.01,0.5\nCVE-2099-0011,0.1,0.9\n` }, 'epss out of range': { epss: EPSS.replace('0.42', '42') },
    'epss is a web page': { epss: '<html></html>\n<p>no</p>\n' }, 'no rows': { rows: [] }, 'no register': { rows: null },
  };
  for (const [name, setup] of Object.entries(cases)) assert.equal((await check(setup)).code, 2, name);
});

test('the packed EPSS file is read as it is downloaded', async () => {
  const r = await check();
  assert.equal(r.code, 0, r.text);
  assert.deepEqual(r.report.groups.reachable[0].exploitation.epss, { probability: 0.42, percentile: 0.97 });
});

test('probability and percentile carry their own names, and absence from a list is said as such', async () => {
  const { text } = await check({ rows: [reachable(), unknown()] }, { json: false });
  assert.match(text, /EPSS probability 42\.0%, percentile 97\.0%/);
  assert.match(text, /on the KEV list since 2026-12-01/);
  assert.match(text, /not on the saved KEV list; no EPSS score/);
  const other = await check({ rows: [reachable({ vulnerability: 'EXAMPLE-SA-7' })] }, { json: false });
  assert.match(other.text, /no CVE number, so the lists cannot be asked/);
});

test('the lines of a vulnerability stand under it', async () => {
  const { text } = await check({ rows: [reachable()] }, { json: false });
  assert.match(text, /^ {2}\S/m);
  assert.match(text, /^ {6}on the KEV list since/m);
});

test('a score with no suffix is reported as CVSS-B and never as a risk rating', async () => {
  const setup = { rows: [reachable({ cvssNomenclature: undefined })] };
  assert.deepEqual((await check(setup)).report.groups.reachable[0].cvss, { score: 9.1, nomenclature: 'CVSS-B', assumed: true, version: '4.0' });
  const { text } = await check(setup, { json: false });
  assert.match(text, /CVSS-B 9\.1 \(version 4\.0\), read as Base because it does not say/);
  assert.match(text, /A CVSS score describes a vulnerability and is not a risk rating/);
  assert.match((await check({ rows: [reachable({ cvssNomenclature: 'CVSS-BTE' })] }, { json: false })).text, /CVSS-BTE 9\.1/);
});

test('finding.v1 severity is never derived from CVSS alone', async () => {
  const { schema } = loadSchema('finding.v1', SCHEMAS);
  const severities = new Set();
  for (const cvssScore of [0, 5, 10, undefined]) {
    const r = await check({ rows: [reachable({ severity: 'low', severityBecause: ['control-in-place'], cvssScore })] });
    assert.equal(r.code, 0, r.text);
    const [finding] = r.report.findingV1;
    assert.deepEqual(validate(schema, finding, { schemaDir: SCHEMAS }), [], JSON.stringify(finding));
    severities.add(finding.severity);
  }
  assert.deepEqual([...severities], ['low'], 'the score moves nothing');
  // A score and nothing else gives no severity and no finding, and "cvss" is not a reason anybody can write.
  const alone = await check({ rows: [reachable({ cvssScore: 10, severity: undefined, severityBecause: undefined })] });
  assert.deepEqual([alone.code, alone.report.findingV1], [1, []]);
  const unsaid = await check({ rows: [reachable({ cvssScore: 10, severityBecause: undefined })] });
  assert.deepEqual([rulesOf(unsaid), unsaid.report.findingV1], [['severity-without-reason'], []]);
  assert.equal((await check({ rows: [reachable({ severityBecause: ['cvss'] })] })).code, 1);
  assert.ok(!D.fields.severityBecause.of.values.some((v) => /cvss|score/i.test(v)));
});

test('the order is exploitation and exposure, never the CVSS score', async () => {
  const make = (n, change) => reachable({ id: `v-${n}`, vulnerability: `CVE-2099-000${n}`, ...change });
  const rows = [
    make(5, { cvssScore: 10, publiclyExposed: false }), make(2, { cvssScore: 5, publiclyExposed: true }),
    make(9, { cvssScore: 4, publiclyExposed: true }), make(1, { cvssScore: 2, publiclyExposed: false }),
  ];
  assert.deepEqual(ids((await check({ rows })).report.groups.reachable), ['v-1', 'v-9', 'v-2', 'v-5']);
  // Exposure goes before a higher probability, and no score goes before a low one.
  const exposed = [make(9, { publiclyExposed: false }), make(2, { publiclyExposed: true })];
  assert.deepEqual(ids((await check({ rows: exposed })).report.groups.reachable), ['v-2', 'v-9']);
  const unscored = [make(9, { publiclyExposed: true }), make(5, { publiclyExposed: true })];
  assert.deepEqual(ids((await check({ rows: unscored })).report.groups.reachable), ['v-5', 'v-9']);
});

test('the answer says how old each list may be', async () => {
  assert.match((await check({}, { json: false })).text, /KEV copy: .*at most 7 days old/);
});

test('"not reachable" and "nobody knows" print the exposure of the machine beside them', async () => {
  const line = async (row) => (await check({ rows: [row] }, { json: false })).text;
  assert.match(await line(unreachable({ publiclyExposed: true })), /vulnerable_code_not_in_execute_path.*\n.*publicly exposed: yes/);
  assert.match(await line(unreachable({ publiclyExposed: false })), /publicly exposed: no\b(?!t)/);
  assert.match(await line(unreachable()), /publicly exposed: not recorded/);
  assert.match(await line(unknown({ publiclyExposed: true })), /publicly exposed: yes/);
});

test('use in ransomware is said, and only for a list entry that says so', async () => {
  const text = async (use) => (await check({ rows: [reachable()], kev: kevFile([entry('CVE-2099-0001', { knownRansomwareCampaignUse: use })]) }, { json: false })).text;
  assert.match(await text('Known'), /used in ransomware campaigns/);
  assert.doesNotMatch(await text('Unknown'), /ransomware/);
});

test('finding.v1 is made only for what is open and complete', async () => {
  const accepted = { state: 'accepted', acceptedBy: 'Ada Example', acceptedUntil: '2027-02-01', notes: 'replaced in January' };
  const count = async (change) => (await check({ rows: [reachable(change)] })).report.findingV1.length;
  assert.deepEqual([await count({}), await count(accepted), await count({ owner: undefined })], [1, 0, 0]);
});

test('what is reachable needs its factors, and a decision to live with it needs a person, a reason and an end', async () => {
  for (const field of ['publiclyExposed', 'automatable', 'technicalImpact', 'whatCouldHappen', 'severity']) {
    assert.ok(rulesOf(await check({ rows: [reachable({ [field]: undefined })] })).includes('reachable-without-factors'), field);
  }
  const accepted = { state: 'accepted', acceptedBy: 'Ada Example', acceptedUntil: '2027-02-01', notes: 'replaced in January' };
  assert.equal((await check({ rows: [reachable(accepted)] })).code, 0);
  for (const field of ['acceptedBy', 'acceptedUntil', 'notes']) assert.deepEqual(rulesOf(await check({ rows: [reachable({ ...accepted, [field]: undefined })] })), ['accepted-by-nobody'], field);
  assert.deepEqual(rulesOf(await check({ rows: [reachable({ ...accepted, acceptedUntil: '2026-12-01' })] })), ['acceptance-ended']);
  assert.deepEqual(rulesOf(await check({ rows: [reachable({ state: 'fixed' })] })), ['done-without-evidence']);
});

test('three classes are triaged here, and code dependencies are not one of them', async () => {
  assert.deepEqual(D.fields.class.values, ['host', 'os-package', 'edge-device']);
  assert.equal((await check({ rows: [reachable({ class: 'dependency' })] })).code, 1);
});

test('the program answers with its exit code', () => {
  const spawn = (args) => spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', 'triage-vulnerabilities.mjs'), ...args], { encoding: 'utf8' });
  assert.equal(spawn(['--root', project({ rows: null })]).status, 2);
  assert.equal(spawn(['--fix']).status, 2);
  const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  const fresh = copies({ kev: { expires: day(2) }, epss: { expires: day(2) } }).map((c) => ({ ...c, downloadedOn: day(-1), source: { ...c.source, checkedOn: day(-1) } }));
  const setup = { rows: [unknown({ due: day(3) })], snapshots: fresh, kev: kevFile(undefined, { dateReleased: `${day(-2)}T00:00:00Z` }), epss: EPSS.replace('2026-12-24', day(-1)) };
  const yes = spawn(['--root', project(setup)]);
  assert.equal(yes.status, 0, yes.stdout + yes.stderr);
  assert.match(yes.stdout, /NOBODY KNOWS YET, treat as reachable: 1/);
});
