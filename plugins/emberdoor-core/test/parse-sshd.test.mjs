import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  parseSshdText, loadSshdConfig, effectiveSshd, matchApplies, firstArg, MAX_INCLUDE_DEPTH,
} from '../lib/parse/index.mjs';
import { fixture, fixturePath, assertCnm } from './parse-helpers.mjs';

import fs from 'node:fs';
import { nodeIo } from '../lib/parse/sshd.mjs';

// Fixtures use the real /etc/ssh layout; map it into the fixture tree.
const cloudRoot = fixturePath('sshd', 'cloud-init');
const rooted = {
  readFile: (p) => fixture('sshd', 'cloud-init', p.replace(/^\//, '')),
  glob: (pattern) => {
    const dir = path.dirname(pattern);
    const re = new RegExp(`^${path.basename(pattern).replace(/\./g, '\\.').replace(/\*/g, '.*')}$`);
    return fs.readdirSync(path.join(cloudRoot, dir)).filter((n) => re.test(n)).sort().map((n) => path.join(dir, n));
  },
};

describe('sshd_config: the 50-cloud-init.conf drop-in (research-02 FM1)', () => {
  test('Include at the top plus first-value-wins makes PasswordAuthentication yes effective', () => {
    const loaded = loadSshdConfig('/etc/ssh/sshd_config', { io: rooted });
    assert.equal(loaded.ok, true);
    assert.deepEqual(loaded.files.map((f) => path.basename(f)), ['sshd_config', '50-cloud-init.conf', '99-hardening.conf']);
    const eff = effectiveSshd(loaded.value);
    assert.equal(firstArg(eff, 'PasswordAuthentication'), 'yes');
    assert.match(eff.value.passwordauthentication.file, /50-cloud-init\.conf$/);
    // the later "no" in the main file and in 99-hardening.conf are shadowed, not applied
    assert.equal(firstArg(eff, 'X11Forwarding'), 'no');
    assert.equal(firstArg(eff, 'PermitRootLogin'), 'prohibit-password');
  });
  test('only *.conf files are included, in lexical order', () => {
    const loaded = loadSshdConfig('/etc/ssh/sshd_config', { io: rooted });
    assert.ok(!loaded.files.some((f) => f.endsWith('ignored.txt')));
  });
  test('same fixture read from the real filesystem with the default io', () => {
    const main = path.join(cloudRoot, 'etc/ssh/sshd_config');
    const drop = path.join(cloudRoot, 'etc/ssh/sshd_config.d');
    const text = `Include ${drop}/*.conf\nPasswordAuthentication no\n`;
    const entries = loadSshdConfig(main, { io: { readFile: (p) => (p === main ? Buffer.from(text) : fs.readFileSync(p)), glob: (g) => nodeIo.glob(g) } });
    assert.equal(firstArg(effectiveSshd(entries.value), 'passwordauthentication'), 'yes');
  });
  test('if the Include came last, the main file would win', () => {
    const entries = parseSshdText('PasswordAuthentication no\nInclude x\n').value;
    assert.equal(firstArg(effectiveSshd(entries), 'PasswordAuthentication'), 'no');
  });
});

describe('sshd_config: parsing', () => {
  test('CRLF, BOM and empty fixtures', () => {
    const crlf = parseSshdText(fixture('sshd', 'crlf', 'sshd_config'));
    assert.equal(crlf.value.length, 3);
    assert.equal(firstArg(effectiveSshd(crlf.value), 'passwordauthentication'), 'yes');
    assert.deepEqual(effectiveSshd(crlf.value).value.port.args, ['22', '2222']); // accumulating
    assert.equal(parseSshdText(fixture('sshd', 'bom', 'sshd_config')).value[0].keyword, 'passwordauthentication');
    assert.deepEqual(parseSshdText(fixture('sshd', 'empty', 'sshd_config')).value, []);
  });
  test('malformed', () => {
    assertCnm(parseSshdText(fixture('sshd', 'malformed', 'sshd_config')), 'bad-match');
    assertCnm(parseSshdText('PasswordAuthentication\n'), 'missing-argument');
    assertCnm(parseSshdText('Match User\n'), 'bad-match');
    assertCnm(parseSshdText('Match Colour red\n'), 'bad-match');
    assertCnm(parseSshdText('Match all User x\n'), 'bad-match');
    assertCnm(parseSshdText('Banner "x\n'), 'unterminated-quote');
    assertCnm(parseSshdText(null), 'invalid-input');
  });
  test('keyword=value, quotes, comments, case', () => {
    const e = parseSshdText('Banner="/etc/my banner"\nPERMITROOTLOGIN = no # c\nAllowUsers a "b c"\n').value;
    assert.deepEqual(e[0].args, ['/etc/my banner']);
    assert.deepEqual(e[1].args, ['no']);
    assert.equal(e[1].keyword, 'permitrootlogin');
    assert.deepEqual(e[2].args, ['a', 'b c']);
  });
});

describe('sshd_config: Match scoping', () => {
  const entries = parseSshdText(fixture('sshd', 'match', 'sshd_config')).value;
  test('without a context only global scope is decided; Match lines are unresolved, never guessed', () => {
    const eff = effectiveSshd(entries);
    assert.equal(firstArg(eff, 'passwordauthentication'), 'no');
    assert.ok(eff.unresolved.length >= 3);
    assert.equal(firstArg(eff, 'maxauthtries'), '3'); // Match all always applies
  });
  test('a matching context overrides the global value', () => {
    const eff = effectiveSshd(entries, { user: 'deploy', address: '10.1.2.3', group: ['staff'] });
    assert.equal(firstArg(eff, 'passwordauthentication'), 'yes');
    assert.equal(eff.value.passwordauthentication.scope, 'match');
    assert.equal(firstArg(eff, 'allowtcpforwarding'), 'no');
    assert.equal(firstArg(eff, 'x11forwarding'), 'yes'); // Group *,!wheel
  });
  test('non-matching contexts', () => {
    const outside = effectiveSshd(entries, { user: 'deploy', address: '192.168.0.1', group: 'wheel', localaddress: 'x' });
    assert.equal(firstArg(outside, 'passwordauthentication'), 'no');
    assert.equal(firstArg(outside, 'x11forwarding'), undefined);
    const wrongUser = effectiveSshd(entries, { user: 'bob', address: '10.0.0.1', group: 'wheel' });
    assert.equal(firstArg(wrongUser, 'passwordauthentication'), 'no');
    assert.equal(wrongUser.unresolved.length, 0);
  });
  test('matchApplies: null scope, all, unknown, negation-only, IPv6 and host patterns', () => {
    assert.equal(matchApplies(null), true);
    const m = (text) => parseSshdText(`Match ${text}\nA b\n`).value[1].match;
    assert.equal(matchApplies(m('all')), true);
    assert.equal(matchApplies(m('User a'), {}), 'unknown');
    assert.equal(matchApplies(m('User a Group g'), { user: 'b' }), false);
    assert.equal(matchApplies(m('User !a'), { user: 'b' }), false); // negation alone never matches
    assert.equal(matchApplies(m('User a*,!ab'), { user: 'ax' }), true);
    assert.equal(matchApplies(m('User a*,!ab'), { user: 'ab' }), false);
    assert.equal(matchApplies(m('Address 2001:db8::/32'), { address: '2001:db8::1' }), true);
    assert.equal(matchApplies(m('Address 2001:db8::/32'), { address: '10.0.0.1' }), false);
    assert.equal(matchApplies(m('Address 10.0.0.*'), { address: '10.0.0.9' }), true);
    assert.equal(matchApplies(m('Address 10.0.0.0/8'), { address: 'not-an-ip' }), false);
    assert.equal(matchApplies(m('Host *.Example.COM'), { host: 'a.example.com' }), true);
    assert.equal(matchApplies(m('LocalPort 22'), { localport: 22 }), true);
    assert.equal(matchApplies(m('User a'), { user: null }), 'unknown');
  });
  test('effectiveSshd rejects non-arrays; __proto__ keyword is data', () => {
    assertCnm(effectiveSshd('x'), 'invalid-input');
    const eff = effectiveSshd(parseSshdText('__proto__ yes\n').value);
    assert.equal(Object.getPrototypeOf(eff.value), null);
    assert.equal(firstArg(eff, 'constructor'), undefined);
  });
  test('Match scope resets at the end of an included file and is inherited by it', () => {
    const files = {
      '/m': 'Include /a\nPort 1\n',
      '/a': 'Match User u\nBanner x\n',
    };
    const io = { readFile: (p) => Buffer.from(files[p]), glob: (p) => [p] };
    const e = loadSshdConfig('/m', { io }).value;
    assert.notEqual(e.find((x) => x.keyword === 'banner').match, null);
    assert.equal(e.find((x) => x.keyword === 'port').match, null);
    const inherit = {
      '/m': 'Match User u\nInclude /a\n',
      '/a': 'Banner x\n',
    };
    const e2 = loadSshdConfig('/m', { io: { readFile: (p) => Buffer.from(inherit[p]), glob: (p) => [p] } }).value;
    assert.notEqual(e2.find((x) => x.keyword === 'banner').match, null);
  });
});

describe('sshd_config: loading failures are could-not-measure', () => {
  test('cycle', () => {
    const r = loadSshdConfig('/etc/ssh/sshd_config', {
      io: { readFile: () => Buffer.from('Include /etc/ssh/sshd_config\n'), glob: (p) => [p] },
    });
    assertCnm(r, 'include-cycle');
  });
  test('depth limit', () => {
    let n = 0;
    const io = { readFile: () => Buffer.from(`Include /f${++n}\n`), glob: (p) => [p] };
    assertCnm(loadSshdConfig('/f0', { io }), 'include-too-deep');
    assert.equal(MAX_INCLUDE_DEPTH, 16);
  });
  test('unreadable main file, unreadable include, bad glob, malformed included file', () => {
    const io = (map, glob = (p) => [p]) => ({ readFile: (p) => { if (!(p in map)) throw Object.assign(new Error('x'), { code: 'ENOENT' }); return Buffer.from(map[p]); }, glob });
    assertCnm(loadSshdConfig('/nope', { io: io({}) }), 'unreadable-file');
    assertCnm(loadSshdConfig('/m', { io: io({ '/m': 'Include /gone\n' }) }), 'unreadable-file');
    assertCnm(loadSshdConfig('/m', { io: io({ '/m': 'Include /x*/y\n' }, () => { throw new Error('nope'); }) }), 'bad-include');
    assertCnm(loadSshdConfig('/m', { io: io({ '/m': 'Include /a\n', '/a': 'Match\n' }) }), 'bad-match');
    assertCnm(loadSshdConfig('/m', { io: io({ '/m': '\0\0' }) }));
  });
  test('relative Include resolves against baseDir; the default io matches nothing for a missing dir', () => {
    const seen = [];
    const io = { readFile: (p) => { seen.push(p); return Buffer.from(''); }, glob: (p) => [p] };
    loadSshdConfig('/etc/ssh/sshd_config', { io: { ...io, readFile: (p) => { seen.push(p); return Buffer.from(p.endsWith('config') ? 'Include rel.conf\n' : ''); } }, baseDir: '/base' });
    assert.ok(seen.includes(path.join('/base', 'rel.conf'))); // the loader joins with the host separator
    assert.deepEqual(nodeIo.glob('/definitely/not/here/*.conf'), []);
    assert.deepEqual(nodeIo.glob('/definitely/not/here.conf'), []);
    assert.throws(() => nodeIo.glob('/a*/b*.conf'));
  });
  test('default filesystem io reads real files', () => {
    // The fixture's absolute `Include /etc/ssh/sshd_config.d/*.conf` would read the HOST's drop-ins, which differ
    // per machine (a runner image ships its own files there). Keep every real read, but expand host-absolute
    // globs to nothing so the result does not depend on the machine running the test.
    const hostBlind = { ...nodeIo, glob: (p) => (p.startsWith('/etc/') ? [] : nodeIo.glob(p)) };
    const r = loadSshdConfig(fixturePath('sshd', 'cloud-init', 'etc', 'ssh', 'sshd_config'), { io: hostBlind });
    assert.equal(r.ok, true);
    assertCnm(loadSshdConfig(fixturePath('sshd', 'cycle', 'nothing')), 'unreadable-file');
  });
});
