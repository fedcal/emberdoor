#!/usr/bin/env node
// Scans the built site (site/dist) for broken internal links. Exit 0 clean, 1 on any broken link,
// 2 when dist/ does not exist.
//   node scripts/check-links.mjs [distDir]
// Checks every <a href> that points inside the site: the target page must exist, and when the
// href carries a #fragment, an element with that id or name must exist on the target page.
// External links (http, https, mailto, ...) are not fetched. Node standard library only.
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const siteDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(process.argv[2] ?? join(siteDir, 'dist'));
const BASE = ''; // keep in step with `base` in astro.config.mjs
const ORIGIN = 'http://site.invalid';

if (!existsSync(dist)) {
  console.error(`check-links: ${dist} does not exist; run \`npm run build\` first`);
  process.exit(2);
}

function walk(d, out = []) {
  for (const name of readdirSync(d)) {
    const p = join(d, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith('.html')) out.push(p);
  }
  return out;
}

const pages = walk(dist);
// URL of a built file as a browser sees it: directory pages end in a slash.
const urlOf = (file) => {
  const rel = '/' + relative(dist, file).split('\\').join('/');
  return BASE + (rel.endsWith('/index.html') ? rel.slice(0, -'index.html'.length) : rel);
};

const idCache = new Map();
const idsOf = (file) => {
  if (!idCache.has(file)) {
    const html = readFileSync(file, 'utf8');
    const ids = new Set();
    for (const m of html.matchAll(/\s(?:id|name)=(?:"([^"]*)"|'([^']*)'|([^\s>"']+))/g)) {
      ids.add(m[1] ?? m[2] ?? m[3]);
    }
    idCache.set(file, ids);
  }
  return idCache.get(file);
};

// Map a URL path below BASE to a file in dist, or null.
function fileFor(pathBelowBase) {
  const rel = decodeURIComponent(pathBelowBase).replace(/^\/+/, '');
  for (const c of [join(dist, rel, 'index.html'), join(dist, rel), join(dist, rel + '.html')]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}

const problems = new Set();
let checked = 0;
for (const file of pages) {
  const html = readFileSync(file, 'utf8');
  const here = urlOf(file);
  for (const m of html.matchAll(/<a\s[^>]*?href=(?:"([^"]*)"|'([^']*)')/gi)) {
    const href = (m[1] ?? m[2]).trim().replace(/&amp;/g, '&');
    if (href === '' || /^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//')) continue;
    const url = new URL(href, ORIGIN + here);
    const path = url.pathname;
    if (path !== BASE && !path.startsWith(BASE + '/')) {
      problems.add(`${here}: ${href} -> outside ${BASE}/ (missing base path?)`);
      continue;
    }
    checked += 1;
    const target = fileFor(path.slice(BASE.length) || '/');
    if (!target) {
      problems.add(`${here}: ${href} -> no such page`);
      continue;
    }
    const fragment = url.hash.replace(/^#/, '');
    if (fragment && !idsOf(target).has(decodeURIComponent(fragment))) {
      problems.add(`${here}: ${href} -> no element with id "${fragment}"`);
    }
  }
}

if (problems.size > 0) {
  console.error(`check-links: ${problems.size} broken internal link(s) in ${pages.length} pages:`);
  for (const p of [...problems].sort()) console.error('  ' + p);
  process.exit(1);
}
console.log(`check-links: ${checked} internal links in ${pages.length} pages, none broken`);
