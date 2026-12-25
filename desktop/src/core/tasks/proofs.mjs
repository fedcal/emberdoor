/**
 * `docs/tasks/<key>/proofs.json`, `task-proofs.v1` (interface 1.5): for each condition of the analysis, where its two proofs
 * are. It never says that something passed. Who worked writes it, so it is read like a stranger's file. Pure.
 *
 * The program of the contract (`develop-task/scripts/proofs.mjs`) is not joined yet: this reader is what the page needs.
 *
 *   readProofs(text, key) -> { state: 'read'|'absent'|'damaged', document, claims: { C1: [proof] } }
 */
const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value, most = 1000) => typeof value === 'string' && value.trim() !== '' && value.length <= most && !/\p{C}/u.test(value);
/** From the top of the repository: no way up, and nothing of git. */
const isPath = (value) => isText(value, 400) && !/[\\:]/.test(value) && value.split('/').every((part) => !['', '.', '..', '.git'].includes(part));
const isList = (list, most) => Array.isArray(list) && list.length >= 1 && list.length <= most;

const SHAPES = Object.freeze({
  test: (one) => isPath(one.file) && isText(one.name, 300) && isText(one.command, 500),
  'by-hand': (one) => isText(one.name, 300) && (one.file === undefined || isPath(one.file)),
  none: (one) => isText(one.reason),
});
const isProof = (one) => isRecord(one) && ['code', 'product'].includes(one.of) && Object.hasOwn(SHAPES, one.kind) && SHAPES[one.kind](one);
/** Both proofs of the analysis are spoken of. */
const isCondition = (one) => isRecord(one) && /^C[1-9][0-9]{0,2}$/.test(one.id) && isList(one.proofs, 40) && one.proofs.every(isProof)
  && ['code', 'product'].every((of) => one.proofs.some((proof) => proof.of === of));

const parsed = (text) => { try { return JSON.parse(text); } catch { return null; } };

export function readProofs(text, key) {
  const none = (state) => ({ state, document: null, claims: {} });
  if (text === null) return none('absent');
  const file = parsed(text);
  const isThis = isRecord(file) && file.schema === 'task-proofs.v1' && file.task === key && isText(file.analysis?.document);
  if (!isThis || !isList(file.conditions, 999) || !file.conditions.every(isCondition)) return none('damaged');
  if (new Set(file.conditions.map(({ id }) => id)).size !== file.conditions.length) return none('damaged');
  return { state: 'read', document: file.analysis.document, claims: Object.fromEntries(file.conditions.map(({ id, proofs }) => [id, proofs])) };
}
