#!/usr/bin/env node
// Pagefind compiles other people's code into the files of the site's search, and its npm packages carry no notice for it. This script
// takes the notices from the published packages, at the versions in Pagefind's own lock files, and checks each download with its checksum.
// Run it by hand after a new version of Pagefind; gen-notices.mjs stops until it was. It is the only one here that uses the network.
//   node site/scripts/fetch-pagefind-notices.mjs      write site/src/data/pagefind-notices.json
// Exit 2 when something cannot be read, or is not what the lock file says. Node standard library only.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';

const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const OUT = path.join(SITE, 'src/data/pagefind-notices.json');
const MOST = 20_000_000;

/** The crates that end up in the search program. Those that only run while it is compiled, such as macros, are left out. */
const CRATES = ['bit-set', 'bit-vec', 'cfg-if', 'hifijson', 'minicbor', 'once_cell', 'pagefind_stem', 'wasm-bindgen', 'wasm-bindgen-shared', 'write-json'];
/** The npm packages inside the scripts, and the folder whose lock file has each. */
const SCRIPTS = { 'pagefind_ui/default': ['svelte', 'bcp-47', 'is-alphabetical', 'is-alphanumerical', 'is-decimal'], 'pagefind_ui/component': ['adequate-little-templates'], pagefind_web_js: ['mark.js'] };
/** What no lock file names. Read again with each version: the compiler is named inside wasm.unknown.pagefind, Snowball in pagefind_stem. */
const ALSO = [
  { name: 'Rust standard library', version: 'f9ceb4a4d', licence: 'MIT OR Apache-2.0', from: 'https://raw.githubusercontent.com/rust-lang/rust/f9ceb4a4d/LICENSE-MIT' },
  { name: 'Snowball', version: '3.0.0', licence: 'BSD-3-Clause', from: 'https://raw.githubusercontent.com/snowballstem/snowball/v3.0.0/COPYING' },
];
/** A licence file that its project added after the version in use. */
const LATER = { hifijson: 'https://raw.githubusercontent.com/01mf02/hifijson/91e6e0639e321f7d2d1e28c0eefb4a9fe6dbad33/LICENSE-MIT' };

async function read(url) {
  const answer = await fetch(url, { headers: { 'user-agent': 'emberdoor-notices' }, signal: AbortSignal.timeout(30_000) });
  if (!answer.ok) throw new Error(`${url} answered ${answer.status}`);
  const body = Buffer.from(await answer.arrayBuffer());
  if (body.length > MOST) throw new Error(`${url} is larger than expected`);
  return body;
}

/** { path: text } of the files of a .tgz that `wanted` accepts. Nothing is written to the disk. */
export function filesIn(tgz, wanted) {
  const tar = gunzipSync(tgz, { maxOutputLength: MOST * 5 });
  const field = (at, from, length) => tar.toString('utf8', at + from, at + from + length).replace(/\0[\s\S]*$/, '');
  const found = {};
  for (let at = 0; at + 512 <= tar.length && tar[at] !== 0;) {
    const size = parseInt(field(at, 124, 12).trim() || '0', 8);
    const name = [field(at, 345, 155), field(at, 0, 100)].filter(Boolean).join('/');
    if (/^[0\0]?$/.test(field(at, 156, 1)) && wanted(name)) found[name] = tar.toString('utf8', at + 512, at + 512 + size);
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return found;
}

/** The version and the checksum of each crate of a Cargo.lock. */
export const cratesOf = (lock) => Object.fromEntries(lock.split('[[package]]').slice(1).map((block) => {
  const value = (key) => new RegExp(`^${key} = "(.*?)"`, 'm').exec(block)?.[1];
  return [value('name'), { version: value('version'), sha256: value('checksum') }];
}));

/** The licence file at the top of a package. Of two licences to choose from, the MIT one, which is the short one. */
export function licenceText(files) {
  const names = Object.keys(files).filter((f) => /^[^/]+\/licen[cs]e([.-][^/]*)?$/i.test(f)).sort();
  return files[names.find((f) => /mit/i.test(path.basename(f))) ?? names[0]]?.replaceAll('\r\n', '\n').trim();
}
/** A notice that a crate has in the comment at the head of its code. */
export const headNotice = (code) => /\/\*\*?((?:(?!\*\/)[\s\S])*?copyright(?:(?!\*\/)[\s\S])*)\*\//i.exec(code ?? '')?.[1].split('\n').map((l) => l.replace(/^\s*\* ?/, '').trimEnd()).join('\n').trim();

const same = (what, got, expected) => { if (!expected || got !== expected) throw new Error(`${what} is not the file that the lock file of Pagefind names`); };

async function crate(name, { version, sha256 }) {
  const from = `https://static.crates.io/crates/${name}/${name}-${version}.crate`;
  const body = await read(from);
  same(from, createHash('sha256').update(body).digest('hex'), sha256);
  const files = filesIn(body, (f) => /^[^/]+\/(?:licen[cs]e[^/]*|Cargo\.toml|src\/lib\.rs)$/i.test(f));
  const manifest = files[`${name}-${version}/Cargo.toml`];
  const licence = /^license = "(.*?)"/m.exec(manifest)?.[1];
  const authors = /^authors = \[([\s\S]*?)\]/m.exec(manifest)?.[1].match(/[^"]+(?="\s*,?)/g)?.map((a) => a.replace(/\s*<.*?>/, '').trim()).filter((a) => /\w/.test(a)).join(', ');
  const later = LATER[name];
  const own = licenceText(files) ?? (later && (await read(later)).toString().trim());
  const head = headNotice(files[`${name}-${version}/src/lib.rs`]);
  const stated = `The package has no licence file. It states: licence ${licence}${authors ? `, author ${authors}` : ''}.`;
  return { name, version, licence, from: later ?? from, text: [own ?? stated, ...(own ? [] : [head])].filter(Boolean).join('\n\n') };
}

async function script(name, { version, integrity, license }) {
  const from = `https://registry.npmjs.org/${name}/-/${name}-${version}.tgz`;
  const body = await read(from);
  same(from, `sha512-${createHash('sha512').update(body).digest('base64')}`, integrity);
  const text = licenceText(filesIn(body, (f) => /licen[cs]e/i.test(f)));
  if (!text) throw new Error(`${from} has no licence file`);
  return { name, version, licence: license, from, text };
}

async function main() {
  const { version } = JSON.parse(readFileSync(path.join(SITE, 'package-lock.json'), 'utf8')).packages['node_modules/pagefind'];
  const source = `https://raw.githubusercontent.com/Pagefind/pagefind/v${version}`;
  const locked = cratesOf((await read(`${source}/pagefind_web/Cargo.lock`)).toString());
  const parts = [];
  for (const [folder, names] of Object.entries(SCRIPTS)) {
    const { packages } = JSON.parse(await read(`${source}/${folder}/package-lock.json`));
    for (const name of names) parts.push(await script(name, packages[`node_modules/${name}`]));
  }
  for (const name of CRATES) parts.push(await crate(name, locked[name]));
  for (const { from, ...one } of ALSO) parts.push({ ...one, from, text: (await read(from)).toString().trim() });
  writeFileSync(OUT, `${JSON.stringify({ pagefind: version, read: new Date().toISOString().slice(0, 10), parts }, null, 1)}\n`);
  console.log(`fetch-pagefind-notices: ${parts.length} notices written, for Pagefind ${version}. Read them before you commit them.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(`fetch-pagefind-notices: ${e.message}`); process.exitCode = 2; });
}
