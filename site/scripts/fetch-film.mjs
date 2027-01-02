#!/usr/bin/env node
// Puts the films of the presentation into public/film/ before a build: they are files of a GitHub release,
// never files of this repository, and each one is checked against the sha256 in src/data/film.json.
// With no release named there, nothing is fetched and the site is built without the player.
//   node scripts/fetch-film.mjs
// Exit 0 done or nothing to do, 1 on a download or checksum problem. Node standard library only.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { filmFiles } from '../src/lib/film.mjs';

const RELEASES = 'https://github.com/fedcal/emberdoor/releases/download';
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** Returns the names fetched now. `get` is `fetch`, or a stand-in in the tests. */
export async function fetchFilm({ release, sha256 }, folder, get = fetch) {
  if (!release) return [];
  if (!/^[\w.-]+$/.test(release)) throw new Error(`fetch-film: "${release}" is not a release tag`);
  const names = ['it', 'en'].flatMap((lang) => {
    const f = filmFiles(lang);
    return [f.video, f.silent, f.poster, f.subtitles.it, f.subtitles.en];
  });
  const unchecked = names.filter((name) => !sha256[name]);
  if (unchecked.length) throw new Error(`fetch-film: no sha256 for ${unchecked.join(', ')}`);
  fs.mkdirSync(folder, { recursive: true });
  const fetched = [];
  for (const name of names) {
    const file = path.join(folder, name);
    if (fs.existsSync(file) && digest(fs.readFileSync(file)) === sha256[name]) continue;
    const answer = await get(`${RELEASES}/${release}/${name}`);
    if (!answer.ok) throw new Error(`fetch-film: ${name}: HTTP ${answer.status}`);
    const bytes = Buffer.from(await answer.arrayBuffer());
    if (digest(bytes) !== sha256[name]) throw new Error(`fetch-film: ${name} does not match its sha256`);
    fs.writeFileSync(file, bytes);
    fetched.push(name);
  }
  return fetched;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const site = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const manifest = JSON.parse(fs.readFileSync(path.join(site, 'src/data/film.json'), 'utf8'));
  try {
    const fetched = await fetchFilm(manifest, path.join(site, 'public/film'));
    console.log(manifest.release ? `fetch-film: ${fetched.length} file(s) fetched from ${manifest.release}` : 'fetch-film: no film release named, nothing to fetch');
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
