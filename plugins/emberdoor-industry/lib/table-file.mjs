/**
 * A register as people keep it: a CSV saved by a spreadsheet, or a JSON list. Node standard library only.
 *
 *   readTable(text, name)   { rows: [{ line, cells: { "<heading>": "<text>" } }], headings, problems }
 *   parseDay(text)          { day: 'YYYY-MM-DD', assumed } or null. 03/04/2026 is read as day/month and says so
 *   parseAmount(text)       { value, currency } or null: "12.000 €", "1,250.50", "1.250,50"
 *   plain(text)             lower case, no accents, single spaces: how headings are compared
 *
 * The separator is found from the first line (comma, semicolon or tab). Quotes may hold separators and line ends.
 */
export const plain = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim();

function separatorOf(text) {
  const counts = { ',': 0, ';': 0, '\t': 0 };
  let quoted = false;
  for (const c of text) {
    if (c === '"') quoted = !quoted;
    else if (!quoted && c === '\n') break;
    else if (!quoted && c in counts) counts[c] += 1;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
}

function parseCsv(text) {
  const sep = separatorOf(text);
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  let line = 1;
  let start = 1;
  const end = () => { row.push(cell.trim()); cell = ''; };
  const endRow = () => { end(); if (row.some((c) => c !== '')) rows.push({ line: start, row }); row = []; start = line; };
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (c === '\n') line += 1;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i += 1; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"' && cell.trim() === '') { quoted = true; cell = ''; } else if (c === sep) end();
    else if (c === '\n') endRow();
    else if (c !== '\r') cell += c;
  }
  if (quoted) return { rows, problem: 'a quoted cell is never closed' };
  if (cell !== '' || row.length) endRow();
  return { rows };
}

const asText = (v) => (v === null || v === undefined ? '' : Array.isArray(v) ? v.map(asText).join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v).trim());

export function readTable(text, name = '') {
  const body = String(text).replace(/^\uFEFF/, '');
  if (!body.trim()) return { rows: [], headings: [], problems: ['the file is empty'] };
  if (/\.json$/i.test(name) || /^\s*[[{]/.test(body)) {
    let doc;
    try { doc = JSON.parse(body); } catch { return { rows: [], headings: [], problems: ['the file is not JSON'] }; }
    const list = Array.isArray(doc) ? doc : Object.values(doc).find(Array.isArray);
    if (!list) return { rows: [], headings: [], problems: ['the file holds no list'] };
    const bad = list.findIndex((r) => r === null || typeof r !== 'object' || Array.isArray(r));
    if (bad !== -1) return { rows: [], headings: [], problems: [`entry ${bad + 1} of the list is not an object`] };
    const rows = list.map((r, i) => ({ line: i + 1, cells: Object.fromEntries(Object.entries(r).map(([k, v]) => [plain(k), asText(v)])) }));
    return { rows, headings: [...new Set(rows.flatMap((r) => Object.keys(r.cells)))], problems: [] };
  }
  const { rows: raw, problem } = parseCsv(body);
  if (problem) return { rows: [], headings: [], problems: [problem] };
  const headings = (raw[0]?.row ?? []).map(plain);
  const doubled = headings.filter((h, i) => h && headings.indexOf(h) !== i);
  if (doubled.length) return { rows: [], headings, problems: [`two columns are called "${doubled[0]}"`] };
  const problems = raw.slice(1).filter((r) => r.row.length > headings.length && r.row.slice(headings.length).some(Boolean)).map((r) => `line ${r.line} has more cells than the first line has headings`);
  return { rows: raw.slice(1).map((r) => ({ line: r.line, cells: Object.fromEntries(headings.map((h, i) => [h, r.row[i] ?? ''])) })), headings, problems };
}

const MONTHS = ['gen jan', 'feb', 'mar', 'apr', 'mag may', 'giu jun', 'lug jul', 'ago aug', 'set sep', 'ott oct', 'nov', 'dic dec'];
const real = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null; };
export function parseDay(text) {
  const s = String(text ?? '').trim();
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(s);
  if (m) { const day = real(+m[1], +m[2], +m[3]); return day && { day, assumed: false }; }
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?: .*)?$/.exec(s);
  if (m) {
    if (+m[1] <= 12 && +m[2] > 12) return { day: real(+m[3], +m[1], +m[2]), assumed: false };
    const day = real(+m[3], +m[2], +m[1]);
    return day && { day, assumed: +m[1] <= 12 && m[1] !== m[2] };
  }
  m = /^(\d{1,2}) ([a-z]{3})[a-z]*\.? (\d{4})$/.exec(plain(s));
  const month = m ? MONTHS.findIndex((x) => x.split(' ').includes(m[2])) + 1 : 0;
  const day = month ? real(+m[3], month, +m[1]) : null;
  return day && { day, assumed: false };
}

const CURRENCY = /€|\$|£|\b(?:EUR|USD|GBP|CHF)\b/i;
const NAMES = { '€': 'EUR', $: 'USD', '£': 'GBP' };
export function parseAmount(text) {
  const s = String(text ?? '').trim();
  const found = CURRENCY.exec(s)?.[0] ?? null;
  let n = s.replace(CURRENCY, '').replace(/[\s\u00a0\u202f']/g, '');
  if (!/^-?[\d.,]+$/.test(n) || !/\d/.test(n)) return null;
  const last = Math.max(n.lastIndexOf('.'), n.lastIndexOf(','));
  if (last !== -1) {
    const mark = n[last];
    const other = mark === '.' ? ',' : '.';
    const after = n.length - last - 1;
    const once = n.indexOf(mark) === last;
    // 12.000 and 1,250 are thousands; 12.5 and 12,50 are decimals; with both marks the last one is the decimal.
    const decimal = once && (n.includes(other) || after !== 3 || /^-?0?[.,]/.test(n));
    n = decimal ? `${n.slice(0, last).replace(/[.,]/g, '')}.${n.slice(last + 1)}` : n.replace(/[.,]/g, '');
  }
  const value = Number(n);
  return Number.isFinite(value) ? { value, currency: found ? NAMES[found] ?? found.toUpperCase() : null } : null;
}
