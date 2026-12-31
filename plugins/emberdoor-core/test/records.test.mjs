/**
 * `emberdoor records` — the hash chain over a project's records and the verifying half of its
 * signature (ROADMAP M99). The signature primitive is checked against the published test vector 2 of
 * RFC 8032 section 7.1 (https://www.rfc-editor.org/rfc/rfc8032.txt), which holds a public key, a
 * message and a signature. One test makes a throwaway key pair; the private half stays in memory.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createPublicKey, createHash, generateKeyPairSync, sign } from 'node:crypto';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { verifyBytes, checkSignature, signedBytes } from '../lib/record-signature.mjs';
import { parseChain } from '../lib/record-chain.mjs';
import { STATE_DIRS } from '../lib/names.mjs';

const OLD = STATE_DIRS.find((d) => d !== '.emberdoor');
const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'emberdoor.mjs');
const LEDGER = '.emberdoor/audit/actions.jsonl';
const CHAIN = '.emberdoor/audit/chain.jsonl';
const APPROVALS = '.emberdoor/approvals.json';
const RECEIPT = '.emberdoor/scratch/receipts/s1/main.json';

const RFC_KEY = '3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c';
const RFC_SIGNATURE = '92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da'
  + '085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00';
const publicKey = () => createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: Buffer.from(RFC_KEY, 'hex').toString('base64url') }, format: 'jwk' });

const row = (n) => JSON.stringify({ ts: `2026-12-24T10:00:0${n}.000Z`, action: `git push origin b${n}` });

function project(t, files = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'records-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, '.emberdoor'));
  for (const [rel, text] of Object.entries(files)) write(dir, rel, text);
  return dir;
}
function write(dir, rel, text) {
  fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
  fs.writeFileSync(path.join(dir, rel), text);
}
const read = (dir, rel) => fs.readFileSync(path.join(dir, rel), 'utf8');
function run(dir, ...args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|EMBERDOOR_)/.test(k)));
  const r = spawnSync(process.execPath, [CLI, 'records', ...args], { cwd: dir, env: { ...env, EMBERDOOR_PROJECT_DIR: dir }, encoding: 'utf8' });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}
const ledger = (...ns) => ns.map((n) => `${row(n)}\n`).join('');
const gitEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/.test(k)));
const git = (dir, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd: dir, env: gitEnv(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
/** Make `dir` a repository that tracks everything in it now, ignored names included. */
function track(dir) {
  git(dir, 'init', '-q');
  git(dir, 'add', '-A', '-f');
}
function sealed(t, files = { [LEDGER]: ledger(1, 2, 3) }) {
  const dir = project(t, files);
  track(dir);
  const r = run(dir, 'seal');
  assert.equal(r.code, 0, r.out);
  return dir;
}
const anchorIn = (dir) => run(dir, 'anchor').out.trim();

test('an untouched ledger verifies, and the check says what it cannot prove', (t) => {
  const r = run(sealed(t), 'check');
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /3 links; as sealed: 3 rows/);
  assert.match(r.out, /Somebody who can write the chain can rewrite/);
  assert.match(r.out, /No anchor was given/);
});

test('one altered row is reported with the first broken link, exit 1', (t) => {
  const dir = sealed(t);
  write(dir, LEDGER, ledger(1) + `${row(2).replace('b2', 'main')}\n` + ledger(3));
  const r = run(dir, 'check');
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /BREAKS {2}at link 2: \.emberdoor\/audit\/actions\.jsonl line 2/);
  assert.equal(run(dir, 'seal').code, 1, 'never sealed over a break');
  assert.equal(run(dir, 'seal', '--accept-changed').code, 1, 'an altered row is not a changed file');
});

test('a deleted row, an inserted row and a cut ledger each name their line', (t) => {
  for (const [text, line] of [[ledger(1, 3), 2], [ledger(1, 9, 2, 3), 2], [ledger(1, 2), 3]]) {
    const dir = sealed(t);
    write(dir, LEDGER, text);
    const r = run(dir, 'check');
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, new RegExp(`actions\\.jsonl line ${line}:`));
  }
  const dir = sealed(t);
  fs.rmSync(path.join(dir, LEDGER));
  assert.match(run(dir, 'check').out, /line 1: row 1 and every sealed row after it are gone/);
});

test('rows written after the seal are not covered, not broken; a later seal takes them', (t) => {
  const dir = sealed(t);
  fs.appendFileSync(path.join(dir, LEDGER), `${row(4)}\n{"half`);
  const r = run(dir, 'check');
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /not covered {2}\.emberdoor\/audit\/actions\.jsonl rows 4-5 \(the last row is not terminated yet\)/);
  assert.match(run(dir, 'seal').out, /Sealed 1 new link; 4 links/);
});

test('records with no chain are not covered and exit 2, never 0 and never a failure', (t) => {
  const r = run(project(t, { [LEDGER]: ledger(1, 2) }), 'check');
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /not covered {2}\.emberdoor\/audit\/actions\.jsonl rows 1-2/);
  assert.match(r.out, /there is no chain/);
});

test('a project with nothing to seal is not measured and is left alone', (t) => {
  const dir = project(t);
  assert.equal(run(dir, 'seal').code, 2);
  assert.equal(fs.existsSync(path.join(dir, '.emberdoor', 'audit')), false);
  assert.equal(run(dir, 'check').code, 2);
});

test('an edited, removed or half-written link is found in the chain itself', (t) => {
  const edit = (change) => {
    const dir = sealed(t);
    write(dir, CHAIN, change(read(dir, CHAIN).split('\n').filter(Boolean)));
    const r = run(dir, 'check');
    assert.equal(r.code, 1, r.out);
    return r.out;
  };
  assert.match(edit((l) => `${l[0]}\n${l[1].replace('"row":2', '"row":3')}\n${l[2]}\n`), /at link 2: \.emberdoor\/audit\/chain\.jsonl line 2: its own hash/);
  assert.match(edit((l) => `${l[0]}\n${l[2]}\n`), /at link 2: .*its number is 3 where 2 is expected/);
  assert.match(edit((l) => `${l[0]}\n${l[1].slice(0, 30)}`), /at link 2: .*not terminated/);
});

test('line ends rewritten by a checkout do not break the chain', (t) => {
  const dir = sealed(t, { [LEDGER]: ledger(1, 2), [APPROVALS]: '{\n  "approvals": []\n}\n' });
  for (const rel of [LEDGER, CHAIN, APPROVALS]) write(dir, rel, read(dir, rel).replace(/\n/g, '\r\n'));
  assert.equal(run(dir, 'check').code, 0);
});

test('approvals and receipts: a change is reported as a change, and is accepted only when asked', (t) => {
  const dir = sealed(t, { [APPROVALS]: '{"approvals":[]}\n', [RECEIPT]: '{"state":"not-verified"}\n' });
  write(dir, RECEIPT, '{"state":"verified"}\n');
  fs.rmSync(path.join(dir, APPROVALS));
  const r = run(dir, 'check');
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /receipts\/s1\/main\.json: the file changed since it was sealed/);
  assert.match(r.out, /approvals\.json: the file sealed on .* is gone/);
  const refused = run(dir, 'seal');
  assert.equal(refused.code, 1);
  assert.match(refused.out, /--accept-changed/);
  assert.equal(run(dir, 'seal', '--accept-changed').code, 0);
  assert.equal(run(dir, 'check').code, 0);
  assert.equal(parseChain(fs.readFileSync(path.join(dir, CHAIN))).links.length, 4, 'the earlier digests stay');
});

test('a named file is chained; a named file that is missing or outside the project is not passed over', (t) => {
  const dir = project(t, { 'evidence/review.json': '{"ok":true}\n' });
  track(dir);
  assert.equal(run(dir, 'seal', '--include', 'evidence/review.json').code, 0);
  write(dir, 'evidence/review.json', '{"ok":false}\n');
  assert.equal(run(dir, 'check').code, 1, 'a sealed file is checked without being named again');
  assert.equal(run(sealed(t), 'check', '--include', 'no-such.json').code, 2);
  assert.equal(run(dir, 'seal', '--include', '../x').code, 2);
});

test('a link put where a record was is a break; a link in the chain path is not written through', { skip: process.platform === 'win32' }, (t) => {
  const dir = sealed(t);
  write(dir, 'copy', ledger(1, 2, 3));
  fs.rmSync(path.join(dir, LEDGER));
  fs.symlinkSync(path.join(dir, 'copy'), path.join(dir, LEDGER));
  assert.equal(run(dir, 'check').code, 1);
  const files = sealed(t, { [APPROVALS]: '{}\n', copy: '{}\n' });
  fs.rmSync(path.join(files, APPROVALS));
  fs.symlinkSync(path.join(files, 'copy'), path.join(files, APPROVALS));
  assert.equal(run(files, 'seal', '--accept-changed').code, 1, 'a link is not a change that can be accepted');
  const other = project(t, { [LEDGER]: ledger(1), target: '' });
  fs.symlinkSync(path.join(other, 'target'), path.join(other, CHAIN));
  assert.equal(run(other, 'seal').code, 2);
  assert.equal(read(other, 'target'), '');
});

test('a held lock stops a seal with exit 2', (t) => {
  const dir = sealed(t);
  write(dir, `${CHAIN}.lock`, '');
  const r = run(dir, 'seal');
  assert.equal(r.code, 2);
  assert.match(r.out, /another seal/);
});

test('record and chain both rewritten pass without an anchor and fail with one', (t) => {
  const dir = sealed(t);
  const anchor = anchorIn(dir);
  assert.equal(run(dir, 'check', '--anchor', anchor).code, 0);
  fs.rmSync(path.join(dir, CHAIN));
  write(dir, LEDGER, ledger(1, 9, 3));
  assert.equal(run(dir, 'seal').code, 0);
  assert.equal(run(dir, 'check').code, 0, 'the stated limit');
  const r = run(dir, 'check', '--anchor', anchor);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /BREAKS {2}anchor:/);
  fs.rmSync(path.join(dir, CHAIN));
  assert.equal(run(dir, 'check', '--anchor', anchor).code, 1, 'a chain that was anchored and is gone');
  assert.equal(run(dir, 'check', '--anchor', 'nonsense').code, 2);
});

test('the chain committed in git is an anchor, only when asked', (t) => {
  const dir = sealed(t);
  git(dir, 'add', '-f', CHAIN);
  git(dir, 'commit', '-qm', 'anchor');
  const kept = git(dir, 'rev-parse', 'HEAD').trim();
  fs.appendFileSync(path.join(dir, LEDGER), `${row(4)}\n`);
  assert.equal(run(dir, 'seal').code, 0);
  assert.equal(run(dir, 'check', '--anchor-commit', 'HEAD').code, 0, 'a longer chain still starts with the committed one');
  fs.rmSync(path.join(dir, CHAIN));
  write(dir, LEDGER, ledger(1, 9, 3));
  run(dir, 'seal');
  const r = run(dir, 'check', '--anchor-commit', 'HEAD');
  assert.equal(r.code, 1, r.out);
  git(dir, 'add', '-f', CHAIN);
  git(dir, 'commit', '-qm', 'rewritten on top, no history changed');
  assert.equal(run(dir, 'check', '--anchor-commit', 'HEAD').code, 0, 'HEAD follows whoever commits');
  assert.equal(run(dir, 'check', '--anchor-commit', kept).code, 1, 'the id kept elsewhere does not');
  assert.equal(run(dir, 'check', '--anchor-commit', 'no-such-rev').code, 2);
  assert.equal(run(dir, 'check', '--anchor-commit', '--output=x').code, 2);
});

test('the Ed25519 primitive accepts the RFC 8032 vector and refuses it altered', () => {
  const signature = Buffer.from(RFC_SIGNATURE, 'hex');
  assert.equal(verifyBytes(Buffer.from('72', 'hex'), signature, publicKey()), true);
  assert.equal(verifyBytes(Buffer.from('73', 'hex'), signature, publicKey()), false);
});

function signatureFiles(t, dir, statement) {
  const outside = project(t, {
    'key.pem': publicKey().export({ type: 'spki', format: 'pem' }),
    'sig.json': JSON.stringify(statement),
  });
  return { signatureFile: path.join(outside, 'sig.json'), publicKeyFile: path.join(outside, 'key.pem') };
}

test('a bad signature over a sound chain fails verification, exit 1', (t) => {
  const dir = sealed(t);
  const [seq, head] = anchorIn(dir).split(':');
  const files = signatureFiles(t, dir, { v: 1, seq: Number(seq), head, algorithm: 'ed25519', signature: Buffer.from(RFC_SIGNATURE, 'hex').toString('base64') });
  const args = ['check', '--signature', files.signatureFile, '--public-key', files.publicKeyFile];
  const r = run(dir, ...args);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /signature does not verify/);
  assert.equal(run(dir, 'check', '--signature', files.signatureFile).code, 2, 'half of the pair measures nothing');
  write(dir, LEDGER, ledger(1, 9, 3));
  assert.equal(run(dir, ...args).code, 1, 'and a broken chain fails too');
});

/** A key pair in a folder outside the project, as a person keeps it. */
function keyPair(t) {
  const { privateKey, publicKey: pub } = generateKeyPairSync('ed25519');
  const outside = project(t, { 'pub.pem': pub.export({ type: 'spki', format: 'pem' }) });
  fs.writeFileSync(path.join(outside, 'own.pem'), privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  return { own: path.join(outside, 'own.pem'), pub: path.join(outside, 'pub.pem'), sig: path.join(outside, 'head.sig.json') };
}

test('the ledger is signed with a key kept outside the project, and the signature holds until something changes', (t) => {
  const dir = sealed(t);
  const k = keyPair(t);
  const signed = run(dir, 'sign', '--private-key', k.own, '--out', k.sig);
  assert.equal(signed.code, 0, signed.out);
  assert.doesNotMatch(signed.out, /PRIVATE/);
  const args = ['check', '--signature', k.sig, '--public-key', k.pub];
  const good = run(dir, ...args);
  assert.equal(good.code, 0, good.out);
  assert.match(good.out, /signature: holds up to link \d+/);

  const other = keyPair(t);
  assert.equal(run(dir, 'check', '--signature', k.sig, '--public-key', other.pub).code, 1, 'another key: a bad signature');

  // The whole chain written again over other rows: the chain holds by itself, the signature does not.
  write(dir, LEDGER, ledger(1, 9, 3));
  assert.equal(run(dir, ...args).code, 1, 'a row was changed: a broken chain');
  fs.rmSync(path.join(dir, CHAIN));
  assert.equal(run(dir, 'seal').code, 0);
  assert.equal(run(dir, 'check').code, 0);
  assert.match(run(dir, ...args).out, /BREAKS {2}signature:/);
  assert.equal(run(dir, ...args).code, 1);
});

test('signing refuses a key inside the project, by a link too, a wrong key, and a chain that does not hold', (t) => {
  const dir = sealed(t);
  const k = keyPair(t);
  const sign = (key, out = k.sig) => run(dir, 'sign', '--private-key', key, '--out', out);
  fs.copyFileSync(k.own, path.join(dir, 'own.pem'));
  assert.equal(sign(path.join(dir, 'own.pem')).code, 2);
  assert.match(sign(path.join(dir, 'own.pem')).out, /inside the project/);
  if (process.platform !== 'win32') {
    const link = path.join(path.dirname(k.own), 'link.pem');
    fs.symlinkSync(path.join(dir, 'own.pem'), link);
    assert.match(sign(link).out, /inside the project/);
  }
  assert.equal(sign(k.pub).code, 2, 'a public key signs nothing');
  assert.equal(sign(`${k.own}.missing`).code, 2);
  assert.equal(run(dir, 'sign', '--private-key', k.own).code, 2, 'nowhere to write');
  assert.equal(fs.existsSync(k.sig), false);
  write(dir, LEDGER, ledger(1, 9, 3));
  assert.equal(sign(k.own).code, 1, 'a broken chain is not signed');
  assert.equal(fs.existsSync(k.sig), false);
});

test('a good signature is tied to its link (with the verifier replaced, to see what it is given)', (t) => {
  const dir = sealed(t);
  const { links } = parseChain(fs.readFileSync(path.join(dir, CHAIN)));
  const files = signatureFiles(t, dir, { v: 1, seq: 2, head: links[1].hash, algorithm: 'ed25519', signature: 'AAAA' });
  const seen = [];
  const verifier = (message) => { seen.push(message); return true; };
  assert.equal(checkSignature(links, { ...files, root: dir, verifier }).status, 'ok');
  assert.deepEqual(seen[0], signedBytes(2, links[1].hash));
  assert.equal(checkSignature(links.slice(0, 1), { ...files, root: dir, verifier }).status, 'mismatch');
});

test('a key inside the project is warned about, and a private key is refused', (t) => {
  const dir = sealed(t);
  const statement = { v: 1, seq: 1, head: 'a'.repeat(64), algorithm: 'ed25519', signature: 'AAAA' };
  write(dir, 'sig.json', JSON.stringify(statement));
  write(dir, 'key.pem', publicKey().export({ type: 'spki', format: 'pem' }));
  const files = { signatureFile: path.join(dir, 'sig.json'), publicKeyFile: path.join(dir, 'key.pem'), root: dir };
  assert.match(checkSignature([], files).warning, /inside the project/);
  // The marker alone, with no key material.
  write(dir, 'private.pem', `${['-----BEGIN', 'PRIVATE', 'KEY-----'].join(' ')}\n`);
  const r = checkSignature([], { ...files, publicKeyFile: path.join(dir, 'private.pem') });
  assert.equal(r.status, 'unreadable');
  assert.match(r.why, /never give one/);
});

test('the state folder is found under every name, and with several of them every ledger is covered', (t) => {
  const dirs = STATE_DIRS;
  for (const name of dirs) {
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'records-')));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    write(dir, `${name}/audit/actions.jsonl`, ledger(1, 2));
    track(dir);
    assert.equal(run(dir, 'seal').code, 0, name);
    assert.equal(fs.existsSync(path.join(dir, name, 'audit', 'chain.jsonl')), true, name);
    assert.match(run(dir, 'check').out, /2 links; as sealed: 2 rows/, name);
  }
  const both = project(t, Object.fromEntries(dirs.map((name, i) => [`${name}/audit/actions.jsonl`, ledger(i + 1)])));
  track(both);
  assert.equal(run(both, 'seal').code, 0);
  assert.match(run(both, 'check').out, new RegExp(`${dirs.length} links; as sealed: ${dirs.length} rows`));
});

// ---- What was not checked, or was replaced, is never answered with 0 -------------------------------

const WIN = process.platform === 'win32';
const NO_MODES = WIN || process.getuid?.() === 0;
const link = (dir, rel, target) => { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.symlinkSync(target, path.join(dir, rel)); };
const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const unread = (r, rel) => { assert.equal(r.code, 2, r.out); assert.match(r.out, new RegExp(`UNREAD +${literal(rel)}: `)); };

test('an option given empty, or given twice, is an error and never a check that was skipped', (t) => {
  const dir = sealed(t);
  const anchor = anchorIn(dir);
  for (const args of [['--anchor', ''], ['--anchor-commit', ''], ['--signature', '', '--public-key', ''], ['--public-key', ''], ['--signature', ''], ['--include', ''],
    ['--anchor', anchor, '--anchor', anchor], ['--anchor-commit', 'HEAD', '--anchor-commit', 'HEAD']]) {
    const r = run(dir, 'check', ...args);
    assert.equal(r.code, 2, `${JSON.stringify(args)}: ${r.out}`);
    assert.match(r.out, /usage:/);
  }
});

test('anything put where a record was removed is reported and cannot be accepted', { skip: WIN }, (t) => {
  for (const put of [(dir) => link(dir, APPROVALS, path.join(dir, 'copy')), (dir) => fs.mkdirSync(path.join(dir, APPROVALS))]) {
    const dir = sealed(t, { [APPROVALS]: '{}\n', copy: '{}\n' });
    fs.rmSync(path.join(dir, APPROVALS));
    assert.equal(run(dir, 'seal', '--accept-changed').code, 0);
    assert.equal(run(dir, 'check').code, 0, 'the accepted removal');
    put(dir);
    const r = run(dir, 'check');
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /BREAKS {2}at link 2: \.emberdoor\/approvals\.json: /);
    assert.equal(run(dir, 'seal').code, 1);
    assert.equal(run(dir, 'seal', '--accept-changed').code, 1);
    assert.equal(run(dir, 'check').code, 1);
  }
});

test('a link where an unsealed record would be is listed as not read', { skip: WIN }, (t) => {
  const cases = [
    [APPROVALS, APPROVALS, 'nowhere'],
    [RECEIPT, RECEIPT, 'copy'],
    ['.emberdoor/scratch/receipts/s2', '.emberdoor/scratch/receipts/s2', '.'],
    ['.emberdoor/scratch/receipts', '.emberdoor/scratch/receipts', 'empty'],
    ['.emberdoor/audit', LEDGER, 'empty'],
  ];
  for (const [at, named, target] of cases) {
    const dir = sealed(t, { [LEDGER]: ledger(1), copy: '{}\n', 'empty/.keep': '' });
    if (at === '.emberdoor/audit') fs.renameSync(path.join(dir, at), path.join(dir, 'moved'));
    link(dir, at, path.join(dir, target));
    const r = run(dir, 'check');
    assert.equal(r.code, 2, `${at}: ${r.out}`);
    if (at !== '.emberdoor/audit') unread(r, named);
  }
  const dir = project(t, { [`${OLD}/audit/chain.jsonl`]: '', [LEDGER]: ledger(1) });
  fs.rmSync(path.join(dir, OLD), { recursive: true });
  link(dir, OLD, path.join(dir, 'nowhere'));
  unread(run(dir, 'check'), `${OLD}/approvals.json`);
});

test('a folder of records that cannot be listed or entered is listed as not read', { skip: NO_MODES }, (t) => {
  for (const [locked, named] of [[`${OLD}/audit`, `${OLD}/audit/actions.jsonl`], ['.emberdoor/scratch/receipts/s1', '.emberdoor/scratch/receipts/s1'], ['.emberdoor/scratch', '.emberdoor/scratch/receipts']]) {
    const dir = sealed(t, { [APPROVALS]: '{}\n' });
    write(dir, '.emberdoor/config.json', '{}\n'); // stays the main folder, whatever is added
    write(dir, `${locked}/${locked.endsWith('audit') ? 'actions.jsonl' : 'main.json'}`, ledger(1));
    fs.chmodSync(path.join(dir, locked), 0o000);
    try {
      unread(run(dir, 'check'), named);
    } finally {
      fs.chmodSync(path.join(dir, locked), 0o700);
    }
  }
});

test('a chain in a second state folder stops the check and the seal, and is named', (t) => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'records-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  write(dir, `${OLD}/audit/actions.jsonl`, ledger(1, 2, 3));
  track(dir);
  assert.equal(run(dir, 'seal').code, 0);
  write(dir, `${OLD}/audit/actions.jsonl`, ledger(1, 9, 3));
  write(dir, '.emberdoor/config.json', '{}\n');
  const first = run(dir, 'check');
  unread(first, `${OLD}/audit/chain.jsonl`);
  assert.doesNotMatch(first.out, /records seal` starts one/);
  const r = run(dir, 'seal');
  unread(r, `${OLD}/audit/chain.jsonl`);
  assert.match(r.out, /Nothing was sealed/);
  assert.equal(fs.existsSync(path.join(dir, '.emberdoor', 'audit')), false, 'nothing is created');
  assert.equal(run(dir, 'anchor').code, 2);
  // With a chain of its own in the main folder, the other one is still not passed over.
  write(dir, CHAIN, '');
  unread(run(dir, 'check'), `${OLD}/audit/chain.jsonl`);
});

test('a chain that cannot be read is not called empty', { skip: NO_MODES }, (t) => {
  const dir = sealed(t);
  fs.chmodSync(path.join(dir, CHAIN), 0o000);
  try {
    const r = run(dir, 'check');
    unread(r, CHAIN);
    assert.doesNotMatch(r.out, /empty|starts one/);
  } finally {
    fs.chmodSync(path.join(dir, CHAIN), 0o600);
  }
});

test('an anchor or a signature says nothing about later links, and the output says so', (t) => {
  const dir = sealed(t);
  const { privateKey, publicKey: pub } = generateKeyPairSync('ed25519');
  const [seq, head] = anchorIn(dir).split(':');
  const outside = project(t, {
    'key.pem': pub.export({ type: 'spki', format: 'pem' }),
    'sig.json': JSON.stringify({ v: 1, seq: Number(seq), head, algorithm: 'ed25519', signature: sign(null, signedBytes(Number(seq), head), privateKey).toString('base64') }),
  });
  fs.appendFileSync(path.join(dir, LEDGER), `${row(4)}\n${row(5)}\n`);
  assert.equal(run(dir, 'seal').code, 0);
  write(dir, CHAIN, `${read(dir, CHAIN).split('\n').slice(0, 3).join('\n')}\n`);
  assert.equal(run(dir, 'check').code, 0, 'last links cut, no anchor: the stated limit');
  write(dir, LEDGER, ledger(1, 2, 3, 9));
  const r = run(dir, 'check', '--anchor', `${seq}:${head}`, '--signature', path.join(outside, 'sig.json'), '--public-key', path.join(outside, 'key.pem'));
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /anchor: holds up to link 3; it says nothing about later links/);
  assert.match(r.out, /signature: holds up to link 3; it says nothing about later links/);
  assert.match(r.out, /later links can still be cut or rewritten/);
});

const PAGES = {
  en: {
    later: [/links after the anchored or signed one can still be cut or rewritten/i, /new anchor after each seal/i],
    copy: [/seals only the records that git tracks/i, /tracked by git when it was sealed/i, /not on this computer/i, /line ends/i, /--include/],
    moving: [/a branch name or `HEAD` follows whoever can commit/i],
    agent: [/the agent whose actions are recorded/i],
  },
  it: {
    later: [/gli anelli successivi a quello ancorato o firmato si possono ancora tagliare o riscrivere/i, /nuova ancora dopo ogni sigillo/i],
    copy: [/sigilla solo i record che git traccia/i, /tracciato da git quando è stato sigillato/i, /not on this computer/i, /fine riga/i, /--include/],
    moving: [/un nome di ramo o `HEAD` segue chiunque possa fare commit/i],
    agent: [/l'agente di cui si registrano le azioni/i],
  },
};
for (const [lang, claims] of Object.entries(PAGES)) {
  test(`the ${lang} page states the limits of an anchor`, () => {
    const file = fileURLToPath(new URL(`../../../site/src/content/docs/${lang}/how-to/notice-altered-records.md`, import.meta.url));
    const text = fs.readFileSync(file, 'utf8').replace(/\s+/g, ' ');
    for (const claim of Object.values(claims).flat()) assert.match(text, claim);
    assert.doesNotMatch(text, /--anchor-commit (HEAD|main)\b/);
    assert.doesNotMatch(text, /once a receipt is sealed|quando una ricevuta è sigillata|Git is read only when you ask|Git viene letto solo se lo chiedi/i);
    assert.doesNotMatch(text, /never in the copy|non è mai arrivato|still takes the files you name|prende comunque i file che indichi/i);
  });
}

// ---- By default only what git tracks is sealed ------------------------------------------------------

const IGNORE = '.emberdoor/scratch/\n';
/** A project as `init` leaves it, records added to git. */
function initialised(t, files) {
  const dir = project(t, { '.gitignore': IGNORE, ...files });
  git(dir, 'init', '-q');
  git(dir, 'add', '-A');
  return dir;
}
const clone = (t, dir) => {
  git(dir, 'add', '-A');
  git(dir, 'commit', '-qm', 'records');
  const into = path.join(project(t), 'clone');
  git(dir, 'clone', '-q', dir, into);
  return into;
};

test('seal takes what git tracks, says what it left out and why, and takes an ignored file only when named', (t) => {
  const dir = initialised(t, { [LEDGER]: ledger(1, 2), [RECEIPT]: '{}\n' });
  write(dir, APPROVALS, '{}\n'); // present, not yet added
  const r = run(dir, 'seal');
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Sealed 2 new links/);
  assert.match(r.out, /Left out 2 records that git does not track: 1 ignored by git, 1 not added to git yet/);
  assert.doesNotMatch(read(dir, CHAIN), /receipts|approvals/);
  const named = run(dir, 'seal', '--include', RECEIPT);
  assert.equal(named.code, 0, named.out);
  assert.match(named.out, /Sealed 1 new link; 3 links/);
  const own = '.emberdoor/scratch/own.jsonl';
  write(dir, own, `${row(1)}\n`);
  assert.equal(run(dir, 'seal', '--include', own).code, 0);
  fs.appendFileSync(path.join(dir, own), `${row(2)}\n`);
  assert.match(run(dir, 'seal').out, /Sealed 1 new link; 5 links/, 'once in the chain it stays covered');
  write(dir, 'note.json', '{}\n');
  assert.equal(run(dir, 'seal', '--include', 'note.json').code, 0);
  fs.rmSync(path.join(dir, 'note.json'));
  unread(run(dir, 'check'), 'note.json'); // local when it was sealed
});

test('with nothing tracked, nothing is sealed or created, and the reason is given', (t) => {
  const dir = initialised(t, { [RECEIPT]: '{}\n' });
  const r = run(dir, 'seal');
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /Left out 1 record that git does not track: 1 ignored by git/);
  assert.equal(fs.existsSync(path.join(dir, '.emberdoor', 'audit')), false);
});

test('a copy of the project passes on what it holds, and says which sealed files are not on this computer', (t) => {
  const dir = initialised(t, { [LEDGER]: ledger(1, 2), [APPROVALS]: '{}\n', [RECEIPT]: '{}\n' });
  assert.equal(run(dir, 'seal').code, 0);
  const plain = clone(t, dir);
  assert.equal(run(plain, 'check').code, 0, run(plain, 'check').out);

  assert.equal(run(dir, 'seal', '--include', RECEIPT).code, 0);
  const other = clone(t, dir);
  const r = run(other, 'check');
  unread(r, RECEIPT);
  assert.match(r.out, /not on this computer/);
  assert.doesNotMatch(r.out, /BREAKS|is gone/);
  fs.appendFileSync(path.join(other, LEDGER), `${row(3)}\n`);
  const more = run(other, 'seal', '--accept-changed');
  assert.equal(more.code, 2, more.out);
  assert.match(more.out, /Sealed 1 new link/, 'the rest is still sealed');
  assert.doesNotMatch(read(other, CHAIN), /"gone"/);
  assert.equal(run(other, 'check').code, 2);
  unread(run(other, 'anchor'), RECEIPT);

  fs.rmSync(path.join(other, APPROVALS));
  const gone = run(other, 'check');
  assert.match(gone.out, /BREAKS .*approvals\.json: the file sealed on .* is gone/);
});

test('when git cannot answer, the answer is 2', (t) => {
  const dir = project(t, { [APPROVALS]: '{}\n' });
  const refused = run(dir, 'seal');
  unread(refused, APPROVALS);
  assert.match(refused.out, /git cannot say .*--include/);
  assert.equal(fs.existsSync(path.join(dir, '.emberdoor', 'audit')), false);
  assert.equal(run(dir, 'seal', '--include', APPROVALS).code, 0, 'a named file needs no git');
  assert.equal(run(dir, 'check').code, 0);
  fs.rmSync(path.join(dir, APPROVALS));
  assert.equal(run(dir, 'check').code, 1, 'a check asks git nothing: without the note, missing is gone');
});

test('a break together with something unread is 1 for check and anchor, and seal still seals nothing', (t) => {
  const dir = sealed(t);
  write(dir, LEDGER, ledger(1, 9, 3));
  write(dir, `${OLD}/audit/chain.jsonl`, '');
  write(dir, '.emberdoor/config.json', '{}\n');
  for (const command of ['check', 'anchor', 'seal']) {
    const r = run(dir, command);
    assert.equal(r.code, command === 'seal' ? 2 : 1, `${command}: ${r.out}`);
    assert.match(r.out, /BREAKS/);
    assert.match(r.out, /UNREAD|could not measure/i);
  }
});

test('control characters in the chain do not reach the terminal', (t) => {
  const dir = sealed(t, { [APPROVALS]: '{}\n' });
  const link = JSON.parse(read(dir, CHAIN));
  const l = { ...link, at: '\u001b[2J\u202e' };
  write(dir, CHAIN, `${JSON.stringify({ ...l, hash: hashOf(l) })}\n`);
  write(dir, APPROVALS, '{"x":1}\n');
  for (const args of [['check'], ['seal'], ['seal', '--accept-changed']]) {
    const r = run(dir, ...args);
    assert.match(r.out, /sealed on \?/, r.out);
    assert.doesNotMatch(r.out, /[\u001b\u202e]/);
  }
});

test('the chain cannot be named for inclusion under another casing', (t) => {
  const dir = sealed(t);
  const r = run(dir, 'seal', '--include', '.emberdoor/audit/CHAIN.jsonl');
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /--include takes/);
});

test('a renamed state folder is named, with the way to put it right', (t) => {
  const dir = initialised(t, { [LEDGER]: ledger(1, 2), [APPROVALS]: '{}\n' });
  assert.equal(run(dir, 'seal').code, 0);
  fs.renameSync(path.join(dir, '.emberdoor'), path.join(dir, OLD));
  const r = run(dir, 'check');
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, new RegExp(`the chain expects the folder \\.emberdoor/.*rename \\${OLD}/ back to \\.emberdoor/`));
  fs.renameSync(path.join(dir, OLD), path.join(dir, '.emberdoor'));
  assert.equal(run(dir, 'check').code, 0);
});

// ---- A missing sealed file is judged by what the seal wrote down, not by git today -------------------

/** The hash of a link, the note about git included when the link has one. */
function hashOf(l) {
  const fields = [l.v, l.seq, l.at, l.prev, l.path, l.kind, l.row, l.digest, ...(l.held === undefined ? [] : [l.held])];
  return createHash('sha256').update(`record-chain.1\n${JSON.stringify(fields)}`).digest('hex');
}
const linksIn = (dir) => read(dir, CHAIN).split('\n').filter(Boolean).map((line) => JSON.parse(line));
const ignore = (dir, rel, file = '.gitignore') => fs.appendFileSync(path.join(dir, file), `${rel}\n`);
const untrack = (dir, rel) => git(dir, 'rm', '-q', '--cached', rel);

/** Delete `rel` and ask all three commands: 1 each, the break named, and no link added. */
function isGone(dir, rel) {
  const before = read(dir, CHAIN);
  fs.rmSync(path.join(dir, rel), { force: true });
  for (const command of ['check', 'anchor', 'seal']) {
    const r = run(dir, command);
    assert.equal(r.code, 1, `${command}: ${r.out}`);
    assert.match(r.out, new RegExp(`BREAKS .*${literal(rel)}`));
    assert.doesNotMatch(r.out, /not on this computer/);
  }
  assert.equal(read(dir, CHAIN), before);
}

const LATER = {
  'nothing else': () => {},
  'an ignore rule': (dir, rel) => ignore(dir, rel),
  untracked: (dir, rel) => untrack(dir, rel),
  'untracked and ignored': (dir, rel) => { untrack(dir, rel); ignore(dir, rel); git(dir, 'add', '.gitignore'); git(dir, 'commit', '-qm', 'ignore'); },
  'untracked and excluded': (dir, rel) => { untrack(dir, rel); ignore(dir, rel, '.git/info/exclude'); },
  'git cannot answer': (dir) => fs.renameSync(path.join(dir, '.git'), path.join(dir, 'moved-git')),
};
for (const [name, change] of Object.entries(LATER)) {
  test(`sealed as tracked, then ${name}, then deleted: still a break`, (t) => {
    for (const rel of [LEDGER, APPROVALS]) {
      const dir = initialised(t, { [LEDGER]: ledger(1, 2), [APPROVALS]: '{}\n' });
      git(dir, 'commit', '-qm', 'records');
      assert.equal(run(dir, 'seal').code, 0);
      change(dir, rel);
      isGone(dir, rel);
    }
  });
}

test('a sealed file that was renamed is gone from its name', (t) => {
  const dir = initialised(t, { 'note.json': '{}\n' });
  assert.equal(run(dir, 'seal', '--include', 'note.json').code, 0);
  git(dir, 'mv', '-f', 'note.json', 'other.json');
  isGone(dir, 'note.json');
});

test('a file sealed as local is not on this computer, and no command answers 0', (t) => {
  const dir = initialised(t, { [LEDGER]: ledger(1) });
  write(dir, 'note.json', '{}\n');
  assert.equal(run(dir, 'seal', '--include', 'note.json').code, 0);
  assert.deepEqual(linksIn(dir).map((l) => l.held), ['tracked', 'local']);
  ignore(dir, 'note.json');
  fs.rmSync(path.join(dir, 'note.json'));
  for (const command of ['check', 'anchor', 'seal']) unread(run(dir, command), 'note.json');
});

test('one link sealed while tracked is enough for a missing file to be gone', (t) => {
  const dir = initialised(t, { 'note.json': '{}\n' });
  assert.equal(run(dir, 'seal', '--include', 'note.json').code, 0);
  untrack(dir, 'note.json');
  ignore(dir, 'note.json');
  write(dir, 'note.json', '{"x":1}\n');
  assert.equal(run(dir, 'seal', '--accept-changed').code, 0);
  assert.deepEqual(linksIn(dir).map((l) => l.held), ['tracked', 'local']);
  isGone(dir, 'note.json');
});

test('the note about git is inside the hash, and a link without one counts as tracked', (t) => {
  const dir = initialised(t, {});
  write(dir, 'note.json', '{}\n');
  assert.equal(run(dir, 'seal', '--include', 'note.json').code, 0);
  const [link] = linksIn(dir);
  const { held, ...older } = link;
  assert.equal(held, 'local');
  for (const edited of [older, { ...link, held: 'tracked' }]) {
    write(dir, CHAIN, `${JSON.stringify(edited)}\n`);
    assert.match(run(dir, 'check').out, /its own hash does not match/);
  }
  write(dir, CHAIN, `${JSON.stringify({ ...older, hash: hashOf(older) })}\n`);
  fs.rmSync(path.join(dir, 'note.json'));
  const r = run(dir, 'check');
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /BREAKS .*note\.json: the file sealed on .* is gone/);
});

test('line ends are the one change read as no change, in a named binary file too', (t) => {
  const dir = initialised(t, { 'blob.bin': '\u0000a\r\nb\u0000' });
  assert.equal(run(dir, 'seal', '--include', 'blob.bin').code, 0);
  write(dir, 'blob.bin', '\u0000a\nb\u0000');
  assert.equal(run(dir, 'check').code, 0);
});
