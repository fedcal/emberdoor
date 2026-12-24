/**
 * Ed25519 over the exact bytes of the manifest. The keys are pinned in the app; the signature file has
 * one line for each key that signed, so that a key can be replaced without cutting anybody off.
 */
import { createPublicKey, verify } from 'node:crypto';

/** A pinned key is the base64 of its SPKI form. Anything else stops the app's updates, loudly. */
const publicKey = (text) => createPublicKey({ key: Buffer.from(text, 'base64'), format: 'der', type: 'spki' });

export function createVerify(pinned) {
  const keys = pinned.map(publicKey).filter((key) => key.asymmetricKeyType === 'ed25519');
  return (text, signatures) => String(signatures).split('\n').filter(Boolean)
    .some((line) => keys.some((key) => verify(null, Buffer.from(text, 'utf8'), key, Buffer.from(line, 'base64'))));
}
