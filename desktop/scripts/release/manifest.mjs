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
import { FIRST_GOOD } from '../../src/core/emberdoor-version.mjs';
import { readManifest, VALID_DAYS } from '../../src/core/update/manifest.mjs';
import { PACKAGES } from '../../src/core/update/packages.mjs';
import { Broken, readNotes } from './version.mjs';

const PUBLISHED = fileURLToPath(new URL('../../../site/public/desktop/', import.meta.url));
const channelOf = (version) => (version.includes('-') ? 'beta' : 'stable');

/**
 * The versions that were withdrawn, from the manifest of the same channel that is on the site: a new release that forgot
 * them would stop telling those who still have one. No manifest there is a first release; one that cannot be read stops this.
 */
export function withdrawnBefore(version, folder = PUBLISHED) {
  const file = path.join(folder, `${channelOf(version)}.json`);
  let text;
  try { text = readFileSync(file, 'utf8'); } catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  try { return readManifest(text, channelOf(version)).withdrawn; } catch { throw new Broken(`${file} is there and cannot be read: which versions were withdrawn is not known`); }
}

/** After `VALID_DAYS` the app says that it cannot tell, so a manifest has to be made again before. */
const dated = (now) => ({ released: now.toISOString(), expires: new Date(now.getTime() + VALID_DAYS * 24 * 60 * 60 * 1000).toISOString() });

export async function newManifest({ version, folder, rollout = 100, now = new Date(), notes = readNotes(version), published = PUBLISHED, withdrawn = withdrawnBefore(version, published) }) {
  const present = new Set(readdirSync(folder));
  const unsigned = [...present].find((name) => name.includes('UNSIGNED'));
  if (unsigned) throw new Broken(`${unsigned}: a package marked unsigned is never offered`);
  const files = {};
  for (const [target, nameOf] of PACKAGES) {
    const name = nameOf(version);
    if (present.has(name)) files[target] = { name, size: statSync(path.join(folder, name)).size, sha256: await hashFile(path.join(folder, name)) };
  }
  if (Object.keys(files).length === 0) throw new Error(`no package of ${version} in ${folder}`);
  return { schema: 1, channel: channelOf(version), version, ...dated(now), rollout, withdrawn, plugins: { from: FIRST_GOOD }, notes, files };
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
