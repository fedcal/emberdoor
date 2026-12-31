/**
 * Requirements, tests and their identifiers, as projects write them (REQ-CONS-IND-037). Node standard library only.
 *
 *   requirementsIn(text, name)   Map id -> the text that belongs to it. An id is defined where it starts a heading,
 *                                a list item, a table row or a CSV line, or is the "id" of a JSON object; an id in the middle of a sentence
 *                                is a mention
 *   idsIn(text)                  every id in a test, with REQ_001 and req-001 read as REQ-001
 */
import { plain, readTable } from './table-file.mjs';

const ID = '[A-Z][A-Z0-9]{0,11}(?:-[A-Z][A-Z0-9]*){0,4}-\\d{1,6}';
const START = new RegExp(`^\\s*(?:#{1,6}\\s+|[-*+]\\s+(?:\\[[ xX]\\]\\s+)?|\\|\\s*|\\d+[.)]\\s+)?(?:\\*\\*|\`|\\[)?(${ID})\\b`);
export const normal = (id) => id.toUpperCase().replace(/_/g, '-');

function fromJson(text) {
  const out = new Map();
  const walk = (v) => {
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (v === null || typeof v !== 'object') return;
    if (typeof v.id === 'string' && new RegExp(`^${ID}$`).test(normal(v.id))) out.set(normal(v.id), JSON.stringify(v));
    Object.values(v).forEach(walk);
  };
  walk(JSON.parse(text));
  return out;
}

export function requirementsIn(text, name) {
  if (/\.json$/i.test(name)) return fromJson(text);
  if (/\.csv$/i.test(name)) {
    const t = readTable(text, name);
    const key = ['id', 'requirement', 'requisito', 'code', 'codice'].map(plain).find((k) => t.headings.includes(k)) ?? t.headings[0];
    return new Map(t.rows.filter((r) => new RegExp(`^${ID}$`).test(normal(r.cells[key] ?? ''))).map((r) => [normal(r.cells[key]), Object.values(r.cells).join(' | ')]));
  }
  const out = new Map();
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    const id = START.exec(line)?.[1];
    if (id) { current = normal(id); out.set(current, out.has(current) ? `${out.get(current)}\n${line}` : line); } else if (/^#{1,6}\s/.test(line)) current = null;
    else if (current) out.set(current, `${out.get(current)}\n${line}`);
  }
  return out;
}

const LOOSE = /(?<![A-Za-z0-9])[A-Za-z][A-Za-z0-9]{0,11}(?:[-_][A-Za-z][A-Za-z0-9]*){0,4}[-_]\d{1,6}(?!\d)/g;
/** `known`: prefixes such as REQ- or SRS-HW-. Only an id with one of them is taken for a requirement. */
export function idsIn(text, known) {
  const out = new Set();
  for (const m of text.matchAll(LOOSE)) {
    const parts = normal(m[0]);
    // test_REQ_001: the words before the prefix belong to the name of the test.
    for (const p of known) { const at = parts.lastIndexOf(p); if (at === 0 || (at > 0 && parts[at - 1] === '-')) { const id = parts.slice(at); if (/^\d+$/.test(id.slice(p.length))) out.add(id); } }
  }
  return out;
}
export const prefixOf = (id) => id.replace(/\d+$/, '');
