/**
 * The books of a project: its registers, read and checked by the kernel, and the chosen currency.
 * Node standard library only.
 *
 *   openBooks(root, { need, may, on })   { report, rows: { id: rows[] }, money, on }
 *     `need` registers must be there; `may` registers are read when the project keeps them.
 *
 * A report collects findings (exit 1), what could not be measured (exit 2) and notes. 2 wins over 1.
 */

import { DECIMALS } from './amount.mjs';
import { KERNEL_NAME, kernel } from './kernel.mjs';

export const newReport = () => ({ findings: [], unmeasured: [], notes: [], boundaries: [], notices: [] });
export const codeOf = (r) => (r.unmeasured.length ? 2 : r.findings.length ? 1 : 0);
export const NO_KERNEL = `${KERNEL_NAME} is not installed beside this plugin, and it reads the registers: install it`;

/** The currency of the journal, or null with the question to ask. */
function readMoney(root, report) {
  const { currency, decimals } = kernel.config(root).accounting ?? {};
  const ok = [/^[A-Z]{3}$/.test(currency ?? ''), DECIMALS.includes(decimals)];
  if (!ok[0]) report.unmeasured.push('Which currency is the journal in? (set accounting.currency in .foundry/config.json, three capital letters)');
  if (!ok[1]) report.unmeasured.push(`How many decimals does that currency have? (set accounting.decimals in .foundry/config.json: ${DECIMALS.join(', ')})`);
  return ok.every(Boolean) ? { currency, decimals } : null;
}

export function openBooks(root, { need, may = [], on = kernel.today(), money = true }) {
  const report = newReport();
  const rows = {};
  const loaded = kernel.loadDescriptions({ root, pluginsDir: kernel.defaultPluginsDir(), enabled: null });
  for (const id of [...need, ...may]) {
    if (may.includes(id) && kernel.rowsFile(root, id).missing) { rows[id] = []; continue; }
    const r = kernel.checkRegister(id, { root, on, loaded });
    report.unmeasured.push(...r.unmeasured.map((u) => `${id}: ${u}`));
    report.findings.push(...r.findings.map((f) => ({
      at: `${r.file}${f.line ? `:${f.line}` : ''}  ${f.id ?? '(whole register)'}  ${f.field ?? ''}`.trimEnd(), rule: f.rule, message: f.message, why: f.why,
    })));
    if (r.d) report.notices = [...new Set([...report.notices, ...kernel.noticesFor(r.d.regulated)])];
    const place = kernel.rowsFile(root, id);
    rows[id] = place.file && r.d ? kernel.readRows(place.file, r.d).rows ?? [] : [];
  }
  return { report, rows, money: money ? readMoney(root, report) : null, on };
}
