/**
 * Annex A of ISO/IEC 27001 by number. The text is sold, so nobody here read the whole list: a public file of NIST names most
 * numbers (data/annex-numbers.json), and the project adds those of its own copy in ims/annex-controls. Node standard library only.
 */
import path from 'node:path';
import { imsFile, readRegister } from './kernel.mjs';
import { PLUGIN_ROOT, readJson } from './standards-catalogue.mjs';

export const ANNEX_PACK = 'std-iso27001';
const IN_PACK = /^(?:gbl-iso27001|std-iso27001-\d{4})-a([5-8])-(\d{1,2})(?:-|$)/;

/** "A.8.13" for the id of a pack control that speaks of it, or null. */
export const annexNumber = (controlId) => { const m = IN_PACK.exec(controlId); return m ? `A.${m[1]}.${m[2]}` : null; };
export const byNumber = (a, b) => a.localeCompare(b, 'en', { numeric: true });

/** The numbers that a public file of NIST names. It is not the whole list, and the file says so. */
export function publicNumbers() {
  const { value, why } = readJson(path.join(PLUGIN_ROOT, 'data', 'annex-numbers.json'));
  if (why) throw new Error(why);
  return Object.entries(value.ranges).flatMap(([theme, all]) => all.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => `A.${theme}.${a + i}`)));
}

/** Numbers after a hole: controls are numbered without one, so A.5.99 after A.5.37 is a mistake. */
export function afterAHole(numbers) {
  const has = new Set(numbers);
  return numbers.filter((n) => { const [, theme, k] = n.split('.'); return Number(k) < 1 || Array.from({ length: Number(k) - 1 }, (_, i) => `A.${theme}.${i + 1}`).some((x) => !has.has(x)); });
}

/**
 * What the statement must decide: { numbers, open, wrong } or { why }. `open` are questions: what no public file confirms is
 * never clean. `wrong` are numbers that cannot be.
 */
export function wholeAnnex(project) {
  const known = publicNumbers();
  if (!imsFile(project, 'annex-controls')) return { numbers: known, wrong: [], open: [`Does your copy of Annex A have more controls than the ${known.length} that a public file of NIST names? That file is not the whole list. Write every number of your copy in ims/annex-controls (json or csv)`] };
  const read = readRegister(project, 'annex-controls', { ims: 'annex-controls' });
  if (read.unmeasured.length || read.findings.length) return { why: `ims/annex-controls: ${[...read.unmeasured, ...read.findings.map((f) => f.message)][0]}` };
  if (!read.rows.length) return { why: 'ims/annex-controls holds no number' };
  const numbers = read.rows.map((r) => r.control).sort(byNumber);
  const lost = known.filter((n) => !numbers.includes(n));
  if (lost.length) return { why: `ims/annex-controls is not the whole list: it lacks ${lost.slice(0, 10).join(', ')}${lost.length > 10 ? ` and ${lost.length - 10} more` : ''}, which a public file of NIST names` };
  const wrong = afterAHole(numbers);
  const unsure = numbers.filter((n) => !known.includes(n) && !wrong.includes(n));
  return { numbers, wrong: wrong.map((n) => `${n} is in ims/annex-controls after a hole in the numbers`), open: unsure.length ? [`Are ${unsure.join(', ')} in your copy of Annex A? No public file that we read confirms them`] : [] };
}

/** The controls that the statement of applicability leaves out with a reason: Map of pack control id to the reason. */
export function excludedControls(project) {
  if (!imsFile(project, 'soa')) return new Map();
  const out = new Map(readRegister(project, 'soa', { ims: 'soa' }).rows.filter((r) => r.included === false && r.because).map((r) => [r.control, r.because]));
  return new Map([...project.controls.keys()].filter((id) => out.has(annexNumber(id))).map((id) => [id, out.get(annexNumber(id))]));
}
