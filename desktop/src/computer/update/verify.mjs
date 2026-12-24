/**
 * Ed25519 over the text of the manifest, which is then the text that is read. The keys are pinned in the app. The
 * signature file has one line for each key that signed, and two different keys have to: one signs in the release
 * workflow, the other on the computer of a person and never on GitHub. So who takes over the account there, or steals
 * one key, cannot offer anything. With a third key pinned, one that is lost can be replaced without cutting anybody off.
 */
import { createPublicKey, verify } from 'node:crypto';
import { SIGNATURES } from '../../core/update/off.mjs';

/** A pinned key is the base64 of its SPKI form. Anything else stops the app's updates, loudly. */
const publicKey = (text) => createPublicKey({ key: Buffer.from(text, 'base64'), format: 'der', type: 'spki' });
const linesOf = (signatures) => String(signatures).split('\n').filter(Boolean);

/** `signedBy(text, line)`: which of the pinned keys made this signature, or null. */
export function createSigners(pinned) {
  const keys = pinned.map((text) => [text, publicKey(text)]).filter(([, key]) => key.asymmetricKeyType === 'ed25519');
  return (text, line) => keys.find(([, key]) => verify(null, Buffer.from(text, 'utf8'), key, Buffer.from(line, 'base64')))?.[0] ?? null;
}

export function createVerify(pinned) {
  const signedBy = createSigners(pinned);
  return (text, signatures) => new Set(linesOf(signatures).map((line) => signedBy(text, line)).filter(Boolean)).size >= SIGNATURES;
}

/** The lines that still hold for this text, one for each key, with `added` among them. */
export function withSignature(pinned, text, signatures, added) {
  const signedBy = createSigners(pinned);
  const byKey = new Map([...linesOf(signatures), added].map((line) => [signedBy(text, line), line]));
  byKey.delete(null);
  return { text: `${[...byKey.values()].join('\n')}\n`, missing: Math.max(0, SIGNATURES - byKey.size) };
}
