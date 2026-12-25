/**
 * The two sides of a task that a person changed here (`base` and `mine` of interface 1.1): what is to be sent, what is in
 * conflict, and what a choice does to it. No value of either side is ever replaced by itself: a person chooses, field by field,
 * and what they did not choose is given back for the history. A new reading is put into a record by `keptWith` (github-task.mjs).
 *
 * Pure. Every answer is a new record, and a field is known by its name: equal words never make one thing of two.
 */
import { isInConflict, isSameValue, isToSend, same, withOwnNames } from './task.mjs';

/** What is said of a field: nothing (null), `to-send`, `conflict`, or `not-known` when nobody could read what the platform has. */
export function sideOf(field) {
  if (!field || (!isInConflict(field) && !isToSend(field))) return null;
  if (field.read === null) return 'not-known';
  return isInConflict(field) ? 'conflict' : 'to-send';
}
export const namesAt = ({ fields }, side) => Object.keys(fields).filter((name) => sideOf(fields[name]) === side);

const withFields = (task, fields) => withOwnNames({ ...task, fields: { ...task.fields, ...fields } });
/** The value of the person over the one of the platform that they have seen. The same value is no change. */
const over = (name, read, mine, base = read) => (isSameValue(name, read, mine) ? { read } : { read, base, mine });

/** The person writes a value here. `base` stays what the platform had when they began, so writing more does not settle a conflict. */
export function written(task, name, value) {
  const field = task.fields[name] ?? { read: null };
  return withFields(task, { [name]: over(name, field.read, value, Object.hasOwn(field, 'mine') ? field.base : field.read) });
}

/** What the platform has now and did not have before, by the name of the field. */
export function changedThere(before, after) {
  const names = [...new Set([...Object.keys(before.fields), ...Object.keys(after.fields)])];
  const readOf = ({ fields }, name) => fields[name]?.read ?? null;
  return names.filter((name) => !isSameValue(name, readOf(before, name), readOf(after, name))).map((name) => ({ name, before: readOf(before, name), now: readOf(after, name) }));
}

/**
 * What can be written anew while choosing, and how long it may be. Of a list or a state one of the two sides is kept. GitHub takes
 * a longer text: the shorter limit is that of one request of the window (MAX_REQUEST in src/main/commands.mjs), with line ends.
 */
export const CAN_BE_REWRITTEN = Object.freeze({ title: 256, text: 30_000 });
/** Why a platform would not take this text, or null. A title is one line. */
export function problemOfOwn(name, text) {
  const signs = name === 'title' ? /[\u0000-\u001f\u007f]/ : /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
  if (signs.test(text) || !text.isWellFormed()) return 'signs';
  return text.length > CAN_BE_REWRITTEN[name] ? 'long' : null;
}

/** What a choice keeps, or undefined when nothing was chosen. */
function valueOf({ read, mine }, name, { keep, own } = {}) {
  if (keep === 'mine') return mine;
  if (keep === 'theirs') return read;
  if (keep !== 'own' || !Object.hasOwn(CAN_BE_REWRITTEN, name) || typeof own !== 'string' || own.trim() === '') return undefined;
  return name === 'title' ? own.trim() : own;
}
const toldOf = (field, name, keep, value) => ({ field: name, keep, base: field.base, mine: field.mine, theirs: field.read, chosen: value });

/**
 * All the choices or none. `choices`: `[{ name, keep: 'mine' | 'theirs' | 'own', own, seen }]`, where `seen` is the field as the
 * person saw it. Answers `{ state: 'chosen', task, told }`, with what the history has to keep, or why nothing was done:
 * `changed` with the names that are no longer as they were seen, `missing` with those that have no choice, `wrong` with
 * the problems of a text by the name of its field.
 */
export function chosen(task, choices) {
  const given = new Map(choices.map((one) => [one.name, one]));
  const moved = choices.filter(({ name, seen }) => !same(task.fields[name], seen)).map(({ name }) => name);
  if (moved.length > 0) return { state: 'changed', names: moved };
  const picks = namesAt(task, 'conflict').map((name) => ({ name, field: task.fields[name], keep: given.get(name)?.keep, value: valueOf(task.fields[name], name, given.get(name)) }));
  const missing = picks.filter(({ value }) => value === undefined).map(({ name }) => name);
  if (missing.length > 0) return { state: 'missing', names: missing };
  const wrong = picks.filter(({ keep }) => keep === 'own').map(({ name, value }) => [name, problemOfOwn(name, value)]).filter(([, problem]) => problem);
  if (wrong.length > 0) return { state: 'wrong', problems: Object.fromEntries(wrong) };
  return {
    state: 'chosen',
    task: withFields(task, Object.fromEntries(picks.map(({ name, field, value }) => [name, over(name, field.read, value)]))),
    told: picks.map(({ name, field, keep, value }) => toldOf(field, name, keep, value)),
  };
}

/** The platform has these values now, `{ [name]: value }`: it took what was sent. What was written here after that stays to be sent. */
export const arrived = (task, values) => withFields(task, Object.fromEntries(Object.entries(values).map(([name, value]) => {
  const field = task.fields[name];
  return [name, Object.hasOwn(field, 'mine') ? over(name, value, field.mine) : { read: value }];
})));

/** The person throws their change away. Told like a choice, because the history keeps the text. */
export function dropped(task, name) {
  const field = task.fields[name];
  return { task: withFields(task, { [name]: { read: field.read } }), told: toldOf(field, name, 'theirs', field.read) };
}
