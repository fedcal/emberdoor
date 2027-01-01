// The works of others inside the files that Pagefind puts in the site, by where their notice comes from. fetch-pagefind-notices.mjs reads
// it to take the notices and check-notices.mjs to see that none is missing. The list was made by hand from the source of Pagefind 1.6.0.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';

/** The crates in the search program. Those that only run while it is compiled, such as macros, are left out; unicode-ident is there in case. */
export const CRATES = ['bit-set', 'bit-vec', 'cfg-if', 'hifijson', 'minicbor', 'once_cell', 'pagefind_stem', 'unicode-ident', 'wasm-bindgen', 'wasm-bindgen-shared', 'write-json'];
/** The npm packages inside the scripts, and the folder whose lock file has each. */
export const SCRIPTS = { 'pagefind_ui/default': ['svelte', 'bcp-47', 'is-alphabetical', 'is-alphanumerical', 'is-decimal'], 'pagefind_ui/component': ['adequate-little-templates'], pagefind_web_js: ['mark.js'] };
/** Code that Pagefind copied by hand, so no lock file has it: the file that holds it, and what has to be in that file still. */
export const COPIED = [
  { name: 'fflate', licence: 'MIT', file: 'pagefind_web_js/lib/gz.js', says: 'github.com/101arrowz/fflate' },
  {
    name: 'the-new-css-reset', licence: 'MIT', file: 'pagefind_ui/default/svelte/reset.svelte', says: 'The new CSS reset - version 1.7.2 ',
    version: '1.7.2', integrity: 'sha512-uWlV3w6RU8LdMcMxzwt2XE0LFbOoHT/4u2R0GgohGyJCM29ByQCMJGwnPcTIMw9GQF2H5fGGW12GsDCb+wtq/w==',
  },
];
/** The compiler that made the search program is named inside wasm.unknown.pagefind. Its library is compiled in from source, with these crates. */
export const RUST = { commit: 'f9ceb4a4d', crates: ['dlmalloc', 'hashbrown'] };
/** Licence files of works that no lock file names. The version of Snowball is the one in pagefind_stem. */
export const FILES = [
  { name: 'Rust standard library', version: RUST.commit, licence: 'MIT OR Apache-2.0', from: `https://raw.githubusercontent.com/rust-lang/rust/${RUST.commit}/LICENSE-MIT` },
  { name: 'compiler-builtins', version: RUST.commit, licence: 'MIT AND Apache-2.0 WITH LLVM-exception', from: `https://raw.githubusercontent.com/rust-lang/rust/${RUST.commit}/library/compiler-builtins/LICENSE.txt` },
  { name: 'libm', version: RUST.commit, licence: 'MIT', from: `https://raw.githubusercontent.com/rust-lang/rust/${RUST.commit}/library/compiler-builtins/libm/LICENSE.txt` },
  { name: 'Snowball', version: '3.0.0', licence: 'BSD-3-Clause', from: 'https://raw.githubusercontent.com/snowballstem/snowball/v3.0.0/COPYING' },
];

/** The name of every part, each of which needs a notice. */
export const PARTS = [...Object.values(SCRIPTS).flat(), ...COPIED.map((c) => c.name), ...CRATES, ...RUST.crates, ...FILES.map((f) => f.name)];

const unpacked = (body) => { try { return gunzipSync(body); } catch { return body; } };
/** The packages that the files of the search name by themselves. Most of the scripts are minified and name none, so this finds only some. */
export function namedIn(folder) {
  const found = !existsSync(folder) ? [] : readdirSync(folder).filter((f) => /\.js$|^wasm\./.test(f)).flatMap((f) => {
    const body = unpacked(readFileSync(path.join(folder, f))).toString('latin1');
    const scripts = [...body.matchAll(/node_modules\/((?:@[\w.-]+\/)?[\w.-]+)\//g)];
    return [...scripts, ...body.matchAll(/registry\/src\/[^/\s]+\/([\w-]+?)-\d+\.\d+\.\d+[^/\s]*\//g)].map((m) => m[1]);
  });
  return [...new Set(found)].sort();
}
