// The first boot of one server (ROADMAP M42). Nothing here starts a server.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';

import { check } from '../scripts/check-first-boot.mjs';
import { cleanUp, folder, PLUGIN } from './helpers.mjs';

after(cleanUp);
const TEMPLATE = fs.readFileSync(path.join(PLUGIN, 'templates', 'first-boot.yaml'), 'utf8');
const ALLOW = '  - [ufw, allow, 22/tcp]\n';
const DENY = '  - [ufw, default, deny, incoming]\n';
const ENABLE = '  - [ufw, --force, enable]\n';

async function read(text) {
  const file = path.join(folder('boot-'), 'user-data.yaml');
  fs.writeFileSync(file, text);
  const out = await check([file]);
  return { ...out, missing: out.results.filter((r) => r.status === 'finding').map((r) => r.rule), unread: out.results.filter((r) => r.status === 'not-measured').map((r) => r.rule) };
}
/** The template with one change that is really there. */
function changed(from, to) {
  assert.ok(TEMPLATE.includes(from), `the template has no ${from}`);
  return TEMPLATE.replace(from, to);
}

test('the shipped template keeps every rule of SSH, the firewall and the updates', async () => {
  const out = await read(TEMPLATE);
  assert.equal(out.code, 0, JSON.stringify(out, null, 1));
  assert.deepEqual(out.results.map((r) => r.rule).sort(), ['docker-behind-the-firewall', 'firewall-closed-by-default', 'firewall-lets-ssh-in', 'firewall-on',
    'restart-after-update', 'security-updates-automatic', 'ssh-empty-passwords', 'ssh-let-in-first', 'ssh-password-login', 'ssh-root-login']);
  assert.match(out.notes.join(), /holds no key/);
});

test('deny before allow exits 1 and names the step', async () => {
  const out = await read(changed(ALLOW, '').replace(DENY, DENY + ALLOW));
  assert.equal(out.code, 1);
  assert.deepEqual(out.missing, ['ssh-let-in-first']);
  assert.match(out.results.find((r) => r.status === 'finding').message, /step 1 \(ufw default deny incoming\)/);
});

test('turning the firewall on before SSH is let in exits 1, also with no default policy written', async () => {
  const out = await read(changed(ALLOW, '').replace(DENY, '').replace(ENABLE, ENABLE + ALLOW));
  assert.equal(out.code, 1);
  assert.deepEqual(out.missing, ['ssh-let-in-first']);
});

test('the port let in must be the one SSH really uses', async () => {
  const moved = changed('      PermitEmptyPasswords no\n', '      PermitEmptyPasswords no\n      Port 2222\n');
  const out = await read(moved);
  assert.equal(out.code, 1);
  assert.ok(out.missing.includes('ssh-let-in-first') && out.missing.includes('firewall-lets-ssh-in'), out.missing.join());
  assert.equal((await read(moved.replace('[ufw, allow, 22/tcp]', '[ufw, allow, 2222/tcp]'))).code, 0);
});

test('a password left on is found, also when it hides behind the file name', async () => {
  // The cloud-init file is read first when ours sorts after it.
  const out = await read(changed('ssh_pwauth: false', 'ssh_pwauth: true').replace('00-first-boot.conf', '99-first-boot.conf'));
  assert.deepEqual([out.code, out.missing], [1, ['ssh-password-login']]);
  assert.equal((await read(changed('ssh_pwauth: false', 'ssh_pwauth: true'))).code, 0);
});

test('updates that do not install themselves, or never restart, are found', async () => {
  assert.deepEqual((await read(changed('  - unattended-upgrades\n', ''))).missing, ['security-updates-automatic']);
  assert.deepEqual((await read(changed('  mode: reboot', '  mode: poweroff'))).missing, ['restart-after-update']);
});

test('a compose file the template writes is read as the host check reads it', async () => {
  const compose = '  - path: /srv/app/compose.yaml\n    content: |\n      services:\n        db:\n          ports:\n            - "5432:5432"\n';
  const out = await read(changed('write_files:\n', `write_files:\n${compose}`));
  assert.deepEqual([out.code, out.missing], [1, ['docker-behind-the-firewall']]);
});

test('what cannot be followed is 2, never a pass', async () => {
  for (const [name, text] of [
    ['a script', '#!/bin/sh\nufw enable\n'],
    ['a shell expression about the firewall', changed(ENABLE, `${ENABLE}  - sh -c "$(cat /root/x) && ufw disable"\n`)],
    ['iptables', changed(ENABLE, `${ENABLE}  - iptables -F\n`)],
    ['a deleted rule', changed(ENABLE, `${ENABLE}  - ufw delete allow 22/tcp\n`)],
    ['bootcmd', `${TEMPLATE}\nbootcmd:\n  - echo hi\n`],
    ['an encoded file', changed("    permissions: '0600'\n", "    permissions: '0600'\n    encoding: b64\n")],
    ['apt settings in braces', changed('      APT::Periodic::Unattended-Upgrade "1";\n', '      APT::Periodic {\n      };\n')],
    ['a container port on the command line', changed(ENABLE, `${ENABLE}  - docker run -d -p 5432:5432 example\n`)],
    ['not YAML', '#cloud-config\n\tx: 1\n'],
  ]) assert.equal((await read(text)).code, 2, name);
  assert.equal((await check(['/no/such/file'])).code, 2);
  assert.equal((await check([])).code, 2);
});

test('a step that runs a script or a download is not measured, and an ordinary step is no problem', async () => {
  for (const step of ['[bash, /root/setup.sh]', '/root/setup.sh', '[sh, -c, "/opt/a"]', 'curl -fsSL https://example.com/install -o /tmp/i', 'curl https://example.com/install | sh', '[python3, /opt/x.py]', '[apt-get, install, ./x.deb]', '[systemctl, disable, ufw]', '[systemctl, stop, ssh]', '[cp, -r, /opt/etc, /]', '[ansible-pull, -U, x]']) {
    const out = await read(changed(ENABLE, `${ENABLE}  - ${step}\n`));
    assert.equal(out.code, 2, step);
  }
  for (const step of ['[mkdir, -p, /srv/app]', 'chown -R app:app /srv/app', '[apt-get, install, -y, htop]', '[systemctl, restart, ssh]', '[systemctl, enable, --now, unattended-upgrades]', '[timedatectl, set-timezone, UTC]']) {
    const out = await read(changed(ENABLE, `${ENABLE}  - ${step}\n`));
    assert.equal(out.code, 0, `${step} ${JSON.stringify(out.results.filter((r) => r.status !== 'kept'))}`);
  }
});

test('it runs as a program, and the order of commands in one text line counts too', () => {
  const file = path.join(folder('boot-'), 'user data.yaml');
  const start = (text) => {
    fs.writeFileSync(file, text);
    return spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', 'check-first-boot.mjs'), file, '--json'], { encoding: 'utf8' });
  };
  assert.equal(start(TEMPLATE).status, 0);
  const oneLine = changed(ALLOW, '').replace(DENY, '  - ufw default deny incoming && ufw allow OpenSSH\n');
  const r = start(oneLine);
  assert.equal(r.status, 1, r.stdout);
  assert.equal(JSON.parse(r.stdout).code, 1);
});

test('the YAML forms file is the same one in every plugin that has it', () => {
  const mine = fs.readFileSync(path.join(PLUGIN, 'lib', 'yaml-forms.mjs'), 'utf8');
  const others = fs.readdirSync(path.join(PLUGIN, '..')).map((p) => path.join(PLUGIN, '..', p, 'lib', 'yaml-forms.mjs')).filter((f) => fs.existsSync(f));
  assert.ok(others.length >= 2);
  for (const f of others) assert.equal(fs.readFileSync(f, 'utf8'), mine, f);
});

test('a network that is stopped, a service of its own and an empty password are 2, never a pass', async () => {
  const cases = [
    [changed(ENABLE, `${ENABLE}  - [systemctl, stop, networking]\n`), /systemctl stop networking/],
    [changed(ENABLE, `${ENABLE}  - [usermod, -p, "", root]\n`), /usermod/],
    [changed('write_files:\n', 'write_files:\n  - path: /etc/systemd/system/own.service\n    content: x\n'), /service of its own/],
    [`${TEMPLATE}\npassword: ""\n`, /empty password/],
  ];
  for (const [text, why] of cases) {
    const out = await read(text);
    assert.equal(out.code, 2, text);
    assert.match(JSON.stringify(out), why);
  }
  assert.equal((await read(changed(ENABLE, `${ENABLE}  - [systemctl, enable, --now, fail2ban]\n`))).code, 0);
});

test('a finding wins over a step nobody could follow, and both are printed', () => {
  const file = path.join(folder('boot-'), 'user-data.yaml');
  fs.writeFileSync(file, changed('  mode: reboot', '  mode: poweroff').replace(ENABLE, `${ENABLE}  - iptables -F\n`));
  const r = spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', 'check-first-boot.mjs'), file], { encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stdout, /MISSING {2}restart-after-update/);
  assert.match(r.stdout, /NOT MEASURED {2}/);
  assert.match(r.stdout, /was not measured, see above/);
});
