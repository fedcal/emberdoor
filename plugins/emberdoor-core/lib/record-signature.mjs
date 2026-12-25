/**
 * The verifying half of a signed record chain (ROADMAP M99, D79). Node standard library only.
 *
 * DESIGN. An Ed25519 signature (RFC 8032) over one link of the chain covers that link and, through
 * the hashes, every link before it. The signed bytes are:
 *
 *     record-chain.1 head\n<link number>\n<link hash, 64 hex characters>\n
 *
 * and the statement is JSON: { "v": 1, "seq", "head", "algorithm": "ed25519", "signature": base64 }.
 * The private key never enters the project and is never given to this code: signing happens
 * wherever the key is kept, and that side is not written. The public key is passed by path, and
 * should be a copy that whoever can write the records cannot replace.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createPublicKey, verify as cryptoVerify } from 'node:crypto';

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

  let real = path.resolve(publicKeyFile);
  let base = path.resolve(root);
  try { real = fs.realpathSync(real); base = fs.realpathSync(base); } catch { /* compared as written */ }
  const rel = path.relative(base, real);
  const warning = rel && !rel.startsWith('..') && !path.isAbsolute(rel)
    ? 'the public key is inside the project: whoever can write the records can replace it too. Keep your copy elsewhere.'
    : null;

  if (!verifier(signedBytes(seq, head), Buffer.from(signature, 'base64'), key)) {
    return { status: 'mismatch', why: 'the signature does not verify with this public key', warning };
  }
  if (links[seq - 1]?.hash !== head) return { status: 'mismatch', why: `the signature is good, but link ${seq} of the chain is not the one signed: the chain was rewritten or cut`, warning };
  return { status: 'ok', seq, warning };
}
