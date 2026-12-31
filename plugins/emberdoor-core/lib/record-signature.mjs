/**
 * Signing a record chain and checking the signature (ROADMAP M99, D79). Node standard library only.
 *
 * DESIGN. An Ed25519 signature (RFC 8032) over one link of the chain covers that link and, through
 * the hashes, every link before it. The signed bytes are:
 *
 *     record-chain.1 head\n<link number>\n<link hash, 64 hex characters>\n
 *
 * and the statement is JSON: { "v": 1, "seq", "head", "algorithm": "ed25519", "signature": base64 }.
 * The private key is kept outside the project: `sign` is given its path, refuses one inside the
 * project, and neither prints, copies nor makes keys. Whatever can read the key can sign, an agent of
 * the same account included, so a key on another device or behind a prompt says more. The public key is
 * passed by path, and should be a copy that whoever can write the records cannot replace.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createPrivateKey, createPublicKey, sign as cryptoSign, verify as cryptoVerify } from 'node:crypto';

const MAX_INPUT = 64 * 1024;

export const signedBytes = (seq, head) => Buffer.from(`record-chain.1 head\n${seq}\n${head}\n`, 'utf8');

/** The primitive: does this Ed25519 signature hold for these bytes and this public key? */
export function verifyBytes(message, signature, publicKey) {
  return cryptoVerify(null, message, publicKey, signature);
}

const readSmall = (file) => {
  const stat = fs.statSync(file);
  if (!stat.isFile() || stat.size > MAX_INPUT) throw new Error('not a small regular file');
  return fs.readFileSync(file, 'utf8');
};

/** Is the file in the project, once links are followed? */
function insideProject(file, root) {
  let real = path.resolve(file);
  let base = path.resolve(root);
  try { real = fs.realpathSync(real); base = fs.realpathSync(base); } catch { /* compared as written */ }
  const rel = path.relative(base, real);
  return Boolean(rel) && !rel.startsWith('..') && !path.isAbsolute(rel);
}

/** The signed statement over the last of `links`: `{ statement }`, or `{ why }` when there is none. */
export function signHead(links, { privateKeyFile, root }) {
  if (insideProject(privateKeyFile, root)) return { why: 'the private key is inside the project: whoever can write the records can use it. Keep it elsewhere, and make a new one if this was ever committed' };
  let pem;
  try { pem = readSmall(privateKeyFile); } catch { return { why: 'the private key file cannot be read' }; }
  let key;
  try { key = createPrivateKey(pem); } catch { return { why: 'that file is not a private key in PEM form without a passphrase' }; }
  if (key.asymmetricKeyType !== 'ed25519') return { why: 'the private key is not an Ed25519 key' };
  const head = links.at(-1).hash;
  return { statement: { v: 1, seq: links.length, head, algorithm: 'ed25519', signature: cryptoSign(null, signedBytes(links.length, head), key).toString('base64') } };
}

/**
 * `status`: ok (with `seq`), mismatch (the signature does not hold, or signs a link that is not in
 * the chain) or unreadable (nothing could be measured). `warning` when the key lives in the project.
 */
export function checkSignature(links, { signatureFile, publicKeyFile, root, verifier = verifyBytes }) {
  const no = (why) => ({ status: 'unreadable', why });
  let statement; let pem;
  try { statement = JSON.parse(readSmall(signatureFile)); } catch { return no('the signature file cannot be read as a JSON statement'); }
  try { pem = readSmall(publicKeyFile); } catch { return no('the public key file cannot be read'); }
  if (/PRIVATE KEY/.test(pem)) return no('that file holds a private key: never give one to this command; pass the public key');
  let key;
  try { key = createPublicKey(pem); } catch { return no('the public key file is not a PEM public key'); }
  if (key.asymmetricKeyType !== 'ed25519') return no('the public key is not an Ed25519 key');
  const { v, seq, head, algorithm, signature } = statement ?? {};
  if (v !== 1 || algorithm !== 'ed25519' || !Number.isInteger(seq) || seq < 1
    || !/^[0-9a-f]{64}$/.test(String(head)) || typeof signature !== 'string') return no('the signature file is not a version 1 Ed25519 statement');

  const warning = insideProject(publicKeyFile, root)
    ? 'the public key is inside the project: whoever can write the records can replace it too. Keep your copy elsewhere.'
    : null;

  if (!verifier(signedBytes(seq, head), Buffer.from(signature, 'base64'), key)) {
    return { status: 'mismatch', why: 'the signature does not verify with this public key', warning };
  }
  if (links[seq - 1]?.hash !== head) return { status: 'mismatch', why: `the signature is good, but link ${seq} of the chain is not the one signed: the chain was rewritten or cut`, warning };
  return { status: 'ok', seq, warning };
}
