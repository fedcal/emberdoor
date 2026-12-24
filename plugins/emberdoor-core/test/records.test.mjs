/**
 * `emberdoor records` — the hash chain over a project's records and the verifying half of its
 * signature (ROADMAP M99). No key is created here: the signature primitive is checked against the
 * published test vector 2 of RFC 8032 section 7.1 (https://www.rfc-editor.org/rfc/rfc8032.txt),
 * which holds a public key, a message and a signature.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createPublicKey } from 'node:crypto';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { verifyBytes, checkSignature, signedBytes } from '../lib/record-signature.mjs';
import { parseChain } from '../lib/record-chain.mjs';
import { STATE_DIRS } from '../lib/names.mjs';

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
function sealed(t, files = { [LEDGER]: ledger(1, 2, 3) }) {
  const dir = project(t, files);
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
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/.test(k)));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd: dir, env, stdio: 'ignore' });
  git('init', '-q');
  git('add', '-f', CHAIN);
  git('commit', '-qm', 'anchor');
  fs.appendFileSync(path.join(dir, LEDGER), `${row(4)}\n`);
  assert.equal(run(dir, 'seal').code, 0);
  assert.equal(run(dir, 'check', '--anchor-commit', 'HEAD').code, 0, 'a longer chain still starts with the committed one');
  fs.rmSync(path.join(dir, CHAIN));
  write(dir, LEDGER, ledger(1, 9, 3));
  run(dir, 'seal');
  const r = run(dir, 'check', '--anchor-commit', 'HEAD');
  assert.equal(r.code, 1, r.out);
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

test('a good signature is tied to its link (the verifier is replaced: nothing here can sign)', (t) => {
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
    assert.equal(run(dir, 'seal').code, 0, name);
    assert.equal(fs.existsSync(path.join(dir, name, 'audit', 'chain.jsonl')), true, name);
    assert.match(run(dir, 'check').out, /2 links; as sealed: 2 rows/, name);
  }
  const both = project(t, Object.fromEntries(dirs.map((name, i) => [`${name}/audit/actions.jsonl`, ledger(i + 1)])));
  assert.equal(run(both, 'seal').code, 0);
  assert.match(run(both, 'check').out, new RegExp(`${dirs.length} links; as sealed: ${dirs.length} rows`));
});
