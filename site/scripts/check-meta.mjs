#!/usr/bin/env node
// Fails when two pages of one language share a <title> or a meta description, or when a
// description is empty or longer than 160 characters. Reads the built site (site/dist); runs as
// the `postbuild` step. Exit 0 clean, 1 on any problem, 2 when dist/ does not exist.
//   node scripts/check-meta.mjs [distDir]
// Node standard library only.
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const siteDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(process.argv[2] ?? join(siteDir, 'dist'));
const MAX = 160;

if (!existsSync(dist)) {
  console.error(`check-meta: ${dist} does not exist; run \`npm run build\` first`);
  process.exit(2);
}

const walk = (d, out = []) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (n.endsWith('.html')) out.push(p);
  }
  return out;
};
const REFERENCES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&#x27;': "'" };
// One pass: "&amp;lt;" is the text "&lt;", not "<".
const unescape = (s) => s.replace(/&(?:amp|lt|gt|quot|#39|#x27);/g, (ref) => REFERENCES[ref]);

const seen = { title: new Map(), description: new Map() };
const problems = [];
let pages = 0;
for (const file of walk(dist)) {
  const rel = relative(dist, file).split('\\').join('/');
  const m = rel.match(/^(en|it)\//);
  if (!m) continue; // 404.html, redirects and the root page are not documentation pages
  const html = readFileSync(file, 'utf8');
  if (/http-equiv="refresh"/i.test(html)) continue; // a redirect stub
  pages += 1;
  const title = html.match(/<title>([^<]*)<\/title>/i)?.[1];
  const desc = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i)?.[1];
  if (!title) problems.push(`${rel}: no <title>`);
  if (!desc) problems.push(`${rel}: no meta description`);
  else if (unescape(desc).length > MAX) problems.push(`${rel}: description is ${unescape(desc).length} characters, over ${MAX}`);
  for (const [kind, v] of [['title', title], ['description', desc]]) {
    if (!v) continue;
    const key = `${m[1]}|${unescape(v)}`;
    if (seen[kind].has(key)) problems.push(`${rel}: ${kind} duplicates ${seen[kind].get(key)}: ${unescape(v).slice(0, 80)}`);
    else seen[kind].set(key, rel);
  }
}

if (problems.length) {
  console.error(`check-meta: ${problems.length} problem(s) in ${pages} pages`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log(`check-meta: ${pages} pages, titles and descriptions unique, descriptions within ${MAX} characters`);
