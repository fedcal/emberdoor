/**
 * The list of the tasks: a row for each, their order, the filter and the columns. A row is small, because the window gets
 * thousands of them: the texts of a task stay on the computer's side. Its texts come from outside, so whoever draws one
 * cleans it first (src/core/plain.mjs).
 */
import { visible } from '../plain.mjs';
import { nameIn } from './people.mjs';
import { STEPS } from './steps.mjs';
import { isInConflict, isToSend, shownOf } from './task.mjs';

const LONGEST = 300;
const isLocal = ({ source }) => source.provider === 'local';

/**
 * `stepOf` answers the first step also for a task that is there only because nobody knows better, and says so in its reason.
 * Those have places of their own: a state that nobody explained to the app is never put in the step that looks most like it.
 */
export const UNPLACED = Object.freeze(['not-recognised', 'not-known']);
const PLACES = Object.freeze({ 'task.why.unmapped': 'not-recognised', 'task.why.unknown': 'not-recognised', 'task.why.unread': 'not-known' });

const short = (text) => [...visible(text)].slice(0, LONGEST).join('');

/**
 * `place` is the column of the task. `mine` is whether this person has it, `others` who else does, or null when nobody read it.
 * `names` are only to show the others: everything else goes by the account.
 * `made` is where it stands in the list of the names, which has the newest last. Only a task of this computer has it.
 */
export function rowOf({ task, me }, { step, waitsFor, why }, made = 0) {
  const { id, key, source, fields, readAt } = task;
  const people = shownOf(fields.assignees);
  const isMe = (one) => me?.provider === source.provider && one === me.accountId;
  const others = people && people.filter((one) => !isMe(one));
  const title = shownOf(fields.title);
  const place = PLACES[why[0]] ?? step;
  return {
    id, key, provider: source.provider, title: title === null ? null : short(title),
    place, native: place === 'not-recognised' ? why[1].state : null, waitsFor, why,
    mine: isLocal(task) || Boolean(people?.some(isMe)), others,
    names: Object.fromEntries((others ?? []).filter((one) => nameIn(task.names, one)).map((one) => [one, short(task.names[one])])),
    toSend: Object.values(fields).some((field) => isToSend(field) || isInConflict(field)), readAt, ...(isLocal(task) && { made }),
  };
}

/** What waits for me, my work that others have in hand, what nobody knows, the rest, and what is over. */
function turnOf({ waitsFor, mine }) {
  if (waitsFor === 'me') return 0;
  if (waitsFor === 'nobody') return 4;
  if (mine) return 1;
  return waitsFor === 'not-known' ? 2 : 3;
}
/** What stopped comes first, then what is nearest to its end: to finish something is worth more than to begin it. */
const nearness = ({ place }) => (place === 'stopped' ? -1 : STEPS.length - STEPS.indexOf(place));
const numbers = new Intl.Collator('en', { numeric: true });

/** The key of a task of this computer is drawn at random and says nothing: all of them stand at one place among the keys, the newest first. */
const LOCAL = 'LOCAL-t';
const keyOf = ({ provider, key }) => (provider === 'local' ? LOCAL : key);
const byKey = (one, other) => numbers.compare(keyOf(one), keyOf(other)) || (other.made ?? 0) - (one.made ?? 0) || (one.id < other.id ? -1 : 1);

/** A new list. Two tasks never come out as equal, so the order does not depend on how they came in. */
export const inOrder = (rows) => rows
  .map((row) => ({ row, by: [turnOf(row), row.mine ? 0 : 1, nearness(row)] }))
  .sort((one, other) => one.by[0] - other.by[0] || one.by[1] - other.by[1] || one.by[2] - other.by[2] || byKey(one.row, other.row))
  .map(({ row }) => row);

export const waitsForMe = ({ waitsFor }) => waitsFor === 'me';
/** Mine, not over, and now somebody or something else has to act. */
export const inOtherHands = ({ mine, waitsFor }) => mine && ['someone-else', 'platform', 'engine'].includes(waitsFor);

/** `from` is a provider, `who` is `me`, `nobody` or `person <id>`; empty is all of them. */
export const NO_FILTER = Object.freeze({ text: '', from: '', who: '' });
const folded = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const wordsOf = (text) => folded(text).split(/\s+/).filter(Boolean);
export const isFiltered = ({ text, from, who }) => Boolean(text.trim() || from || who);

const BY = Object.freeze({ '': () => true, me: ({ mine }) => mine, nobody: ({ mine, others }) => !mine && others?.length === 0 });

export function matching(rows, { text, from, who }) {
  const words = wordsOf(text);
  const has = BY[who] ?? (({ others }) => Boolean(others?.some((one) => `person ${one}` === who)));
  const says = ({ key, title }) => { const all = folded(`${key} ${title ?? ''}`); return words.every((word) => all.includes(word)); };
  return rows.filter((row) => (!from || row.provider === from) && has(row) && (words.length === 0 || says(row)));
}

/** Everybody but me who has a task, once each. */
export const peopleIn = (rows) => [...new Set(rows.flatMap(({ others }) => others ?? []))].sort(numbers.compare);
/** The name of each account, as the last reading that has one gives it: the same person is called the same in every row. */
export const namesIn = (rows) => Object.assign({}, ...rows.toSorted((one, other) => Date.parse(one.readAt ?? 0) - Date.parse(other.readAt ?? 0)).map(({ names }) => names));
export const providersIn = (rows) => [...new Set(rows.map(({ provider }) => provider))].sort();

/** A column for each step, empty ones too, and at the end those of what has no step, only when something is there. */
export function columnsOf(rows) {
  const places = Map.groupBy(rows, ({ place }) => place);
  return [...STEPS, ...UNPLACED.filter((place) => places.has(place))].map((id) => ({ id, rows: places.get(id) ?? [] }));
}

/** From when to when the tasks of each platform were read: `{ provider, from, to }`. */
export function readingsOf(rows) {
  const read = Map.groupBy(rows.filter(({ readAt }) => readAt !== null), ({ provider }) => provider);
  return [...read].map(([provider, some]) => { const times = some.map(({ readAt }) => readAt).sort(); return { provider, from: times[0], to: times.at(-1) }; });
}
