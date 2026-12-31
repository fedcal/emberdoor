/** Each row of the second reading: "kept" only when everything was understood and read. */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, describe, test } from 'node:test';

import { checkRows, loadDescriptions } from '../../emberdoor-core/lib/registers.mjs';
import { check } from '../scripts/check-host.mjs';
import { NOW, PLUGIN, cleanUp, folder, host, saved, ufwStatus } from './helpers.mjs';

after(cleanUp);
const CLOSED = 'firewall-closed-by-default';
const DOCKER = 'docker-behind-the-firewall';
const UPDATES = 'security-updates-automatic';
const SSH22 = '22/tcp                     ALLOW IN    Anywhere';
const ALL = 'Anywhere                   ALLOW IN    Anywhere';
const run = (change) => check([host(change)], { now: NOW });
const statuses = (out, rule) => [...new Set(out.results.filter((r) => r.rule === rule).map((r) => r.status))].sort();
const said = (out, rule) => out.results.filter((r) => r.rule === rule).map((r) => r.message).join('\n');
const text = (out) => JSON.stringify(out, null, 1);

describe('P1: closed by default only when every rule is understood and none opens everything', () => {
  const rows = [
    ['a line nobody can read after the SSH rule', [SSH22, 'something nobody can read'], 2],
    ['an application rule', [SSH22, 'My App                     ALLOW IN    Anywhere'], 2],
    ['one port denied, then everything allowed', ['23/tcp                     DENY IN     Anywhere', ALL], 1],
    ['a range that holds every port', ['1:65535/tcp                ALLOW IN    Anywhere'], 1],
    ['two ranges that hold every port', ['1:32767/tcp                ALLOW IN    Anywhere', '32768:65535/tcp            ALLOW IN    Anywhere'], 1],
    ['every udp port', [SSH22, 'Anywhere/udp               ALLOW IN    Anywhere'], 1],
    ['everything over IPv6', [SSH22, 'Anywhere (v6)              ALLOW IN    Anywhere (v6)'], 1],
    ['everything on one interface', [SSH22, 'Anywhere on eth0           ALLOW IN    Anywhere'], 2],
    ['the two halves of the address space', [SSH22, 'Anywhere                   ALLOW IN    0.0.0.0/1', 'Anywhere                   ALLOW IN    128.0.0.0/1'], 2],
    ['every port in ranges on one interface', [SSH22, '1:65535/tcp on eth0        ALLOW IN    Anywhere'], 2],
  ];
  for (const [name, rules, code] of rows) {
    test(name, async () => {
      const out = await run({ 'ufw-status.txt': saved(ufwStatus(rules)) });
      assert.equal(statuses(out, CLOSED).includes('kept'), false, text(out));
      assert.equal(out.code, code, text(out));
    });
  }

  test('rules that were understood and open some ports are still kept', async () => {
    const out = await run({ 'ufw-status.txt': saved(ufwStatus([SSH22, '53/udp                     ALLOW IN    Anywhere', '22/tcp (v6)                ALLOW IN    Anywhere (v6)', 'Anywhere                   DENY IN     203.0.113.7'])) });
    assert.equal(out.code, 0, text(out));
  });
});

describe('P2: what collect-host.sh does not make is named and not measured', () => {
  const publishing = 'services:\n  db:\n    image: postgres\n    ports:\n      - "5432:5432"\n';
  for (const name of ['compose.yml', 'docker-compose.yaml', 'compose-files/a.yml', 'etc-ssh/extra.conf', 'etc-ssh/sshd_config.d/a.conf.bak', 'notes.md']) {
    test(name, async () => {
      const out = await run({ [name]: publishing });
      assert.equal(out.code, 2, text(out));
      assert.ok(text(out).includes(name.split('/').slice(0, name.startsWith('compose-files') ? 1 : undefined).join('/')), text(out));
      assert.equal(said(out, DOCKER).includes('no compose file'), false, text(out));
      assert.equal(statuses(out, DOCKER).includes('kept'), false, text(out));
    });
  }
});

describe('the rest of the second reading', () => {
  const apt = (origin, unattended = '1') => ({ 'apt-config.txt': saved(`APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "${unattended}";\nUnattended-Upgrade::Allowed-Origins:: "${origin}";`) });

  test('the security archive is the one of this release', async () => {
    for (const origin of ['origin=X,label=vendor-security', 'Ubuntu:focal-security']) assert.deepEqual(statuses(await run(apt(origin)), UPDATES), ['finding'], origin);
    assert.equal((await run(apt('Ubuntu:noble-security'))).code, 0);
  });

  test('a periodic value nobody knows is not read as on', async () => {
    assert.deepEqual(statuses(await run(apt('Ubuntu:noble-security', 'never')), UPDATES), ['not-measured']);
  });

  test('a wrong folder name is not printed raw with --json', () => {
    const r = spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', 'check-host.mjs'), `no\u009b\u202esuch`, '--json'], { encoding: 'utf8', cwd: folder() });
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.doesNotMatch(r.stdout, /[\u009b\u202e]/);
  });

  const { registers, agents } = loadDescriptions({ pluginsDir: path.dirname(PLUGIN), enabled: null });
  const d = registers.get('backups').d;
  const project = () => {
    const root = folder();
    fs.mkdirSync(path.join(root, 'backups'));
    for (const f of ['jobRecord', 'restoreRecord', 'alertRecord']) fs.writeFileSync(path.join(root, d.example[0][f]), 'the same bytes\n');
    return root;
  };
  const judged = (root, more) => checkRows(d, [d.example[0]], { on: '2026-12-24', root, agents, settings: { maxCopyAge: 7, maxRestoreAge: 90 }, ...more });

  test('a comparison that could not be made is not "different"', { skip: process.platform === 'win32' }, () => {
    const root = project();
    // A sparse file past the size the engine reads into memory.
    for (const f of ['jobRecord', 'restoreRecord']) fs.truncateSync(path.join(root, d.example[0][f]), 3 * 1024 ** 3);
    const r = judged(root);
    assert.equal(r.code, 2, text(r));
  });

  test('with files: false the contents are not read', () => {
    assert.deepEqual(judged(project(), { files: false }).findings, []);
  });
});
