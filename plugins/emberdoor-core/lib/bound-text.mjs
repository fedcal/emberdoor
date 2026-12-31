/**
 * The values of a finished document, and what each one is tied to (ROADMAP M112, M113).
 * Node standard library only. Patterns find values: they never say that a value is right.
 *
 *   statements(text)                  [{ line, text, marks, columns, heads }]: sentences and table rows, without code, comments
 *                                     and link targets. `marks` are the references in it; `columns` those of the heading
 *                                     row of its table, one list for each column, and `heads` its texts.
 *   marksFor(statement, value)        the references of a value: its sentence's or row's, else those over its column.
 *   statutoryValues(text)             [{ kind, text, index }]: rates, amounts, days, spans of time, articles.
 *   otherNumbers(text, values)        the numbers that are none of these.
 *   unknownValues(statement, values)  those of them that stand beside the word of a rate, a threshold or a day, with no reference:
 *                                     a check says that it could not judge them.
 *   markProblems(marks, ctx)          what is wrong with the references. ctx: { sources, inputs, on }.
 *
 * A MARK stands in the same sentence or row: [src:<id>] is a published value, with a dated source;
 * [computed:<first 12 or more signs of a sha256>] is a figure from one of the user's own files.
 */

import { isDate, isFilled } from './register-values.mjs';

const MARK = /\[(src|computed):([^\]\s]*)\]|\[(computed)\]/g;
const HASH = /^[0-9a-f]{12,64}$/;

const blank = (s) => s.replace(/[^\n]/g, ' ');
/** Takes out what no reader sees as text, and keeps every line where it was. */
function readable(text) {
  return text.replace(/\r\n?/g, '\n')
    .replace(/^\uFEFF?---\n[\s\S]*?\n---[ \t]*(?=\n|$)/, blank)
    .replace(/<!--[\s\S]*?(-->|$)/g, blank)
    .replace(/^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(^ {0,3}\1[`~]*[ \t]*$|(?![\s\S]))/gm, blank)
    .replace(/`[^`\n]+`/g, blank)
    .replace(/\]\([^)\s]*(\s"[^"\n]*")?\)/g, (m) => `]${blank(m.slice(1))}`)
    .replace(/<?https?:\/\/[^\s>)\]]+>?/g, blank);
}

export const marksIn = (text) => [...text.matchAll(MARK)].map((m) => ({ kind: m[1] ?? m[3], id: m[2] ?? '' }));

const ROW = /^\s*\|/;
const RULE = /^\s*\|?[\s:|-]+\|?\s*$/;
/** After these a full stop does not end a sentence. */
const SHORT = /(?:^|[\s(])(?:arts?|artt|sec|sect|par|para|no|nos|n|nr|c|co|cc|lett|cfr|cf|vs|e\.g|i\.e|etc|pp?|vol|ed|approx|ca|Mr|Mrs|Dr|Inc|Ltd|D\.Lgs|D\.L|D\.P\.R|L|reg|dir)$/i;

/** The sentences of a paragraph with the offset of each. A mark after the full stop belongs to the sentence before. */
function* sentences(text) {
  let from = 0;
  for (const m of text.matchAll(/[.!?](?=\s)/g)) {
    if (m.index < from || (m[0] === '.' && SHORT.test(text.slice(from, m.index)))) continue;
    const after = /^(\s*(?:\[(?:src:|computed)[^\]]*\]|\[\[claim:[^\]]*\]\])\.?)*/.exec(text.slice(m.index + 1))[0].length;
    const end = m.index + 1 + after;
    yield { at: from, text: text.slice(from, end) };
    from = end;
  }
  if (text.slice(from).trim()) yield { at: from, text: text.slice(from) };
}

/** The cells of a table row, the empty one before the first bar included. */
const cells = (row) => row.split(/(?<!\\)\|/);
export const marksFor = (s, v) => (s.marks.length ? s.marks : s.columns[cells(s.text.slice(0, v.index)).length - 1] ?? []);

export function statements(text) {
  const lines = readable(text).split('\n');
  const out = [];
  let i = 0;
  const lineOf = (start, body, at) => start + body.slice(0, at).split('\n').length - 1;
  while (i < lines.length) {
    if (!lines[i].trim()) { i += 1; continue; }
    const start = i;
    if (ROW.test(lines[i])) {
      while (i < lines.length && ROW.test(lines[i])) i += 1;
      const columns = i > start + 1 && RULE.test(lines[start + 1]) ? cells(lines[start]).map(marksIn) : [];
      const heads = columns.length ? cells(lines[start]) : [];
      lines.slice(start, i).forEach((row, n) => { if (!RULE.test(row)) out.push({ line: start + n + 1, text: row, marks: marksIn(row), columns: n > 1 ? columns : [], heads: n > 1 ? heads : [] }); });
      continue;
    }
    // A paragraph ends at an empty line, a table, or the start of another item or heading.
    i += 1;
    while (i < lines.length && lines[i].trim() && !ROW.test(lines[i]) && !/^\s*([-*+]|\d+[.)]|#{1,6})\s/.test(lines[i])) i += 1;
    const body = lines.slice(start, i).join('\n');
    for (const s of sentences(body)) {
      const lead = s.text.length - s.text.trimStart().length;
      out.push({ line: lineOf(start + 1, body, s.at + lead), text: s.text.trim(), marks: marksIn(s.text), columns: [], heads: [] });
    }
  }
  return out;
}

/** Bounded, so that a line with thousands of digits takes no longer than its length. */
const NUMBER = '\\d(?:[\\d.,\\u00a0\\u202f\']{0,30}\\d)?';
const SCALE = '(?:\\s?(?:thousand|million|billion|mila|milioni|miliardi|bn|mln|k)\\b(?:\\s(?:di|of))?)?';
const MONEY = '(?:\\p{Sc}|EUR|USD|GBP|CHF|JPY|INR|zł|Kč|kr\\.?)';
const MONTH = '(?:january|february|march|april|may|june|july|august|september|october|november|december|gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)';
const KINDS = Object.entries({
  day: `\\b\\d{4}-\\d{2}-\\d{2}\\b|\\b\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{4}\\b|\\b(?:0[1-9]|[12]\\d|3[01])[/.](?:0[1-9]|1[0-2])[/.]\\d{2}\\b(?![/.]\\d)|\\b\\d{1,2}(?:st|nd|rd|th|º|°)?\\s${MONTH}(?:\\s\\d{4})?\\b|\\b${MONTH}\\s\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s\\d{4})?\\b`,
  article: '(?:\\b(?:articles?|articol[oi]|artt?\\.|sections?|sezion[ei]|sec\\.|paragraphs?|paragraf[oi]|comm[ai])|§§?)\\s?\\d{1,9}(?:[.\\-/]\\d{1,9}){0,6}(?:\\([a-z0-9]{1,9}\\)){0,6}',
  rate: `${NUMBER}\\s?(?:%|‰|(?:per\\s?cent(?:o|age points?)?|pct|bps|p\\.p|basis points?|punt[oi] (?:base|percentual[ei]))(?![\\p{L}\\p{N}]))`,
  amount: `${MONEY}\\s?${NUMBER}${SCALE}|${NUMBER}${SCALE}\\s?(?:\\p{Sc}|(?:EUR|USD|GBP|CHF|JPY|INR|zł|Kč|kr|euros?|dollars?|dollari|pounds?|sterline|francs?|franchi)(?![\\p{L}\\p{N}]))`,
  span: '\\b\\d{1,9}\\s(?:working\\s|calendar\\s|business\\s)?(?:days?|weeks?|months?|years?|giorni|giorno|gg|settimane|settimana|mesi|mese|ann[io])\\b',
});
const VALUES = new RegExp(KINDS.map(([k, re]) => `(?<${k}>${re})`).join('|'), 'giu');

/** Every other currency, only in capital letters: "try 3 times" is no amount of Turkish lira. ALL and TOP are words. */
const CODES = Intl.supportedValuesOf('currency').filter((c) => !['ALL', 'TOP'].includes(c)).join('|');
const CODED = new RegExp(`(?<![\\p{L}\\p{N}])(?:${CODES})\\s?${NUMBER}|${NUMBER}(?:\\s(?:thousand|million|billion|mila|milioni|miliardi|bn|mln))?\\s?(?:${CODES})(?![\\p{L}\\p{N}])`, 'gu');

export function statutoryValues(text) {
  const bare = text.replace(MARK, blank);
  const as = (kind, m) => ({ kind, text: m[0].trim().replace(/\s+/g, ' '), index: m.index });
  const found = [...bare.matchAll(VALUES)].map((m) => as(KINDS.find(([k]) => m.groups[k])[0], m));
  const free = found.reduce((rest, v) => rest.slice(0, v.index) + blank(rest.slice(v.index, v.index + v.text.length)) + rest.slice(v.index + v.text.length), bare);
  return [...found, ...[...free.matchAll(CODED)].map((m) => as('amount', m))].sort((a, b) => a.index - b.index);
}

/** The words that stand beside a value which the law or a contract sets, and which changes on a day. */
const SIGN = new RegExp(`(?<![\\p{L}])(?:${MONEY}|rates?|aliquot[ae]|tass[oi]|interest|percent(?:age)?s?|percentual[ei]|vat|iva|thresholds?|sogli[ae]|limits?|limit[ei]|ceilings?|massimal[ei]|tett[oi]|allowances?|franchigi[ae]|deadlines?|due|expir(?:es|y)|scadenz[ae]|scade|entro)(?![\\p{L}])`, 'iu');
const WORDS_BEFORE = /(?:\S+\s+){0,6}\S*$/;
/** How far the words beside a number are looked for, in characters, so that a long line costs no more than a short one. */
const REACH = 160;
const WORDS_AFTER = /^\S*(?:\s+\S+){0,2}/;

/** A year, the number of a list item or of a chapter, and the digits of a name (B2B, v1.2) are no figures. */
function plainNumbers(text, values) {
  const bare = text.replace(MARK, blank).replace(/\[\[claim:[^\]]*\]\]/g, blank).replace(/^\s*(?:#{1,6}\s+\d+(?:\.\d+)*[.)]?|\d+(?:\.\d+)*[.)])(?=\s|$)/, blank);
  const inside = (at) => values.some((v) => at >= v.index && at < v.index + v.text.length);
  return [...bare.matchAll(/(?<![\p{L}\p{N}_.,/#-])\d[\d.,\u00a0\u202f]*(?![\p{L}_-])/gu)].filter((m) => !inside(m.index))
    .map((m) => ({ text: m[0].replace(/[.,\s]+$/, ''), index: m.index })).filter((n) => !/^(?:19|20)\d\d$/.test(n.text));
}

export const otherNumbers = (text, values = statutoryValues(text)) => plainNumbers(text, values).map((n) => n.text);

/** In a table the word is in the cell or over its column; elsewhere, a few words before the number or after it. */
function signed({ text, heads }, n) {
  if (heads.length) { const at = cells(text.slice(0, n.index)).length - 1; return SIGN.test(`${heads[at] ?? ''} ${cells(text)[at]}`); }
  const end = n.index + n.text.length;
  return SIGN.test(WORDS_BEFORE.exec(text.slice(Math.max(0, n.index - REACH), n.index))[0]) || SIGN.test(WORDS_AFTER.exec(text.slice(end, end + REACH))[0]);
}

export const unknownValues = (statement, values = statutoryValues(statement.text)) => plainNumbers(statement.text, values)
  .filter((n) => !marksFor(statement, n).length && signed(statement, n)).map((n) => n.text);

function sourceProblem(id, { sources, on }) {
  const s = sources.find((x) => x?.id === id);
  if (!s) return `${id} is not in the sources`;
  const missing = ['publisher', 'url', 'retrieved', 'expires'].filter((k) => !isFilled(s[k]));
  if (missing.length) return `the source ${id} has no ${missing.join(', ')}`;
  if (!isDate(s.retrieved) || !isDate(s.expires)) return `the days of the source ${id} are not written as YYYY-MM-DD`;
  if (s.retrieved > on) return `the source ${id} was read in the future`;
  return s.expires < on ? `the source ${id} expired on ${s.expires}: read it again` : null;
}

export function markProblems(marks, ctx) {
  return marks.map((m) => {
    if (m.kind === 'src') return sourceProblem(m.id, ctx);
    if (!HASH.test(m.id)) return 'a [computed:...] mark needs at least 12 signs of the fingerprint of an input';
    return ctx.inputs.some((x) => x.sha256.startsWith(m.id)) ? null : `${m.id.slice(0, 12)} is the fingerprint of no input`;
  }).filter(Boolean);
}
