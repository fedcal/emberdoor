/** The statement of applicability: what is missing in it, and as a document. Numbers and the words of the project only. Node standard library only. */
import { byNumber, wholeAnnex } from './annex.mjs';
import { joined, registerState, state } from './flow-state.mjs';
import { readRegister } from './kernel.mjs';
import { quoted } from './wording.mjs';

/** { state, rows }: a missing control or one left out without a reason is a gap. */
export function soaState(project) {
  const read = readRegister(project, 'soa', { ims: 'soa' });
  const kept = registerState(project, read, { name: 'ims/soa' });
  if (read.absent || kept.state === 'could-not-measure') return { state: kept, rows: [] };
  const annex = wholeAnnex(project);
  if (annex.why) return { state: joined([kept, state('could-not-measure', { why: annex.why })]), rows: read.rows };
  const there = new Set(read.rows.map((r) => r.control));
  const missing = annex.numbers.filter((n) => !there.has(n));
  const unknown = [...there].filter((n) => !annex.numbers.includes(n));
  return { state: joined([kept, ...missing.map((n) => state('gap', { why: `${n} is not in the statement` })), ...unknown.map((n) => state('gap', { why: `${n} is in the statement and not in your list of Annex A` }))]), rows: read.rows };
}

const where = (e) => (typeof e === 'string' ? e : e?.path ?? '');

export function soaDocument(rows) {
  const one = (r) => [`### ${r.control}`, '', `${r.included ? 'Used' : 'Left out'}. ${r.included ? `State: ${r.state ?? 'not said'}. ` : ''}Decided by ${r.decidedBy} on ${r.decidedOn}.`, '', quoted(r.because), ...(r.evidence?.length ? ['', `Evidence: ${r.evidence.map(where).join(', ')}`] : []), ''].join('\n');
  return ['# Statement of applicability', '', 'Numbers of the controls only: their titles and texts stand in your own copy of ISO/IEC 27001.', '', ...[...rows].sort((a, b) => byNumber(a.control, b.control)).map(one)].join('\n');
}
