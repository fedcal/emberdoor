/**
 * Annex A of ISO/IEC 27001 by number. The packs know some of its controls and not all of them, because the text is sold: the
 * whole list comes from the copy of the project, as numbers, in ims/annex-controls. Node standard library only.
 */
import { imsFile, readRegister } from './kernel.mjs';

export const ANNEX_PACK = 'std-iso27001';
const IN_PACK = /^(?:gbl-iso27001|std-iso27001-\d{4})-a([5-8])-(\d{1,2})(?:-|$)/;

/** "A.8.13" for the id of a pack control that speaks of it, or null. */
export const annexNumber = (controlId) => { const m = IN_PACK.exec(controlId); return m ? `A.${m[1]}.${m[2]}` : null; };
export const byNumber = (a, b) => a.localeCompare(b, 'en', { numeric: true });

/** The numbers our packs hold. */
export const annexInPacks = (controls) => [...new Set([...controls.keys()].map(annexNumber).filter(Boolean))].sort(byNumber);

/** { numbers } of the whole Annex, or { why }: without the list of the project nobody can say that none is missing. */
export function wholeAnnex(project) {
  if (!imsFile(project, 'annex-controls')) return { why: 'Emberdoor does not hold the whole list of Annex A, because the text is sold. Write the numbers from your own copy in ims/annex-controls (json or csv), so that a missing control can be seen' };
  const read = readRegister(project, 'annex-controls', { ims: 'annex-controls' });
  if (read.unmeasured.length || read.findings.length) return { why: `ims/annex-controls: ${[...read.unmeasured, ...read.findings.map((f) => f.message)][0]}` };
  if (!read.rows.length) return { why: 'ims/annex-controls holds no number' };
  const numbers = read.rows.map((r) => r.control).sort(byNumber);
  const lost = annexInPacks(project.controls).filter((n) => !numbers.includes(n));
  return lost.length ? { why: `ims/annex-controls is not the whole list: it lacks ${lost.join(', ')}, which our packs know` } : { numbers };
}

/** The controls that the statement of applicability leaves out with a reason: Map of pack control id to the reason. */
export function excludedControls(project) {
  if (!imsFile(project, 'soa')) return new Map();
  const out = new Map(readRegister(project, 'soa', { ims: 'soa' }).rows.filter((r) => r.included === false && r.because).map((r) => [r.control, r.because]));
  return new Map([...project.controls.keys()].filter((id) => out.has(annexNumber(id))).map((id) => [id, out.get(annexNumber(id))]));
}
