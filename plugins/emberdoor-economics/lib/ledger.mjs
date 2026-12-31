/**
 * The journal and the chart of accounts, read for controlling. Node standard library only.
 *
 *   openRegisters(root, ids, on)    { findings, unmeasured, notices, rows }
 *   openLedger(root, need, on)      the same with the two books: chart, moves, money
 *   movement(moves, codes, month)   { units, lines } of these accounts, in minor units, debit less credit
 *
 * Both registers belong to emberdoor-accounting, and the kernel checks them. Opening and closing entries are
 * left out: the closing of a year brings every cost account back to zero, and that is no movement of a month.
 */

import path from 'node:path';

import { kernel } from './kernel-live.mjs';
import { toMinor } from './money.mjs';

const BOOKS = ['journal', 'chart-of-accounts'];
const NOT_A_MOVEMENT = ['opening', 'closing'];
const DECIMALS = [0, 2, 3];
const text = (v) => String(v ?? '').trim();

function readRegister(root, id, on, loaded) {
  const r = kernel.checkRegister(id, { root, on, loaded });
  const place = kernel.rowsFile(root, id);
  const got = place.file && r.d ? kernel.readRows(place.file, r.d) : {};
  const owner = BOOKS.includes(id) && !loaded.registers.has(id) ? ['the plugin emberdoor-accounting describes this register, and it is not installed'] : [];
  return {
    rows: got.rows ?? [],
    unmeasured: [...owner, ...r.unmeasured, ...(place.file && !got.rows && !r.unmeasured.length ? [`it could not be read: ${got.error}`] : [])].map((u) => `${id}: ${u}`),
    findings: r.findings.map((f) => ({ at: `${path.basename(r.file ?? id)}  ${f.id ?? '(whole register)'}  ${f.field ?? ''}`.trimEnd(), rule: f.rule, message: f.message, why: f.why })),
    notices: r.d ? kernel.noticesFor(r.d.regulated) : [],
  };
}

/** The currency of the journal is chosen once, for the accounting plugin. */
function moneyOf(root) {
  const { currency, decimals } = kernel.config(root).accounting ?? {};
  const good = /^[A-Z]{3}$/.test(currency ?? '') && DECIMALS.includes(decimals);
  return good ? { money: { currency, decimals }, unmeasured: [] }
    : { money: null, unmeasured: [`Which currency is the journal in, and with how many decimals? (set accounting.currency and accounting.decimals in ${kernel.stateName(root)}/config.json)`] };
}

function movesOf(rows, decimals) {
  const read = rows.filter((r) => !NOT_A_MOVEMENT.includes(r.kind)).map((r) => ({
    entry: text(r.entry), account: text(r.account), date: text(r.date), units: toMinor(text(r.debit) || '0', decimals), credit: toMinor(text(r.credit) || '0', decimals),
  }));
  return {
    moves: read.filter((m) => m.units !== null && m.credit !== null).map(({ credit, ...m }) => ({ ...m, units: m.units - credit })),
    unmeasured: read.filter((m) => m.units === null || m.credit === null).map((m) => `journal: entry ${kernel.brief(m.entry)} has an amount that cannot be read`),
  };
}

/** These registers alone, checked and read. */
export function openRegisters(root, ids, on = kernel.today()) {
  const loaded = kernel.loadDescriptions({ root, pluginsDir: kernel.defaultPluginsDir(), enabled: null });
  const read = ids.map((id) => [id, readRegister(root, id, on, loaded)]);
  const all = (name) => read.flatMap(([, r]) => r[name]);
  return { findings: all('findings'), unmeasured: all('unmeasured'), notices: [...new Set(all('notices'))], rows: Object.fromEntries(read.map(([id, r]) => [id, r.rows])) };
}

export function openLedger(root, need, on) {
  const got = openRegisters(root, [...need, ...BOOKS], on);
  const { money, unmeasured } = moneyOf(root);
  const read = money ? movesOf(got.rows.journal, money.decimals) : { moves: [], unmeasured: [] };
  return {
    ...got, unmeasured: [...got.unmeasured, ...unmeasured, ...read.unmeasured], money, moves: read.moves,
    chart: new Map(got.rows['chart-of-accounts'].map((a) => [text(a.id), a.kind])),
  };
}

export function movement(moves, codes, month) {
  const mine = moves.filter((m) => codes.includes(m.account) && m.date.startsWith(`${month}-`));
  return { units: mine.reduce((n, m) => n + m.units, 0), lines: mine.length };
}
