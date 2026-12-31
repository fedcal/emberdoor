/** The statement of applicability: what is missing in it, and as a document. Numbers and the words of the project only. Node standard library only. */
import { afterAHole, byNumber, holeBefore, wholeAnnex } from './annex.mjs';
import { joined, registerState, state } from './flow-state.mjs';
import { readRegister } from './kernel.mjs';
import { quoted } from './wording.mjs';

const NO_REASON = /^(?:n\.?\/?a\.?|none|tbd|todo|to do|not applicable|not needed|no|see above|xxx+)[.!]?$/i;
const SAME_FROM = 5;
const wordsIn = (text) => String(text ?? '').match(/\p{L}{2,}/gu) ?? [];
const outOf = (rows) => rows.filter((r) => r.included === false);

/** A reason has words. "." or "n/a" says that nobody thought of one. */
function emptyReasons(rows) {
  const empty = outOf(rows).filter((r) => r.because && (wordsIn(r.because).length < 3 || NO_REASON.test(r.because.trim()))).map((r) => `${r.control} is left out, and "because" gives no reason`);
  return rows.length && !rows.some((r) => r.included) ? [...empty, 'every control is left out, so the statement says that no control is used'] : empty;
}

/** One sentence for many controls may be true, and a person looks at it. */
function sameReason(rows) {
  const by = Object.values(Object.groupBy(outOf(rows).filter((r) => r.because), (r) => r.because.trim().toLowerCase()));
  return by.filter((all) => all.length >= SAME_FROM).map((all) => `Is one reason right for all of ${all.map((r) => r.control).join(', ')}? It is the same sentence`);
}

/** { state, rows }: a missing control or one left out without a reason is a gap. */
export function soaState(project) {
  const read = readRegister(project, 'soa', { ims: 'soa' });
  const kept = registerState(project, read, { name: 'ims/soa' });
  if (read.absent || kept.state === 'could-not-measure') return { state: kept, rows: [] };
  const annex = wholeAnnex(project);
  if (annex.why) return { state: joined([kept, state('could-not-measure', { why: annex.why })]), rows: read.rows };
  const there = new Set(read.rows.map((r) => r.control));
  const missing = annex.numbers.filter((n) => !there.has(n)).map((n) => `${n} is not in the statement`);
  const unknown = [...there].filter((n) => !annex.numbers.includes(n));
  const together = [...new Set([...annex.numbers, ...unknown])];
  const strange = afterAHole(together).filter((n) => unknown.includes(n)).map((n) => `${n} is in the statement, after a hole in the numbers of Annex A: ${holeBefore(n, together)}`);
  const gaps = [...annex.wrong, ...missing, ...strange, ...emptyReasons(read.rows)].map((why) => state('gap', { why }));
  const unsure = unknown.filter((n) => !strange.some((w) => w.startsWith(`${n} `)));
  const asks = [...(unsure.length ? [`Are ${unsure.join(', ')} in your copy of Annex A? They are in the statement, and in no list that we read`] : []), ...annex.open, ...sameReason(read.rows)].map((ask) => state('undetermined', { ask }));
  return { state: joined([kept, ...gaps, ...asks]), rows: read.rows };
}

const where = (e) => (typeof e === 'string' ? e : e?.path ?? '');

export function soaDocument(rows) {
  const one = (r) => [`### ${r.control}`, '', `${r.included ? 'Used' : 'Left out'}. ${r.included ? `State: ${r.state ?? 'not said'}. ` : ''}Decided on ${r.decidedOn} by:`, '', quoted(r.decidedBy), '', 'Reason:', '', quoted(r.because), ...(r.evidence?.length ? ['', `Evidence: ${r.evidence.map(where).join(', ')}`] : []), ''].join('\n');
  return ['Numbers of the controls only: their titles and texts stand in your own copy of ISO/IEC 27001.', '', ...[...rows].sort((a, b) => byNumber(a.control, b.control)).map(one)].join('\n');
}
