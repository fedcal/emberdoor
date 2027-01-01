#!/usr/bin/env node
// The built site: titles, descriptions, canonical links, robots, sitemap, and how pages link together.
//
//   node check-site.mjs <built folder> [--root <project>]
//
// marketing.site: { "maxDepth": 3, "hosts": ["example.com"], "basePath": "/docs/" }. A page that
// redirects by meta refresh is followed, and asked for no title or description. It fetches nothing.
import fs from 'node:fs';
import path from 'node:path';
import { withoutComments } from '../lib/comments.mjs';
import { check, isNumber, pages } from '../lib/inputs.mjs';

const tag = (html, re) => re.exec(html)?.[1]?.trim() ?? '';
const attribute = (element, name) => new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>\`]+))`, 'i').exec(element)?.slice(1).find((v) => v !== undefined) ?? '';
const elements = (html, name) => html.match(new RegExp(`<${name}\\b[^>]*>`, 'gi')) ?? [];

check(import.meta.url, {
  title: 'built site',
  notCovered: 'links added by scripts, how a search engine ranks a page, and schema.org vocabulary.',
}, ({ args, root, config, found, missing }) => {
  const dir = path.resolve(root, args._[0] ?? '');
  let list = [];
  try { list = args._[0] ? pages(dir) : []; } catch { /* said below */ }
  if (!list.length) { missing(args._[0] ?? 'folder', 'holds no built page'); return; }
  const titles = new Map();
  const links = new Map();
  const contacts = new Map();
  const resolve = (from, href) => {
    let url;
    try { url = new URL(href, `http://site.invalid/${from}`); } catch { return null; }
    if (url.host !== 'site.invalid' && !config.site?.hosts?.includes(url.host)) return null;
    let pathname;
    try { pathname = decodeURIComponent(url.pathname); } catch { return null; }
    const base = `/${(config.site?.basePath ?? '').replace(/^\/|\/$/g, '')}/`.replace('//', '/');
    const p = (`${pathname}/`.startsWith(base) ? pathname.slice(base.length) : pathname).replace(/^\/|\/$/g, '');
    return [p, `${p}.html`, `${p ? `${p}/` : ''}index.html`].find((c) => list.includes(c)) ?? null;
  };
  for (const page of list) {
    const html = withoutComments(fs.readFileSync(path.join(dir, page), 'utf8'));
    const refresh = elements(html, 'meta').find((m) => attribute(m, 'http-equiv').toLowerCase() === 'refresh');
    const target = refresh ? /url\s*=\s*['"]?([^'"]+)/i.exec(attribute(refresh, 'content'))?.[1] : undefined;
    // The not-found page and a redirect are not results a reader picks: no title or description is asked.
    if (page !== '404.html' && target === undefined) {
      const title = tag(html, /<title\b[^>]*>([^<]*)<\/title>/i);
      const language = attribute(elements(html, 'html')[0] ?? '', 'lang').toLowerCase();
      const same = JSON.stringify([language, title]);
      if (!title) found(page, '[title] no title');
      else titles.set(same, [...(titles.get(same) ?? []), page]);
      if (!elements(html, 'meta').some((m) => attribute(m, 'name').toLowerCase() === 'description' && attribute(m, 'content').trim())) found(page, '[description] no meta description');
      if (!elements(html, 'link').some((l) => attribute(l, 'rel').toLowerCase() === 'canonical' && attribute(l, 'href'))) found(page, '[canonical] no canonical link');
    }
    const hrefs = [...elements(html, 'a').map((a) => attribute(a, 'href')), ...(target === undefined ? [] : [target])];
    links.set(page, hrefs.map((href) => resolve(page, href)).filter((t) => t && t !== page));
    for (const [, body] of html.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi)) {
      let data;
      try { data = JSON.parse(body); } catch { found(page, '[json-ld] a block does not parse'); continue; }
      for (const item of [data].flat().flatMap((d) => d?.['@graph'] ?? d)) {
        if (!/Organization|LocalBusiness/.test(String(item?.['@type']))) continue;
        for (const k of ['telephone', 'email', 'address']) if (item[k] !== undefined) contacts.set(k, new Map([...(contacts.get(k) ?? []), [JSON.stringify(item[k]), page]]));
      }
    }
  }
  for (const [same, on] of titles) if (on.length > 1) found(on.join(', '), `[duplicate-title] "${JSON.parse(same)[1]}"`);
  for (const [field, values] of contacts) if (values.size > 1) found([...values.values()].join(', '), `[contact] the organisation's ${field} differs between pages`);
  if (!fs.existsSync(path.join(dir, 'robots.txt'))) found('robots.txt', '[robots] is not in the build');
  if (!['sitemap.xml', 'sitemap-index.xml'].some((f) => fs.existsSync(path.join(dir, f)))) found('sitemap.xml', '[sitemap] no sitemap in the build');
  if (!list.includes('index.html')) { missing('index.html', 'there is no home page to start from, so orphans and depth are not measured'); return; }
  const inbound = new Set([...links.values()].flat());
  for (const page of list) if (page !== 'index.html' && page !== '404.html' && !inbound.has(page)) found(page, '[orphan] no page links to it');
  const depth = new Map([['index.html', 0]]);
  for (const [page, d] of depth) for (const next of links.get(page)) if (!depth.has(next)) depth.set(next, d + 1);
  for (const page of list) if (!depth.has(page) && inbound.has(page) && page !== '404.html') found(page, '[unreachable] no path of links leads to it from the home page');
  const max = config.site?.maxDepth;
  if (!isNumber(max)) { missing('marketing.site.maxDepth', 'say how many clicks from the home page a page may be'); return; }
  for (const [page, d] of depth) if (d > max) found(page, `[depth] ${d} clicks from the home page, the limit is ${max}`);
});
