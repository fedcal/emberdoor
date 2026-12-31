#!/usr/bin/env node
// Each package with code in the built site has its licence notice on the page project/notices, in both languages, and the foot of the
// site links to it. Reads site/dist and what the build wrote down (lib/shipped.mjs); runs as part of the `postbuild` step.
//   node scripts/check-notices.mjs [--site <folder>]
//   node scripts/check-notices.mjs --write      put the packages found in src/data/shipped-packages.json; then `npm run gen` and build again
// Exit 0 all there, 1 a notice or a link is missing or a file has no known origin, 2 there is no build to read. Node standard library only.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { RECORD, packagesIn } from './lib/shipped.mjs';

const LIST = 'src/data/shipped-packages.json';
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const plain = (html) => html.replace(/<[^>]+>/g, '');

function problemsOf(site, versions, found) {
  const page = (rel) => { const at = path.join(site, 'dist', rel, 'index.html'); return existsSync(at) ? readFileSync(at, 'utf8') : ''; };
  return ['en', 'it'].flatMap((lang) => {
    const heads = [...page(`${lang}/project/notices`).matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3>/g)].map((m) => plain(m[1]).trim());
    const lacking = found.packages.filter((name) => !heads.some((h) => new RegExp(`^${escape(name)} ${escape(versions[name] ?? '')} \\(`).test(h)));
    const foot = (page(lang).match(/<footer\b[\s\S]*?<\/footer>/g) ?? []).some((f) => f.includes(`href="/${lang}/project/notices/"`));
    return [...lacking.map((name) => `/${lang}/project/notices/ has no notice of ${name} ${versions[name] ?? ''}`), ...(foot ? [] : [`the foot of /${lang}/ does not link to /${lang}/project/notices/`])];
  });
}

function main() {
  const { values: v } = parseArgs({ options: { write: { type: 'boolean' }, site: { type: 'string' } } });
  const site = path.resolve(v.site ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
  const json = (rel) => JSON.parse(readFileSync(path.join(site, rel), 'utf8'));
  if (!existsSync(path.join(site, 'dist', 'en')) || !existsSync(path.join(site, RECORD))) throw new Error('there is no built site, or no record of its build: run `npm run build` first');
  const top = Object.entries(json('package-lock.json').packages).filter(([where]) => /^node_modules\/(?:@[^/]+\/)?[^/]+$/.test(where));
  const versions = Object.fromEntries(top.map(([where, p]) => [where.slice('node_modules/'.length), p.version]));
  const found = packagesIn(path.join(site, 'dist'), json(RECORD), Object.keys(versions));
  if (!found.packages.length) throw new Error('no package was found in the built site, so nothing was measured');
  if (v.write && !found.unknown.length) {
    writeFileSync(path.join(site, LIST), `${JSON.stringify(found.packages, null, 2)}\n`);
    return console.log(`check-notices: ${found.packages.length} packages written in ${LIST}`);
  }
  const problems = [...found.unknown.map((u) => `nobody knows which package this comes from: ${u} (scripts/lib/shipped.mjs)`), ...problemsOf(site, versions, found)];
  problems.forEach((p) => console.error(`check-notices: ${p}`));
  if (problems.length) {
    console.error('check-notices: run `node scripts/check-notices.mjs --write`, then `npm run gen`, look at the licence of what is new, and build again');
    process.exitCode = 1;
  } else console.log(`check-notices: ${found.packages.length} packages have code in the site, each with its notice in both languages`);
}

try { main(); } catch (e) { console.error(`check-notices: ${e.message}`); process.exitCode = 2; }
