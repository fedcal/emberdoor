#!/usr/bin/env node
/**
 * Adds a signature to a manifest, in `<manifest>.sig`, with the key in DESKTOP_UPDATE_SIGNING_KEY (an Ed25519 private
 * key, PEM). The app wants two, of different keys: the release workflow makes the first, a person makes the second on
 * their own computer with a key that is never on GitHub. A signature is kept only if a key pinned in
 * src/data/update.json made it for this very text. The key is never written, printed or passed on a command line.
 *
 *   sign.mjs <manifest.json>           signs, and says how many are still missing
 *   sign.mjs --check <manifest.json>   needs no key: whether an installed app would believe it
 *
 * Exit 0: signed, or believed. 1: the key is not one the app trusts, or signatures are missing. 2: could not measure.
 */
import { createPrivateKey, sign } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createSigners, createVerify, withSignature } from '../../src/computer/update/verify.mjs';

const CONFIG = fileURLToPath(new URL('../../src/data/update.json', import.meta.url));

/** `{ text, missing }` of the signature file, with this key's line in it, or null when the key is not pinned. */
export function signManifest(text, pem, pinned, before = '') {
  const line = sign(null, Buffer.from(text, 'utf8'), createPrivateKey(pem)).toString('base64');
  return createSigners(pinned)(text, line) ? withSignature(pinned, text, before, line) : null;
}

const readOr = (file, usual) => { try { return readFileSync(file, 'utf8'); } catch (error) { if (error.code === 'ENOENT') return usual; throw error; } };

function check(file, keys) {
  if (createVerify(keys)(readFileSync(file, 'utf8'), readOr(`${file}.sig`, ''))) { console.log('signed by enough of the pinned keys'); return 0; }
  console.error('not signed by enough of the pinned keys: no installed app would believe it');
  return 1;
}

function main([first, second], env) {
  const [checking, file] = [first === '--check', first === '--check' ? second : first];
  const pem = env.DESKTOP_UPDATE_SIGNING_KEY;
  if (!file || (!checking && !pem)) { console.error('usage: DESKTOP_UPDATE_SIGNING_KEY=… sign.mjs <manifest.json>, or sign.mjs --check <manifest.json>'); return 2; }
  try {
    const { keys } = JSON.parse(readFileSync(CONFIG, 'utf8'));
    if (checking) return check(file, keys);
    const signed = signManifest(readFileSync(file, 'utf8'), pem, keys, readOr(`${file}.sig`, ''));
    if (!signed) { console.error('this key is not pinned in src/data/update.json: no installed app would accept it'); return 1; }
    writeFileSync(`${file}.sig`, signed.text);
    console.log(signed.missing === 0 ? 'signed, by enough keys' : `signed; ${signed.missing} more signature needed, with another key`);
    return 0;
  } catch (error) {
    console.error(`could not ${checking ? 'check' : 'sign'}: ${error.code ?? error.name}`);
    return 2;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2), process.env);
