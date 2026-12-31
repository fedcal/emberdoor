#!/usr/bin/env node
// Does every sponsored row of the calendar resolve to a partner, and is there a dated disclosure rule for
// its channel and market?
//
//   node check-partners.mjs [--calendar content-calendar.csv] [--partners marketing/partners.json] [--root <project>]
//
// Calendar columns: channel, sponsored, partner, market. partners: { "partners": [ { "id", "given":
// "payment" | "product" | "access" | "affiliate" | "none", "agreement", "channels", "contentApprovedBy" } ] }.
// marketing.disclosure.rulesFile: { "rules": [ { "channel", "market", "text", "source", "readOn" } ] }.
import { check, isDay, isText } from '../lib/inputs.mjs';

check(import.meta.url, {
  title: 'partnerships',
  values: ['calendar', 'partners'],
  notCovered: 'the wording and placement of a disclosure. Where no rule is recorded, none is assumed: that is for emberdoor-legal.',
}, ({ args, config, json, csv, found, missing }) => {
  const rows = csv(args.calendar ?? 'content-calendar.csv', ['channel', 'sponsored', 'partner', 'market']);
  const name = args.partners ?? 'marketing/partners.json';
  const doc = json(name);
  if (!rows || !doc) return;
  if (!Array.isArray(doc.partners)) { missing(name, 'has no "partners"'); return; }
  const rulesFile = config.disclosure?.rulesFile;
  const rules = isText(rulesFile) ? json(rulesFile)?.rules : null;
  for (const p of doc.partners) if (!isText(p?.id) || !isText(p.given) || !isText(p.agreement) || !isText(p.contentApprovedBy)) found(p?.id ?? '(no id)', 'a partner row needs what was given, the agreement and who approves the content');
  const partners = new Map(doc.partners.map((p) => [p?.id, p]));
  for (const [i, r] of rows.entries()) {
    const at = `calendar row ${i + 2}`;
    if (!['yes', 'no'].includes(r.sponsored.toLowerCase())) { missing(at, `"sponsored" is "${r.sponsored}": write yes or no`); continue; }
    const sponsored = r.sponsored.toLowerCase() === 'yes';
    const partner = partners.get(r.partner);
    if (sponsored && !partner) { found(at, 'is sponsored and resolves to no partner row'); continue; }
    if (!sponsored && partner && partner.given !== 'none') found(at, `names ${partner.id}, who was given ${partner.given}, and is not flagged sponsored`);
    if (!sponsored) continue;
    if (partner.channels && !partner.channels.includes(r.channel)) found(at, `${partner.id} is not agreed for ${r.channel}`);
    const rule = rules?.find((x) => x?.channel === r.channel && x.market === r.market && isText(x.source) && isDay(x.readOn));
    if (!rule) missing(at, `no dated disclosure rule was found for ${r.channel} in ${r.market || '(no market)'}`);
  }
});
