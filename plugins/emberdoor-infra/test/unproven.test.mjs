/** One rule: "kept" only from evidence that was read whole and says exactly that. Anything else is 2 or a finding. */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, describe, test } from 'node:test';

import { check } from '../scripts/check-host.mjs';
import { NOW, PLUGIN, SOUND, cleanUp, folder, host, saved, sshdOutput, ufwAdded, ufwStatus } from './helpers.mjs';

after(cleanUp);
const SCRIPT = path.join(PLUGIN, 'scripts', 'check-host.mjs');
const SSH = ['ssh-password-login', 'ssh-root-login', 'ssh-empty-passwords'];
const LETS_IN = 'firewall-lets-ssh-in';
const posixOnly = { skip: process.platform === 'win32' };
const noModes = { skip: process.platform === 'win32' || process.getuid?.() === 0 };

const run = (change) => check([host(change)], { now: NOW });
const of = (out, rule) => out.results.filter((r) => r.rule === rule);
const statuses = (out, rule) => [...new Set(of(out, rule).map((r) => r.status))].sort();
const text = (out) => JSON.stringify(out, null, 1);
const off = (...added) => ({ 'ufw-status.txt': saved('Status: inactive'), 'ufw-added.txt': saved(ufwAdded(...added)) });
const on = (...rules) => ({ 'ufw-status.txt': saved(ufwStatus(rules)) });
const compose = (ports) => `services:\n  db:\n    image: postgres\n    ports:\n      - "${ports}"\n`;

/** SSH is not said to be let in: the answer is a finding or not measured, never "kept". */
async function notLetIn(change, status) {
  const out = await run(change);
  assert.deepEqual(statuses(out, LETS_IN), [status], text(out));
  assert.equal(out.code, status === 'finding' ? 1 : 2, text(out));
  return of(out, LETS_IN)[0].message;
}

describe('H1: the firewall lets SSH in only when a rule says so for everybody', () => {
  test('a rule on the loopback interface or from a loopback address lets nobody in', async () => {
    await notLetIn(on('Anywhere on lo             ALLOW IN    Anywhere'), 'finding');
    await notLetIn(off('ufw allow in on lo'), 'finding');
    await notLetIn(on('22/tcp                     ALLOW IN    127.0.0.1'), 'finding');
  });

  test('a rule limited to an interface or a source is said with its limit, never as kept', async () => {
    assert.match(await notLetIn(on('22/tcp on docker0           ALLOW IN    Anywhere'), 'not-measured'), /docker0/);
    assert.match(await notLetIn(off('ufw allow from 203.0.113.7 to any port 22'), 'not-measured'), /203\.0\.113\.7/);
    assert.match(await notLetIn(off('ufw allow in on eth0 to any port 22'), 'not-measured'), /eth0/);
  });

  test('a source that is a port, and another protocol, are not the way in', async () => {
    await notLetIn(on('Anywhere                   ALLOW IN    22/tcp'), 'not-measured');
    await notLetIn(off('ufw allow from any port 22 proto tcp'), 'not-measured');
    await notLetIn(off('ufw allow proto esp from any'), 'finding');
  });

  test('a rule that denies one interface is not forgotten by the rule that allows after it', async () => {
    const message = await notLetIn(on('22/tcp on eth0             DENY IN     Anywhere', '22/tcp                     ALLOW IN    Anywhere'), 'not-measured');
    assert.match(message, /eth0/);
  });

  test('a word of a rule that is not known makes the rule unknown', async () => {
    await notLetIn(off('ufw allow 22/tcp sometimes'), 'not-measured');
  });

  test('a rule that lets everything in is a finding, whatever the default says', async () => {
    const out = await run(on('Anywhere                   ALLOW IN    Anywhere'));
    assert.deepEqual(statuses(out, 'firewall-closed-by-default'), ['finding'], text(out));
  });
});

describe('H2: a compose folder that was not read whole is not "no Docker"', () => {
  const docker = async (make, code = 2) => {
    const dir = host();
    make(path.join(dir, 'compose'), dir);
    const out = await check([dir], { now: NOW });
    assert.equal(out.code, code, text(out));
    assert.equal(of(out, 'docker-behind-the-firewall').some((r) => r.status === 'kept'), false, text(out));
    return out;
  };

  test('one folder per project', async () => {
    const out = await docker((at) => {
      fs.mkdirSync(path.join(at, 'shop'), { recursive: true });
      fs.writeFileSync(path.join(at, 'shop', 'compose.yml'), compose('5432:5432'));
    });
    assert.match(of(out, 'docker-behind-the-firewall')[0].message, /compose\/shop/);
  });

  test('a file under another name', () => docker((at) => {
    fs.mkdirSync(at);
    fs.writeFileSync(path.join(at, 'compose.yml.txt'), compose('5432:5432'));
  }));

  test('compose is a file', () => docker((at) => fs.writeFileSync(at, compose('5432:5432'))));

  test('a folder that cannot be opened', noModes, async () => {
    const dir = host({ 'compose/compose.yml': compose('5432:5432') });
    fs.chmodSync(path.join(dir, 'compose'), 0);
    try {
      const out = await check([dir], { now: NOW });
      assert.equal(out.code, 2, text(out));
      assert.equal(of(out, 'docker-behind-the-firewall').some((r) => r.status === 'kept'), false, text(out));
    } finally { fs.chmodSync(path.join(dir, 'compose'), 0o700); }
  });

  test('a file that cannot be read does not hide the port of another', async () => {
    const out = await run({ 'compose/a.yml': 'services: [', 'compose/b.yml': compose('5432:5432') });
    assert.equal(out.code, 2, text(out));
    assert.deepEqual(statuses(out, 'docker-behind-the-firewall'), ['finding', 'not-measured'], text(out));
  });

  test('the kept answer says how many compose files were read, and .DS_Store is not one', async () => {
    const out = await run({ 'compose/a.yml': compose('127.0.0.1:5432:5432'), 'compose/.DS_Store': 'x' });
    assert.equal(out.code, 0, text(out));
    assert.match(of(out, 'docker-behind-the-firewall')[0].message, /1 compose file/);
  });

  test('a port bound to one address is said with that address', async () => {
    const out = await run({ 'compose/a.yml': compose('10.0.0.5:5432:5432') });
    assert.match(of(out, 'docker-behind-the-firewall')[0].message, /on 10\.0\.0\.5/);
  });
});

describe('H3: without a whole sshd -T the SSH answer is 2', () => {
  const unproven = async (change) => {
    const out = await run(change);
    assert.equal(out.code, 2, text(out));
    for (const rule of SSH) assert.equal(statuses(out, rule).includes('kept'), false, `${rule} ${text(out)}`);
    return out;
  };

  test('missing, cut and failed, while the files are clean', async () => {
    for (const value of [null, 'port 22\n', '\nexit: 255\n']) await unproven({ 'sshd-effective.txt': value });
  });

  test('each keyword the rules read has to be there', async () => {
    for (const keyword of ['port', 'passwordauthentication', 'kbdinteractiveauthentication', 'permitrootlogin', 'permitemptypasswords']) {
      const lines = sshdOutput().split('\n').filter((l) => !l.startsWith(`${keyword} `)).join('\n');
      await unproven({ 'sshd-effective.txt': saved(lines) });
    }
  });

  test('a value OpenSSH does not have is not read as "not yes"', async () => {
    for (const change of [{ permitrootlogin: '' }, { permitemptypasswords: 'maybe' }, { passwordauthentication: 'nope' }]) {
      const out = await run({ 'sshd-effective.txt': saved(sshdOutput(change)) });
      assert.equal(out.code, 2, `${JSON.stringify(change)} ${text(out)}`);
    }
  });

  test('the two files disagree about whether there is an SSH server', async () => {
    await unproven({ 'sshd-effective.txt': saved('absent') });
    await unproven({ 'etc-ssh.txt': saved('absent') });
  });

  test('both say absent: no OpenSSH server was found', async () => {
    const out = await run({ 'sshd-effective.txt': saved('absent'), 'etc-ssh.txt': saved('absent'), 'etc-ssh/sshd_config': null, 'etc-ssh/sshd_config.d/50-cloud-init.conf': null });
    assert.equal(out.code, 0, text(out));
    assert.match(of(out, SSH[0])[0].message, /no OpenSSH server was found/);
  });
});

describe('every file collect-host.sh writes has to be whole', () => {
  const names = Object.keys(SOUND).filter((n) => n.endsWith('.txt'));
  const damage = {
    missing: null, cut: 'something\n', failed: '\nexit: 1\n', empty: saved(''), 'another thing': saved('something else'),
    'too long a line': saved('a'.repeat(5000)),
  };

  test('each damage to each file is 2', async () => {
    const quiet = [];
    for (const name of names) {
      for (const [how, value] of Object.entries(damage)) {
        // copy_ssh prints nothing, and so does docker ps with no running container: empty is sound there.
        if (['etc-ssh.txt', 'docker-ports.txt'].includes(name) && how === 'empty') continue;
        const out = await run({ [name]: value });
        if (out.code !== 2 && !(how === 'another thing' && out.code === 1)) quiet.push(`${name}: ${how} is ${out.code}`);
      }
    }
    assert.deepEqual(quiet, []);
  });
});

describe('H5: a long or huge export is refused, never a hang', () => {
  const cli = (change) => spawnSync(process.execPath, [SCRIPT, host(change)], { encoding: 'utf8', timeout: 20_000 });

  test('one line of 200 KB', () => {
    for (const filler of [' ', ' #', ' (']) {
      const line = `A${filler.repeat(100_000)}X ALLOW IN Y`;
      const r = cli(on(line));
      assert.equal(r.status, 2, r.stdout + r.stderr);
    }
  });

  test('many long lines, and a huge compose file', () => {
    assert.equal(cli(on(...Array(200).fill(`A${' '.repeat(3000)}X ALLOW IN Y`))).status, 2);
    assert.equal(cli({ 'compose/a.yml': `services: {}\n${'# x\n'.repeat(200_000)}` }).status, 2);
  });

  test('many files that are each small', async () => {
    const change = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`compose/${i}.yml`, `${compose('127.0.0.1:1:1')}${'# x\n'.repeat(30_000)}`]));
    const out = await run(change);
    assert.equal(out.code, 2, text(out));
  });
});

describe('the lower findings', () => {
  test('a linked folder does not lead out of the export', posixOnly, async () => {
    const dir = host();
    const outside = folder('outside-');
    fs.writeFileSync(path.join(outside, 'a.yml'), compose('127.0.0.1:1:1'));
    fs.symlinkSync(outside, path.join(dir, 'compose'));
    assert.equal((await check([dir], { now: NOW })).code, 2);
  });

  test('a file that cannot be read hides no finding and prints no local path', noModes, async () => {
    const dir = host({ 'reboot.txt': saved('present') });
    fs.chmodSync(path.join(dir, 'ufw-status.txt'), 0);
    const out = await check([dir], { now: NOW });
    assert.equal(out.code, 2, text(out));
    assert.deepEqual(statuses(out, 'reboot-pending'), ['finding'], text(out));
    assert.equal(text(out).includes(dir), false, text(out));
  });

  test('the extra Ubuntu archives alone are not the security archive', async () => {
    const apt = (origin) => ({ 'apt-config.txt': saved(`APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\nUnattended-Upgrade::Allowed-Origins:: "${origin}";`) });
    for (const origin of ['${distro_id}ESMApps:${distro_codename}-apps-security', '${distro_id}ESM:${distro_codename}-infra-security', '${distro_id}:security-updates']) {
      assert.equal((await run(apt(origin))).code, 1, origin);
    }
    assert.equal((await run(apt('Ubuntu:noble-security'))).code, 0);
  });

  test('neither --json nor the text prints a control or direction character', () => {
    const name = 'db\u009b\u202e\u061c\u200b';
    const dir = host({ 'docker-ports.txt': saved(`${name}|0.0.0.0:1->1/tcp`), 'date.txt': saved('2026-01-01T00:00:00Z') });
    for (const args of [[dir], [dir, '--json']]) {
      const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
      assert.doesNotMatch(r.stdout, /[\u009b\u202e\u061c\u200b]/);
      assert.equal(r.status, 1, r.stdout + r.stderr);
    }
  });
});
