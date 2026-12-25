/**
 * What goes away with the copy of the tasks of a project, and the question that says it by name. A copy of a platform can be
 * read again; what is only here, and what the person changed and did not send, cannot.
 */
import { firstOf } from '../first-of.mjs';
import { isInConflict, isToSend, shownOf } from './task.mjs';

/** With these the longest question has the 20 lines that a dialog takes. */
const MOST_LOCAL = 7;
const MOST_UNSENT = 4;
const MOST_KEYS = 10;
/** A name is there to be recognised. Longer than this it would push the buttons out of sight. */
const LONGEST = 80;

/** Whether the person changed something in it that the platform does not have. */
export const isUnsent = ({ fields }) => Object.values(fields).some((field) => isToSend(field) || isInConflict(field));

/** `read` has `{ id, key, task }` for each, with null for one that cannot be read. */
export function lossOf(read) {
  const named = (some) => some.map(({ id, key, task }) => ({ id, key, title: shownOf(task.fields.title) }));
  const found = read.filter(({ task }) => task);
  return {
    count: read.length,
    local: named(found.filter(({ task }) => task.source.provider === 'local')),
    unsent: named(found.filter(({ task }) => task.source.provider !== 'local' && isUnsent(task))),
    unread: read.filter(({ task }) => !task).map(({ id, key }) => ({ id, key })),
  };
}

/** Whether all that `now` would lose was named in `before`. */
export function isNamedIn(before, now) {
  const idsIn = (loss) => ['local', 'unsent', 'unread'].flatMap((kind) => loss[kind].map(({ id }) => `${kind} ${id}`));
  const known = new Set(idsIn(before));
  return idsIn(now).every((one) => known.has(one));
}

const short = (text) => { const all = [...text]; return all.length > LONGEST ? `${all.slice(0, LONGEST).join('')}…` : text; };
function linesOf(kind, some, most) {
  if (some.length === 0) return [];
  const { first, more } = firstOf(some, most);
  const lines = first.map(({ key, title }) => (title === null ? ['confirm.taskCopy.untitled', { key }] : ['confirm.taskCopy.one', { key, title: short(title) }]));
  return [[`confirm.taskCopy.${kind}`, { count: some.length }], ...lines, ...(more > 0 ? [['confirm.taskCopy.more', { count: more }]] : [])];
}
function unreadOf(unread) {
  const { first, more } = firstOf(unread, MOST_KEYS);
  const keys = first.map(({ key }) => key).join(', ');
  if (unread.length === 0) return [];
  return [more > 0 ? ['confirm.taskCopy.unread.more', { keys, count: more }] : ['confirm.taskCopy.unread', { keys }]];
}

/** `whole` is false when the list of the names was damaged once, `held` how many tasks may still be on their way to a platform. */
export function questionOf(name, loss, { whole, held }) {
  return {
    title: ['confirm.taskCopy.title', {}],
    lines: [
      ['confirm.taskCopy.project', { name, count: loss.count }], ['confirm.taskCopy.platform', {}],
      ...linesOf('local', loss.local, MOST_LOCAL), ...linesOf('unsent', loss.unsent, MOST_UNSENT), ...unreadOf(loss.unread),
      ...(whole ? [] : [['confirm.taskCopy.not-whole', {}]]), ...(held > 0 ? [['confirm.taskCopy.held', { count: held }]] : []),
    ],
    button: ['confirm.taskCopy.button', {}],
  };
}
