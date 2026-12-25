/**
 * Two versions put together, of which one is a draft. It is `joined` of pieces.mjs, with one thing more: the conditions are looked at one
 * by one. Two people who each add one give it the same number, and a number that a version has belongs to the condition of that
 * version for ever: the one of the draft, which nobody has seen yet, takes the next.
 *
 * `versions` are the texts of all the versions, `base` null for a new analysis. The answer also has `renumbered`, `{ from, to }` for each.
 */
import { nextCondition, skeletonOf } from '../../core/tasks/analysis.mjs';
import { formOf, withConditions } from './forms.mjs';
import { joined } from './pieces.mjs';

const isSame = (one, other) => JSON.stringify(one) === JSON.stringify(other);
const byId = (rows, id) => rows.find((row) => row.id === id);
const numberOf = ({ id }) => Number(id.slice(1));

/** The rows of the draft with a number of their own, for those that the person added under a number that a version has. */
function renumber({ base, mine, theirs }, versions) {
  const taken = versions.flatMap((text) => [...text.matchAll(/^[ \t>|*]*(C[1-9][0-9]{0,2})(?![0-9])/gm)].map(([, id]) => id));
  const isTaken = (row) => !byId(base, row.id) && taken.includes(row.id) && byId(theirs, row.id)?.what !== row.what;
  const said = [...versions, ...mine.map(({ id }) => `| ${id}. |`)];
  const moves = mine.filter(isTaken).reduce((all, { id }) => {
    const to = nextCondition([...said, ...all.map((one) => `| ${one.to}. |`)]);
    return to ? [...all, { from: id, to }] : all;
  }, []);
  // Numbers that only the draft had can be used again there: nobody else has seen them.
  return { moves, rows: mine.map((row) => { const move = moves.find(({ from }) => from === row.id); return move ? { ...row, id: move.to } : row; }) };
}

/** Words that were typed in the fields of a condition go with it to its new number. */
export const renamed = (held, renumbered) => Object.fromEntries(Object.entries(held).map(([field, text]) => {
  const move = renumbered.find(({ from }) => field.startsWith(`condition:${from}:`));
  return [move ? field.replace(`:${move.from}:`, `:${move.to}:`) : field, text];
}));

/** What came in the meantime, or null: `newer` with who saved it and what it changes, `gone`, or `other-language`. */
export function movedSince({ found, draft: { language, base, text } }) {
  if (found.state !== 'found') return base ? { kind: 'gone' } : null;
  if (found.commit === base?.commit) return null;
  if (found.language !== language) return { kind: 'other-language' };
  const { number, by, at } = found.versions.at(-1);
  const { changed, conflicts, renumbered } = joinedAnalyses({ language, base: base?.text ?? null, mine: text, theirs: found.text, versions: found.versions.map((one) => one.text ?? '') });
  return { kind: 'newer', number, by, at, changed: changed.filter((id) => !/^(?:before:|end$)/.test(id)), conflicts, renumbered };
}

/** All the conditions of both. Of one that both changed, that of `whose`; one that somebody took away and somebody else changed is such a one too. */
function merged({ base, mine, theirs }, whose) {
  const ids = [...new Set([...theirs, ...mine].map(({ id }) => id))];
  const one = (id) => {
    const [old, ours, others] = [base, mine, theirs].map((rows) => byId(rows, id));
    if (isSame(ours, others) || isSame(others, old)) return ours;
    return isSame(ours, old) || whose === 'theirs' ? others : ours;
  };
  return ids.map(one).filter(Boolean).toSorted((a, b) => numberOf(a) - numberOf(b));
}

export function joinedAnalyses({ language, base, mine, theirs, versions, choices = {} }) {
  const from = base ?? skeletonOf({ language, title: 'x' });
  // The title of a new one is of no part, and it is written by the app.
  const start = base === null ? from.replace(/^# .*/, () => /^# .*/.exec(mine)?.[0] ?? '') : from;
  const plain = () => ({ ...joined({ language, base: start, mine, theirs, choices }), renumbered: [] });
  const forms = [start, mine, theirs].map((text) => formOf(text, language)?.conditions);
  if (forms.some((form) => form?.state !== 'rows')) return plain();
  const [old, ours, others] = forms.map(({ rows }) => rows);
  const { rows, moves } = renumber({ base: old, mine: ours, theirs: others }, versions);
  const all = { base: old, mine: rows, theirs: others };
  const [own, other] = [withConditions(mine, language, merged(all, 'mine')), withConditions(theirs, language, merged(all, 'theirs'))];
  if (!own.ok || !other.ok) return plain();
  const both = joined({ language, base: start, mine: own.text, theirs: other.text, choices });
  const isNew = !isSame(others, old) && !both.changed.includes('proofs') && !both.conflicts.some(({ id }) => id === 'proofs' || id === 'all');
  return { ...both, changed: isNew ? [...both.changed, 'proofs'] : both.changed, renumbered: moves };
}
