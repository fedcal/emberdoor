#!/usr/bin/env node
// Each package with code in the built site has its licence notice on the page project/notices, in both languages, and so has each part of
// Pagefind (lib/pagefind-parts.mjs). The foot of the site links to the page. Reads site/dist and what the build wrote down (lib/shipped.mjs); runs as part of the `postbuild` step.
//   node scripts/check-notices.mjs [--site <folder>]
//   node scripts/check-notices.mjs --write      put the packages found in src/data/shipped-packages.json; then `npm run gen` and build again
// Exit 0 all there, 1 a notice or a link is missing or a file has no known origin, 2 there is no build to read. Node standard library only.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { PARTS, namedIn } from './lib/pagefind-parts.mjs';
import { RECORD, packagesIn } from './lib/shipped.mjs';

const LIST = 'src/data/shipped-packages.json';
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const plain = (html) => html.split(/<[^>]+>/).join('');

/** What Pagefind contains: the notices we have of it, and what is wrong with them. */
function insidePagefind(site, version) {
  const file = 'src/data/pagefind-notices.json';
  const { pagefind, parts } = JSON.parse(readFileSync(path.join(site, file), 'utf8'));
  const have = parts.filter((p) => p.version && p.text?.trim());
  const lacking = [...new Set([...PARTS, ...namedIn(path.join(site, 'dist', 'pagefind'))])].filter((name) => !have.some((p) => p.name === name));
  const old = pagefind === version ? [] : [`${file} is for Pagefind ${pagefind}, and the site has ${version}`];
  return { have, problems: [...old, ...lacking.map((name) => `${file} has no notice of ${name}, which is inside Pagefind (scripts/fetch-pagefind-notices.mjs)`)] };
}

function problemsOf(site, versions, found) {
  const page = (rel) => { const at = path.join(site, 'dist', rel, 'index.html'); return existsSync(at) ? readFileSync(at, 'utf8') : ''; };
  const inside = found.packages.includes('pagefind') ? insidePagefind(site, versions.pagefind) : { have: [], problems: [] };
  const wanted = [...found.packages.map((name) => ({ name, version: versions[name] ?? '' })), ...inside.have];
  return [...inside.problems, ...['en', 'it'].flatMap((lang) => {
    const heads = [...page(`${lang}/project/notices`).matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3>/g)].map((m) => plain(m[1]).trim());
    const lacking = wanted.filter((p) => !heads.some((h) => new RegExp(`^${escape(p.name)} ${escape(p.version)} \\(`).test(h)));
    const foot = (page(lang).match(/<footer\b[\s\S]*?<\/footer>/g) ?? []).some((f) => f.includes(`href="/${lang}/project/notices/"`));
    return [...lacking.map((p) => `/${lang}/project/notices/ has no notice of ${p.name} ${p.version}`), ...(foot ? [] : [`the foot of /${lang}/ does not link to /${lang}/project/notices/`])];
  })];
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
