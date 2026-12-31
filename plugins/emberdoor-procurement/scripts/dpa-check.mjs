#!/usr/bin/env node
/**
 * dpa-check — does every sub-processor your privacy documents name have a data processing agreement?
 *
 *   node dpa-check.mjs --document <privacy.md> [--root <dir>] [--json]
 *
 * It reads the names under a heading that says sub-processors (English or Italian) in a Markdown file: the
 * column of a table whose title says name, provider or the like, else the first one, or the start of each list item up to the first ":", "," or dash. Each name must be the
 * name, or another name, of an active row of the `vendors` register that processes personal data and has a `dpa`.
 * A supplier in the register that processes personal data and is not in the document is reported too.
 *
 * EXIT CODES: 0 every name has its agreement · 1 one has not · 2 could not measure: no document, no such
 * heading, no name under it, no register, or a sentence or HTML that seems to name somebody else.
 * Node >= 22, standard library only.
 */
import path from 'node:path';

import { args, createCheck, projectText, sameName } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { loadKernel, readRegister } from '../lib/kernel.mjs';

const HEADING = /sub[- ]?processors?|sub[- ]?responsabili|responsabili del trattamento/i;
const LIMIT = 'This compares names. It does not read an agreement, and it cannot know a sub-processor that neither list names.';
const plain = (s) => s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '').trim();

const NAME_COLUMN = /name|provider|vendor|supplier|company|processor|entity|\bnom[ei]\b|fornitor|societ|aziend|responsabil/i;
/** A sentence that seems to name a company: "we also use Example Chat". A sentence that only introduces the list does not. */
const NAMES_SOMEBODY = /(?<!\p{L})(?:[Uu]se[sd]?|[Uu]sed by|[Rr]ely on|[Ee]ngage[sd]?|[Pp]rovided by|[Tt]hrough|[Ww]ith|[Uu]siamo|[Uu]tilizziamo|[Aa]ffidiamo a|[Tt]ramite|[Aa]ttraverso|[Cc]on|[Ff]ornit\p{L}+ da)\s+(?:also\s+|anche\s+)?(?!(?:EU|EEA|UE|SEE|GDPR|RGPD|Art|Regulation|Directive|Standard)(?!\p{L}))\p{Lu}/u;

/** { names, unread } from every matching heading, or null when the document has no such heading. `unread` are line numbers. */
export function namedIn(markdown) {
  const lines = markdown.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, '')).split(/\r?\n/);
  const isRule = (s) => /^\s*\|[\s:|-]+\|\s*$/.test(s ?? '');
  const cells = (s) => s.trim().replace(/^\||\|$/g, '').split('|');
  let level = 0;
  let seen = false;
  let column = 0;
  const names = [];
  const unread = [];
  lines.forEach((line, i) => {
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) {
      if (HEADING.test(h[2])) { level = h[1].length; seen = true; } else if (h[1].length <= level) level = 0;
      return;
    }
    if (!level || !line.trim() || isRule(line)) return;
    if (/^\s*\|(.+)\|\s*$/.test(line)) {
      if (isRule(lines[i + 1])) column = Math.max(0, cells(line).findIndex((c) => NAME_COLUMN.test(c)));
      else names.push(plain(cells(line)[column] ?? ''));
      return;
    }
    const item = /^\s*(?:[-*+]|\d+[.)])\s+(.+)$/.exec(line);
    if (item) names.push(plain(item[1]).split(/\s+[-–—]\s+|[:,(]/)[0].trim());
    else if (/<(?:table|tr|td|ul|ol|li)\b/i.test(line) || NAMES_SOMEBODY.test(plain(line))) unread.push(i + 1);
  });
  return seen ? { names: [...new Set(names.filter(Boolean))], unread } : null;
}

async function main(argv) {
  const o = args(argv, { values: ['document', 'root'], flags: ['json'] });
  const check = createCheck();
  const done = () => check.finish({ limit: LIMIT, json: o.json });
  if (o.error || !o.document) { check.unmeasured(o.error ?? 'name the document with --document'); return done(); }
  const root = path.resolve(o.root ?? process.cwd());
  const kernel = await loadKernel();
  if (kernel.error) { check.unmeasured(kernel.error); return done(); }
  const vendors = readRegister(kernel, 'vendors', { root });
  if (!vendors.rows.length) { check.unmeasured(`vendors: ${vendors.unmeasured.join('; ') || 'no row'}`); return done(); }
  const read = projectText(root, o.document);
  if (read.error) { check.unmeasured(read.error); return done(); }
  const found = namedIn(read.text);
  const names = found?.names;
  for (const n of found?.unread ?? []) check.unmeasured(`${o.document}:${n} names somebody in a sentence or in HTML, which is not read: put the name in the table or the list`);
  if (!names?.length) { check.unmeasured(names ? `${o.document} names nobody in a table or a list under its sub-processor heading` : `${o.document} has no heading that says sub-processors`); return done(); }

  const known = (v) => [v.name, ...[].concat(v.alsoKnownAs ?? [])].map(sameName);
  for (const name of names) {
    const all = vendors.rows.filter((r) => known(r).includes(sameName(name)));
    if (all.length > 1) check.find('vendor-twice', `${name} is a name of ${all.length} rows (${all.map((r) => r.id).join(', ')}): which one is it?`);
    const v = all.find((r) => !r.dpa) ?? all[0];
    if (!v) check.find('not-a-vendor', `${name} is named in ${o.document} and has no row in the vendors register`);
    else if (v.state === 'ended') check.find('ended-vendor', `${name} is named in ${o.document} and its row says you no longer use it`);
    else if (vendors.findings.some((f) => f.id === v.id && f.field === 'dpa' && v.dpa)) check.find('no-dpa', `${name} is named in ${o.document} and the agreement its row points at cannot be used: run emberdoor register check vendors`);
    else if (!v.dpa) check.find('no-dpa', `${name} is named in ${o.document} and its row has no data processing agreement`);
    else if (v.personalData !== true) check.find('no-personal-data', `${name} is named as a sub-processor and its row says it processes no personal data`);
  }
  const listed = new Set(names.map(sameName));
  for (const v of vendors.rows.filter((r) => r.state === 'active' && r.personalData === true)) {
    if (!known(v).some((n) => listed.has(n))) check.find('not-disclosed', `${v.name} processes personal data and ${o.document} does not name it`);
  }
  check.fact(`${names.length} name(s) read from ${o.document}, ${vendors.rows.length} vendor row(s)`);
  return done();
}

if (startedDirectly(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
