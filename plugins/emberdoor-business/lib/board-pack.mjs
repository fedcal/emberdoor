/**
 * The form of a board pack, and a reader of it: six parts, entries under each, and labelled lines under each entry.
 * The form is this plugin's own, in English or Italian. Nothing here judges; scripts/board-pack-lint.mjs does.
 * A pack may come from anybody, so each reader here takes time in proportion to the text it reads.
 */
import { figures, says } from './figures.mjs';

const label = (name, it, more = {}) => ({ name, said: [name, it].map((s) => s.toLowerCase()), ...more });
const REVIEW = label('Review on', 'Verifica il', { day: 'after' });
const OWNER = label('Owner', 'Responsabile', { person: true });
const SOURCE = label('Source', 'Fonte');
const ON = label('On', 'Misurata il', { day: 'before' });

/**
 * `free`: what may hold a figure of its own. What the board is asked to decide and what is expected are wishes, and the
 * entries of Figures and Objectives carry their source; the other parts may repeat those figures. `quoted`: a dissent
 * stays in the words of the person. `sourced`: the entries carry a source. `counts`: where a number must stand.
 */
export const PARTS = [
  { name: 'Since the last meeting', title: /^since the last meeting|^(what (has )?changed|changes) since|^dall['\u2019]ultima riunione|^(che )?cosa è cambiato/iu, labels: [], free: [] },
  { name: 'Decisions asked', title: /^decisions? (asked|requested|needed)|^decision[ei] (richiest[ae]|da prendere)/iu, free: ['title', 'Options', 'Expected result'],
    labels: [label('Options', 'Opzioni'), label('Why', 'Perché'), label('Expected result', 'Risultato atteso'), REVIEW, label('Proposed by', 'Proposta da', { person: true })] },
  { name: 'Figures', title: /^(the |key )?figures(?!\p{L})|^(le )?cifre(?!\p{L})/iu, labels: [SOURCE, ON], free: ['title', 'Source'], sourced: true, counts: ['title'], never: true },
  { name: 'Objectives', title: /^(the )?objectives(?!\p{L})|^(gli )?obiettivi(?!\p{L})/iu, free: ['title', 'From', 'Target', 'Now', 'Source'], sourced: true, counts: ['From', 'Target', 'Now'],
    labels: [label('From', 'Da'), label('Target', 'Traguardo'), label('Now', 'Ora'), label('Due', 'Entro il', { day: 'any' }), OWNER, SOURCE, ON] },
  { name: 'Risks', title: /^(the |main |top )?risks(?!\p{L})|^(i )?(principali )?rischi(?!\p{L})/iu, labels: [label('Response', 'Risposta'), OWNER, REVIEW], free: [] },
  { name: 'Dissent', title: /^dissent(?!\p{L})|^(il )?dissens[oi](?!\p{L})/iu, labels: [label('Reason', 'Motivo')], free: [], quoted: true },
];
export const HEAD = [label('Meeting', 'Riunione', { day: 'any' }), label('Last meeting', 'Riunione precedente', { day: 'earlier' })];

/** Every space, mark and sign that says nothing by itself at the start or the end of an answer. */
const EDGE = /[\s*_~`.,;:!?\u2026()<>"'\u2018\u2019\u201c\u201d\u00ab\u00bb\u2013\u2014-]/u;
/** The text without those at both ends. One step for each character, so a long run of them costs no more than its length. */
function trim(text, edge) {
  let [from, to] = [0, text.length];
  while (from < to && edge.test(text[from])) from += 1;
  while (to > from && edge.test(text[to - 1])) to -= 1;
  return text.slice(from, to);
}
export const plain = (text) => trim(text, EDGE);
export const dayOf = (text) => trim(text, /[\s*_`.]/);

const WAITS = /^(?:todo|tb[acd]|to be (?:confirmed|decided|defined|determined)|da (?:confermare|decidere|definire|stabilire))(?!\p{L})/iu;
const UNKNOWN = /^(?:n\/?a|unknown|pending|to (?:be )?check(?:ed)?|da verificare|xxx+|(?:not|non)(?: yet| ancora)? (?:known|decided|defined|not[oa]|decis[oa]|definit[oa])|ignot[oa]|sconosciut[oa])$/iu;
/** Nothing, a sign that stands for nothing, "TBC", "unknown", or a name still in square brackets. */
export function unanswered(text) {
  const said = plain(text);
  return !said || WAITS.test(said) || UNKNOWN.test(said) || (said[0] === '[' && said.indexOf(']') === said.length - 1);
}

/** "To be decided: the new office" is a title. "To be decided" is none. */
export const untitled = (text) => unanswered(text) && (!text.includes(':') || unanswered(text.slice(text.indexOf(':') + 1)));
export const nobody = (text) => /^(?:none|nobody|no one|nessun[oa]?)$/iu.test(plain(text));

/** The first `<<place>>` nobody filled in, or null. */
export function hole(text) {
  const from = text.indexOf('<<');
  if (from < 0) return null;
  const to = text.indexOf('>>', from + 2);
  return text.slice(from, to < 0 ? undefined : to + 2);
}
const filled = (text) => text.replace(/<<[^>]*(?:>>?|$)/g, ' ');

/** No path is this long: what goes on further is an open bracket, and is read once. */
const MAX_TARGET = 1_000;
/**
 * The links of a text: [{ from, to, target }]. A target may stand between < and >, hold spaces or brackets that
 * close, and be followed by a title. One that never
 * closes is no link.
 */
export function links(text) {
  const out = [];
  let at = text.indexOf('](');
  while (at >= 0) {
    const from = at + 2;
    const start = text[from] === '<' ? from + 1 : from;
    let [to, depth] = [start, 0];
    for (; to < text.length && to - start < MAX_TARGET; to += 1) {
      if (start > from ? text[to] === '>' : text[to] === ')' && depth === 0) break;
      if (text[to] === '\\' && '()'.includes(text[to + 1] ?? ' ')) to += 1;
      else if (text[to] === '(') depth += 1;
      else if (text[to] === ')') depth -= 1;
    }
    const open = to >= text.length;
    if (!open) out.push({ from: at, to: start > from ? to + 2 : to + 1, target: text.slice(start, to).replace(/\\([()])/g, '$1').trim().replace(/\s+(?:"[^"]*"|'[^']*')$/, '') });
    at = text.indexOf('](', open ? from : to);
  }
  return out;
}

/**
 * Where a link of the project leads, as folders from the root, or null when it leaves the project. Decided on the
 * text alone, with the rules of Windows and of the others, because on Windows only to look at \\host\f calls that host.
 */
export function placeOf(target, folder = '') {
  if (/^[a-z]:|^[\\/]|^file:/i.test(target)) return null;
  const out = folder.split(/[\\/]/).filter(Boolean);
  for (const step of target.split(/[\\/]/)) {
    if (step === '..') { if (!out.length) return null; out.pop(); } else if (/^\.\.[. ]*$/.test(step)) return null;
    else if (step && step !== '.') out.push(step);
  }
  return out;
}

/** What a text states: not the code in it, not where a link leads, and not a place still to fill in. */
export function stated(text) {
  const kept = [];
  let from = 0;
  for (const l of links(text)) { kept.push(text.slice(from, l.from + 1)); from = l.to; }
  return figures(filled([...kept, text.slice(from)].join(' ')).replace(/`[^`]*`/g, ' ')).filter((f) => f.kind === 'figure');
}
/** The number of a page, an annex or a meeting in a heading is its name. */
export const unnumbered = (title) => title.replace(/(?<!\p{L})(?:(?:n|no|nr|num|p|pp)\.\s?|#|(?:number|numero|meeting|riunione|seduta|pack|fascicolo|annex|allegato|part|parte|page|pagina)\s)\d+(?![\d.,]*\d|\s?%)/giu, ' ');

/**
 * Does one of these figures say what this one says? The ones of the same size are found in order, so that a pack
 * of many figures does not compare each with all.
 */
export function sheetOf(said) {
  const seen = new Set();
  const sizes = said.flatMap((f) => (f.kind === 'figure' ? f.readings.map((n) => ({ n, f })) : [])).filter(({ n, f }) => {
    const key = `${n} ${f.unit} ${f.readings}`;
    return !seen.has(key) && seen.add(key);
  }).sort((a, b) => a.n - b.n);
  const near = (x) => {
    const room = 1e-8 * Math.max(1, Math.abs(x));
    let [low, high] = [0, sizes.length];
    while (low < high) { const mid = (low + high) >> 1; if (sizes[mid].n < x - room) low = mid + 1; else high = mid; }
    const out = [];
    for (; low < sizes.length && sizes[low].n <= x + room; low += 1) out.push(sizes[low].f);
    return out;
  };
  return (x) => says(x.readings.flatMap(near), x);
}

const blank = (s) => s.replace(/[^\n]/g, '');
/** The settings that some tools keep above a page, between two lines of dashes: they are not shown. */
const settings = (text) => {
  const end = /^---\n[\p{L}\w-]+:/u.test(text) ? text.indexOf('\n---\n', 3) : -1;
  return end < 0 ? text : blank(text.slice(0, end + 4)) + text.slice(end + 4);
};
/** Settings, comments and code blocks become empty lines, so that the number of every other line stays right. */
function lines(text) {
  let fence = null;
  return settings(text.replace(/\r\n?/g, '\n')).replace(/<!--[^]*?(?:-->|$)/g, blank).split('\n').map((line) => {
    const mark = /^ {0,3}(```|~~~)/.exec(line)?.[1];
    if (fence) { if (mark === fence) fence = null; return ''; }
    if (mark) { fence = mark; return ''; }
    return line;
  });
}

/** "**Source:** the export" as { name, text }, when the part knows the label. */
function labelled(text, labels) {
  const colon = text.slice(0, 60).indexOf(':');
  if (colon < 0) return null;
  const key = trim(text.slice(0, colon), /[\s*_]/).normalize('NFC').replace('\u2019', "'").toLowerCase();
  const known = labels.find((l) => l.said.includes(key));
  return known ? { name: known.name, text: trim(text.slice(colon + 1), /[\s*]/) } : null;
}

/** { level, title } of a line such as "## 1. **Figures**", or null. */
function headingOf(raw) {
  const mark = /^ {0,3}(#{1,6})(?=\s|$)/.exec(raw);
  if (!mark) return null;
  const title = trim(raw.slice(mark[0].length), /[\s#*_]/).normalize('NFC');
  return { level: mark[1].length, title: title.replace(/^\d+[.)](?=\s|\p{L})\s*/u, '').replace(/^[*_]+/, '') };
}

/** One entry of a list: its pieces in order, each with its line, and the label it stands under (`title` for none). */
const entry = (line, text, indent) => ({ line, indent, pieces: [{ name: 'title', line, text }] });
export const pieces = (e, name) => e.pieces.filter((p) => p.name === name);

/**
 * Where a line of an entry belongs: to its own label; to the piece before it, when it goes on with it or stands
 * deeper; and otherwise to nobody. `note` is that last kind: a statement with no label.
 */
function placed(e, said, own, { bullet, indent }) {
  const last = e.pieces.at(-1);
  if (own) return { ...own, indent };
  const goesOn = last.name === 'title' || last.name === 'note' || !bullet || indent > last.indent;
  return { name: goesOn ? last.name : 'note', text: said, indent: last.indent, item: bullet, goesOn };
}

/**
 * [{ part, title, line, entries, prose }]. `part` is null for a section the form does not know, and for what stands
 * above the first heading.
 */
export function readPack(text) {
  let now = { part: null, level: 0, title: '', line: 1, entries: [], prose: [], entry: null, sub: null };
  const sections = [now];
  let gap = false;
  lines(text).forEach((raw, i) => {
    const line = i + 1;
    if (!raw.trim()) { gap = true; return; }
    const heading = headingOf(raw);
    if (heading) {
      const part = PARTS.find((p) => p.title.test(heading.title)) ?? null;
      const said = { line, text: heading.title, heading: true };
      if (!part && now.part && heading.level > now.level) { now.prose.push(said); now.sub = said; now.entry = null; return; }
      now = { part, ...heading, line, entries: [], prose: [said], entry: null, sub: null };
      sections.push(now);
      return;
    }
    const flat = raw.replaceAll('\t', '    ');
    const indent = flat.search(/\S/);
    const mark = /^\s*(?:[-*+]|\d+[.)])(?=\s)/.exec(flat);
    const bullet = Boolean(mark);
    const said = flat.slice(mark?.[0].length ?? 0).trim();
    const own = labelled(said, now.part?.labels ?? []);
    if (own && !now.entry && now.sub) {
      now.entry = entry(now.sub.line, now.sub.text, indent);
      now.entries.push(now.entry);
      now.prose = now.prose.filter((p) => p !== now.sub);
      now.sub = null;
    }
    const inside = now.entry && (own || indent > now.entry.indent || (!bullet && !gap));
    gap = false;
    if (inside && !said.startsWith('|')) now.entry.pieces.push({ ...placed(now.entry, said, own, { bullet, indent }), line });
    else if (bullet) { now.entry = entry(line, said, indent); now.entries.push(now.entry); now.sub = null; } else { now.entry = null; now.prose.push({ line, text: said }); }
  });
  return sections;
}

/** The labelled lines above the first part: the day of this meeting and of the one before. */
export function readHead(sections) {
  const first = sections.findIndex((s) => s.part);
  return sections.slice(0, first < 0 ? undefined : first).flatMap((s) => [...s.prose, ...s.entries.flatMap((e) => e.pieces)])
    .flatMap((p) => { const l = labelled(p.text, HEAD); return l ? [{ ...l, line: p.line }] : []; });
}

const NONE = /^(?:none|nothing|nessun[oa]?|niente)(?:\s*$|\s*[:.,;\u2013\u2014-]([^]*)$)/iu;
/** "None: nobody disagreed", as the only entry of a part and with no label under it: { line, reason }. */
export function noneOf(entries) {
  if (entries.length !== 1 || entries[0].pieces.some((p) => p.name !== 'title')) return null;
  const m = NONE.exec(entries[0].pieces.map((p) => p.text).join(' ').replace(/\*+/g, '').trim());
  return m ? { line: entries[0].line, reason: m[1] ?? '' } : null;
}
