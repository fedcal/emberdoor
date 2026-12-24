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
    source: [null, '203.0.113.7', '127.0.0.1', '0.0.0.0/0', '::/0', '2001:db8::1'], comment: COMMENTS,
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
  test('each such row makes both answers not measured', async () => {
    for (const change of [...status.map((l) => ({ 'ufw-status.txt': saved(ufwStatus([l, DOOR])) })),
      ...added.map((l) => ({ 'ufw-status.txt': saved('Status: inactive'), 'ufw-added.txt': saved(ufwAdded('ufw allow 22/tcp', l)) }))]) {
      const out = await check([host(change)], { now: NOW });
      const lets = out.results.filter((r) => r.rule === 'firewall-lets-ssh-in').map((r) => r.status);
      assert.deepEqual([out.code, lets], [2, ['not-measured']], JSON.stringify(change));
    }
  });
});

describe('the rows of the third reading', () => {
  const on = (...rows) => ({ 'ufw-status.txt': saved(ufwStatus(rows)) });
  const off = (...rows) => ({ 'ufw-status.txt': saved('Status: inactive'), 'ufw-added.txt': saved(ufwAdded(...rows)) });
  const cases = [
    ['a comment that says (v6) on the denying row', on('22/tcp DENY IN Anywhere   # closed, also (v6)', '22/tcp ALLOW IN Anywhere'), 'finding'],
    ['the same on a row for everything', on('Anywhere DENY IN Anywhere   # all (v6)', '22/tcp ALLOW IN Anywhere'), 'finding'],
    ['::/0 waiting, ufw off', off('ufw allow from ::/0 to any port 22'), 'finding'],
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
