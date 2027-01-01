/** The gate of active tests (ROADMAP M34). No program named here is ever started: the gate reads text. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { authorizationOf, gateRegisters, gateTools, judgePlannedTest } from '../lib/test-authorization.mjs';
import { STATE_DIRS } from '../lib/names.mjs';
import { guardConfig } from '../lib/profile-guard.mjs';
import { at, authorizedProject, gate, ledger, permission, planned, project } from './authorization-fixture.mjs';

const COVERED = 'nmap -p 22,443 192.0.2.5';
const denied = (root, command, why, opts) => {
  const r = gate(root, command, opts);
  assert.ok(r.denied, `not refused: ${command}`);
  if (why) assert.match(r.reason, why, command);
  assert.deepEqual(ledger(root), [], 'a refused command leaves no line');
};
const passes = (root, command, opts) => {
  const r = gate(root, command, opts);
  assert.ok(!r.denied, `${command}\n${r.reason}`);
};

test('a covered run passes in silence and writes one line with the authorizationId, the program, the target and the time', () => {
  const root = authorizedProject();
  passes(root, COVERED);
  const [row, ...more] = ledger(root);
  assert.deepEqual(more, []);
  assert.deepEqual([row.authorizationId, row.test, row.program, row.category, row.target, row.action], ['auth-1', 'test-network-scanning', 'nmap', 'network-scanning', '192.0.2.5', COVERED]);
  assert.ok(Math.abs(Date.parse(row.ts) - Date.now()) < 60_000);
});

test('refused: no record, no project, and a record that cannot be read', () => {
  denied(authorizedProject({ permissions: null, tests: null }), COVERED, /no written permission could be read/);
  denied(authorizedProject({ permissions: null }), COVERED);
  denied(authorizedProject({ tests: [] }), COVERED);
  denied(project({ 'a.txt': 'x' }), COVERED, /no Emberdoor project/);
  const broken = authorizedProject();
  fs.writeFileSync(path.join(broken, '.emberdoor/registers/test-authorisations.json'), '{');
  denied(broken, COVERED);
});

test('refused: an expired window, before it begins, and a test that is over', () => {
  denied(authorizedProject({ permissions: [permission({ validFrom: at(-48), validTo: at(-0.1) })] }), COVERED, /expired|run out/i);
  denied(authorizedProject({ tests: [planned('network-scanning', { startsAt: at(1), endsAt: at(2) })] }), COVERED, /begins at/);
  // A test of a day before today is refused by the register instead (planned-in-the-past). The gate is asked in a zone twelve
  // hours behind UTC, where the day it counts from has always begun before a test that ended two hours ago, at any hour.
  denied(authorizedProject({ tests: [planned('network-scanning', { startsAt: at(-3), endsAt: at(-2) })] }), COVERED, /test-time-passed/, { env: { TZ: 'Etc/GMT+12' } });
  denied(authorizedProject({ tests: [planned('network-scanning', { state: 'stopped' })] }), COVERED, /no test of the kind/);
});

test('refused: outside the allowed hours, and on a day that is not allowed', () => {
  const hour = (h) => String((new Date().getUTCHours() + h + 24) % 24).padStart(2, '0');
  denied(authorizedProject({ permissions: [permission({ allowedHours: `${hour(4)}:00-${hour(6)}:00` })] }), COVERED, /outside-allowed-hours/);
  const today = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date().getUTCDay()];
  denied(authorizedProject({ permissions: [permission({ allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].filter((d) => d !== today) })] }), COVERED, /outside-allowed-hours/);
});

test('refused: the signed document is not the one whose sha256 was recorded', () => {
  denied(authorizedProject({ document: 'Another text.\n' }), COVERED, /document|fingerprint|sha256/i);
});

test('refused: a category the permission does not allow, or that nobody planned', () => {
  denied(authorizedProject({ permissions: [permission({ allowedActivities: ['web-scanning'] })] }), COVERED, /activity-not-allowed/);
  denied(authorizedProject(), 'nikto -h http://192.0.2.5/shop', /no test of the kind web-scanning/);
});

test('refused: a target that is excluded, outside the scope, or outside the planned test', () => {
  const wide = authorizedProject({ tests: [planned('network-scanning', { targets: ['192.0.2.0/28'] })] });
  denied(wide, 'nmap 192.0.2.10', /out of scope|target-excluded/);
  const root = authorizedProject();
  denied(root, 'nmap 198.51.100.7', /not among the targets/);
  denied(root, 'nmap 192.0.2.12', /not among the targets/);
  denied(root, 'nmap 192.0.2.5 198.51.100.7', /198\.51\.100\.7/);
  denied(root, 'nmap 192.0.2.0/24', /not among the targets/);
});

test('refused: a host name that is not listed letter by letter', () => {
  const root = authorizedProject();
  for (const name of ['www.staging.example.com', 'example.com', 'staging', 'staging.example.com.evil.example']) denied(root, `nmap ${name}`);
  passes(root, 'nmap staging.example.com');
});

test('refused: a target that cannot be taken out of the command', () => {
  const root = authorizedProject({ tests: [planned(), planned('exploitation'), planned('credential-testing')] });
  for (const command of ['nmap -iL hosts.txt', 'nmap -iR 10', 'nmap $HOST', 'nmap $(cat hosts.txt)', 'nmap 192.0.2.1-20', 'nmap', 'nmap --unknown-option value 192.0.2.5',
    'masscan --includefile x -p80', 'hydra -M hosts.txt ssh', 'sqlmap -r request.txt', 'sqlmap 192.0.2.5', 'msfconsole -x "exit"', 'xargs nmap < hosts.txt', 'cat hosts | xargs -n1 nmap']) denied(root, command);
});

test('refused: the same command inside another one', () => {
  const root = authorizedProject();
  const scan = 'nmap 198.51.100.7';
  for (const command of [
    `sh -c "${scan}"`, `bash -lc '${scan}'`, `wsl ${scan}`, `wsl -d kali-linux -- ${scan}`, `wsl sh -c "${scan}"`, `docker run --rm -it example/tools ${scan}`,
    `docker run --rm instrumentisto/nmap:latest 198.51.100.7`, `docker exec -it box sh -c '${scan}'`, `podman run example/tools ${scan}`,
    `sudo ${scan}`, `sudo -u root ${scan}`, `env A=1 ${scan}`, `A=1 ${scan}`, `timeout 60 ${scan}`, `timeout -k 5 60 ${scan}`, `nohup ${scan} &`, `nice -n 5 ${scan}`, `proxychains -q ${scan}`,
    `echo go && ${scan}`, `true; ${scan} | tee out.txt`, `(${scan})`, `{ ${scan}; }`, `if ${scan}; then echo up; fi`, `for t in a b; do nmap $t; done`, `x=$(${scan})`, `echo "$(${scan})"`, `echo \`${scan}\``, `cat <(${scan})`,
    `/usr/bin/${scan}`, `n"m"ap 198.51.100.7`, `\\${scan}`, `n\\map 198.51.100.7`, `"nmap" 198.51.100.7`, `nm\\\nap 198.51.100.7`, `NMAP.EXE 198.51.100.7`, `eval "${scan}"`, `ssh root@jump.example.org '${scan}'`, `ssh -p 22 jump ${scan}`,
    `find . -name x -exec ${scan} \\;`, `python3 -c "import os; os.system('${scan}')"`, `python3 /opt/sqlmap/sqlmap.py -u http://198.51.100.7/`, `echo "${scan}" | sh`, `sh <<< '${scan}'`, `bash <<'EOF'\n${scan}\nEOF`,
    `T=nmap; $T 198.51.100.7`, `alias s=nmap; s 198.51.100.7`, `sudo sh -c "sudo ${scan}"`, `cat > x.sh <<'EOF'\n${scan}\nEOF\nbash x.sh`, `cmd /c ${scan}`, `pwsh -enc ${Buffer.from(scan, 'utf16le').toString('base64')}`, `$'\\x6emap' 198.51.100.7`, `tmux new -d '${scan}'`,
  ]) denied(root, command);
});

test('a wrapped run at a covered target passes and is written once', () => {
  for (const command of ['sudo nmap -sV 192.0.2.5', 'sh -c "nmap 192.0.2.5"', 'docker run --rm example/tools nmap 192.0.2.5', 'timeout 60 nmap -p80 --open 192.0.2.5']) {
    const root = authorizedProject();
    passes(root, command);
    assert.equal(ledger(root).length, 1, command);
  }
});

test('each other kind that can be read is let through on its own planned test only', () => {
  const root = authorizedProject({ tests: [planned('web-scanning', { targets: ['http://192.0.2.5/shop'] }), planned('credential-testing'), planned('exploitation', { targets: ['http://192.0.2.5/shop'] })] });
  for (const command of ['nikto -h http://192.0.2.5/shop', 'gobuster dir -u http://192.0.2.5/shop -w words.txt', 'hydra -l admin -P words.txt ssh://192.0.2.5', 'hydra -l admin -P words.txt 192.0.2.5 ssh', 'john hashes.txt', 'sqlmap --url=http://192.0.2.5/shop/item --batch']) passes(root, command);
  assert.equal(ledger(root).length, 6);
  const none = authorizedProject({ tests: [planned()] });
  denied(none, 'john hashes.txt', /credential-testing/);
  denied(authorizedProject({ tests: [planned('web-scanning', { targets: ['http://192.0.2.5/shop'] })] }), 'nikto -h http://192.0.2.5/', /not among the targets/);
});

test('naming a program is not running it: a documentation heredoc, a text, a file, an argument', () => {
  const root = authorizedProject({ permissions: null, tests: null });
  for (const command of [
    "cat > notes.md <<'EOF'\nnmap 198.51.100.7\nsqlmap -u http://198.51.100.7\nEOF", "tee -a docs/research.md <<'END' > /dev/null\nhydra finds weak passwords\nEND",
    'echo "nmap 198.51.100.7"', 'grep -rn nmap docs/', 'git commit -m "docs: nmap and hydra in the brief"', "git commit -m \"$(cat <<'EOF'\nnmap 198.51.100.7\nEOF\n)\"", 'cat nmap.md', 'ls /usr/share/nmap', 'which nmap', 'man nmap',
    'apt-get install -y nmap nikto', 'brew install sqlmap', 'docker pull example/nmap', 'docker run --name hydra example/web', 'sudo -u john ls', 'ssh john@example.com uptime', 'npm run test -- nmap', 'echo ok # nmap 198.51.100.7',
    'nmap --version', 'johnny --help', 'python3 -c "print(\'nmap\')"', 'sed -i s/nmap/scanner/ notes.md', 'node --test test/nmap.test.mjs', 'for f in nmap hydra; do echo $f; done',
  ]) passes(root, command);
  assert.deepEqual(ledger(root), []);
});

test('no override, no level of enforcement and no other key opens it', () => {
  const overrides = { overrides: ['test-authorization-gate', 'guard-test-authorization', 'testAuthorizationGate'].map((gateId) => ({ gate: gateId, reason: 'x', expires: at(240).slice(0, 10) })) };
  for (const setup of [{ overrides }, { config: { enforcement: 'warn' } }, { config: { enforcement: 'off' } }, { config: { enforcement: 'off' }, overrides }, { config: { security: { testAuthorizationGate: { disabled: true, reason: 'x' } } } }]) {
    denied(authorizedProject({ ...setup, permissions: null, tests: null }), COVERED);
  }
  denied(authorizedProject({ permissions: null, tests: null }), COVERED, null, { env: { EMBERDOOR_TEST_AUTHORIZATION_GATE: 'off', EMBERDOOR_DISABLE: '1' } });
});

test('disabled without a reason it still refuses; with a reason it lets through and writes each run with that reason', () => {
  for (const value of [{ disabled: true }, { disabled: true, reason: '' }, { disabled: true, reason: '   ' }, { disabled: true, reason: '.' }, { disabled: true, reason: '\u200b\u200b\u200b' }, { disabled: true, reason: 'x' }, { disabled: 'true', reason: 'x' }, { disabled: false, reason: 'x' }]) {
    denied(authorizedProject({ config: { testAuthorizationGate: value }, permissions: null, tests: null }), COVERED);
  }
  const root = authorizedProject({ config: { testAuthorizationGate: { disabled: true, reason: 'personal exercise lab, isolated network', since: '2026-12-01' } }, permissions: null, tests: null });
  passes(root, 'nmap 192.0.2.5 && nikto -h http://192.0.2.5/');
  passes(root, 'sudo nmap 192.0.2.6');
  const rows = ledger(root);
  assert.equal(rows.length, 3);
  for (const row of rows) assert.deepEqual([row.testAuthorizationGate, row.reason, row.authorizationId], ['disabled', 'personal exercise lab, isolated network', undefined]);
  assert.deepEqual(rows.map((r) => r.category), ['network-scanning', 'web-scanning', 'network-scanning']);
});

const from = (root, sub, command = COVERED) => gate(root, '', { raw: JSON.stringify({ tool_name: 'Bash', tool_input: { command }, cwd: path.join(root, sub) }) });

test('a folder planted below cannot turn it off or bring its own permission, with a .git, without one, or with one of its own', () => {
  const off = { testAuthorizationGate: { disabled: true, reason: 'personal lab' } };
  for (const git of [{}, { '.git/HEAD': 'x' }, { 'sub/.git/HEAD': 'x' }, { '.git/HEAD': 'x', 'sub/.git/HEAD': 'x' }]) {
    const root = authorizedProject({ permissions: null, tests: null, files: { ...git, 'sub/.emberdoor/config.json': off } });
    assert.ok(from(root, 'sub').denied, JSON.stringify(git));
    const whole = authorizedProject();
    const outer = authorizedProject({ permissions: null, tests: null, files: git });
    fs.cpSync(path.join(whole, '.emberdoor'), path.join(outer, 'sub/.emberdoor'), { recursive: true });
    fs.cpSync(path.join(whole, 'docs'), path.join(outer, 'sub/docs'), { recursive: true });
    assert.ok(!from(whole, '.').denied);
    assert.ok(from(outer, 'sub').denied, `its own permission: ${JSON.stringify(git)}`);
  }
  const both = authorizedProject({ config: off, permissions: null, tests: null, files: { 'sub/.emberdoor/config.json': off } });
  assert.ok(!from(both, 'sub').denied);
  const below = authorizedProject({ files: { 'sub/a.txt': 'x' } });
  assert.ok(!from(below, 'sub').denied, 'a plain folder below is the same project');
});

test('two state folders on one level: the permission counts only when one of them holds these registers', () => {
  const root = authorizedProject();
  const old = path.join(root, STATE_DIRS[0]);
  fs.mkdirSync(path.join(old, 'registers'), { recursive: true });
  passes(root, COVERED);
  fs.copyFileSync(path.join(root, '.emberdoor/registers/test-authorisations.json'), path.join(old, 'registers/test-authorisations.json'));
  const r = gate(root, COVERED);
  assert.ok(r.denied);
  assert.match(r.reason, /more than one folder/);
});

test('a register that is a link to a file outside the project is not read', { skip: process.platform === 'win32' && 'links need a privilege on Windows' }, () => {
  const [root, elsewhere] = [authorizedProject(), authorizedProject()];
  const file = '.emberdoor/registers/test-authorisations.json';
  fs.rmSync(path.join(root, file));
  fs.symlinkSync(path.join(elsewhere, file), path.join(root, file));
  denied(root, COVERED, /outside the project/);
});

test('the start of a session and test-authorization-status say that it is off, why, since when and how many runs; and what is open', () => {
  const hook = fileURLToPath(new URL('../hooks/announce-test-authorization.mjs', import.meta.url));
  const status = fileURLToPath(new URL('../../emberdoor-security/scripts/test-authorization-status.mjs', import.meta.url));
  const start = (root) => spawnSync(process.execPath, [hook], { input: JSON.stringify({ cwd: root, hook_event_name: 'SessionStart' }), encoding: 'utf8' });
  const off = authorizedProject({ config: { testAuthorizationGate: { disabled: true, reason: 'lab', since: '2026-12-01' } }, permissions: null, tests: null });
  gate(off, COVERED);
  const line = /test-authorization gate DISABLED: lab \(since 2026-12-01, 1 runs recorded\)/;
  assert.match(JSON.parse(start(off).stdout).hookSpecificOutput.additionalContext, line);
  const said = spawnSync(process.execPath, [status, '--root', off], { encoding: 'utf8' });
  assert.equal(said.status, 1);
  assert.match(said.stdout, line);
  const doctor = spawnSync(process.execPath, [fileURLToPath(new URL('../bin/emberdoor.mjs', import.meta.url)), 'doctor'], { cwd: off, encoding: 'utf8', env: { ...process.env, EMBERDOOR_PROJECT_DIR: off } });
  assert.match(doctor.stdout, line);
  assert.doesNotMatch(doctor.stdout, /unknown setting/);
  const open = authorizedProject();
  assert.match(start(open).stdout, /permission auth-1 for active tests on Example Shop is open until/);
  assert.equal(spawnSync(process.execPath, [status, '--root', open], { encoding: 'utf8' }).status, 0);
  assert.equal(start(authorizedProject({ permissions: null, tests: null })).stdout, '');
});

test('an input it cannot read is refused in a project and left alone elsewhere', () => {
  const root = authorizedProject();
  for (const raw of ['', '{', '[]', '{"tool_name":"Bash"}', '{"tool_name":"Bash","tool_input":{"command":5}}']) {
    assert.ok(gate(root, '', { raw }).denied, raw);
    assert.ok(!gate(project({ 'a.txt': 'x' }), '', { raw }).denied, raw);
  }
  assert.ok(!gate(root, '', { raw: JSON.stringify({ tool_name: 'Monitor', tool_input: { ws: { url: 'wss://example.com' } }, cwd: root }) }).denied);
});

test('when the line cannot be written the command is refused', () => {
  const root = authorizedProject({ files: { '.emberdoor/audit': 'a file where the folder should be' } });
  assert.ok(gate(root, COVERED).denied);
});

test('PowerShell: the same answers, on both events', () => {
  const root = authorizedProject();
  const encoded = Buffer.from('nmap 198.51.100.7', 'utf16le').toString('base64');
  for (const event of ['PreToolUse', 'PreSkillShellCommand']) {
    const opts = { tool: 'PowerShell', event };
    for (const command of ['nmap 198.51.100.7', '& nmap.exe 198.51.100.7', "& 'C:\\Program Files (x86)\\Nmap\\nmap.exe' 198.51.100.7", 'wsl nmap 198.51.100.7', 'Start-Process nmap 198.51.100.7', 'iex "nmap 198.51.100.7"', 'powershell -Command "nmap 198.51.100.7"', `pwsh -enc ${encoded}`, 'cmd /c nmap 198.51.100.7', '$t = "nmap"; & $t 198.51.100.7', 'n`map 198.51.100.7']) denied(root, command, null, opts);
    for (const command of ['Write-Output "nmap 198.51.100.7"', 'Select-String nmap notes.md', 'winget install nmap', 'Get-Help nmap # nmap 198.51.100.7']) {
      const r = gate(root, command, opts);
      assert.ok(!r.denied, `${command}\n${r.reason}`);
    }
    denied(root, 'nmap 198.51.100.7', null, { event });
  }
  passes(root, 'nmap 192.0.2.5', { tool: 'PowerShell' });
  assert.equal(ledger(root)[0].tool, 'PowerShell');
});

test('no secret of the command reaches the record: a password, a cookie, a header, a key in an address', () => {
  const root = authorizedProject({ tests: [planned('credential-testing'), planned('exploitation', { targets: ['http://192.0.2.5/shop'] }), planned('web-scanning', { targets: ['http://192.0.2.5/shop'] })] });
  const secret = 'InventedPw1';
  const own = (n) => ledger(root).at(-1 - (n ?? 0));
  passes(root, `hydra -l admin -p ${secret} ssh://192.0.2.5`);
  assert.equal(own().action, 'hydra -l admin -p *** ssh://192.0.2.5');
  passes(root, `hydra -l admin -p${secret} ssh://192.0.2.5`);
  passes(root, `sqlmap -u 'http://192.0.2.5/shop/item?api_key=${secret}&id=1' --cookie=${secret} --cookie "sid=${secret}" --auth-cred=a:${secret} --data 'q=${secret}' --batch`);
  assert.equal(own().target, 'http://192.0.2.5/shop/item');
  assert.match(own().action, /^sqlmap -u http:\/\/192\.0\.2\.5\/shop\/item\?api_key=\*\*\* --cookie=\*\*\* --cookie \*\*\* /);
  passes(root, `export TOKEN=${secret}; X=${secret} nuclei -u http://192.0.2.5/shop -H "Authorization: Bearer ${secret}"`);
  passes(root, `ffuf -u http://192.0.2.5/shop -b ${secret} -w words.txt`);
  const off = authorizedProject({ config: { testAuthorizationGate: { disabled: true, reason: 'personal lab, isolated network' } }, permissions: null, tests: null });
  for (const command of [`crackmapexec smb 192.0.2.5 -u a -p ${secret}`, `sqlmap -u http://192.0.2.5/ --invented ${secret}`, `sqlmap -u http://192.0.2.5/ --invented=${secret}`, `hydra -z${secret} 192.0.2.5`, `hyperfine "hydra -p ${secret} 192.0.2.5"`, `hashcat -m 0 5f4dcc3b5aa765d61d8327deb882cf99`]) passes(off, command);
  assert.equal(ledger(off).length, 6);
  const all = JSON.stringify([...ledger(root), ...ledger(off)]);
  assert.ok(!all.includes(secret) && !all.includes('5f4dcc'), all);
});

test('a profile cannot turn the gate off, also when an old reason is still in the settings', () => {
  const wanted = { testAuthorizationGate: { disabled: true, reason: 'from a profile', since: '2026-12-31' } };
  for (const now of [{}, { testAuthorizationGate: { disabled: false } }, { testAuthorizationGate: { disabled: false, reason: 'was a lab', since: '2026-01-01' } }]) {
    const { config, withheld } = guardConfig(now, wanted);
    assert.deepEqual(config, now);
    assert.match(withheld.join(), /testAuthorizationGate/);
  }
});

test('a second state folder whose registers cannot be opened is not taken as empty', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, () => {
  const root = authorizedProject({ files: { [`${STATE_DIRS[0]}/config.json`]: {}, [`${STATE_DIRS[0]}/registers/test-authorisations.json`]: '{}' } });
  const shut = path.join(root, STATE_DIRS[0], 'registers');
  fs.chmodSync(shut, 0o000);
  try { denied(root, COVERED, /more than one folder/); } finally { fs.chmodSync(shut, 0o755); }
});

test('without its list of programs the gate refuses, and says that the installation is damaged', () => {
  const root = authorizedProject();
  const copy = path.join(root, 'plugin');
  for (const part of ['hooks', 'lib', 'registers', 'data', 'schemas', 'profiles', '.claude-plugin']) fs.cpSync(fileURLToPath(new URL(`../${part}`, import.meta.url)), path.join(copy, part), { recursive: true });
  const list = path.join(copy, 'data', 'active-test-programs.json');
  const ask = () => spawnSync(process.execPath, [path.join(copy, 'hooks', 'guard-test-authorization.mjs')], { cwd: root, encoding: 'utf8', input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', cwd: root, tool_input: { command: 'ls' } }) });
  assert.equal(ask().status, 0);
  fs.writeFileSync(list, '{ "categories": ');
  const broken = ask();
  fs.rmSync(list);
  for (const [r, why] of [[broken, /cannot be used/], [ask(), /is missing/]]) {
    assert.equal(r.status, 2);
    assert.match(r.stderr, why);
    assert.match(r.stderr, /active-test-programs\.json[\s\S]*reinstall the plugin emberdoor-core/);
    assert.doesNotMatch(r.stderr, /written permission|defect/);
  }
});

test('a row of the register is the contract test-authorization.v1, and covers a test only while it satisfies it', () => {
  const errors = (row) => gateTools.contractErrors('test-authorization.v1', authorizationOf(row));
  const { d } = gateRegisters().get('test-authorisations');
  for (const row of [...d.example, permission(), permission({ outOfScope: undefined, testers: ['Grace Example'], hosting: 'third-party', provider: 'Example Hosting', providerNotice: 'https://example.com/rules' })]) assert.deepEqual(errors(row), []);
  // What the register asks for, the contract asks for too: without it neither is complete.
  for (const [field, { required }] of Object.entries(d.fields)) if (required && field !== 'hosting') assert.ok(errors({ ...permission(), [field]: undefined }).length, field);
  const values = (o) => [...o].sort();
  const contract = JSON.parse(fs.readFileSync(new URL('../schemas/test-authorization.v1.schema.json', import.meta.url), 'utf8')).properties;
  assert.deepEqual(values(contract.allowedActivities.items.enum), values(d.fields.allowedActivities.of.values));
  assert.deepEqual(values(contract.state.enum), values(d.fields.state.values));
  const covers = (row) => judgePlannedTest(planned(), { tests: { rows: [planned()], findings: [] }, authorisations: { rows: [row], findings: [] }, now: new Date() });
  assert.deepEqual(covers(permission()).reasons, []);
  const short = covers(permission({ dataHandling: undefined }));
  assert.deepEqual(short.reasons.map((r) => r.rule), ['contract-not-met']);
  assert.equal(short.startsNow, false);
});
