#!/usr/bin/env node
/**
 * Signs a manifest with the key in DESKTOP_UPDATE_SIGNING_KEY (an Ed25519 private key, PEM) and writes
 * `<manifest>.sig`. The signature is kept only if a key pinned in src/data/update.json verifies it.
 * The key is never written, printed or passed on a command line.
 * Exit 0: signed. 1: the key is not one the app trusts. 2: there is no key to sign with.
 */
import { createPrivateKey, sign } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createVerify } from '../../src/computer/update/verify.mjs';

const CONFIG = fileURLToPath(new URL('../../src/data/update.json', import.meta.url));

export function signManifest(text, pem, pinned) {
  const signature = sign(null, Buffer.from(text, 'utf8'), createPrivateKey(pem)).toString('base64');
  return createVerify(pinned)(text, signature) ? `${signature}\n` : null;
}

function main(file, env) {
  const pem = env.DESKTOP_UPDATE_SIGNING_KEY;
  if (!file || !pem) { console.error('usage: DESKTOP_UPDATE_SIGNING_KEY=… sign.mjs <manifest.json>'); return 2; }
  try {
    const { keys } = JSON.parse(readFileSync(CONFIG, 'utf8'));
    const signature = signManifest(readFileSync(file, 'utf8'), pem, keys);
    if (!signature) { console.error('this key is not pinned in src/data/update.json: no installed app would accept it'); return 1; }
    writeFileSync(`${file}.sig`, signature);
    return 0;
  } catch (error) {
    console.error(`could not sign: ${error.code ?? error.name}`);
    return 2;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv[2], process.env);
