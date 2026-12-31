#!/usr/bin/env node
// Do the ads of a paid-search export point at pages that exist, carry campaign tags, and belong to the plan?
//
//   node check-paid-search.mjs --export <ads.csv> --site <built folder> [--media-plan media-plan.csv] [--root <project>]
//
// Export columns: campaign, url. media-plan.csv columns: channel, period, amount, currency, objective,
// campaign. marketing.siteHosts: the hosts of the built site; marketing.allowedDestinations: other
// addresses that may be the target of an ad.
import fs from 'node:fs';
import path from 'node:path';
import { check, pages } from '../lib/inputs.mjs';
import { missingTags } from '../lib/utm.mjs';

/** The same scheme and host, and the path or something under it. */
function covers(allowed, url) {
  let a;
  try { a = new URL(allowed); } catch { return false; }
  const under = a.pathname.replace(/\/?$/, '/');
  return a.protocol === url.protocol && a.host === url.host && (url.pathname === a.pathname || url.pathname.startsWith(under));
}

check(import.meta.url, {
  title: 'paid search',
  values: ['export', 'site', 'media-plan'],
  notCovered: 'whether the live page loads: only the built folder is read. No bid or budget is changed.',
}, ({ args, root, config, csv, found, missing }) => {
  if (!args.export || !args.site) { missing('--export, --site', 'both are needed'); return; }
  const rows = csv(args.export, ['campaign', 'url']);
  const plan = csv(args['media-plan'] ?? 'media-plan.csv', ['campaign']);
  const dir = path.resolve(root, args.site);
  if (!fs.existsSync(dir) || !pages(dir).length) { missing(args.site, 'is not a folder of built pages'); return; }
  const built = new Set(pages(dir));
  if (!rows || !plan) return;
  const planned = new Set(plan.map((r) => r.campaign));
  for (const [i, r] of rows.entries()) {
    const at = `row ${i + 2} (${r.campaign})`;
    let url;
    try { url = new URL(r.url); } catch { found(at, 'the destination is not an address'); continue; }
    const where = decodeURIComponent(url.pathname).replace(/^\/|\/$/g, '');
    const local = config.siteHosts?.includes(url.host) && [where, `${where}.html`, `${where ? `${where}/` : ''}index.html`].some((p) => built.has(p));
    if (!local && !config.allowedDestinations?.some((a) => covers(a, url))) found(at, `${url.host}${url.pathname} is not in the built site or the allowed destinations`);
    const absent = missingTags(url);
    if (absent.length) found(at, `no ${absent.join(', ')}`);
    if (!planned.has(r.campaign)) found(at, 'the campaign has no row in the media plan');
  }
});
