#!/usr/bin/env node
/**
 * The version of a release of the app: the tag `desktop-vX.Y.Z` (or `-beta.N`) and package.json agree,
 * it is later than every earlier tag of the app, and it has notes in both languages.
 * Exit 0: all well. 1: a rule is broken. 2: could not measure. Prints `version=` and `channel=`.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP as IDENTITY, PRODUCT } from '../../src/core/identity.mjs';
import { hidesSomething } from '../../src/core/plain.mjs';
import { compareVersions, isVersion } from '../../src/core/update/version.mjs';

export const PREFIX = 'desktop-v';
const APP = fileURLToPath(new URL('../../', import.meta.url));

export class Broken extends Error {}

export const notesFile = (version, language, app = APP) => path.join(app, 'release-notes', `${version}.${language}.md`);

/** The sentence of the notes that is true only of a copy that looks in the list: the Store's copy never looks. */
const LOOKS = /when a newer version is listed|quando nell[’']elenco c[’']è una versione nuova/i;
const saysItForAll = (text) => text.includes('Microsoft Store') && text.split(/\r?\n/).some((line) => LOOKS.test(line) && !(line.includes('Linux') && line.includes('Microsoft Store')));

export function readNotes(version, app = APP) {
  return Object.fromEntries(['en', 'it'].map((language) => {
    let text = '';
    try { text = readFileSync(notesFile(version, language, app), 'utf8').trim().replaceAll('{name}', IDENTITY.name).replaceAll('{id}', IDENTITY.id).replaceAll('{command}', PRODUCT.command).replaceAll('{documentation}', PRODUCT.documentation); } catch { /* reported below */ }
    if (!text) throw new Broken(`release-notes/${version}.${language}.md is missing or empty`);
    if (text.split(/\r?\n/).some(hidesSomething)) throw new Broken(`release-notes/${version}.${language}.md holds characters that are not seen`);
    if (saysItForAll(text)) throw new Broken(`release-notes/${version}.${language}.md says of every copy that it tells about newer versions: name the Linux package, and say that the Microsoft Store updates its own`);
    return [language, text];
  }));
}

export function checkVersion({ tag, packaged, tags }) {
  const version = String(tag).startsWith(PREFIX) ? tag.slice(PREFIX.length) : null;
  if (!isVersion(version)) throw new Broken(`'${tag}' is not ${PREFIX}X.Y.Z or ${PREFIX}X.Y.Z-beta.N`);
  if (version !== packaged) throw new Broken(`the tag says ${version} and desktop/package.json says ${packaged}`);
  const earlier = tags.filter((t) => t !== tag).map((t) => t.slice(PREFIX.length)).filter(isVersion);
  const above = earlier.find((other) => compareVersions(other, version) >= 0);
  if (above) throw new Broken(`${version} is not later than ${above}: the app never goes back`);
  return { version, channel: version.includes('-') ? 'beta' : 'stable' };
}

function main(tag) {
  try {
    const { version: packaged } = JSON.parse(readFileSync(path.join(APP, 'package.json'), 'utf8'));
    const tags = execFileSync('git', ['-C', APP, 'tag', '--list', `${PREFIX}*`], { encoding: 'utf8' }).split('\n').filter(Boolean);
    const { version, channel } = checkVersion({ tag, packaged, tags });
    readNotes(version);
    console.log(`version=${version}\nchannel=${channel}`);
    return 0;
  } catch (error) {
    console.error(error.message);
    return error instanceof Broken ? 1 : 2;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv[2]);
