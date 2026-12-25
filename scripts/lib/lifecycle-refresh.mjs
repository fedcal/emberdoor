/**
 * Build a new stack-lifecycle.json from the text of the vendors' pages (ROADMAP M44). No network here:
 * scripts/refresh-lifecycle.mjs fetches, this module reads. Node standard library only.
 *
 *   sourceUrls()                              every address the table is read from.
 *   buildSnapshot({ bodies, previous, today }) { data } or { errors }: one unreadable source stops it all,
 *                                             so a proposal never mixes read and unread entries.
 *   renderSnapshot(data)                      the file's text, one line of the table per line.
 *   summarise(previous, data)                 what changed, for the person who reviews it.
 *   stampResolver(text, { on, by })           record verifiedOn and verifiedBy in stack-versions.json.
 */

import { SOURCES } from './lifecycle-sources.mjs';
import { ShapeError } from './lifecycle-parse.mjs';
import { KIND, FORMAT_VERSION, addDays, isDay, lifecycleProblems } from '../../plugins/emberdoor-core/lib/eol/lifecycle.mjs';

export const SOON_DAYS = 180;
export const VALID_DAYS = 90;

const COMMENT = [
  'Written by scripts/refresh-lifecycle.mjs from each vendor\'s own page. Do not edit dates by hand.',
  'A line with its own source and retrieved keeps an end the vendor published and no longer shows; it is not read again.',
  'end: the last supported day as published. A month stays a month. null: the vendor publishes no end date.',
  'notBefore: support lasts at least until then, and no end is published. released: first release of the line.',
  'state: what the source said on the day it was read. retrieved: that day. expires: after it, read the source again.',
  'type floor: a store or a tool sets a minimum version, with the day it starts (since).',
  'Ask it with: emberdoor eol query <product> <version>',
];

export const sourceUrls = () => [...new Set(Object.values(SOURCES).flatMap((s) => s.urls))];

/** Keep the published end of a line the vendor's page no longer dates, with the page and day it came from. */
function carryEnds(entry, before) {
  if (!before?.lines || !entry.lines) return entry;
  const old = before.lines.filter((l) => l.end && l.end < entry.retrieved);
  const from = (l) => ({ ...l, state: 'ended', source: l.source ?? before.source, retrieved: l.retrieved ?? before.retrieved });
  const lines = entry.lines.map((l) => {
    const known = l.state === 'ended' && !l.end ? old.find((o) => o.line === l.line) : null;
    return known ? from(known) : l;
  });
  const gone = entry.unlisted === 'ended' ? old.filter((o) => !lines.some((l) => l.line === o.line)).map(from) : [];
  return { ...entry, lines: [...lines, ...gone] };
}

function buildEntry(source, { bodies, before, today }) {
  const { read, urls, name, type, means, rule, note, endDates, unlisted } = source;
  const found = read(urls.map((u) => bodies[u]), today);
  const entry = {
    name, type, means, source: urls[0], ...(urls.length > 1 ? { alsoRead: urls.slice(1) } : {}),
    retrieved: today, expires: addDays(today, VALID_DAYS), rule,
    ...(note ?? found.note ? { note: [note, found.note].filter(Boolean).join('; ') } : {}),
    ...(type === 'support' ? { endDates, unlisted } : {}),
    ...(found.newest ? { newest: found.newest } : {}),
    ...(found.lines ? { lines: found.lines } : { floors: found.floors }),
  };
  return carryEnds(entry, before);
}

export function buildSnapshot({ bodies, previous = null, today }) {
  if (!isDay(today)) return { errors: ['the day of reading must be YYYY-MM-DD'] };
  const errors = [];
  const products = {};
  for (const [id, source] of Object.entries(SOURCES)) {
    const missing = source.urls.filter((u) => typeof bodies[u] !== 'string');
    if (missing.length) { errors.push(`${id}: not read: ${missing.join(', ')}`); continue; }
    try {
      products[id] = buildEntry(source, { bodies, before: previous?.products?.[id], today });
    } catch (e) {
      if (!(e instanceof ShapeError)) throw e;
      errors.push(`${id}: ${source.urls[0]} changed shape: ${e.message}`);
    }
  }
  if (errors.length) return { errors };
  const data = { kind: KIND, formatVersion: FORMAT_VERSION, license: 'Apache-2.0', _comment: COMMENT, soonDays: SOON_DAYS, validDays: VALID_DAYS, products };
  const problems = lifecycleProblems(data);
  return problems.length ? { errors: problems } : { data };
}

const inline = (o) => `{ ${Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ')} }`;

export function renderSnapshot(data) {
  const { products, ...head } = data;
  const top = Object.entries(head).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v, null, 2).replace(/\n/g, '\n  ')},`);
  const entries = Object.entries(products).map(([id, p]) => {
    const fields = Object.entries(p).map(([k, v]) => (k === 'lines' || k === 'floors'
      ? `      ${JSON.stringify(k)}: [\n${v.map((l) => `        ${inline(l)}`).join(',\n')}\n      ]`
      : `      ${JSON.stringify(k)}: ${JSON.stringify(v)}`));
    return `    ${JSON.stringify(id)}: {\n${fields.join(',\n')}\n    }`;
  });
  return `{\n${top.join('\n')}\n  "products": {\n${entries.join(',\n')}\n  }\n}\n`;
}

const describe = (l) => (l.min ? `minimum ${l.min}${l.since ? ` from ${l.since}` : ''}` : `${l.state}, ${l.end ? `end ${l.end}` : l.notBefore ? `at least ${l.notBefore}` : 'no end date published'}`);
const keyed = (p) => new Map([...(p?.lines ?? []).map((l) => [l.line, describe(l)]), ...(p?.floors ?? []).map((f) => [f.applies, describe(f)])]);

/**
 * Markdown for the reviewer. Some of it is words from a vendor's page: the format check keeps links and
 * mentions out of them, and here they are also written as code, so that they stay text in an issue.
 */
const code = (v) => `\`${String(v).replace(/[`\r\n]/g, ' ')}\``;

export function summarise(previous, data) {
  const out = [];
  for (const [id, p] of Object.entries(data.products)) {
    const [before, after] = [keyed(previous?.products?.[id]), keyed(p)];
    const changes = [
      ...[...after].filter(([k, v]) => before.get(k) !== v).map(([k, v]) => `  - ${code(k)}: ${before.has(k) ? `${before.get(k)} -> ` : 'new, '}${v}`),
      ...[...before.keys()].filter((k) => !after.has(k)).map((k) => `  - ${code(k)}: no longer listed (was ${before.get(k)})`),
    ];
    if (changes.length) out.push(`- **${p.name}** (${p.source})`, ...changes);
  }
  const count = Object.keys(data.products).length;
  return [`All ${count} entries were read again.`, '', ...(out.length ? ['What changed:', '', ...out] : ['No support date or state changed; only the reading dates did.']), ''].join('\n');
}

export function stampResolver(text, { on, by }) {
  if (!isDay(on)) throw new Error('verifiedOn must be YYYY-MM-DD');
  if (!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/actions\/runs\/\d+$/.test(by ?? '')) throw new Error('verifiedBy must be the address of a GitHub Actions run');
  let out = text;
  for (const [key, value] of [['verifiedOn', on], ['verifiedBy', by]]) {
    const re = new RegExp(`^(  "${key}": )(null|"[^"\\n]*")(,?)$`, 'm');
    if (!re.test(out)) throw new Error(`stack-versions.json has no top-level "${key}" line`);
    out = out.replace(re, (m, head, old, comma) => `${head}${JSON.stringify(value)}${comma}`);
  }
  return out;
}
