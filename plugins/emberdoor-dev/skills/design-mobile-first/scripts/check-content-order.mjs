#!/usr/bin/env node
// Emberdoor: checks the written order of the content of a page, before anybody draws a column.
// Apache-2.0. Node >= 22, standard library only.
//
// Usage: node check-content-order.mjs [docs/content-order.md]
//
// The record holds one table for each page, under a heading with its name:
//   | # | Content | Why here | On a phone |
// "On a phone" is `shown`, or `hidden: <how a phone user reaches it>`.
//
// Exit codes: 0 every item has its place and its reason, 1 something is missing, 2 there is no record or no table.

import { readFileSync } from 'node:fs';
import process from 'node:process';
import { isMain } from '../../design-tokens/scripts/check-token-contrast.mjs';
import { flat } from '../../../lib/printable.mjs';

const EMPTY = /^(|-+|—|\.\.\.|…|tbd|todo|\?+|n\/?a)$/i;
const LAYOUT = /\b(columns?|sidebar|left|right|grid|float(ing)?|row|side by side|two-up|three-up)\b/i;
const WEAK = /^(it is |because it is )?(important|standard|usual|normal|needed|required|as usual|looks (good|better)|best practice)\.?$/i;
const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

/** `[{ page, items: [{ line, place, content, why, phone }] }]` */
export function readOrder(text) {
  const pages = [];
  let page = 'the page';
  let open = null;
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    const heading = /^#{1,4}\s+(.+)$/.exec(line);
    if (heading) page = heading[1].trim();
    if (!/^\s*\|/.test(line)) { open = null; continue; }
    const row = cells(line);
    if (/^#$|^order$/i.test(row[0]) && /content/i.test(row[1] ?? '')) { open = { page, items: [] }; pages.push(open); continue; }
    if (!open || row.every((c) => /^:?-+:?$/.test(c))) continue;
    open.items.push({ line: i + 1, place: row[0], content: row[1] ?? '', why: row[2] ?? '', phone: row[3] ?? '' });
  }
  return pages;
}

export function judgeOrder(pages) {
  const out = [];
  for (const { page, items } of pages) {
    const say = (item, tag, text) => out.push(`${tag}  ${page}, line ${item.line}: ${text}`);
    const seen = new Set();
    for (const [i, item] of items.entries()) {
      if (Number(item.place) !== i + 1) say(item, 'ORDER', `"${item.content}" is number ${item.place || '(none)'} and stands in place ${i + 1}`);
      if (EMPTY.test(item.content)) say(item, 'NO CONTENT', 'the item is empty');
      if (seen.has(item.content.toLowerCase())) say(item, 'TWICE', `"${item.content}" is listed twice`);
      seen.add(item.content.toLowerCase());
      if (EMPTY.test(item.why) || WEAK.test(item.why)) say(item, 'NO REASON', `"${item.content}" does not say why it stands here: what does the visitor need at this point?`);
      if (LAYOUT.test(item.content)) say(item, 'LAYOUT', `"${item.content}" names a place on a wide screen: write what it is, the layout comes later`);
      if (/^shown\b/i.test(item.phone)) continue;
      const hidden = /^hidden\b[\s:,-]*(.*)$/i.exec(item.phone);
      if (!hidden) say(item, 'NO PHONE', `"${item.content}": write \`shown\`, or \`hidden: \` and how a phone user reaches it`);
      else if (hidden[1].split(/\s+/).filter((w) => /\p{L}/u.test(w)).length < 2) say(item, 'NO WAY', `"${item.content}" is hidden on a phone and nothing says how a phone user reaches it`);
    }
  }
  return out;
}

export function main(args) {
  try {
    const file = args[0] ?? 'docs/content-order.md';
    const pages = readOrder(readFileSync(file, 'utf8')).filter((p) => p.items.length);
    if (!pages.length) throw new Error(`${file} has no table with the columns # | Content | Why here | On a phone`);
    const found = judgeOrder(pages);
    found.forEach((f) => console.error(flat(f)));
    console.log(flat(`${pages.length} page(s), ${pages.reduce((n, p) => n + p.items.length, 0)} item(s), ${found.length} finding(s). Whether the reasons are true is for a person to say.`));
    return found.length ? 1 : 0;
  } catch (e) {
    console.error(flat(`could not measure: ${e.message}`));
    return 2;
  }
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv.slice(2));
