/** Where each task stands on the page: the id that the keyboard is taken to. A task can be there twice, on top and among all of them. */
import { firstOf } from '../../core/first-of.mjs';
import { columnsOf, inOtherHands, matching, waitsForMe } from '../../core/tasks/order.mjs';
import { isCreating } from './new-task.mjs';

/** How many are shown above the list, which has them all in the same order. */
const MOST = 5;
const TOP = Object.freeze({ yours: waitsForMe, others: inOtherHands });

/** `{ first, more }` of a part above the list. */
export const topOf = (where, rows) => firstOf(rows.filter(TOP[where]), MOST);
export const topId = (where, i) => (where === 'yours' && i === 0 ? 'open-first' : `open-${where}-${i}`);
export const LIST = 'tasks-row';
export const columnId = (place) => `column-${place}`;
export const idIn = (prefix, i) => `${prefix}-${i}`;

const standing = (rows, id) => rows.findIndex((row) => row.id === id);

function placeAmongAll({ tasks: { rows }, tasksLook: { filter, view } }, id) {
  const seen = matching(rows, filter);
  const row = seen[standing(seen, id)];
  if (!row) return null;
  if (view === 'list') return idIn(LIST, standing(seen, id));
  return idIn(columnId(row.place), standing(columnsOf(seen).find((column) => column.id === row.place).rows, id));
}

/** Where the task that was open is now: where it was opened from if it is still there, or else among all of them. Null when the page does not show it. */
export function placeIn(state) {
  const { tasks, tasksBack } = state;
  if (!tasksBack || !tasks?.rows || isCreating(state)) return null;
  const { id, where } = tasksBack;
  const above = Object.hasOwn(TOP, where) ? standing(topOf(where, tasks.rows).first, id) : -1;
  return above >= 0 ? topId(where, above) : placeAmongAll(state, id);
}

/** How many of `rows` have to be drawn so that the task that was open is among them. */
export const neededFor = ({ tasksBack }, rows) => (tasksBack ? standing(rows, tasksBack.id) + 1 : 0);
