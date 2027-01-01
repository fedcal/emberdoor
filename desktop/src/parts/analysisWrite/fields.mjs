/**
 * What stands in each field of the page. A field shows what was typed there, as it was typed; else the words that the document could not
 * take; else what the document says. So nothing changes under the hands of a person when a save comes back.
 */
export const TABS = Object.freeze(['text', 'conditions', 'touches']);
export const SIDES = Object.freeze(['what', 'code', 'product']);

/** What code can be made with: the kinds that the team of a task knows (`kinds` of its rules in the engine). A test compares the two lists. */
export const KINDS = Object.freeze(['angular', 'python', 'fastapi', 'typescript', 'node', 'node-typescript', 'spring-boot', 'jpa', 'machine-learning', 'database-migration', 'docker', 'kubernetes', 'terraform', 'github-actions', 'prompt', 'retrieval', 'react', 'next', 'react-next', 'android', 'ios', 'react-native', 'flutter']);

function savedIn({ parts, conditions, touches }, field) {
  const [what, id, side] = field.split(':');
  if (what === 'part') return parts.find((part) => part.id === id)?.words ?? '';
  if (what === 'condition') return conditions.rows.find((row) => row.id === id)?.[side] ?? '';
  if (what !== 'touch') return '';
  const { answer, point, kinds } = touches.rows[id];
  return { answer, where: point ?? '', kinds: kinds.join(',') }[side];
}

export const valueOf = ({ view, typed }, field) => typed[field] ?? view.held[field]?.text ?? savedIn(view, field);

/** The questions in the window: an empty one is only here, until it has words. */
export function questionsOf({ view, typed }) {
  const given = typed.questions ?? view.held.questions?.text;
  return given === undefined ? view.questions.rows : JSON.parse(given);
}

/** Why the words of a field are not in the document, or null. While they are being typed nobody has looked at them yet. */
export const problemOf = ({ view, dirty }, field) => (dirty.includes(field) ? null : view.held[field]?.reason ?? null);

/** The id of the field in the window. */
export const placeOf = (field) => `write-${field.replace(/^condition:/, '').replaceAll(':', '-')}`;

export const hasWords = (text) => /[\p{L}\p{N}]/u.test(text);
/** A proof that is not needed, without the reason. */
export const isBareNone = (text) => /^(?:none|nessuna)\W*$/i.test(text.trim());
export const lacksIn = ({ gaps }) => gaps.text.length + gaps.conditions.length + gaps.questions.length;
