/**
 * The books of a project: its registers, read and checked by the kernel, and the chosen currency.
 * Node standard library only.
 *
 *   openBooks(root, { need, may, on })   { report, rows: { id: rows[] }, unread, notRead, whole, money, on, loaded }
 *     `need` registers must be there; `may` registers are read when the project keeps them. `whole` is
 *     false when one is over a limit (bounds.mjs): then none was read.
 *
 * A report collects findings (exit 1), what could not be measured (exit 2) and notes. 1 wins over 2.
 * `says` is what a clean answer means, and is printed with exit 0 alone; `boundaries` are printed always.
 */

import fs from 'node:fs';
import path from 'node:path';

import { DECIMALS } from './amount.mjs';
import { fileOverLimit } from './bounds.mjs';
import { kernel } from './kernel.mjs';

export const newReport = () => ({ findings: [], unmeasured: [], notes: [], says: [], boundaries: [], notices: [] });
export const codeOf = (r) => (r.findings.length ? 1 : r.unmeasured.length ? 2 : 0);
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

const MAX_LISTED = 1_000;
/** The first of a long list, and how many more there are: nobody reads a million findings, and they would not fit. */
export const listed = (list, more) => (list.length > MAX_LISTED ? [...list.slice(0, MAX_LISTED), more(list.length - MAX_LISTED)] : list);
export const moreFindings = (at) => (n) => ({ at, rule: 'more-findings', message: `${n} more findings are not listed`, why: 'Put the first ones right, then check again.' });

const MAX_NAMED = 5;
/** What LibreOffice and Excel put beside a file while it is open. */
const OPEN_MARK = /^(\.~lock\.|~\$)/;

/**
 * What lies in the folder and nobody read: { unmeasured, notes }. A name that holds the name of one of these
 * registers is not measured; any other is a note. Silence about either would read as a pass.
 */
function leftOut(root, ids, loaded) {
  const looksLike = (name) => !OPEN_MARK.test(name) && ids.some((id) => name.toLowerCase().includes(id));
  const { ids: kept, strange } = kernel.keptRegisters(root);
  const here = `${kernel.stateName(root)}/registers`;
  const unknown = kept.filter((id) => !loaded.registers.has(id)).map((id) => ({ name: path.basename(kernel.rowsFile(root, id).file ?? id), message: 'does not have the name of a register' }));
  const others = kernel.stateBases(root).filter((base) => base !== kernel.stateBase(root))
    .flatMap((base) => ids.flatMap((id) => ['json', 'csv'].map((ext) => path.join(base, 'registers', `${id}.${ext}`)))).filter((file) => fs.existsSync(file));
  const unread = [...unknown, ...strange];
  const rest = unread.filter(({ name }) => !looksLike(name)).map(({ name }) => kernel.brief(name));
  return {
    notes: rest.length ? [`Not read, because no register has that name, in ${here}: ${rest.slice(0, MAX_NAMED).join(', ')}${rest.length > MAX_NAMED ? ` and ${rest.length - MAX_NAMED} more` : ''}.`] : [],
    unmeasured: [
      ...unread.filter(({ name }) => looksLike(name)).map(({ name, message }) => `${here}/${kernel.brief(name)} was not read: it ${message}. Give it its name back, or move it to another folder`),
      ...others.map((file) => `${path.relative(root, file).split(path.sep).join('/')} was not read: this project has two state folders, and the registers of ${here} are the ones in use. Keep one`),
    ],
  };
}

/** One register, checked and read. */
function readRegister(root, id, place, on, loaded) {
  const r = kernel.checkRegister(id, { root, on, loaded });
  const read = place.file && r.d ? kernel.readRows(place.file, r.d) : {};
  const changed = r.file && !r.unmeasured.length && !read.rows ? [`it could not be read a second time: ${read.error}`] : [];
  return {
    rows: read.rows ?? [],
    notRead: !read.rows,
    unmeasured: listed([...r.unmeasured, ...changed], (n) => `${n} more reasons`).map((u) => `${id}: ${u}`),
    findings: listed(r.findings, moreFindings(null)).map((f) => ({
      at: f.rule === 'more-findings' ? r.file : `${r.file}${f.line ? `:${f.line}` : ''}  ${f.id ?? '(whole register)'}  ${f.field ?? ''}`.trimEnd(), rule: f.rule, message: f.message, why: f.why,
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
  if (over.length) return { report: { ...newReport(), unmeasured: over }, rows: none, unread: new Set(ids), notRead: new Set(ids), whole: false, money: null, on, loaded };
  const read = ids.filter((id) => !(may.includes(id) && places.get(id).missing)).map((id) => [id, readRegister(root, id, places.get(id), on, loaded)]);
  const all = (name) => read.flatMap(([, r]) => r[name]);
  const left = leftOut(root, ids, loaded);
  const asked = money ? readMoney(root) : { money: null, questions: [] };
  return {
    report: { ...newReport(), findings: all('findings'), notes: left.notes, unmeasured: [...left.unmeasured, ...all('unmeasured'), ...asked.questions], notices: [...new Set(all('notices'))] },
    rows: { ...none, ...Object.fromEntries(read.map(([id, r]) => [id, r.rows])) },
    // Nothing can be "missing" from one of these: it was not there, or nobody filled it in.
    unread: new Set(read.filter(([, r]) => !r.rows.length && r.unmeasured.length).map(([id]) => id)),
    // The file is missing or damaged. One that was read and has no rows says that its rows are gone.
    notRead: new Set(read.filter(([, r]) => r.notRead).map(([id]) => id)),
    whole: true, money: asked.money, on, loaded,
  };
}
