/**
 * The registers a pack describes, checked on the user's own file (ROADMAP M132). Node standard library only.
 *
 *   checkRegister(spec, text, { name, today, exists })  { rows, findings, notes, unmeasured }
 *   checkLots(spec, text, { name })                     the same, for lots made from other lots
 *
 * A finding names the line and the column, and never prints the content of a cell: a register may hold names of
 * people. An unknown column is left alone. A file with headings and no rows was not checked: that is said.
 */
import { gtinProblem, unitProblem } from './codes.mjs';
import { parseAmount, parseDay, plain, readTable } from './table-file.mjs';

const EMPTY = /^(?:|-+|n\/?a|n\.d\.|tbd|todo|\?+|none|null|undefined|da definire|da compilare)$/i;
const MAX = 200;

/** Heading of the file for each column of the register: its name first, then its other names, in their order. */
export function mapColumns(columns, headings) {
  const used = new Set();
  const map = new Map();
  for (const c of columns) {
    const hit = [c.name, ...(c.aliases ?? [])].map(plain).find((n) => headings.includes(n) && !used.has(n));
    if (hit) { map.set(c.name, hit); used.add(hit); }
  }
  return map;
}

const KINDS = {
  gtin: (v) => gtinProblem(v),
  'shipping-unit': (v) => unitProblem(v),
  amount: (v) => { const a = parseAmount(v); return a === null ? 'is not an amount' : a.value < 0 ? 'is a negative amount' : null; },
  date: (v) => (parseDay(v)?.day ? null : 'is not a day'),
  'past-date': (v, { today }) => { const d = parseDay(v)?.day; return !d ? 'is not a day' : d > today ? 'is a day in the future' : null; },
  expiry: (v, { today }) => { const d = parseDay(v)?.day; return !d ? 'is not a day' : d < today ? `ended on ${d}` : null; },
  'project-file': (v, { exists }) => (/^https?:\/\//.test(v) || exists(v) ? null : 'names a file that is not in the project'),
};

export function checkRegister(spec, text, { name = '', today, exists = () => true } = {}) {
  const table = readTable(text, name);
  if (table.problems.length) return { rows: 0, findings: [], notes: [], unmeasured: table.problems };
  if (!table.rows.length) return { rows: 0, findings: [], notes: [], unmeasured: ['the file has headings and no rows'] };
  const map = mapColumns(spec.columns, table.headings);
  const absent = spec.columns.filter((c) => c.required && !map.has(c.name));
  const findings = absent.map((c) => ({ line: 1, column: c.name, text: `no column for "${c.name}" (also read: ${(c.aliases ?? []).join(', ') || 'no other name'})` }));
  const notes = [];
  let assumed = 0;
  for (const c of spec.columns.filter((x) => map.has(x.name))) {
    const seen = new Map();
    for (const { line, cells } of table.rows) {
      const value = cells[map.get(c.name)] ?? '';
      const say = (t) => findings.push({ line, column: c.name, text: t });
      if (EMPTY.test(value.trim())) { if (c.required) say('is empty'); continue; }
      if (c.oneOf && !c.oneOf.map(plain).includes(plain(value))) say(`is not one of: ${c.oneOf.join(', ')}`);
      const problem = KINDS[c.kind]?.(value, { today, exists });
      if (problem) say(problem);
      if (/date|expiry/.test(c.kind ?? '') && parseDay(value)?.assumed) assumed += 1;
      if (c.key || c.unique) { const k = plain(value); if (seen.has(k)) say(`is the same as on line ${seen.get(k)}`); else seen.set(k, line); }
    }
  }
  if (assumed) notes.push(`${assumed} dates such as 03/04/2026 were read as day/month`);
  const prices = spec.columns.filter((c) => c.kind === 'amount' && map.has(c.name));
  const money = new Set(prices.flatMap((c) => table.rows.map((r) => parseAmount(r.cells[map.get(c.name)])?.currency)).filter(Boolean));
  if (money.size > 1) notes.push(`the amounts are in ${[...money].sort().join(', ')}: nothing was added up or compared across them`);
  notes.push(...priceNotes(spec, table, map, findings));
  return { rows: table.rows.length, findings: findings.slice(0, MAX), more: Math.max(0, findings.length - MAX), notes, unmeasured: [] };
}

/** A price history: the earlier price shown beside a discount must have been a price of that product. */
function priceNotes(spec, table, map, findings) {
  if (!map.has('previous') || !map.has('price') || !map.has('sku')) return [];
  const rows = table.rows.map((r) => ({ line: r.line, sku: plain(r.cells[map.get('sku')]), price: parseAmount(r.cells[map.get('price')]), was: parseAmount(r.cells[map.get('previous')]) }));
  for (const r of rows.filter((x) => x.was && x.price)) {
    const same = rows.filter((x) => x.sku === r.sku && x.line !== r.line && x.price && (x.price.currency ?? r.was.currency) === (r.was.currency ?? x.price.currency));
    if (r.was.value <= r.price.value) findings.push({ line: r.line, column: 'previous', text: 'is not higher than the price beside it' });
    else if (!same.some((x) => x.price.value === r.was.value)) findings.push({ line: r.line, column: 'previous', text: 'no other line of this product shows that price' });
  }
  return ['which earlier price the law wants beside a discount is for the shop\'s adviser: this compares lines of the file'];
}

const list = (s) => String(s ?? '').split(/[,;|+\n]/).map((x) => x.trim()).filter((x) => x && !EMPTY.test(x));

/** One step back and one step forward: every lot used must be received from a named supplier or be made here. */
export function checkLots(spec, text, { name = '' } = {}) {
  const table = readTable(text, name);
  if (table.problems.length) return { rows: 0, findings: [], notes: [], unmeasured: table.problems };
  if (!table.rows.length) return { rows: 0, findings: [], notes: [], unmeasured: ['the file has headings and no rows'] };
  const map = mapColumns(Object.entries(spec).map(([n, aliases]) => ({ name: n, aliases })), table.headings);
  if (!map.has('output') || (!map.has('inputs') && !map.has('supplier'))) return { rows: 0, findings: [], notes: [], unmeasured: [`the file needs a column for the lot (${spec.output.join(', ')}) and one for its inputs or its supplier`] };
  const rows = table.rows.map((r) => ({ line: r.line, lot: r.cells[map.get('output')]?.trim() ?? '', inputs: list(r.cells[map.get('inputs')]), supplier: (r.cells[map.get('supplier')] ?? '').trim() }));
  const known = new Map(rows.map((r) => [plain(r.lot), r]));
  const findings = [];
  for (const r of rows) {
    const say = (column, t) => findings.push({ line: r.line, column, text: t });
    if (EMPTY.test(r.lot)) { say('lot', 'is empty'); continue; }
    if (known.get(plain(r.lot)) !== r) say('lot', `is also on line ${known.get(plain(r.lot)).line}: one of the two is not traceable`);
    if (!r.inputs.length && EMPTY.test(r.supplier)) say('supplier', 'neither a supplier nor the lots it was made from: it cannot be traced back');
    for (const i of r.inputs) if (!known.has(plain(i))) say('inputs', `uses a lot that is on no line: "${i.slice(0, 40)}"`);
    if (circular(r, known)) say('inputs', 'is made from itself, through its own inputs');
  }
  const used = new Set(rows.flatMap((r) => r.inputs.map(plain)));
  const made = rows.filter((r) => r.inputs.length).length;
  return { rows: rows.length, findings, notes: [`${made} lots made here, ${rows.length - made} received; ${rows.filter((r) => !r.inputs.length && !used.has(plain(r.lot))).length} received lots not used yet`], unmeasured: [] };
}
function circular(start, known) {
  const seen = new Set();
  const stack = start.inputs.map(plain);
  while (stack.length) {
    const k = stack.pop();
    if (k === plain(start.lot)) return true;
    if (seen.has(k)) continue;
    seen.add(k);
    stack.push(...(known.get(k)?.inputs ?? []).map(plain));
  }
  return false;
}
/** Every lot that a lot went into, near and far: what to call back. `null` when the lot is not in the file. */
export function whereUsed(spec, text, lot, name = '') {
  const table = readTable(text, name);
  const map = mapColumns(Object.entries(spec).map(([n, aliases]) => ({ name: n, aliases })), table.headings);
  const rows = table.rows.map((r) => ({ lot: (r.cells[map.get('output')] ?? '').trim(), inputs: list(r.cells[map.get('inputs')]).map(plain) }));
  if (!rows.some((r) => plain(r.lot) === plain(lot))) return null;
  const out = new Map();
  const queue = [plain(lot)];
  while (queue.length) { const k = queue.shift(); for (const r of rows) if (r.inputs.includes(k) && !out.has(plain(r.lot))) { out.set(plain(r.lot), r.lot); queue.push(plain(r.lot)); } }
  return [...out.values()];
}
