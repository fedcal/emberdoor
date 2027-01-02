/** The programme, the cloud posture and the inventory of cryptography (ROADMAP M116). Every name and figure is invented. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

import { validate } from '../../emberdoor-core/lib/emberdoor.mjs';
import { run as posture } from '../scripts/cloud-posture.mjs';
import { run as crypto } from '../scripts/crypto-inventory.mjs';
import { run as programme } from '../scripts/security-programme.mjs';
import { answer, project, rulesOf } from './project.mjs';

const now = new Date('2026-12-31T12:00:00Z');
const risk = (id, probability, impactEur, more = {}) => ({ schema: 'risk.v1', producedBy: 'security-architect', id, title: `Risk ${id}`, category: 'security', probability, impactEur, mitigation: 'x', owner: 'Ada Example', status: 'open', ...more });
const finding = (id, severity, more = {}) => ({ schema: 'finding.v1', producedBy: 'appsec-reviewer', id, severity, title: `Finding ${id}`, summary: 'x', failureScenario: 'x', confidence: 'high', ...more });
const row = (item, rank, more = {}) => ({ id: `p-${item}`, item, from: 'security-architect', rank, decision: 'fix', owner: 'Ada Example', dueOn: '2027-01-31', state: 'open', ...more });
const board = (files, rows) => project(Object.fromEntries(Object.entries(files).map(([f, v]) => [`.emberdoor/blackboard/${f}`, v])), rows ? { 'security-programme': rows } : {});
const ask = (root, more = [], opts = {}) => answer(programme, ['--root', root, ...more], { now, ...opts });

test('the open risks of three departments stand in one order, each with a person and a decision', async () => {
  const root = board({
    'w1/security-architect.json': [risk('R1', 0.5, 100000), risk('R2', 0.1, 900000)], 'w2/supplier.json': risk('S1', 0.2, 50000, { producedBy: 'supply-chain-guardian' }),
    'w2/review.json': { schema: 'review.v1', producedBy: 'appsec-reviewer', findings: [finding('F1', 'critical'), finding('F2', 'low')] }, 'w2/cost.json': risk('C1', 0.9, 900000, { category: 'cost', producedBy: 'finops' }), 'w2/docs.json': finding('D1', 'medium', { producedBy: 'technical-writer', category: 'documentation' }), 'w3/old.json': risk('R9', 1, 1e6, { status: 'closed' }),
  }, [row('R2', 2), row('R1', 3, { rankBecause: 'x' }), row('S1', 4, { from: 'supply-chain-guardian', decision: 'accept', dueOn: undefined, acceptedBy: 'Ada Example', acceptedUntil: '2027-03-31', acceptedBecause: 'The supplier leaves in March.' }), row('F1', 1, { from: 'appsec-reviewer' })]);
  const r = await ask(root);
  // 0.1 x 900000 is more than 0.5 x 100000, so R2 before R1 follows the numbers.
  assert.equal(r.code, 0, r.text);
  assert.deepEqual(r.report.items.map((i) => [i.rank, i.id]), [[1, 'F1'], [2, 'R2'], [3, 'R1'], [4, 'S1'], [null, 'F2']]);
  assert.equal(r.report.otherItems, 2);
  const { text } = await ask(root, [], { json: false });
  assert.ok(text.indexOf('F1') < text.indexOf('R2') && text.indexOf('R2') < text.indexOf('R1'));
  assert.match(text, /accepted until 2027-03-31/);
});

test('what nobody planned, a wrong order, an ended acceptance and a late item are found', async () => {
  const two = { 'w1/a.json': [risk('R1', 0.5, 100000), risk('R2', 0.1, 900000)] };
  const cases = [
    [{ ...two, 'w1/f.json': finding('F1', 'high') }, [row('R2', 1), row('R1', 2)], 'unplanned-finding'], [two, [row('R1', 1)], 'unplanned-risk'], [two, [row('R1', 1), row('R2', 2)], 'order-without-reason'],
    [two, [row('R2', 1), row('R1', 1)], 'two-in-one-place'], [two, [row('R2', 1), row('R1', 2, { decision: 'accept', dueOn: undefined })], 'accepted-by-nobody'],
    [two, [row('R2', 1), row('R1', 2, { decision: 'accept', dueOn: undefined, acceptedBy: 'Ada Example', acceptedUntil: '2026-11-30', acceptedBecause: 'x' })], 'acceptance-ended'],
    [two, [row('R2', 1), row('R1', 2, { dueOn: '2026-12-01' })], 'late'], [two, [row('R2', 1), row('R1', 2, { state: 'done' })], 'done-but-open'], [two, [row('R2', 1), row('R1', 2), row('R7', 3)], 'nothing-open'],
    [{ 'w1/a.json': risk('R1', 0.5, 100000, { exposureEur: 5000 }) }, [row('R1', 1)], 'exposure-wrong'],
  ];
  for (const [files, rows, rule] of cases) { const r = await ask(board(files, rows)); assert.equal(r.code, 1, `${rule} ${r.text}`); assert.deepEqual(rulesOf(r), [rule]); }
});

test('no artifact, no programme, a broken file and two versions of one risk are not clean', async () => {
  assert.equal((await ask(board({}, [row('R1', 1)]))).code, 2);
  assert.equal((await ask(board({ 'w1/a.json': risk('C1', 1, 9, { category: 'cost', producedBy: 'finops' }) }, [row('R1', 1, { state: 'done' })]))).code, 2);
  const none = await ask(board({ 'w1/a.json': [risk('R1', 0.5, 100), risk('R2', 0.5, 900)] }), [], { json: false });
  assert.equal(none.code, 2);
  assert.ok(none.text.indexOf('R2') < none.text.indexOf('R1'), 'the order to begin from');
  assert.equal((await ask(board({ 'w1/a.json': risk('R1', 0.5, 100), 'w1/b.json': '{' }, [row('R1', 1)]))).code, 2);
  const twice = board({ 'w1/a.json': risk('R1', 0.5, 100), 'w2/a.json': risk('R1', 0.6, 100) }, [row('R1', 1)]);
  assert.equal((await ask(twice)).code, 2);
  assert.equal((await ask(twice, ['--wave', 'w2'])).code, 0);
});

test('a critical or high finding is never dropped for its category, its author or its missing category, nor a risk of a security author', async () => {
  for (const more of [{ producedBy: 'code-reviewer', category: 'xss' }, { producedBy: 'code-reviewer', category: undefined }, { producedBy: 'technical-writer', category: 'documentation' }]) {
    for (const severity of ['critical', 'high']) {
      const r = await ask(board({ 'w1/a.json': [risk('R1', 0.5, 100), finding('F1', severity, more)] }, [row('R1', 1)]));
      assert.equal(r.code, 1, r.text);
      assert.deepEqual(rulesOf(r), ['unplanned-finding']);
    }
  }
  assert.deepEqual(rulesOf(await ask(board({ 'w1/a.json': [risk('R1', 0.5, 100), risk('R2', 0.1, 100, { category: 'compliance' })] }, [row('R1', 1)]))), ['unplanned-risk']);
});

test('a finding called done and still on the blackboard needs what shows that it is gone', async () => {
  const files = { 'w1/a.json': finding('F1', 'high') };
  const done = row('F1', 1, { from: 'appsec-reviewer', state: 'done' });
  assert.deepEqual(rulesOf(await ask(board(files, [done]))), ['done-but-open']);
  const root = board(files, [{ ...done, shownBy: 'docs/fixed.txt' }]);
  assert.notEqual((await ask(root)).code, 0, 'a file that is not there shows nothing');
  fs.mkdirSync(`${root}/docs`);
  fs.writeFileSync(`${root}/docs/fixed.txt`, 'x');
  assert.equal((await ask(root)).code, 0);
});

test('the programme is a valid plan.v1 in which each open item stands once with its rank, its owner and its decision', async () => {
  const files = { 'w1/security-architect.json': [risk('R1', 0.5, 100000), risk('R2', 0.1, 900000)], 'w2/f.json': [finding('F1', 'high'), finding('F2', 'low')] };
  const rows = [row('R2', 2), row('F1', 1, { from: 'appsec-reviewer', decision: 'mitigate' }), row('R1', 3, { decision: 'accept', dueOn: undefined, acceptedBy: 'Grace Example', acceptedUntil: '2027-03-31', acceptedBecause: 'x' })];
  const { report: { plan }, code } = await ask(board(files, rows));
  assert.equal(code, 0);
  const schema = JSON.parse(fs.readFileSync(new URL('../../emberdoor-core/schemas/plan.v1.schema.json', import.meta.url), 'utf8'));
  assert.deepEqual(validate(schema, plan), []);
  assert.deepEqual(plan.waves.map((w) => w.tasks.map((t) => t.id)), [['appsec-reviewer/F1', 'security-architect/R2', 'security-architect/R1']]);
  assert.deepEqual(plan.waves[0].gate.items.map((i) => [i.rank, i.owner, i.decision, i.until]), [[1, 'Ada Example', 'mitigate', '2027-01-31'], [2, 'Ada Example', 'fix', '2027-01-31'], [3, 'Ada Example', 'accept', '2027-03-31']]);
  assert.match(plan.waves[0].tasks[2].description, /^3\. accept until 2027-03-31, accepted by Grace Example, owner Ada Example: Risk R1/);
  assert.deepEqual(plan.outOfScope, ['appsec-reviewer/F2 (low): no decision was asked for it']);
  assert.equal((await ask(board(files, rows.slice(1)))).report.plan, undefined, 'no plan while something has no place');
});

const group = (address, ingress) => ({ address, type: 'aws_security_group', values: { ingress } });
const plan = (resources, changes = [], child = []) => ({ format_version: '1.2', planned_values: { root_module: { resources, child_modules: child.map((r) => ({ resources: [r] })) } }, resource_changes: changes });
const OPEN = { cidr_blocks: ['0.0.0.0/0'], from_port: 22, to_port: 22 };
const SSH = { id: 'ssh-open', resourceType: 'aws_security_group', within: 'ingress', conditions: ['cidr_blocks has 0.0.0.0/0', 'from_port at-most 22', 'to_port at-least 22'], why: 'Everybody can try to sign in.' };
const look = (doc, rows = [SSH]) => answer(posture, ['--root', project({ 'plan.json': doc }, rows ? { 'cloud-policy': rows } : {}), '--file', 'plan.json'], { now });

test('a saved plan is compared with the owner\'s own rules, also inside a module, and never against an account', async () => {
  const clean = await look(plan([group('aws_security_group.a', [{ ...OPEN, cidr_blocks: ['10.0.0.0/8'] }, { ...OPEN, from_port: 443, to_port: 443 }])]));
  assert.equal(clean.code, 0, clean.text);
  assert.equal(clean.report.resources, 1);
  assert.match(clean.report.boundary, /declared in this file, never what is effective/);
  const bad = await look(plan([group('aws_security_group.a', [])], [], [group('module.web.aws_security_group.b', [OPEN])]));
  assert.equal(bad.code, 1);
  assert.deepEqual(bad.report.findings.map((f) => [f.id, f.rule]), [['module.web.aws_security_group.b', 'ssh-open']]);
  assert.equal((await look(plan([group('aws_security_group.a', [{ ...OPEN, from_port: 0, to_port: 65535 }])]))).code, 1);
});

test('each word of a condition, on the export of a provider', async () => {
  const doc = { Buckets: [{ Name: 'logs', Encrypted: false, Versions: 3, Tags: [{ Key: 'team' }] }] };
  const hits = ['Encrypted is false', 'Encrypted is-not true', 'Versions at-least 3', 'Versions at-most 3', 'Owner absent', 'Name present', 'Tags.Key is team', 'Missing is-not true'];
  const misses = ['Encrypted is true', 'Encrypted is-not false', 'Versions at-least 4', 'Name absent', 'Owner present', 'Tags.Key is other', 'Owner at-most 5'];
  for (const [list, code] of [[hits, 1], [misses, 0]]) for (const c of list) assert.equal((await look(doc, [{ id: 'r', resourceType: 'Buckets', conditions: [c], why: 'x' }])).code, code, c);
});

test('an exception counts for one address until its day', async () => {
  const doc = plan([group('aws_security_group.a', [OPEN])]);
  const spared = { ...SSH, except: ['aws_security_group.a'], exceptBecause: 'Ada Example agreed.', exceptUntil: '2027-01-31' };
  assert.equal((await look(doc, [spared])).code, 0);
  assert.equal((await look(doc, [{ ...spared, exceptUntil: '2026-12-01' }])).code, 1);
  assert.equal((await look(doc, [{ ...spared, except: ['aws_security_group.b'] }])).code, 1);
});

test('no rules, an unknown form, one page of a list and a value known later are not measured', async () => {
  const later = plan([group('aws_security_group.a', [{ from_port: 22, to_port: 22 }])], [{ address: 'aws_security_group.a', change: { after_unknown: { ingress: [{ cidr_blocks: true }] } } }]);
  const whole = plan([{ address: 'aws_security_group.a', type: 'aws_security_group', values: {} }], [{ address: 'aws_security_group.a', change: { after_unknown: { ingress: true } } }]);
  for (const [doc, rows] of [[plan([group('a', [OPEN])]), null], ['not json', undefined], [{ a: 1 }, undefined], [[], undefined], [{ ...plan([group('a', [])]), format_version: '2.0' }, undefined], [plan([]), undefined], [{ SecurityGroups: [{ GroupId: 'x' }], NextToken: 'more' }, undefined], [later, undefined], [whole, undefined], [plan([group('a', [])]), [{ ...SSH, conditions: ['cidr_blocks contains x'] }]]]) {
    const r = await look(doc, rows);
    assert.equal(r.code, 2, r.text);
  }
});

test('a rule that met nothing is not a clean answer, and the shipped example sees every port open to everybody', async () => {
  const other = plan([{ address: 'aws_vpc_security_group_ingress_rule.a', type: 'aws_vpc_security_group_ingress_rule', values: { cidr_ipv4: '0.0.0.0/0', from_port: 22, to_port: 22 } }]);
  const r = await look(other);
  assert.equal(r.code, 2);
  assert.match(r.text, /aws_vpc_security_group_ingress_rule/);
  const mixed = plan([group('aws_security_group.a', [{ cidr_blocks: ['10.0.0.0/8'], from_port: 22, to_port: 22 }]), { address: 'aws_vpc_security_group_ingress_rule.a', type: 'aws_vpc_security_group_ingress_rule', values: {} }]);
  const disk = { ...SSH, id: 'disk', resourceType: 'aws_ebs_volume' };
  assert.equal((await look(mixed, [SSH, disk])).code, 2, 'one rule that met something does not speak for the other');
  assert.equal((await look(mixed, [SSH, { ...disk, noneExpected: 'This project has no disks.' }])).code, 0);
  const { example } = JSON.parse(fs.readFileSync(new URL('../registers/cloud-policy.json', import.meta.url), 'utf8'));
  const all = await look(plan([group('aws_security_group.a', [{ cidr_blocks: ['0.0.0.0/0'], protocol: '-1', from_port: 0, to_port: 0 }])]), example);
  assert.deepEqual(rulesOf(all), ['everything-open-to-all']);
});

test('the export of security groups as the provider prints it', async () => {
  const doc = { SecurityGroups: [{ GroupId: 'sg-1', GroupName: 'web', IpPermissions: [{ FromPort: 22, ToPort: 22, IpProtocol: 'tcp', IpRanges: [{ CidrIp: '0.0.0.0/0', Description: 'Ada Example, home' }] }] }] };
  const r = await look(doc, [{ id: 'ssh', resourceType: 'SecurityGroups', within: 'IpPermissions', conditions: ['IpRanges.CidrIp is 0.0.0.0/0', 'FromPort at-most 22', 'ToPort at-least 22'], why: 'x' }]);
  assert.deepEqual(r.report.findings.map((f) => f.id), ['SecurityGroups[0] sg-1']);
  assert.doesNotMatch(r.text, /Ada/);
});

test('no value of a plan is printed', async () => {
  const doc = plan([{ address: 'db.a', type: 'db', values: { password: 'hunter2-invented', open: true } }]);
  const { text } = await look(doc, [{ id: 'open', resourceType: 'db', conditions: ['open is true'], why: 'x' }]);
  assert.doesNotMatch(text, /hunter2/);
});

const POLICY = [['AES-256*', 'allowed'], ['SHA-256', 'allowed'], ['TLS-1.3', 'allowed'], ['MD5', 'disallowed'], ['AES-256-ECB', 'disallowed']].map(([algorithm, verdict], i) => ({ id: `c-${i}`, algorithm, verdict, because: 'x' }));
const list = (files, policy = POLICY) => answer(crypto, ['--root', project(files, policy ? { 'crypto-policy': policy } : {})], { now });

test('the inventory names file, line and algorithm, from source and from configuration', async () => {
  const r = await list({ 'src/a.js': "const c = createCipheriv('aes-256-gcm', k, iv);\nconst h = createHash('md5');\n", 'nginx.conf': 'ssl_protocols TLSv1.2 TLSv1.3;\n', 'src/B.java': 'Signature.getInstance("SHA256withRSA"); Cipher.getInstance("AES/CBC/PKCS5Padding"); Cipher.getInstance("DESede/CBC/PKCS5Padding");\n', 'main.tf': 'rsa_bits = 2048\n', 'k.mjs': "generateKeyPairSync('rsa', { modulusLength: 3072 });\n" });
  const got = r.report.inventory.map((i) => `${i.file}:${i.line} ${i.name}`);
  for (const want of ['src/a.js:1 AES-256-GCM', 'src/a.js:2 MD5', 'nginx.conf:1 TLS-1.2', 'nginx.conf:1 TLS-1.3', 'src/B.java:1 SHA-256', 'src/B.java:1 RSA', 'src/B.java:1 AES-CBC', 'src/B.java:1 3DES', 'main.tf:1 RSA-2048', 'k.mjs:1 RSA', 'k.mjs:1 KEY-3072']) assert.ok(got.includes(want), `${want} in ${got.join(', ')}`);
});

test('allowed answers 0; disallowed and undecided answer 1 with the place; no list answers 2 and still prints', async () => {
  assert.equal((await list({ 'a.js': "createHash('sha256')" })).code, 0);
  const bad = await list({ 'a.js': "x\ncreateHash('md5')\n", 'b.js': "createHash('sha512')", 'c.js': "'aes-256-ecb'" });
  assert.equal(bad.code, 1);
  assert.deepEqual(bad.report.findings.map((f) => [f.id, f.rule, f.message]), [['a.js:2', 'disallowed', 'MD5'], ['b.js:1', 'nobody-decided', 'SHA-512'], ['c.js:1', 'disallowed', 'AES-256-ECB']]);
  const none = await list({ 'a.js': "createHash('md5')" }, null);
  assert.equal(none.code, 2);
  assert.equal(none.report.inventory.length, 1);
  assert.match(none.text, /Which algorithms does this project allow/);
});

test('the files where weak algorithms live are read by name, and what was not read is counted by its ending', async () => {
  const r = await list({ 'etc/sshd_config': 'Ciphers 3des-cbc\n', Dockerfile: 'RUN openssl req -newkey rsa:1024 -md5\n', 'docker/Dockerfile.prod': 'RUN x md5\n', 'src/A.vue': "createHash('md5')\n", 'notes.md': 'MD5', 'b.md': 'x', 'c.odd': 'MD5', 'logo.png': 'x' });
  assert.equal(r.code, 1, r.text);
  assert.deepEqual([...new Set(r.report.inventory.map((i) => i.file))].sort(), ['Dockerfile', 'docker/Dockerfile.prod', 'etc/sshd_config', 'src/A.vue']);
  assert.deepEqual(r.report.notRead, { md: 2, odd: 1 });
  assert.match((await answer(crypto, ['--root', project({ 'a.py': 'x', 'c.odd': 'MD5' }, { 'crypto-policy': POLICY })], { now, json: false })).text, /1 files of another kind were not read: odd 1/);
});

test('ordinary words, lock files and packages of others are not cryptography of this project', async () => {
  const r = await list({ 'a.py': '# des pommes, nodes-cbc, the DSA of the EU, adversary, https\nrc = 4\n', 'package-lock.json': '{"integrity":"sha512-x"}', 'node_modules/x/i.js': "'md5'", 'notes.md': 'MD5' });
  assert.deepEqual(r.report.inventory, []);
});

test('a finding wins over what was not read, in the programme, the cloud rules and the inventory', async () => {
  const half = await ask(board({ 'w1/a.json': [risk('R1', 0.5, 100), risk('R2', 0.5, 900)], 'w1/b.json': '{' }, [row('R1', 1)]));
  assert.deepEqual([half.code, rulesOf(half)], [1, ['unplanned-risk']], half.text);
  assert.match(half.report.unmeasured.join(), /w1\/b\.json/);
  // The row may be about something in the file nobody could read.
  const maybe = await ask(board({ 'w1/a.json': risk('R1', 0.5, 100), 'w1/b.json': '{' }, [row('R1', 1), row('R7', 2)]));
  assert.deepEqual([maybe.code, rulesOf(maybe)], [2, []], maybe.text);
  assert.match(maybe.report.unmeasured.join(), /R7/);

  const open = await look(plan([group('aws_security_group.a', [OPEN])]), [SSH, { ...SSH, id: 'disk', resourceType: 'aws_ebs_volume' }]);
  assert.equal(open.code, 1, open.text);
  assert.match(open.report.unmeasured.join(), /disk met no aws_ebs_volume/);
});
