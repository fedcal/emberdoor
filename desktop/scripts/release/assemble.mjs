#!/usr/bin/env node
/**
 * The notes and the manifest of a release, from the packages in release/. It holds no secret: signing is
 * a step of its own (sign.mjs). In a dry run it rehearses manifest and signature on copies, with a key
 * made and forgotten here, and leaves nothing that the app could be offered.
 *
 *   VERSION=… RELEASE=true|false ROLLOUT=… assemble.mjs
 *
 * Writes notes.md and, when a key is pinned, release/<channel>.json; prints manifest=true|false.
 * Exit 0: done. 1: refused. 2: could not measure.
 */
import { generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { cp, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { newManifest, PACKAGES } from './manifest.mjs';
import { signManifest } from './sign.mjs';
import { Broken, readNotes } from './version.mjs';

const APP = fileURLToPath(new URL('../../', import.meta.url));
const NO_KEY = 'This version does not tell you about newer versions: look at the release page.';

async function rehearse(version, folder) {
  const copies = await mkdtemp(path.join(os.tmpdir(), 'foundry-rehearsal-'));
  try {
    const present = await readdir(folder);
    for (const [, nameOf] of PACKAGES) {
      const name = nameOf(version);
      const unsigned = name.replace(/(\.\w+)$/, '-UNSIGNED$1');
      if (present.includes(unsigned)) await cp(path.join(folder, unsigned), path.join(copies, name));
    }
    const manifest = `${JSON.stringify(await newManifest({ version, folder: copies }), null, 2)}\n`;
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const pinned = [publicKey.export({ format: 'der', type: 'spki' }).toString('base64')];
    if (!signManifest(manifest, privateKey.export({ format: 'pem', type: 'pkcs8' }), pinned)) throw new Error('the rehearsal signature did not verify');
  } finally { await rm(copies, { recursive: true, force: true }); }
}

export async function assemble({ version, folder, releasing, keys, notesOut, rollout = 100 }) {
  const notes = readNotes(version);
  const offered = releasing && keys.length > 0;
  await writeFile(notesOut, offered || !releasing ? `${notes.en}\n` : `${notes.en}\n\n${NO_KEY}\n`);
  if (!releasing) {
    await rehearse(version, folder);
    return { manifest: false, rehearsed: true };
  }
  if (offered) {
    const channel = version.includes('-') ? 'beta' : 'stable';
    const manifest = await newManifest({ version, folder, rollout, notes });
    await writeFile(path.join(folder, `${channel}.json`), `${JSON.stringify(manifest, null, 2)}\n`);
  }
  return { manifest: offered, rehearsed: false };
}

async function main(env) {
  try {
    const { keys } = JSON.parse(readFileSync(path.join(APP, 'src', 'data', 'update.json'), 'utf8'));
    const said = await assemble({ version: env.VERSION, folder: path.join(APP, 'release'), releasing: env.RELEASE === 'true', keys, notesOut: path.join(APP, 'notes.md'), rollout: Number(env.ROLLOUT || 100) });
    if (said.rehearsed) console.error('dry run: manifest and signature rehearsed with a throwaway key; nothing is offered');
    else if (!said.manifest) console.error('::warning::no update key is pinned: this version goes out with no update manifest');
    console.log(`manifest=${said.manifest}`);
    return 0;
  } catch (error) {
    console.error(error.message);
    return error instanceof Broken ? 1 : 2;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = await main(process.env);
