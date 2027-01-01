#!/usr/bin/env node
// Pagefind compiles other people's code into the files of the site's search, and its npm packages carry no notice for it. This script
// takes the notices from the published packages, at the versions in Pagefind's own lock files, and checks each download with its checksum.
// Run it by hand after a new version of Pagefind; gen-notices.mjs stops until it was. It is the only one here that uses the network.
//   node site/scripts/fetch-pagefind-notices.mjs      write site/src/data/pagefind-notices.json
// Exit 2 when something cannot be read, or is not what the lock file says. Node standard library only.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { startedDirectly } from '../../scripts/lib/entry.mjs';
import { COPIED, CRATES, FILES, RUST, SCRIPTS } from './lib/pagefind-parts.mjs';

const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const OUT = path.join(SITE, 'src/data/pagefind-notices.json');
const MOST = 20_000_000;

/** Where Pagefind keeps the source of what a site gets. What it only uses while it is developed is left out. */
const SHIPPED = /^(?:pagefind_web\/src|pagefind_web_js\/lib|pagefind_ui\/(?:default|modular|component)(?!\/(?:_dev_files|build\.js)))\/.*\.(?:js|ts|rs|svelte|css)$/;
const COPY = /copyright|licen[cs]e|github\.com\/|(?:adapted|copied|ported|taken) from/i;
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

/** The files of the source, named from its top folder, that say they hold the work of somebody else. */
export const copiesIn = (files) => Object.entries(files).map(([f, body]) => [f.replace(/^[^/]+\//, ''), body]).filter(([f, body]) => SHIPPED.test(f) && COPY.test(body)).map(([f]) => f).sort();

/** The licence file at the top of a package. Of two licences to choose from, the MIT one, which is the short one. The Unicode one is no choice: it applies as well. */
export function licenceText(files) {
  const names = Object.keys(files).filter((f) => /^[^/]+\/licen[cs]e([.-][^/]*)?$/i.test(f)).sort();
  const own = names.find((f) => /mit/i.test(path.basename(f))) ?? names[0];
  const texts = [...new Set([own, ...names.filter((f) => /unicode/i.test(path.basename(f)))])].map((f) => files[f]?.replaceAll('\r\n', '\n').trim());
  return texts.filter(Boolean).join('\n\n') || undefined;
}
/** A notice that a crate has in the comment at the head of its code. */
export const headNotice = (code) => /\/\*\*?((?:(?!\*\/)[\s\S])*?copyright(?:(?!\*\/)[\s\S])*)\*\//i.exec(code ?? '')?.[1].split('\n').map((l) => l.replace(/^\s*\* ?/, '').trimEnd()).join('\n').trim();

const same = (what, got, expected) => { if (!expected || got !== expected) throw new Error(`${what} is not the file that the lock file of Pagefind names`); };

/** An author as Cargo writes one, "Name <address>", without the address. */
function nameOnly(author) {
  const address = /\s*<.*?>/.exec(author);
  return (address ? author.slice(0, address.index) + author.slice(address.index + address[0].length) : author).trim();
}

async function crate(name, { version, sha256 }) {
  const from = `https://static.crates.io/crates/${name}/${name}-${version}.crate`;
  const body = await read(from);
  same(from, createHash('sha256').update(body).digest('hex'), sha256);
  const files = filesIn(body, (f) => /^[^/]+\/(?:licen[cs]e[^/]*|Cargo\.toml|src\/lib\.rs)$/i.test(f));
  const manifest = files[`${name}-${version}/Cargo.toml`];
  const licence = /^license = "(.*?)"/m.exec(manifest)?.[1];
  const authors = /^authors = \[([\s\S]*?)\]/m.exec(manifest)?.[1].match(/[^"]+(?="\s*,?)/g)?.map(nameOnly).filter((a) => /\w/.test(a)).join(', ');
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

/** The parts copied by hand. A copy that is not in the list, or no longer what the list says, stops the script. */
async function copied(source, version) {
  const files = Object.fromEntries(Object.entries(source).map(([f, body]) => [f.replace(/^[^/]+\//, ''), body]));
  const strange = copiesIn(source).filter((f) => !COPIED.some((c) => c.file === f));
  if (strange.length) throw new Error(`these files of Pagefind say that they hold the work of others: ${strange.join(', ')}. Add them to scripts/lib/pagefind-parts.mjs`);
  return Promise.all(COPIED.map(async (c) => {
    if (!files[c.file]?.includes(c.says)) throw new Error(`${c.file} of Pagefind no longer names ${c.name}: read it again`);
    if (c.integrity) return script(c.name, { version: c.version, integrity: c.integrity, license: c.licence });
    const text = headNotice(files[c.file]);
    if (!text) throw new Error(`${c.file} of Pagefind has no notice at its head: read it again`);
    return { name: c.name, version: `copied in Pagefind ${version}`, licence: c.licence, from: `https://github.com/Pagefind/pagefind/blob/v${version}/${c.file}`, text };
  }));
}

async function main() {
  // It takes no argument: one nobody knows must not start a download that rewrites the data.
  if (process.argv.length > 2) throw new Error('it takes no argument: run it as node site/scripts/fetch-pagefind-notices.mjs');
  const { version } = JSON.parse(readFileSync(path.join(SITE, 'package-lock.json'), 'utf8')).packages['node_modules/pagefind'];
  const source = filesIn(await read(`https://github.com/Pagefind/pagefind/archive/refs/tags/v${version}.tar.gz`), (f) => SHIPPED.test(f.replace(/^[^/]+\//, '')) || /\/(?:package-lock\.json|Cargo\.lock)$/.test(f));
  const at = (file) => source[`pagefind-${version}/${file}`];
  if (!at('pagefind_web/Cargo.lock')) throw new Error('the source of Pagefind has another form: read it again');
  const locked = cratesOf(at('pagefind_web/Cargo.lock'));
  const rust = cratesOf((await read(`https://raw.githubusercontent.com/rust-lang/rust/${RUST.commit}/library/Cargo.lock`)).toString());
  const parts = [];
  for (const [folder, names] of Object.entries(SCRIPTS)) {
    const { packages } = JSON.parse(at(`${folder}/package-lock.json`));
    for (const name of names) parts.push(await script(name, packages[`node_modules/${name}`]));
  }
  parts.push(...await copied(source, version));
  for (const name of CRATES) parts.push(await crate(name, locked[name]));
  for (const name of RUST.crates) parts.push(await crate(name, rust[name]));
  for (const { from, ...one } of FILES) parts.push({ ...one, from, text: (await read(from)).toString().trim() });
  writeFileSync(OUT, `${JSON.stringify({ pagefind: version, read: new Date().toISOString().slice(0, 10), parts }, null, 1)}\n`);
  console.log(`fetch-pagefind-notices: ${parts.length} notices written, for Pagefind ${version}. Read them before you commit them.`);
}

if (startedDirectly(import.meta.url)) {
  main().catch((e) => { console.error(`fetch-pagefind-notices: ${e.message}`); process.exitCode = 2; });
}
