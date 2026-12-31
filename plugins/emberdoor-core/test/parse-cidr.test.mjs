import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {
  parseIp, parseCidr, formatIp, formatCidr, cidrContains, cidrOverlaps, cidrSize, parseCidrList,
} from '../lib/parse/index.mjs';
import { fixture, assertCnm } from './parse-helpers.mjs';

describe('CIDR arithmetic', () => {
  test('IPv4 block bounds', () => {
    const c = parseCidr('192.168.1.77/24').value;
    assert.equal(formatCidr(c), '192.168.1.0/24');
    assert.equal(formatIp(4, c.last), '192.168.1.255');
    assert.equal(c.hostBitsSet, true);
    assert.equal(parseCidr('10.0.0.0/8').value.hostBitsSet, false);
    assert.equal(cidrSize('10.0.0.0/8').value, 16_777_216n);
    assert.equal(cidrSize('1.2.3.4').value, 1n);
    assert.equal(cidrSize('0.0.0.0/0').value, 4_294_967_296n);
  });
  test('IPv6 block bounds and RFC 5952 output', () => {
    const c = parseCidr('2001:DB8::1/32').value;
    assert.equal(formatCidr(c), '2001:db8::/32');
    assert.equal(formatIp(6, c.last), '2001:db8:ffff:ffff:ffff:ffff:ffff:ffff');
    assert.equal(cidrSize('::/0').value, 1n << 128n);
  });
  test('RFC 5952 section 4 formatting rules', () => {
    const f = (s) => formatIp(6, parseIp(s).value.address);
    assert.equal(f('2001:0db8:0000:0000:0001:0000:0000:0001'), '2001:db8::1:0:0:1'); // leftmost on a tie
    assert.equal(f('2001:db8:0:1:1:1:1:1'), '2001:db8:0:1:1:1:1:1'); // a single zero group is not shortened
    assert.equal(f('0:0:0:0:0:0:0:0'), '::');
    assert.equal(f('1:0:0:2:0:0:0:3'), '1:0:0:2::3'); // longest run wins
    assert.equal(f('::ffff:192.0.2.1'), '::ffff:c000:201');
    assert.equal(f('1::'), '1::');
  });
  test('accepts the input forms RFC 5952 says to accept', () => {
    for (const s of ['::', '::1', '1::', '1:2:3:4:5:6:7:8', '1:2:3:4:5:6:7::', '::2:3:4:5:6:7:8', '::ffff:1.2.3.4', '64:ff9b::192.0.2.33', 'FE80::1']) {
      assert.equal(parseIp(s).ok, true, s);
      assert.equal(net.isIP(s), 6, s);
    }
  });
  test('agrees with node:net on rejection', () => {
    const bad = ['', '1.2.3', '1.2.3.4.5', '256.1.1.1', '01.2.3.4', '1.2.3.04', '-1.2.3.4', '1.2.3.4 ', ' 1.2.3.4', '1.2.3.a',
      '1::2::3', '1:2:3:4:5:6:7:8:9', '1:2:3:4:5:6:7', ':1', '1:', '12345::', 'g::', ':::', '1::2:3:4:5:6:7:8', 'fe80::1%eth0',
      '::1.2.3', '::1.2.3.256', '1.2.3.4::', '1:2:3:4:5:6:7:1.2.3.4'];
    for (const s of bad) {
      assert.equal(parseIp(s).ok, false, s);
      assert.equal(parseCidr(s).ok, false, s);
    }
    for (const s of ['0.0.0.0', '255.255.255.255', '10.1.2.3']) assert.equal(parseIp(s).ok, net.isIP(s) === 4, s);
  });
  test('bad prefixes and input types', () => {
    for (const s of ['10.0.0.0/33', '::/129', '10.0.0.0/', '10.0.0.0/-1', '10.0.0.0/+8', '10.0.0.0/08', '10.0.0.0/8/8', '10.0.0.0/x']) {
      assert.equal(parseCidr(s).ok, false, s);
    }
    assertCnm(parseCidr('10.0.0.0/33'), 'bad-prefix');
    assertCnm(parseCidr(4), 'invalid-input');
    assertCnm(parseIp(null), 'invalid-input');
    assertCnm(parseIp('nope'), 'bad-address');
    assertCnm(cidrContains('x', '10.0.0.0/8'));
    assertCnm(cidrContains('10.0.0.0/8', 'x'));
    assertCnm(cidrOverlaps('x', '10.0.0.0/8'));
    assertCnm(cidrOverlaps('10.0.0.0/8', 'x'));
    assertCnm(cidrSize('x'));
  });
  test('contains and overlaps', () => {
    assert.equal(cidrContains('10.0.0.0/8', '10.255.0.1').value, true);
    assert.equal(cidrContains('10.0.0.0/8', '11.0.0.1').value, false);
    assert.equal(cidrContains('10.0.0.0/8', '10.1.0.0/16').value, true);
    assert.equal(cidrContains('10.1.0.0/16', '10.0.0.0/8').value, false);
    assert.equal(cidrContains('10.0.0.0/8', '2001:db8::1').value, false);
    assert.equal(cidrContains('2001:db8::/32', '2001:db8:1::/48').value, true);
    assert.equal(cidrOverlaps('10.0.0.0/8', '10.2.0.0/16').value, true);
    assert.equal(cidrOverlaps('10.0.0.0/8', '11.0.0.0/8').value, false);
    assert.equal(cidrOverlaps('10.0.0.0/8', '::/0').value, false);
  });
  test('a hostile prefix on a /32 or /128 cannot widen a block', () => {
    assert.equal(cidrContains('10.0.0.1', '10.0.0.2').value, false);
    assert.equal(cidrContains('10.0.0.1/32', '10.0.0.1').value, true);
  });
});

describe('CIDR list files', () => {
  test('basic, CRLF, BOM fixtures agree', () => {
    for (const f of ['basic', 'crlf']) {
      const r = parseCidrList(fixture('cidr', `${f}.txt`));
      assert.deepEqual(r.value.map(formatCidr), ['10.0.0.0/8', '192.168.1.0/24', '2001:db8::/32'], f);
    }
    assert.deepEqual(parseCidrList(fixture('cidr', 'bom.txt')).value.map(formatCidr), ['10.0.0.0/8']);
  });
  test('empty, comments, malformed', () => {
    assert.deepEqual(parseCidrList(fixture('cidr', 'empty.txt')).value, []);
    assert.deepEqual(parseCidrList('# only\n; c\n\n10.0.0.1 # tail\n').value.map(formatCidr), ['10.0.0.1/32']);
    const bad = parseCidrList(fixture('cidr', 'malformed.txt'));
    assertCnm(bad, 'bad-address');
    assert.equal(bad.line, 1);
    assertCnm(parseCidrList(null), 'invalid-input');
  });
});
