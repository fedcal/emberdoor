/**
 * The dates and the figures written in a text, in English or Italian, each in a form that can be compared:
 * "1 March 2027", "1 marzo 2027", "01/03/2027" and "2027-03-01" are one day, and "12.000 €" and "EUR 12,000" one
 * amount. A date with slashes is read day first. A figure that can be read two ways (1.500) keeps both readings.
 * Figures written in words are not seen.
 */
const MONTHS = ['january|jan|gennaio|gen', 'february|feb|febbraio', 'march|mar|marzo', 'april|apr|aprile', 'may|maggio|mag', 'june|jun|giugno|giu',
  'july|jul|luglio|lug', 'august|aug|agosto|ago', 'september|sept|sep|settembre|set', 'october|oct|ottobre|ott', 'november|nov|novembre', 'december|dec|dicembre|dic'];
const NAMES = MONTHS.join('|');
const month = (s) => MONTHS.findIndex((m) => m.split('|').includes(s.toLowerCase())) + 1;
const CURRENCY = { '€': 'EUR', '$': 'USD', '£': 'GBP', eur: 'EUR', euro: 'EUR', euros: 'EUR', usd: 'USD', dollars: 'USD', dollari: 'USD', gbp: 'GBP', pounds: 'GBP', sterline: 'GBP', chf: 'CHF' };
const MONEY = Object.keys(CURRENCY).map((c) => (c === '$' ? '\\$' : c)).join('|');
const TIMES = { k: 1e3, thousand: 1e3, mila: 1e3, m: 1e6, mln: 1e6, million: 1e6, milione: 1e6, milioni: 1e6, bn: 1e9, billion: 1e9, miliardo: 1e9, miliardi: 1e9 };

/**
 * What a number is followed by when it counts something: "March 12%", "March 12,000", "March 12 million". A currency
 * with a number after it opens the next amount: "12 March 2027 EUR 49".
 */
const COUNTS = `(?![.,'\u2019]\\d|\\s?(?:%|(?:percent|per cento?|${Object.keys(TIMES).join('|')}|${MONEY})(?!\\p{L}|\\s?\\d)))`;
const YEAR = `((?:19|20)\\d{2}|2100)(?!\\d)${COUNTS}`;

const date = (day, mon, year) => ({ kind: 'date', day: day ? Number(day) : null, month: mon, year: year ? Number(year) : null });
const slashed = (a, b, y) => (Number(b) > 12 ? date(b, Number(a), y) : date(a, Number(b), y));

/** A day beside the name of a month. 35 is none, so the text keeps its figure. */
const named = (day, mon, year) => (Number(day) >= 1 && Number(day) <= 31 ? date(day, month(mon), year) : undefined);

/** Longest and most certain shapes first: what one takes, the next does not see. */
const SHAPES = [
  [/https?:\/\/\S+/giu, () => null],
  [/(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/gu, (m) => date(m[3], Number(m[2]), m[1])],
  [/(?<!\d)(\d{1,2})[/.](\d{1,2})[/.](\d{4})(?!\d)/gu, (m) => slashed(m[1], m[2], m[3])],
  [new RegExp(`(?<![\\p{L}\\d])(\\d{1,2})(?:st|nd|rd|th|º|°)?\\s+(?:of\\s+)?(${NAMES})\\.?(?:,?\\s+${YEAR})?(?![\\p{L}\\d])`, 'giu'), (m) => named(m[1], m[2], m[3])],
  [new RegExp(`(?<!\\p{L})(${NAMES})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?${COUNTS}(?:,?\\s+${YEAR})?(?![\\p{L}\\d])`, 'giu'), (m) => named(m[2], m[1], m[3])],
  [new RegExp(`(?<!\\p{L})(${NAMES})\\.?\\s+${YEAR}`, 'giu'), (m) => date(null, month(m[1]), m[2])],
  [/(?<!\d)\d{1,2}:\d{2}(?!\d)/gu, (m) => ({ kind: 'name', text: m[0] })],
  [/(?<![\p{L}\d.])v?\d+\.\d+\.\d+(?:\.\d+)*(?![\p{L}\d])/giu, (m) => thousands(m[0]) ?? { kind: 'name', text: m[0].toLowerCase() }],
  [/(?<![\p{L}\d])\p{L}+-?\d+(?![\d.,]\d)/gu, (m) => (CURRENCY[m[0].replace(/[-\d]/g, '').toLowerCase()] ? undefined : { kind: 'name', text: m[0].toLowerCase() })],
  [new RegExp(`(?:(${MONEY})\\s?)?(\\d+(?:[.,'\u2019]\\d+)*)(?:\\s?(${Object.keys(TIMES).join('|')})(?!\\p{L}))?(?:\\s?(%|percent|per cent|per cento|${MONEY})(?!\\p{L}))?`, 'giu'), figure],
];

function thousands(s) {
  return /^\d{1,3}(\.\d{3})+$/.test(s) ? { kind: 'figure', readings: [Number(s.replaceAll('.', ''))], unit: null } : null;
}

/** Every number the digits can stand for: 1.500 is 1500 in Rome and 1.5 in London. */
function readings(s) {
  const plain = s.replace(/['\u2019]/g, '');
  const seps = plain.match(/[.,]/g) ?? [];
  if (!seps.length) return [Number(plain)];
  const last = seps.at(-1);
  const asDecimal = Number(plain.replaceAll(last === '.' ? ',' : '.', '').replace(last, '.'));
  const grouped = /^\d{1,3}([.,]\d{3})+$/.test(plain) && new Set(seps).size === 1 ? Number(plain.replace(/[.,]/g, '')) : null;
  if (seps.length > 1 && new Set(seps).size === 1) return grouped === null ? [] : [grouped];
  return grouped === null ? [asDecimal] : [grouped, asDecimal];
}

function figure(m) {
  const times = TIMES[m[3]?.toLowerCase()] ?? 1;
  const after = m[4]?.toLowerCase();
  const unit = CURRENCY[(m[1] ?? '').toLowerCase()] ?? CURRENCY[after] ?? (after ? '%' : null);
  return { kind: 'figure', readings: readings(m[2]).map((n) => n * times), unit };
}

/** [{ line, written, ...what it is }], in the order of the text. The number of a list item is not a figure. */
export function figures(text) {
  const out = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    let line = raw.replace(/^(\s*(?:#+\s*)?)\d+[.)](?=\s)/, '$1');
    for (const [shape, read] of SHAPES) {
      line = line.replace(shape, (...m) => {
        const found = read(m);
        if (found === undefined) return m[0];
        if (found) out.push({ line: i + 1, written: m[0].trim(), ...found });
        return ' ';
      });
    }
  });
  return out.sort((a, b) => a.line - b.line);
}

const either = (a, b) => a === null || b === null || a === b;
const close = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

/** Does the fact sheet say this? A text may say less than the sheet (1 March, for 1 March 2027), never more. */
export function says(sheet, x) {
  return sheet.some((f) => {
    if (x.kind === 'date') return f.kind === 'date' && f.month === x.month && (x.day === null || f.day === x.day) && (x.year === null || f.year === x.year);
    if (x.kind === 'name') return f.kind === 'name' && f.text === x.text;
    if (f.kind === 'date') return x.unit === null && x.readings.includes(f.year);
    if (f.kind !== 'figure' || !x.readings.some((a) => f.readings.some((b) => close(a, b)))) return false;
    return (f.unit === '%') === (x.unit === '%') && either(f.unit, x.unit);
  });
}
