/** The read-only half of ROADMAP M40: what is missing on a host, from output a person saved. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, describe, test } from 'node:test';

import { EVALUATED } from '../lib/host-rules.mjs';
import { check } from '../scripts/check-host.mjs';
import { NOW, PLUGIN, cleanUp, folder, host, saved, sshdOutput, ufwAdded, ufwStatus } from './helpers.mjs';

after(cleanUp);
const SCRIPT = path.join(PLUGIN, 'scripts', 'check-host.mjs');
const { rules } = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'data', 'host-rules.json'), 'utf8'));
const run = (change) => check([host(change)], { now: NOW });
const having = (out, status) => [...new Set(out.results.filter((r) => r.status === status).map((r) => r.rule))];
const messages = (out, rule) => out.results.filter((r) => r.rule === rule).map((r) => r.message).join('\n');
/** The host with one change is code 1 for exactly these rules. */
async function finds(change, ...expected) {
  const out = await run(change);
  assert.deepEqual(having(out, 'finding'), expected, JSON.stringify(out, null, 1));
  assert.equal(out.code, 1, JSON.stringify(out, null, 1));
  return out;
}
async function unmeasured(change, ...expected) {
  const out = await run(change);
  assert.equal(out.code, 2, JSON.stringify(out, null, 1));
  assert.deepEqual(having(out, 'not-measured'), expected, JSON.stringify(out, null, 1));
  return out;
}

/** Without sshd -T the files still give the finding, and what is missing is said. */
async function fromFiles(change) {
  const out = await run(change);
  assert.deepEqual(having(out, 'finding'), ['ssh-password-login'], JSON.stringify(out, null, 1));
  assert.ok(having(out, 'not-measured').length || out.unmeasured.length);
  assert.equal(out.code, 1, JSON.stringify(out, null, 1));
  return out;
}

describe('the rules', () => {
  test('each rule has an evaluator, a dated source and a fix with the way back in', () => {
    assert.deepEqual(rules.map((r) => r.id).sort(), [...EVALUATED].sort());
    const fixes = fs.readFileSync(path.join(PLUGIN, 'skills', 'audit-linux-host', 'references', 'fixes.md'), 'utf8');
    for (const r of rules) {
      assert.match(r.source.url, /^https:\/\//, r.id);
      assert.match(r.source.checkedOn, /^\d{4}-\d{2}-\d{2}$/, r.id);
      const section = fixes.split(/^## /m).find((s) => s.startsWith(`${r.id}\n`));
      assert.ok(section, `fixes.md has no section ${r.id}`);
      assert.match(section, /\*\*Way back:\*\*/, `${r.id} does not say how to get back in`);
    }
  });

  test('a sound host is 0, and every rule was judged', async () => {
    const out = await run();
    assert.equal(out.code, 0, JSON.stringify(out, null, 1));
    assert.deepEqual(having(out, 'kept').sort(), rules.map((r) => r.id).sort());
  });
});

describe('SSH', () => {
  const cloudInit = { 'etc-ssh/sshd_config.d/50-cloud-init.conf': 'PasswordAuthentication yes\n', 'etc-ssh/sshd_config': 'Include /etc/ssh/sshd_config.d/*.conf\nPasswordAuthentication no\nKbdInteractiveAuthentication no\n' };

  test('M40 box 1: the 50-cloud-init.conf drop-in makes PasswordAuthentication yes effective', async () => {
    const out = await fromFiles({ ...cloudInit, 'sshd-effective.txt': null });
    assert.match(messages(out, 'ssh-password-login'), /passwordauthentication is yes.*50-cloud-init\.conf, line 1/);
  });

  test('the saved output of sshd -T wins over the files', async () => {
    assert.equal((await run(cloudInit)).code, 0);
    await finds({ 'sshd-effective.txt': saved(sshdOutput({ passwordauthentication: 'yes' })) }, 'ssh-password-login');
  });

  test('a failed sshd -T falls back to the files and says so', async () => {
    const out = await fromFiles({ ...cloudInit, 'sshd-effective.txt': '\nexit: 255\n' });
    assert.match(messages(out, 'ssh-password-login'), /no usable output of sshd -T/);
  });

  test('settings nobody wrote take the default of OpenSSH, which allows passwords', async () => {
    const out = await fromFiles({ 'sshd-effective.txt': null, 'etc-ssh/sshd_config': 'X11Forwarding no\n' });
    assert.match(messages(out, 'ssh-password-login'), /no file sets it, so the default of OpenSSH counts/);
  });

  test('keyboard-interactive login asks for a password too, also under its old name', async () => {
    await finds({ 'sshd-effective.txt': saved(sshdOutput({ kbdinteractiveauthentication: 'yes' })) }, 'ssh-password-login');
    await fromFiles({ 'sshd-effective.txt': null, 'etc-ssh/sshd_config': 'PasswordAuthentication no\nChallengeResponseAuthentication yes\n' });
  });

  test('a second factor after a key is not a password login', async () => {
    const change = { 'sshd-effective.txt': saved(sshdOutput({ kbdinteractiveauthentication: 'yes', authenticationmethods: 'publickey,keyboard-interactive' })) };
    assert.equal((await run(change)).code, 0);
    await finds({ ...change, 'etc-ssh/sshd_config': 'Match User backup\n  AuthenticationMethods any\n' }, 'ssh-password-login');
  });

  test('a Match block that opens a password for one account is found, which sshd -T does not show', async () => {
    const out = await finds({ 'etc-ssh/sshd_config': 'KbdInteractiveAuthentication no\nMatch User backup\n  PasswordAuthentication yes\n' }, 'ssh-password-login');
    assert.match(messages(out, 'ssh-password-login'), /sshd_config line 3/);
  });

  test('root with everything allowed, and empty passwords, are found', async () => {
    await finds({ 'sshd-effective.txt': saved(sshdOutput({ permitrootlogin: 'yes' })) }, 'ssh-root-login');
    await finds({ 'sshd-effective.txt': saved(sshdOutput({ permitemptypasswords: 'yes' })) }, 'ssh-empty-passwords');
  });

  test('root with a key only is accepted, under each name OpenSSH gives it', async () => {
    for (const value of ['prohibit-password', 'without-password', 'forced-commands-only', 'no']) {
      const out = await run({ 'sshd-effective.txt': saved(sshdOutput({ permitrootlogin: value })) });
      assert.equal(out.code, 0, value);
      assert.match(messages(out, 'ssh-root-login'), new RegExp(`permitrootlogin is ${value}`));
    }
  });

  test('an Include that was not collected is not read as empty', async () => {
    const SSH = ['ssh-password-login', 'ssh-root-login', 'ssh-empty-passwords'];
    const out = await unmeasured({ 'etc-ssh/sshd_config': 'Include /opt/ssh/*.conf\n' }, ...SSH);
    assert.match(messages(out, SSH[0]), /was not collected/);
  });

  test('a finding of sshd -T is shown even when the files are missing, and so is what is missing', async () => {
    const out = await run({ 'sshd-effective.txt': saved(sshdOutput({ passwordauthentication: 'yes' })), 'etc-ssh.txt': null });
    assert.equal(out.code, 1);
    assert.ok(having(out, 'not-measured').length || out.unmeasured.length);
    assert.deepEqual(having(out, 'finding'), ['ssh-password-login']);
  });
});

describe('the firewall', () => {
  const off = (...added) => ({ 'ufw-status.txt': saved('Status: inactive'), 'ufw-added.txt': saved(ufwAdded(...added)) });

  test('off with no SSH rule waiting: turning it on would lock the person out', async () => {
    // In this order: somebody who works from the top lets SSH in before turning the firewall on.
    const out = await finds(off(), 'firewall-lets-ssh-in', 'firewall-closed-by-default', 'firewall-on');
    assert.match(messages(out, 'firewall-lets-ssh-in'), /would lock you out/);
  });

  test('off with the rule waiting, in each way ufw writes it', async () => {
    for (const rule of ['ufw allow 22/tcp', 'ufw limit 22', 'ufw allow OpenSSH', 'ufw allow ssh', 'ufw allow proto tcp from any to any port 22', "ufw allow in to any port 22 comment 'my door'"]) {
      await finds(off(rule), 'firewall-closed-by-default', 'firewall-on');
    }
  });

  test('a rule waiting for one source or interface is shown with its limit, and is not measured', async () => {
    for (const rule of ['ufw allow proto tcp from 203.0.113.7 to any port 22', "ufw allow in on eth0 to any port 22 comment 'my door'", 'ufw allow from 203.0.113.7']) {
      const out = await run(off(rule));
      assert.equal(out.code, 1, `${rule}: the firewall is off`);
      assert.deepEqual(having(out, 'not-measured'), ['firewall-lets-ssh-in'], rule);
    }
  });

  test('the rule must be for the port SSH really uses', async () => {
    const moved = { 'sshd-effective.txt': saved(sshdOutput({ port: '2222', listenaddress: '0.0.0.0:2222' })) };
    const out = await finds(moved, 'firewall-lets-ssh-in');
    assert.match(messages(out, 'firewall-lets-ssh-in'), /port 2222.*Keep the session you have open/);
    assert.equal((await run({ ...moved, 'ufw-status.txt': saved(ufwStatus(['2200:2300/tcp              ALLOW IN    Anywhere'])) })).code, 0);
  });

  test('the first rule that matches decides', async () => {
    const [deny, allow] = ['22/tcp                     DENY IN     Anywhere', '22/tcp (OpenSSH)           LIMIT IN    Anywhere                   # door'];
    await finds({ 'ufw-status.txt': saved(ufwStatus([deny, allow])) }, 'firewall-lets-ssh-in');
    assert.equal((await run({ 'ufw-status.txt': saved(ufwStatus([allow, deny])) })).code, 0);
    await finds({ 'ufw-status.txt': saved(ufwStatus(['22/udp                     ALLOW IN    Anywhere', '22/tcp                     ALLOW OUT   Anywhere', '22/tcp (v6)                ALLOW IN    Anywhere (v6)'])) }, 'firewall-lets-ssh-in');
  });

  test('open by default is found', async () => {
    await finds({ 'ufw-status.txt': saved(ufwStatus([], 'allow')) }, 'firewall-closed-by-default');
  });

  test('a rule that cannot be read, no ufw at all, and another output are each not measured', async () => {
    await unmeasured({ 'ufw-status.txt': saved(ufwStatus(['My App                     ALLOW IN    Anywhere'])) }, 'firewall-lets-ssh-in', 'firewall-closed-by-default');
    const ALL = ['firewall-lets-ssh-in', 'firewall-closed-by-default', 'firewall-on'];
    await unmeasured({ 'ufw-status.txt': saved('absent') }, ...ALL);
    await unmeasured({ 'ufw-status.txt': saved('ERROR: you need to be root') }, ...ALL);
  });
});

describe('Docker', () => {
  const compose = (ports) => ({ 'compose/compose.yml': `services:\n  db:\n    image: postgres\n    ports:\n${ports}\n` });

  test('M40 box 2: a compose file publishing 0.0.0.0:5432 on a ufw host is 1', async () => {
    const out = await finds(compose('      - "0.0.0.0:5432:5432"'), 'docker-behind-the-firewall');
    assert.match(messages(out, 'docker-behind-the-firewall'), /service db publishes 5432/);
  });

  test('every way of publishing beyond the host is found', async () => {
    for (const ports of ['      - "5432:5432"', '      - 5432', '      - "5432:5432/tcp"', '      - "[::]:5432:5432"', '      - "10.0.0.5:5432:5432"', '      - target: 5432\n        published: "5432"']) {
      await finds(compose(ports), 'docker-behind-the-firewall');
    }
  });

  test('a port bound to the host itself is kept', async () => {
    for (const ports of ['      - "127.0.0.1:5432:5432"', '      - "[::1]:5432:5432"', '      - target: 5432\n        published: "5432"\n        host_ip: 127.0.0.1']) {
      assert.equal((await run(compose(ports))).code, 0, ports);
    }
  });

  test('an address from a variable, or a file that includes others, is not measured', async () => {
    await unmeasured(compose('      - "${BIND}:5432:5432"'), 'docker-behind-the-firewall');
    await unmeasured({ 'compose/a.yaml': 'include:\n  - other.yml\nservices:\n  db:\n    image: postgres\n' }, 'docker-behind-the-firewall');
    await unmeasured({ 'compose/a.yaml': 'services: {}\n' }, 'docker-behind-the-firewall');
  });

  test('running containers: published to all, to the host only, and not at all', async () => {
    const out = await finds({ 'docker-ports.txt': saved('db|0.0.0.0:5432->5432/tcp, [::]:5432->5432/tcp\nweb|127.0.0.1:8080->80/tcp, 443/tcp\njob|') }, 'docker-behind-the-firewall');
    assert.equal(messages(out, 'docker-behind-the-firewall'), 'container db publishes 5432 to every network the host is on');
    assert.equal((await run({ 'docker-ports.txt': saved('web|127.0.0.1:8080->80/tcp') })).code, 0);
    await finds({ 'docker-ports.txt': saved('old|:::9000-9001->9000-9001/tcp') }, 'docker-behind-the-firewall');
  });
});

describe('updates', () => {
  const apt = (...lines) => ({ 'apt-config.txt': saved(lines.join('\n')) });
  const ON = ['APT::Periodic::Update-Package-Lists "1";', 'APT::Periodic::Unattended-Upgrade "1";'];
  const SECURITY = 'Unattended-Upgrade::Origins-Pattern:: "origin=Debian,codename=${distro_codename},label=Debian-Security";';

  test('not installed, switched off, or not reading the security archive', async () => {
    const id = 'security-updates-automatic';
    await finds({ 'unattended-upgrades.txt': saved('not-installed') }, id);
    await finds(apt(ON[0], 'APT::Periodic::Unattended-Upgrade "0";', SECURITY), id);
    await finds(apt(ON[0], SECURITY), id);
    await finds(apt('APT::Periodic::Enable "0";', ...ON, SECURITY), id);
    await finds(apt(...ON, 'Unattended-Upgrade::Allowed-Origins:: "${distro_id}:${distro_codename}-updates";'), id);
    assert.equal((await run({ ...apt(...ON, SECURITY), 'os-release.txt': saved('ID=debian\nVERSION_CODENAME=trixie') })).code, 0);
  });

  test('a restart that is waiting', async () => {
    await finds({ 'reboot.txt': saved('present') }, 'reboot-pending');
  });
});

describe('what could not be read is never clean', () => {
  const NAMES = ['date.txt', 'host.txt','os-release.txt', 'etc-ssh.txt', 'etc-ssh/sshd_config', 'ufw-status.txt', 'docker-ports.txt', 'apt-config.txt', 'unattended-upgrades.txt', 'reboot.txt'];

  test('M40 box 3: each missing export is 2', async () => {
    for (const name of NAMES) assert.equal((await run({ [name]: null })).code, 2, name);
    assert.equal((await run({ 'sshd-effective.txt': null, 'etc-ssh.txt': null })).code, 2);
    assert.equal((await run({ 'ufw-status.txt': saved('Status: inactive'), 'ufw-added.txt': null })).code, 1, 'it is off: that was measured');
  });

  test('an output that failed, or was cut before its last line, is 2', async () => {
    for (const name of NAMES.filter((n) => n.endsWith('.txt'))) {
      assert.equal((await run({ [name]: 'something\n\nexit: 1\n' })).code, 2, `${name} failed`);
      assert.equal((await run({ [name]: 'something\n' })).code, 2, `${name} cut`);
    }
  });

  test('another system, a wrong clock, an empty folder, no folder and an unknown option are 2', async () => {
    assert.equal((await run({ 'os-release.txt': saved('ID=fedora') })).code, 2);
    assert.equal((await run({ 'date.txt': saved('2030-01-01T00:00:00Z') })).code, 2);
    for (const argv of [[], [folder()], ['/nowhere/at/all'], [host(), '--strict'], [host(), host()]]) assert.equal((await check(argv, { now: NOW })).code, 2);
  });

  test('a link in the export is not followed', { skip: process.platform === 'win32' }, async () => {
    const dir = host({ 'reboot.txt': null });
    fs.symlinkSync(path.join(host(), 'reboot.txt'), path.join(dir, 'reboot.txt'));
    assert.equal((await check([dir], { now: NOW })).code, 2);
  });
});

describe('as a person runs it', () => {
  const cli = (...args) => spawnSync(process.execPath, args, { encoding: 'utf8' });

  test('a finding is printed with its reason, its dated source and where the fix is', () => {
    const r = cli(SCRIPT, host({ 'reboot.txt': saved('present'), 'date.txt': saved('2026-01-01T00:00:00Z') }));
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /MISSING {2}reboot-pending/);
    assert.match(r.stdout, /source: Debian Policy.*read on 2026-12-24/);
    assert.match(r.stdout, /fixes\.md, section reboot-pending/);
    assert.match(r.stdout, /Collected: 2026-01-01T00:00:00Z, \d+ day\(s\) ago/);
    assert.match(r.stdout, /It does not say the host is secure/);
  });

  test('text from the host cannot steer the terminal', () => {
    const r = cli(SCRIPT, host({ 'docker-ports.txt': saved('\u001b[2Jdb|0.0.0.0:1->1/tcp'), 'date.txt': saved('2026-01-01T00:00:00Z') }));
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.equal(r.stdout.includes('\u001b'), false);
  });

  test('installed apart from the kernel, it finds the newest one, and says so when there is none', () => {
    const cache = folder('cache-');
    const mine = path.join(cache, 'emberdoor-infra', '0.3.4-abc');
    fs.cpSync(PLUGIN, mine, { recursive: true });
    const script = path.join(mine, 'scripts', 'check-host.mjs');
    const dir = host({ 'date.txt': saved('2026-01-01T00:00:00Z') });
    const without = cli(script, dir);
    assert.equal(without.status, 2);
    assert.match(without.stdout, /emberdoor-core was not found/);
    fs.mkdirSync(path.join(cache, 'emberdoor-core', '0.3.10-old'), { recursive: true });
    for (const part of ['.claude-plugin', 'data', 'lib']) fs.cpSync(path.join(PLUGIN, '..', 'emberdoor-core', part), path.join(cache, 'emberdoor-core', '0.3.9-abc', part), { recursive: true });
    const found = cli(script, dir);
    assert.equal(found.status, 0, found.stdout + found.stderr);
  });
});

describe('collect-host.sh', { skip: process.platform === 'win32' }, () => {
  const COLLECT = path.join(PLUGIN, 'scripts', 'collect-host.sh');
  /** Stand-ins for the programs of a host, so nothing of this machine is read. */
  function collect({ ufw = `cat <<'E'\n${ufwStatus()}\nE`, apt = '', args } = {}) {
    const root = folder();
    const bin = path.join(root, 'bin');
    const programs = {
      sshd: `cat <<'E'\n${sshdOutput()}\nE`,
      ufw: `if [ "$1" = show ]; then echo "Added user rules (see 'ufw status' for running firewall):"; echo 'ufw allow 22/tcp'; exit 0; fi\n${ufw}`,
      docker: "echo 'web|127.0.0.1:8080->80/tcp'",
      'apt-config': `cat <<'E'\n${apt}\nAPT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\nUnattended-Upgrade::Allowed-Origins:: "Ubuntu:noble-security";\nE`,
      'dpkg-query': 'echo installed',
    };
    fs.mkdirSync(path.join(root, 'etc', 'ssh', 'sshd_config.d'), { recursive: true });
    fs.mkdirSync(path.join(root, 'run'));
    fs.mkdirSync(bin);
    for (const [name, body] of Object.entries(programs)) fs.writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
    fs.writeFileSync(path.join(root, 'etc', 'os-release'), 'ID=ubuntu\nVERSION_CODENAME=noble\n');
    fs.writeFileSync(path.join(root, 'etc', 'ssh', 'sshd_config'), 'Include /etc/ssh/sshd_config.d/*.conf\n');
    fs.writeFileSync(path.join(root, 'etc', 'ssh', 'sshd_config.d', '10-a.conf'), 'PasswordAuthentication no\n');
    const out = path.join(root, 'host-export');
    const env = { PATH: `${bin}:/usr/bin:/bin`, ETC_DIR: path.join(root, 'etc'), RUN_DIR: path.join(root, 'run') };
    const r = spawnSync('/bin/sh', [COLLECT, ...(args ?? [out])], { cwd: root, encoding: 'utf8', env });
    return { r, out, again: () => spawnSync('/bin/sh', [COLLECT, out], { encoding: 'utf8', env }) };
  }

  test('what it saves is what the check reads', async () => {
    const { r, out } = collect();
    assert.equal(r.status, 0, r.stderr);
    const result = await check([out]);
    assert.equal(result.code, 0, JSON.stringify(result, null, 1));
    assert.equal(fs.statSync(out).mode & 0o077, 0, 'nobody else on the host can read the export');
  });

  test('a command that fails on the host is 2, not clean', async () => {
    const { out } = collect({ ufw: "echo 'ERROR: You need to be root to run this script' >&2; exit 1" });
    assert.equal((await check([out])).code, 2);
  });

  test('a proxy password of the apt configuration stays on the host, and the check still reads the rest', async () => {
    const { r, out } = collect({ apt: 'Acquire::http::Proxy "http://ann:dummy-pass@proxy.example:3128";' });
    assert.equal(r.status, 0, r.stderr);
    assert.doesNotMatch(fs.readFileSync(path.join(out, 'apt-config.txt'), 'utf8'), /dummy-pass/);
    assert.equal((await check([out])).code, 0);
  });

  test('it says which command failed, and to keep passwords and the folder out', () => {
    const { r } = collect({ ufw: 'exit 1' });
    assert.match(r.stderr, /NOT SAVED: .*ufw-status\.txt/);
    assert.match(r.stdout, /password/);
    assert.match(r.stdout, /host-export\/ to your ignore file/);
  });

  test('it writes into a new folder only', () => {
    assert.equal(collect({ args: [] }).r.status, 2);
    assert.equal(collect().again().status, 2);
  });

  test('it holds no command that changes a host', () => {
    const text = fs.readFileSync(COLLECT, 'utf8').split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');
    assert.doesNotMatch(text, /\b(rm|mv|tee|sed|curl|wget|ssh|scp|reboot|shutdown|systemctl|service|apt|apt-get)\s/);
    assert.doesNotMatch(text, /ufw (?!status verbose|show added)\w+ /);
  });
});
