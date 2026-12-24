// Foundry: reads a direction record, the short Markdown file a person approves before code is written.
// Apache-2.0. Node >= 22, standard library only. Used by check-direction.mjs and check-look.mjs.

import { readFileSync, statSync } from 'node:fs';
import { readLowering } from '../../design-tokens/scripts/check-token-contrast.mjs';

export const FIELDS = ['audience', 'action', 'specific', 'avoid', 'memorable'];
const MAX_BYTES = 200 * 1024;
const shipped = JSON.parse(readFileSync(new URL('../data/languages.json', import.meta.url), 'utf8'));

/** A heading or a word without case, accents, apostrophes of either kind or closing punctuation. */
const plain = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[’‘`]/g, "'").toLowerCase().trim();

const words = (v) => (Array.isArray(v) ? v : String(v ?? '').split(' ')).map(plain).filter(Boolean);

/** The shipped languages with what a project adds: a new language, or more words for a shipped one. */
export function readLanguages(extra = {}) {
  const codes = new Set([...Object.keys(shipped), ...Object.keys(extra)].filter((k) => k !== 'note'));
  return Object.fromEntries([...codes].map((code) => {
    const parts = [shipped[code] ?? {}, extra[code] ?? {}];
    return [code, {
      ...parts[0],
      function: new Set(parts.flatMap((p) => words(p.function))),
      generic: new Set(parts.flatMap((p) => words(p.generic))),
    }];
  }));
}

/** Reads a small text file; a very large one is not a record and is refused. */
export function readSmall(file) {
  if (statSync(file).size > MAX_BYTES) throw new Error(`${file} is larger than ${MAX_BYTES / 1024} KB: this is not a direction record`);
  return readFileSync(file, 'utf8');
}

/** Level-two sections: the heading, the marker under it when there is one, and the text. */
function sectionsOf(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('## ')) { out.push({ heading: line.slice(3).trim(), marker: null, lines: [] }); continue; }
    if (out.length === 0) continue;
    const marker = /^<!-- {0,4}field: {0,4}([a-z]{1,20}) {0,4}-->$/.exec(line.trim());
    if (marker) out.at(-1).marker = marker[1]; else out.at(-1).lines.push(line);
  }
  return out;
}

/** Removes what stands between two marks, in one pass. An opening with no closing is left as it is. */
function without(text, open, close) {
  let out = '';
  let i = 0;
  for (;;) {
    const a = text.indexOf(open, i);
    const b = a === -1 ? -1 : text.indexOf(close, a + open.length);
    if (b === -1) return out + text.slice(i);
    out += text.slice(i, a);
    i = b + close.length;
  }
}

/**
 * @returns {{ language:string, fields:Record<string,{heading:string,text:string,items:number}>, kept:{id:string,reason:string}[], approval:string|null }}
 */
export function parseRecord(text, languages) {
  const head = text.split(/^## /m, 1)[0];
  const sections = sectionsOf(text);
  const titles = (l) => Object.entries(l.fields ?? {}).map(([id, f]) => [plain(f.title), id]);
  const idIn = (l, s) => (FIELDS.includes(s.marker) ? s.marker : new Map(titles(l)).get(plain(s.heading)));
  const named = /^(?:Language|Lingua):[ \t]{0,8}([A-Za-z]{2,3})\b/m.exec(head)?.[1].toLowerCase();
  const byHeading = Object.entries(languages).map(([code, l]) => [code, sections.filter((s) => new Map(titles(l)).has(plain(s.heading))).length])
    .sort((a, b) => b[1] - a[1])[0];
  const language = named ?? (byHeading[1] > 0 ? byHeading[0] : 'en');

  const fields = {};
  const kept = [];
  for (const s of sections) {
    const id = Object.values(languages).map((l) => idIn(l, s)).find(Boolean);
    const body = without(s.lines.join('\n'), '<!--', '-->');
    const items = body.split('\n').filter((l) => /^ {0,3}(?:[-*+]|\d{1,3}[.)])[ \t]+\S/.test(l)).length;
    if (id && !fields[id]) fields[id] = { heading: s.heading, text: body, items };
    if (Object.values(languages).some((l) => l.kept && plain(l.kept) === plain(s.heading))) kept.push(...keptChoices(body));
  }
  const approval = /^(?:Approved by|Approvato da):([^\n]{0,500})$/m.exec(head.replace(/\r/g, ''))?.[1].trim() ?? null;
  return { language, fields, kept, approval };
}

/** Lines such as `- side-stripe: the red band is on our vans since 1998`. */
const keptChoices = (body) => body.split('\n')
  .map((l) => /^ {0,3}[-*+][ \t]{1,8}`?([a-z][a-z0-9-]{0,60})`?(?::(.{0,500}))?$/.exec(l.trimEnd()))
  .filter(Boolean)
  .map((m) => ({ id: m[1], reason: (m[2] ?? '').trim() }));

const NOBODY = /^(claude|assistant|agent|ai|foundry|the (agent|owner|client|user)|tbd|todo)$/i;

/** Who approved, or null: a real name, a day that exists and is not in the future, and what they said. */
export function readApproval(line, today) {
  const m = /^([^,]{2,80}),[ \t]{0,8}(\d{4}-\d{2}-\d{2}),(.{1,400})$/.exec(line ?? '');
  if (!m || NOBODY.test(m[1].trim()) || !/\p{L}{2}/u.test(m[3])) return null;
  // The person and the date are judged by the same rule as a lowered limit; the words they used are free.
  const decision = readLowering({ person: m[1], date: m[2], reason: 'approved this direction' }, today);
  return decision && { person: decision.person, date: decision.date, words: m[3].trim() };
}

const NOTHING = /^(tbd|tbc|todo|n\/?a|none|unknown|to be (decided|defined)|da (definire|decidere)|nessuno|boh|later|\?{1,5}|x{2,5})$/i;

/** The text a person wrote, without template prompts in angle brackets, list marks and Markdown signs. */
export function writtenText(text) {
  const t = without(text, '<', '>').replace(/[*_`#>|]/g, ' ').replace(/^[ \t]{0,8}(?:[-+]|\d{1,3}[.)])(?=[ \t]|$)/gm, ' ').split(/\s/).filter(Boolean).join(' ');
  const bare = t.replace(/[.…!\s]{1,20}$/, '');
  return NOTHING.test(bare) || !/[\p{L}\p{N}]/u.test(t) ? '' : t;
}

/** The words that carry something: not function words, not generic ones. A plain number counts, `100%` and `24/7` do not. */
export function concreteWords(text, language) {
  const cleaned = text.replace(/\d{1,9}(?:[.,]\d{1,9})? ?%|24\/7|24h/g, ' ');
  return (cleaned.match(/[\p{L}\p{M}]+|\p{N}+/gu) ?? []).map(plain).filter((w) => !language.function.has(w) && !language.generic.has(w));
}

export const normalised = (text) => (text.match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).map(plain).join(' ');

/** The day the check runs, or the one given for a test. */
export function readDay(value) {
  if (value === undefined) return new Date();
  const day = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : null;
  if (!day || Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== value) throw new Error(`"${value}" is not a date written YYYY-MM-DD`);
  return day;
}
