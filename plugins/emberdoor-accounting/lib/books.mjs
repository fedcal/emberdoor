/**
 * The books of a project: its registers, read and checked by the kernel, and the chosen currency.
 * Node standard library only.
 *
 *   openBooks(root, { need, may, on })   { report, rows: { id: rows[] }, whole, money, on, loaded }
 *     `need` registers must be there; `may` registers are read when the project keeps them. `whole` is
 *     false when one is over a limit (bounds.mjs): then none was read.
 *
 * A report collects findings (exit 1), what could not be measured (exit 2) and notes. 2 wins over 1.
 * `says` is what a clean answer means, and is printed with exit 0 alone; `boundaries` are printed always.
 */

import fs from 'node:fs';
import path from 'node:path';

import { DECIMALS } from './amount.mjs';
import { fileOverLimit } from './bounds.mjs';
import { kernel } from './kernel.mjs';

export const newReport = () => ({ findings: [], unmeasured: [], notes: [], says: [], boundaries: [], notices: [] });
export const codeOf = (r) => (r.unmeasured.length ? 2 : r.findings.length ? 1 : 0);
/** The settings of this project, under the name its state folder has. */
export const configName = (root) => `${kernel.stateName(root)}/config.json`;

/** The currency of the journal, and the questions to ask when nobody chose it. */
function readMoney(root) {
  const { currency, decimals } = kernel.config(root).accounting ?? {};
  const questions = [
    ...(/^[A-Z]{3}$/.test(currency ?? '') ? [] : [`Which currency is the journal in? (set accounting.currency in ${configName(root)}, three capital letters)`]),
    ...(DECIMALS.includes(decimals) ? [] : [`How many decimals does that currency have? (set accounting.decimals in ${configName(root)}: ${DECIMALS.join(', ')})`]),
  ];
  return { money: questions.length ? null : { currency, decimals }, questions };
}

/** Files that look like one of these registers and that nobody read. Silence about them would read as a pass. */
function leftOut(root, ids, loaded) {
  const looksLike = (name) => ids.some((id) => name.toLowerCase().replace(/^[^a-z]+/, '').startsWith(id));
  const { ids: kept, strange } = kernel.keptRegisters(root);
  const here = `${kernel.stateName(root)}/registers`;
  const unknown = kept.filter((id) => !loaded.registers.has(id)).map((id) => ({ name: path.basename(kernel.rowsFile(root, id).file ?? id), message: 'does not have the name of a register' }));
  const others = kernel.stateBases(root).filter((base) => base !== kernel.stateBase(root))
    .flatMap((base) => ids.flatMap((id) => ['json', 'csv'].map((ext) => path.join(base, 'registers', `${id}.${ext}`)))).filter((file) => fs.existsSync(file));
  return [
    ...[...unknown, ...strange].filter(({ name }) => looksLike(name)).map(({ name, message }) => `${here}/${kernel.brief(name)} was not read: it ${message}. Give it its name back, or move it to another folder`),
    ...others.map((file) => `${path.relative(root, file).split(path.sep).join('/')} was not read: this project has two state folders, and the registers of ${here} are the ones in use. Keep one`),
  ];
}

/** One register, checked and read. */
function readRegister(root, id, place, on, loaded) {
  const r = kernel.checkRegister(id, { root, on, loaded });
  const read = place.file && r.d ? kernel.readRows(place.file, r.d) : {};
  const changed = r.file && !r.unmeasured.length && !read.rows ? [`it could not be read a second time: ${read.error}`] : [];
  return {
    rows: read.rows ?? [],
    unmeasured: [...r.unmeasured, ...changed].map((u) => `${id}: ${u}`),
    findings: r.findings.map((f) => ({
      at: `${r.file}${f.line ? `:${f.line}` : ''}  ${f.id ?? '(whole register)'}  ${f.field ?? ''}`.trimEnd(), rule: f.rule, message: f.message, why: f.why,
    })),
    notices: r.d ? kernel.noticesFor(r.d.regulated) : [],
  };
}

export function openBooks(root, { need, may = [], on = kernel.today(), money = true }) {
  const ids = [...need, ...may];
  const loaded = kernel.loadDescriptions({ root, pluginsDir: kernel.defaultPluginsDir(), enabled: null });
  const places = new Map(ids.map((id) => [id, kernel.rowsFile(root, id)]));
  const none = Object.fromEntries(ids.map((id) => [id, []]));
  const over = [...places.values()].filter((p) => p.file).map((p) => [p.file, fileOverLimit(p.file)]).filter(([, problem]) => problem)
    .map(([file, problem]) => `${path.relative(root, file).split(path.sep).join('/')} ${problem}, so it was not checked`);
  if (over.length) return { report: { ...newReport(), unmeasured: over }, rows: none, whole: false, money: null, on, loaded };
  const read = ids.filter((id) => !(may.includes(id) && places.get(id).missing)).map((id) => [id, readRegister(root, id, places.get(id), on, loaded)]);
  const all = (name) => read.flatMap(([, r]) => r[name]);
  const asked = money ? readMoney(root) : { money: null, questions: [] };
  return {
    report: { ...newReport(), findings: all('findings'), unmeasured: [...leftOut(root, ids, loaded), ...all('unmeasured'), ...asked.questions], notices: [...new Set(all('notices'))] },
    rows: { ...none, ...Object.fromEntries(read.map(([id, r]) => [id, r.rows])) },
    whole: true, money: asked.money, on, loaded,
  };
}
