// Windows policy from saved files (ROADMAP M41). The exports are invented: no real server was read.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';

import { check } from '../scripts/check-windows.mjs';
import { cleanUp, folder, PLUGIN } from './helpers.mjs';

after(cleanUp);
const NOW = Date.parse('2026-12-31T12:00:00Z');
const GUID = '{0CCE9212-69AE-11D9-BED3-505054503030}';
const utf16 = (text) => Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text.replace(/\n/g, '\r\n'), 'utf16le')]);

const INF = `[Unicode]
Unicode=yes
[System Access]
MinimumPasswordLength = 14
LockoutBadCount = 5
NewAdministratorName = "keeper"
[Registry Values]
MACHINE\\System\\CurrentControlSet\\Services\\LanManServer\\Parameters\\SMB1=4,0
[Privilege Rights]
SeRemoteInteractiveLogonRight = *S-1-5-32-544,*S-1-5-32-555
[Version]
signature="$CHICAGO$"
Revision=1
`;
const AUDIT = `Machine Name,Policy Target,Subcategory,Subcategory GUID,Inclusion Setting,Exclusion Setting,Setting Value\nSRV-1,System,System Integrity,${GUID},Success and Failure,,3\nSRV-1,Example User,System Integrity,${GUID},No Auditing,,0\n`;
const REG = 'Windows Registry Editor Version 5.00\n\n';
const POLICIES = `${REG}[HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies]\n\n[HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Microsoft]\n"Blob"=hex:01,02,\\\n  03,04\n`;
const EXTENSIONS = `${REG}[HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon\\GPExtensions]\n`;
const LAPS_POLICY = '\n[HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Microsoft Services\\AdmPwd]\n"AdmPwdEnabled"=dword:00000001\n';
const LAPS_CLIENT = '\n[HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon\\GPExtensions\\{D76B9641-3288-4f75-942D-087DE603E3EA}]\n"DllName"="C:\\\\Program Files\\\\LAPS\\\\CSE\\\\AdmPwd.dll"\n';

const row = (id, more) => ({ id, export: 'security', section: 'System Access', compare: 'equals', why: 'Because.', decidedBy: 'Ada Example', ...more });
const POLICY = [
  row('length', { setting: 'MinimumPasswordLength', compare: 'at-least', value: '14' }),
  row('lockout', { setting: 'LockoutBadCount', compare: 'at-most', value: '10', never: ['0'] }),
  row('smb1', { section: 'Registry Values', setting: 'MACHINE\\System\\CurrentControlSet\\Services\\LanManServer\\Parameters\\SMB1', value: '4,0' }),
  row('rdp', { section: 'Privilege Rights', setting: 'SeRemoteInteractiveLogonRight', compare: 'same-set', value: '*S-1-5-32-555,*S-1-5-32-544' }),
  { ...row('integrity', { export: 'audit', setting: GUID.toLowerCase(), value: '3' }), section: undefined },
];
const EXCEPTION = { id: 'old', host: 'srv-1', policy: 'length', accepted: '8', reason: 'The scanner takes no longer one', decidedBy: 'Ada Example', expiresOn: '2027-03-31' };

/** A project with its registers and one export; `null` leaves a file out. */
function setup({ inf = INF, audit = AUDIT, policies = POLICIES, extensions = EXTENSIONS, policy = POLICY, exceptions = null } = {}) {
  const root = folder('win-');
  const put = (rel, body) => {
    if (body === null) return;
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), body);
  };
  put('export/security.inf', inf === null ? null : utf16(inf));
  put('export/auditpol.csv', audit);
  put('export/policies.reg', policies === null ? null : utf16(policies));
  put('export/gpextensions.reg', extensions === null ? null : utf16(extensions));
  if (policy) put('.emberdoor/registers/windows-policy.json', JSON.stringify({ register: 'windows-policy', rows: policy }));
  if (exceptions) put('.emberdoor/registers/windows-exceptions.json', JSON.stringify({ register: 'windows-exceptions', rows: exceptions }));
  return root;
}
async function read(change) {
  const root = setup(change);
  const out = await check([path.join(root, 'export')], { now: NOW, root });
  return { ...out, differs: out.results.filter((r) => r.status === 'finding').map((r) => r.rule), said: JSON.stringify(out, null, 1) };
}
const weak = INF.replace('MinimumPasswordLength = 14', 'MinimumPasswordLength = 8');

test('a server that follows the policy, with no sign of legacy LAPS, exits 0', async () => {
  const out = await read();
  assert.equal(out.code, 0, out.said);
  assert.equal(out.host, 'SRV-1');
  assert.equal(out.results.length, 6);
});

test('a setting that deviates without an exception exits 1, and with one exits 0', async () => {
  const without = await read({ inf: weak });
  assert.deepEqual([without.code, without.differs], [1, ['length']], without.said);
  assert.match(without.results.find((r) => r.rule === 'length').message, /is 8; the policy asks for at least 14/);
  const withOne = await read({ inf: weak, exceptions: [EXCEPTION] });
  assert.equal(withOne.code, 0, withOne.said);
  assert.match(withOne.results.find((r) => r.rule === 'length').message, /accepted by Ada Example until 2027-03-31/);
});

test('an exception that ended, names another server or accepts another value does not count', async () => {
  for (const change of [{ expiresOn: '2026-12-30' }, { host: 'srv-2' }, { accepted: '6' }, { reason: '' }]) {
    const out = await read({ inf: weak, exceptions: [{ ...EXCEPTION, ...change }] });
    assert.deepEqual([out.code, out.differs], [1, ['length']], `${JSON.stringify(change)} ${out.said}`);
  }
});

test('a legacy LAPS indicator exits 1: the policy, and the installed client', async () => {
  const policy = await read({ policies: POLICIES + LAPS_POLICY });
  assert.deepEqual([policy.code, policy.differs], [1, ['legacy-laps']], policy.said);
  assert.match(policy.said, /clear text.*deprecated/);
  const client = await read({ extensions: EXTENSIONS + LAPS_CLIENT });
  assert.deepEqual([client.code, client.differs], [1, ['legacy-laps']], client.said);
});

test('each kind of setting is compared: a refused number, a registry value, a list of accounts, an audit setting', async () => {
  for (const [from, to, rule] of [['LockoutBadCount = 5', 'LockoutBadCount = 0', 'lockout'], ['SMB1=4,0', 'SMB1=4,1', 'smb1'], ['544,*S-1-5-32-555', '544,*S-1-5-32-555,*S-1-1-0', 'rdp'], ['MinimumPasswordLength = 14\n', '', 'length']]) {
    assert.ok(INF.includes(from));
    const out = await read({ inf: INF.replace(from, to) });
    assert.deepEqual([out.code, out.differs], [1, [rule]], out.said);
  }
  assert.deepEqual((await read({ audit: AUDIT.replace('Success and Failure,,3', 'Success,,1') })).differs, ['integrity']);
});

test('what cannot be read is 2: a missing or cut file, no policy, a wrong row, another file', async () => {
  for (const [name, change] of [
    ['no inf', { inf: null }], ['no audit', { audit: null }], ['no policies', { policies: null }], ['no extensions', { extensions: null }],
    ['a cut inf', { inf: INF.slice(0, INF.indexOf('[Version]')) }], ['a setting given twice', { inf: INF.replace('LockoutBadCount = 5', 'LockoutBadCount = 5\nLockoutBadCount = 9') }],
    ['a section left out', { inf: INF.replace(/\[Registry Values\]\n.*\n/, '') }],
    ['another csv', { audit: 'a,b\n1,2\n' }], ['two servers', { audit: `${AUDIT}SRV-2,System,x,{1},,,1\n` }],
    ['another registry key', { policies: EXTENSIONS }], ['no policy', { policy: null }], ['no rows', { policy: [] }],
    ['a row without its section', { policy: [{ ...POLICY[0], section: undefined }] }], ['a word where a number is asked', { policy: [{ ...POLICY[0], value: 'long' }] }],
    ['an exception for no row', { exceptions: [{ ...EXCEPTION, policy: 'nothing' }], policy: null }],
  ]) {
    const out = await read(change);
    assert.equal(out.code, 2, `${name} ${out.said}`);
  }
});

test('it runs as a program in the project, and prints no control character of the export', () => {
  const root = setup({ inf: weak.replace('"keeper"', '"k\u001b[2J"'), policy: [...POLICY, row('name', { setting: 'NewAdministratorName', value: 'x' })] });
  const r = spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', 'check-windows.mjs'), 'export'], { encoding: 'utf8', cwd: root });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /DIFFERS {2}length/);
  assert.doesNotMatch(r.stdout, /\u001b/);
});

test('a finding wins over a file nobody could read, and both are printed', () => {
  const root = setup({ audit: null, policies: POLICIES + LAPS_POLICY });
  const r = spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', 'check-windows.mjs'), 'export'], { encoding: 'utf8', cwd: root });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /DIFFERS {2}legacy-laps/);
  assert.match(r.stdout, /NOT MEASURED {2}auditpol\.csv/);
  assert.match(r.stdout, /was not measured, see above/);
});
