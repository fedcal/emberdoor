#!/usr/bin/env node
/**
 * Writes the manifest the app reads, from the packages of a release, or changes who is offered one that
 * is already out (a larger or smaller share, a withdrawal), or only says that it still holds. It signs nothing: see sign.mjs.
 *
 *   manifest.mjs new <version> <folder of packages> <out.json> [rollout]
 *   manifest.mjs change <manifest.json> [--rollout N] [--withdraw X.Y.Z]
 *
 * A package marked UNSIGNED is never listed. Exit 0: written. 1: refused. 2: could not measure.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashFile } from '../../src/computer/update/downloads.mjs';
import { APP } from '../../src/core/identity.mjs';
import { FIRST_GOOD } from '../../src/core/foundry-version.mjs';
import { readManifest } from '../../src/core/update/manifest.mjs';
import { Broken, readNotes } from './version.mjs';

/** The only names a release may offer to the updater, by system. */
export const PACKAGES = Object.freeze([
  ['darwin-arm64', (v) => `${APP.file}-${v}-mac-arm64.zip`],
  ['linux-x64', (v) => `${APP.slug}_${v}_amd64.deb`],
]);

/** How long a manifest is believed. After that the app says that it cannot tell, so it has to be made again before. */
const VALID_DAYS = 90;
const dated = (now) => ({ released: now.toISOString(), expires: new Date(now.getTime() + VALID_DAYS * 24 * 60 * 60 * 1000).toISOString() });

export async function newManifest({ version, folder, rollout = 100, now = new Date(), notes = readNotes(version) }) {
  const present = new Set(readdirSync(folder));
  const unsigned = [...present].find((name) => name.includes('UNSIGNED'));
  if (unsigned) throw new Broken(`${unsigned}: a package marked unsigned is never offered`);
  const files = {};
  for (const [target, nameOf] of PACKAGES) {
    const name = nameOf(version);
    if (present.has(name)) files[target] = { name, size: statSync(path.join(folder, name)).size, sha256: await hashFile(path.join(folder, name)) };
  }
  if (Object.keys(files).length === 0) throw new Error(`no package of ${version} in ${folder}`);
  const channel = version.includes('-') ? 'beta' : 'stable';
  return { schema: 1, channel, version, ...dated(now), rollout, withdrawn: [], plugins: { from: FIRST_GOOD }, notes, files };
}

/** A change keeps the list of what was withdrawn, and moves both dates on so that the app believes it, and for longer. */
export function changeManifest(manifest, { rollout, withdraw, now = new Date() }) {
  const withdrawn = withdraw ? [...new Set([...manifest.withdrawn, withdraw])] : manifest.withdrawn;
  return { ...manifest, withdrawn, rollout: rollout ?? manifest.rollout, ...dated(now) };
}

const checked = (manifest) => { const text = `${JSON.stringify(manifest, null, 2)}\n`; readManifest(text, manifest.channel); return text; };
const option = (args, name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);

async function main([mode, ...args]) {
  try {
    if (mode === 'new') {
      const [version, folder, out, rollout] = args;
      writeFileSync(out, checked(await newManifest({ version, folder, rollout: rollout === undefined ? 100 : Number(rollout) })));
    } else if (mode === 'change') {
      const share = option(args, '--rollout');
      const current = JSON.parse(readFileSync(args[0], 'utf8'));
      writeFileSync(args[0], checked(changeManifest(current, { rollout: share === undefined ? undefined : Number(share), withdraw: option(args, '--withdraw') })));
    } else throw new Error('usage: manifest.mjs new|change …');
    return 0;
  } catch (error) {
    console.error(error.message);
    return error instanceof Broken || error.reason === 'bad-manifest' ? 1 : 2;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
