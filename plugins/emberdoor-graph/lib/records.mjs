/**
 * The written records of a project and the paths they name: facts and runbooks of the state folder, decision
 * records, requirements. A record is found by where it lies and what it is called; its text stays in it, and the
 * graph keeps its id, its title and the lines that name a path. Reading a record never writes one.
 *
 * "names" is all that is proven. Whether the record still holds, or rules the file it names, is for a reader.
 */
import path from 'node:path';
import { STATE_DIRS } from './names.mjs';
import { outsideComments } from './comments.mjs';
import { wordsOf } from './naming.mjs';

export const RECORD_KINDS = Object.freeze(['fact', 'runbook', 'adr', 'requirement']);
const MAX_MENTIONS = 5000;
const MAX_LINE = 4000;

const inState = (rel, folder) => STATE_DIRS.some((dir) => rel.startsWith(`${dir}/${folder}/`));
const ADR = /(?:^|\/)(?:adrs?|decisions|decision-records)\/((?:adr[-_ ]?)?\d{1,5})(?:[-_. ][^/]*)?$/i;
const REQUIREMENT = /^(REQ(?:-[A-Z0-9]{1,20}){0,5}-\d{1,6})(?![\w-])/;

/** `{ kind, rid }` of a file that is one record, or null. */
function whole(rel, front) {
  const base = path.posix.basename(rel).replace(/\.[^.]*$/, '');
  if (inState(rel, 'memory/facts')) return { kind: 'fact', rid: front.id ?? base };
  if (inState(rel, 'runbooks')) return { kind: 'runbook', rid: base };
  const adr = ADR.exec(rel.replace(/\.[^./]*$/, ''));
  if (adr) return { kind: 'adr', rid: adr[1] };
  const asked = REQUIREMENT.exec(front.id ?? '');
  return asked ? { kind: 'requirement', rid: asked[1] } : null;
}

const HEADING = /^ {0,3}(#{1,6})[ \t]+(.*)$/;
/** The title of a decision without the number its id already says: `3. One API` of `0003` is `One API`. */
const unnumbered = (title, rid) => {
  const m = /^(?:ADR[- ]?)?(\d{1,6})\s*[.:)\u2013\u2014-]\s*(?=\S)/i.exec(title);
  return m && Number(m[1]) === Number(/\d+$/.exec(rid)?.[0]) ? title.slice(m[0].length) : title;
};
const ends = (s) => s.replace(/^["']|["']$/g, '').trim();

/** What a decision may say of itself. Nothing else is taken for a status. */
const STATUS = 'proposed|draft|accepted|approved|rejected|deprecated|superseded|withdrawn|obsolete';
const STATES = new RegExp(`\\b(?:${STATUS})\\b`, 'gi');
const over = new Set(['rejected', 'deprecated', 'superseded', 'withdrawn', 'obsolete']);
/** The status of a decision, from its front matter, a line `Status: …` or the first line below a heading `Status`; null when none is read. */
function statusOf(lines, close) {
  const head = lines.slice(0, 200).map((l) => l.slice(0, MAX_LINE));
  const value = (l) => /^[\s>*_+-]{0,20}status[\s*_]{0,10}:[\s*_]{0,10}(.*)$/i.exec(l)?.[1];
  const at = head.findIndex((l) => /^ {0,3}#{1,6}[ \t]+(?:\d+\.?[ \t]+)?status[ \t:]*$/i.test(l));
  const said = head.slice(0, Math.max(0, close)).map(value).find(Boolean) ?? head.map(value).find(Boolean) ?? (at === -1 ? undefined : head.slice(at + 1).find((l) => l.trim()));
  const first = said === undefined ? null : new RegExp(`^[\\s"'*_\\[-]{0,20}(${STATUS})\\b`, 'i').exec(said)?.[1].toLowerCase();
  if (!first) return null;
  const also = [...new Set([...said.matchAll(STATES)].map((m) => m[0].toLowerCase()))].filter((w) => w !== first && over.has(w));
  return also.length && !over.has(first) ? `${first}, and says ${also.join(', ')}` : first;
}
/** What is written after the title of a record wherever it is shown: whether it still holds, as far as the record says. */
const standing = (kind, lines, close, front) => (kind === 'adr' ? ` (${statusOf(lines, close) ?? 'status not read'})`
  : kind === 'fact' && /^\d{4}-\d\d-\d\d/.test(front.expires ?? '') ? ` (until ${front.expires.slice(0, 10)})` : '');
/** The same name read on a day: a fact whose last day is past has expired. The graph itself holds the date, not the day it was made. */
export const onDay = (name, today) => name.replace(/ \(until (\d{4}-\d\d-\d\d)\)$/, (m, day) => (day < today ? ` (expired ${day})` : m));
/** The id and the title of a record node, without what `standing` added. */
export const titleOf = (n) => (n.kind === 'adr' ? n.name.replace(/ \([^()]*\)$/, '') : n.kind === 'fact' ? n.name.replace(/ \((?:until|expired) \d{4}-\d\d-\d\d\)$/, '') : n.name);
/** A decision by its place and number that is not Markdown: its text is not read as a record. */
export const otherDecision = (rel) => ADR.test(rel.replace(/\.[^./]*$/, '')) && /\.(?:adoc|asciidoc|rst|txt|org|html?|docx|pdf)$/i.test(rel);

/** The records of one Markdown file, each with the words of its lines that may be a path. */
export function records(text, rel, check) {
  const lines = text.split('\n');
  const close = /^---[ \t\r]*$/.test(lines[0]) ? lines.findIndex((l, i) => i > 0 && /^(?:---|\.\.\.)[ \t\r]*$/.test(l)) : -1;
  const front = {};
  for (const l of lines.slice(1, Math.max(1, close))) { const m = /^(id|title|expires):[ \t]*(.*)$/.exec(l.slice(0, MAX_LINE).trimEnd()); if (m && m[2]) front[m[1]] ??= ends(m[2]); }
  const one = whole(rel, front);
  const found = one ? [{ ...one, name: front.title ?? '', standing: standing(one.kind, lines, close, front), line: 1, mentions: [] }] : [];
  let cut = 0;
  let at = found[0] ?? null;
  let level = 0;
  let comment = false;
  let fence = false;
  let count = 0;
  for (let n = one ? 0 : close + 1; n < lines.length; n += 1) {
    if (n % 256 === 0) check?.();
    const seen = outsideComments(lines[n].slice(0, MAX_LINE).trimEnd(), comment);
    comment = seen.open;
    if (/^\s*(?:```|~~~)/.test(seen.text)) fence = !fence;
    const h = fence ? null : HEADING.exec(seen.text);
    if (h && one) at.name ||= one.kind === 'adr' ? unnumbered(h[2], one.rid) : h[2];
    else if (h) {
      const id = REQUIREMENT.exec(h[2])?.[1];
      if (id) { at = { kind: 'requirement', rid: id, name: h[2].slice(id.length).replace(/^[\s:\u00b7\u2013\u2014-]+/, ''), line: n + 1, mentions: [] }; level = h[1].length; found.push(at); } else if (at && h[1].length <= level) at = null;
    }
    if (!at) continue;
    if (!cut && lines[n].length > MAX_LINE) cut = n + 1;
    for (const word of wordsOf(seen.text)) { at.mentions.push({ ...word, line: n + 1 }); count += 1; }
    if (count > MAX_MENTIONS) return { records: found, partial: `more than ${MAX_MENTIONS} words that may be a path` };
  }
  return { records: found, ...(cut ? { partial: `line ${cut} is longer than ${MAX_LINE} characters` } : {}) };
}
