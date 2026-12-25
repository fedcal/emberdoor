/** registers/public-ports.json: a public container port is accepted only by a whole, unexpired row. */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, describe, test } from 'node:test';

import { checkRegister, loadDescriptions, today } from '../../emberdoor-core/lib/registers.mjs';
import { check } from '../scripts/check-host.mjs';
import { HOST, NOW, PLUGIN, cleanUp, folder, host, saved } from './helpers.mjs';

after(cleanUp);
const ID = 'public-ports';
const RULE = 'docker-behind-the-firewall';
const DAY = 86_400_000;
const day = (shift = 0, from = NOW) => today(new Date(from + shift * DAY));

const row = (change = {}) => JSON.parse(JSON.stringify({
  id: 'web-https', host: HOST, containers: ['shop-web-1', 'web'], port: '443', decidedBy: 'Ada Example', reason: 'The shop is a public web site', expiresOn: day(30), ...change,
}));
/** A project that keeps these rows. A string is written as it is; null keeps no file. */
function project(rows, name = `${ID}.json`) {
  const root = folder('project-');
  const dir = path.join(root, '.emberdoor', 'registers');
  fs.mkdirSync(dir, { recursive: true });
  if (rows !== null) fs.writeFileSync(path.join(dir, name), typeof rows === 'string' ? rows : JSON.stringify({ register: ID, rows }));
  return root;
}
const WEB = { 'docker-ports.txt': saved('shop-web-1|0.0.0.0:443->443/tcp, [::]:443->443/tcp') };
const run = (rows, change = WEB) => check([host(change)], { now: NOW, root: project(rows) });
const said = (out, status) => out.results.filter((r) => r.rule === RULE && r.status === status).map((r) => r.message).join('\n');

async function stillFound(rows, pattern, change) {
  const out = await run(rows, change);
  assert.equal(out.code, 1, JSON.stringify(out, null, 1));
  assert.match(said(out, 'finding'), pattern);
}

describe('a recorded exception', () => {
  test('whole and not ended: the port is kept, and the answer says who, why and until when', async () => {
    const out = await run([row()]);
    assert.equal(out.code, 0, JSON.stringify(out, null, 1));
    assert.equal(said(out, 'kept'), `container shop-web-1 publishes 443, accepted by Ada Example until ${day(30)}: The shop is a public web site`);
  });

  test('without a register, or with one that says it is empty, the port is a finding', async () => {
    await stillFound(null, /shop-web-1 publishes 443 to every network/);
    await stillFound(JSON.stringify({ register: ID, rows: [], emptyBecause: 'Nothing is public' }), /publishes 443/);
  });

  test('its last day still counts, the day after is a finding again', async () => {
    assert.equal((await run([row({ expiresOn: day() })])).code, 0);
    await stillFound([row({ expiresOn: day(-1) })], /The exception web-https does not count: expiresOn .*1 day ago/);
  });

  test('without a person, a reason or an end date it does not count', async () => {
    for (const field of ['decidedBy', 'reason', 'expiresOn']) {
      await stillFound([row({ [field]: undefined })], new RegExp(`web-https does not count: ${field} is empty`));
      await stillFound([row({ [field]: '  ' })], new RegExp(`web-https does not count: ${field} `));
    }
  });

  test('an end date that is no day, and a program as the person, do not count', async () => {
    await stillFound([row({ expiresOn: 'never' })], /does not count: expiresOn/);
    await stillFound([row({ expiresOn: '2027-02-30' })], /does not count: expiresOn/);
    await stillFound([row({ decidedBy: 'claude' })], /does not count: decidedBy/);
    await stillFound([row({ decidedBy: 'iac-engineer' })], /does not count: decidedBy/);
  });

  test('it covers its own host, container and port, and nothing else', async () => {
    for (const change of [{ host: 'another-host' }, { containers: ['db'] }, { port: '8443' }, { port: '443-444' }]) await stillFound([row(change)], /publishes 443 to every network/);
    const out = await run([row()], { 'docker-ports.txt': saved('shop-web-1|0.0.0.0:443->443/tcp\ndb|0.0.0.0:5432->5432/tcp') });
    assert.equal(out.code, 1);
    assert.equal(said(out, 'finding'), 'container db publishes 5432 to every network the host is on');
    assert.match(said(out, 'kept'), /shop-web-1 publishes 443, accepted/);
  });

  test('one row covers the container and its compose service when it names both', async () => {
    const both = { ...WEB, 'compose/compose.yml': 'services:\n  web:\n    image: nginx\n    ports:\n      - "443:443"\n' };
    assert.equal((await run([row()], both)).code, 0);
    await stillFound([row({ containers: ['shop-web-1'] })], /service web publishes 443/, both);
  });

  test('a port chosen at random cannot be accepted', async () => {
    const random = { 'compose/compose.yml': 'services:\n  web:\n    image: nginx\n    ports:\n      - 443\n' };
    await stillFound([row({ port: 'a random port' })], /does not count: port/, random);
  });

  test('a renewed row counts while the ended one is still there', async () => {
    assert.equal((await run([row({ expiresOn: day(-1) }), row({ id: 'web-https-2' })])).code, 0);
  });

  test('it accepts a port and no other rule', async () => {
    const out = await run([row()], { ...WEB, 'reboot.txt': saved('present') });
    assert.equal(out.code, 1);
    assert.equal(said(out, 'finding'), '');
  });
});

describe('what could not be read accepts nothing', () => {
  test('agent names that could not be read accept nothing', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, async () => {
    const root = project([row({ decidedBy: 'My-Reviewer' })]);
    const agents = path.join(root, '.claude', 'agents');
    fs.mkdirSync(agents, { recursive: true });
    fs.chmodSync(agents, 0);
    try {
      const out = await check([host(WEB)], { now: NOW, root });
      assert.equal(out.code, 2, JSON.stringify(out, null, 1));
      assert.match(said(out, 'finding'), /publishes 443/);
    } finally { fs.chmodSync(agents, 0o700); }
  });

  test('a register that is broken is 2, and the port is still a finding', async () => {
    for (const text of ['{', JSON.stringify({ register: 'backups', rows: [] })]) {
      const out = await run(text);
      assert.equal(out.code, 2);
      assert.match(out.unmeasured.join(), /recorded exceptions/);
      assert.match(said(out, 'finding'), /publishes 443/);
    }
  });

  test('an export that does not say which host it is from is 2, and the port is still a finding', async () => {
    const out = await run([row()], { ...WEB, 'host.txt': null });
    assert.equal(out.code, 2);
    assert.match(said(out, 'finding'), /publishes 443/);
  });
});

test('a spreadsheet works too, and the command a person runs reads the project it runs in', () => {
  const now = Date.now();
  const root = project(`id;host;containers;port;decidedBy;reason;expiresOn\nweb-https;${HOST};shop-web-1;443;Ada Example;Public shop;${day(30, now)}\n`, `${ID}.csv`);
  const cli = (cwd) => spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', 'check-host.mjs'), host({ ...WEB, 'date.txt': saved('2026-01-01T00:00:00Z') })], { cwd, encoding: 'utf8' });
  const accepted = cli(root);
  assert.equal(accepted.status, 0, accepted.stdout + accepted.stderr);
  assert.match(accepted.stdout, new RegExp(`Host: ${HOST}`));
  assert.match(accepted.stdout, /accepted by Ada Example until/);
  assert.equal(cli(project(null)).status, 1);
});

test('the register check says the same: ended is 1, whole is 0', () => {
  const loaded = loadDescriptions({ pluginsDir: path.dirname(PLUGIN), enabled: null });
  const codeOf = (rows) => checkRegister(ID, { root: project(rows), loaded, on: day() }).code;
  assert.equal(codeOf([row()]), 0);
  assert.equal(codeOf([row({ expiresOn: day(-1) })]), 1);
  assert.equal(codeOf([row({ reason: undefined })]), 1);
});
