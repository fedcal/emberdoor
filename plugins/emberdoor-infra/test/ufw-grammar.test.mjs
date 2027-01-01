/** The ufw reader against a small model of its own, row by row, over every combination of fields. */
import assert from 'node:assert/strict';
import { after, describe, test } from 'node:test';

import { openness, portAnswer, readAdded, readStatus } from '../lib/firewall.mjs';
import { check } from '../scripts/check-host.mjs';
import { NOW, cleanUp, host, saved, ufwAdded, ufwStatus } from './helpers.mjs';

after(cleanUp);

const every = (fields) => Object.entries(fields).reduce((rows, [key, values]) => rows.flatMap((r) => values.map((v) => ({ ...r, [key]: v }))), [{}]);
const isV6 = (a) => a !== null && a.includes(':');
const isLoopback = (a) => a !== null && (a.startsWith('127.') || a === '::1');
const isEverywhere = (a) => a === null || a === '::/0' || a === '0.0.0.0/0';
const PORTS = {
  all: { list: true, has22: true, tcp: true, udp: true },
  '22': { text: '22', has22: true, tcp: true, udp: true },
  '22/tcp': { text: '22/tcp', has22: true, tcp: true },
  '22/udp': { text: '22/udp', has22: true, udp: true },
  '1:65535/tcp': { text: '1:65535/tcp', list: true, has22: true, tcp: true },
  '80/tcp': { text: '80/tcp', tcp: true },
};
const COMMENTS = [null, 'closed, also (v6)', 'ALLOW IN Anywhere on lo'];

/** The model: what one row, understood, means for a connection from another machine. */
function meaning(row, family) {
  const p = PORTS[row.ports];
  const applies = row.direction === 'IN' && family === row.family && row.iface !== 'lo' && !isLoopback(row.source) && !isLoopback(row.dest);
  const limited = row.iface !== null || !isEverywhere(row.source) || !isEverywhere(row.dest);
  return { applies, limited, opens: row.action === 'ALLOW' || row.action === 'LIMIT', ssh: applies && p.tcp && p.has22, everyPort: applies && Boolean(p.list) };
}

function statusLine(row) {
  const mark = row.family === 'v6' ? ' (v6)' : '';
  const port = PORTS[row.ports].text;
  const to = port === undefined ? (row.dest ?? 'Anywhere') : [row.dest, port].filter(Boolean).join(' ');
  const from = `${row.source ?? 'Anywhere'}${row.source === null ? mark : ''}`;
  return `${to}${mark}${row.iface ? ` on ${row.iface}` : ''}   ${row.action} ${row.direction}   ${from}${row.comment ? `   # ${row.comment}` : ''}`;
}

const TABLE = every({
  action: ['ALLOW', 'DENY', 'LIMIT', 'REJECT'], direction: ['IN', 'OUT'], ports: Object.keys(PORTS),
  dest: [null, '10.0.0.5', '127.0.0.1', '2001:db8::5'], iface: [null, 'eth0', 'lo'],
  source: [null, '203.0.113.7', '127.0.0.1', '::/0', '2001:db8::1'], family: ['v4', 'v6'], comment: COMMENTS,
}).filter((r) => [r.dest, r.source].every((a) => a === null || isV6(a) === (r.family === 'v6')));

const DOOR = '22/tcp   ALLOW IN   Anywhere';
const DOOR6 = '22/tcp (v6)   ALLOW IN   Anywhere (v6)';

describe('ufw status verbose: every combination of fields', () => {
  test(`${TABLE.length} rows, alone and before the rule that lets SSH in`, () => {
    const wrong = [];
    for (const row of TABLE) {
      const line = statusLine(row);
      const alone = readStatus(ufwStatus([line]).split('\n')).rows;
      const before = readStatus(ufwStatus([line, DOOR, DOOR6]).split('\n')).rows;
      for (const family of ['v4', 'v6']) {
        const m = meaning(row, family);
        const lone = m.ssh ? (m.opens ? !m.limited || null : false) : false;
        const first = !m.ssh ? true : m.limited ? (m.opens ? true : null) : m.opens;
        const got = [portAnswer(alone, 22, 'deny', family).open, portAnswer(before, 22, 'deny', family).open];
        if (got[0] !== lone || got[1] !== first) wrong.push(`${family} ${line} -> ${got} not ${[lone, first]}`);
      }
      const o = openness(alone);
      const m = meaning(row, row.family);
      const want = { open: m.everyPort && m.opens && !m.limited, limited: m.everyPort && m.opens && m.limited };
      if (o.unread || o.open !== want.open || o.limited.length > 0 !== want.limited) wrong.push(`closed: ${line} -> ${JSON.stringify(o)}`);
    }
    assert.deepEqual(wrong.slice(0, 10), [], `${wrong.length} rows differ`);
  });
});

describe('ufw show added: every combination of fields', () => {
  const rows = every({
    action: ['allow', 'deny', 'limit', 'reject'], ports: ['22', '22/tcp', '22/udp', '80/tcp'], iface: [null, 'eth0', 'lo'],
    source: [null, '203.0.113.7', '127.0.0.1', '2001:db8::1'], comment: COMMENTS,
  });
  test(`${rows.length} rows`, () => {
    const wrong = [];
    for (const row of rows) {
      const [number, proto] = row.ports.split('/');
      const on = row.iface ? `in on ${row.iface} ` : '';
      const what = row.source === null && !row.iface ? row.ports : `${proto ? `proto ${proto} ` : ''}from ${row.source ?? 'any'} to any port ${number}`;
      const line = `ufw ${row.action} ${on}${what}${row.comment ? ` comment '${row.comment}'` : ''}`;
      const read = readAdded(ufwAdded(line).split('\n'));
      for (const family of ['v4', 'v6']) {
        const fits = row.source === null || row.source === (family === 'v4' ? '0.0.0.0/0' : '::/0') || (!isEverywhere(row.source) && isV6(row.source) === (family === 'v6'));
        const ssh = fits && number === '22' && proto !== 'udp' && row.iface !== 'lo' && !isLoopback(row.source);
        const opens = row.action === 'allow' || row.action === 'limit';
        const limited = row.iface !== null || !isEverywhere(row.source);
        const want = ssh ? (opens ? !limited || null : false) : false;
        const got = portAnswer(read, 22, 'deny', family).open;
        if (got !== want) wrong.push(`${family} ${line} -> ${got} not ${want}`);
      }
    }
    assert.deepEqual(wrong.slice(0, 10), [], `${wrong.length} rows differ`);
  });
});

describe('what the grammar does not cover is not understood', () => {
  const status = ['22/tcp ALLOW Anywhere', '22/tcp ALLOW IN Anywhere 22/tcp', 'Anywhere ALLOW IN 22/tcp', '22/tcp ALLOW IN 999.1.1.1', '22/tcp (v6) ALLOW IN 203.0.113.7',
    'My App ALLOW IN Anywhere', '22/tcp ALLOW IN Anywhere (something)', '22/tcp PERMIT IN Anywhere', '70000/tcp ALLOW IN Anywhere', '22/tcp on eth0 on lo ALLOW IN Anywhere'];
  const added = ['ufw allow 22/tcp sometimes', 'ufw allow from any port 22 proto tcp', 'ufw allow proto udp to any port 22/tcp', 'ufw allow Samba', 'ufw allow from 999.1.1.1',
    "ufw allow 22/tcp comment 'open", 'ufw allow from 203.0.113.7 to 2001:db8::5', 'iptables -A INPUT'];
  const unread = [
    ...status.map((line) => ({ line, table: (rows) => ({ 'ufw-status.txt': saved(ufwStatus(rows)) }), door: DOOR })),
    ...added.map((line) => ({ line, table: (rows) => ({ 'ufw-status.txt': saved('Status: inactive'), 'ufw-added.txt': saved(ufwAdded(...rows)) }), door: 'ufw allow 22/tcp' })),
  ];
  const answers = async (change) => {
    const out = await check([host(change)], { now: NOW });
    const of = (rule) => out.results.filter((r) => r.rule === rule).map((r) => r.status);
    return { code: out.code, found: out.results.some((r) => r.status === 'finding'), lets: of('firewall-lets-ssh-in'), closed: of('firewall-closed-by-default') };
  };

  test('before the SSH rule it may be the one that decides: not measured', async () => {
    for (const { line, table, door } of unread) {
      const got = await answers(table([line, door]));
      assert.deepEqual([got.code, got.lets], [got.found ? 1 : 2, ['not-measured']], line);
    }
  });

  test('after the SSH rule it cannot change who reaches SSH, but it may open anything else', async () => {
    for (const { line, table, door } of unread) {
      const got = await answers(table([door, line]));
      assert.deepEqual(got.lets, ['kept'], line);
      // With ufw off nothing is closed, whatever waits: that is a finding already.
      assert.deepEqual(got.closed, [door === DOOR ? 'not-measured' : 'finding'], line);
    }
  });
});

// Rows as ufw prints them.
describe('profiles, logging, forwarding and routes', () => {
  const table = (...rows) => readStatus(ufwStatus(rows).split('\n')).rows;
  const shut = { open: false, unread: false, limited: [] };
  const ssh = (rows) => ['v4', 'v6'].map((family) => portAnswer(rows, 22, 'deny', family).open);

  test('a forwarding rule lets nobody in and opens nothing on the host', () => {
    const rows = table('80/tcp on docker0          ALLOW FWD   Anywhere on eth0', 'Anywhere on eth0           ALLOW FWD   Anywhere on wg0',
      '80/tcp (v6) on docker0     ALLOW FWD   Anywhere (v6) on eth0', 'Anywhere (v6) on eth0      ALLOW FWD   Anywhere (v6) on wg0');
    assert.deepEqual([ssh(rows), openness(rows)], [[false, false], shut]);
  });

  test('a route waiting is not an incoming rule', () => {
    const rows = readAdded(ufwAdded('ufw route allow in on wg0 out on eth0', 'ufw route allow in on eth0 out on docker0 to any port 80 proto tcp',
      'ufw route allow in on eth0 out on eth1 from 10.0.0.0/8 to 192.168.0.0/16').split('\n'));
    assert.deepEqual([ssh(rows), openness(rows)], [[false, false], shut]);
  });

  test('a profile over IPv6 is a rule for IPv6', () => {
    const rows = table('22/tcp (OpenSSH (v6))      ALLOW IN    Anywhere (v6)');
    assert.deepEqual(ssh(rows), [false, true]);
    assert.deepEqual(ssh(table('22/tcp (OpenSSH)           ALLOW IN    Anywhere')), [true, false]);
  });

  test('(log) and (log-all) are not part of who the rule is for, and the row still counts', () => {
    const allow = '22/tcp                     ALLOW IN    Anywhere';
    assert.deepEqual(ssh(table('22/tcp                     ALLOW IN    Anywhere                   (log) # web')), [true, false]);
    assert.deepEqual(ssh(table('22/tcp                     REJECT IN   Anywhere                   (log-all)', allow)), [false, false]);
    assert.deepEqual(ssh(table('22/tcp                     DENY IN     Anywhere                   (log)', allow)), [false, false]);
  });

  test('Anywhere/tcp at the From end, as ufw prints a rule with a protocol and no port', () => {
    const rows = table('Anywhere/tcp               ALLOW IN    Anywhere/tcp', 'Anywhere/tcp (v6)          ALLOW IN    Anywhere/tcp (v6)');
    assert.deepEqual([ssh(rows), openness(rows)], [[true, true], { open: true, unread: false, limited: [] }]);
    assert.deepEqual(ssh(table('Anywhere/udp               ALLOW IN    Anywhere/udp')), [false, false]);
    assert.deepEqual(openness(table('Anywhere/tcp on lo         LIMIT IN    Anywhere/tcp')), shut);
  });
});

describe('the rows of the third reading', () => {
  const on = (...rows) => ({ 'ufw-status.txt': saved(ufwStatus(rows)) });
  const off = (...rows) => ({ 'ufw-status.txt': saved('Status: inactive'), 'ufw-added.txt': saved(ufwAdded(...rows)) });
  const cases = [
    ['a comment that says (v6) on the denying row', on('22/tcp DENY IN Anywhere   # closed, also (v6)', '22/tcp ALLOW IN Anywhere'), 'finding'],
    ['the same on a row for everything', on('Anywhere DENY IN Anywhere   # all (v6)', '22/tcp ALLOW IN Anywhere'), 'finding'],
    ['::/0 in the table', on('22/tcp ALLOW IN ::/0'), 'finding'],
    ['a comment that says (v6) on the allowing row', on('22/tcp ALLOW IN Anywhere   # office (v6)'), 'kept'],
  ];
  for (const [name, change, status] of cases) {
    test(name, async () => {
      const out = await check([host(change)], { now: NOW });
      assert.deepEqual(out.results.filter((r) => r.rule === 'firewall-lets-ssh-in').map((r) => r.status), [status], JSON.stringify(out, null, 1));
    });
  }
});
