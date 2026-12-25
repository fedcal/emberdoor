/** What the page says of a task, worked out from its record (interface 1.1) and its step. Pure; what is suspect is in core/tasks/suspect-text.mjs. */
import { LINE } from '../../core/tasks/steps.mjs';
import { isInConflict, isToSend, shownOf } from '../../core/tasks/task.mjs';

/**
 * A field as one of five things: `none` when the platform has no such field, `unknown` when nobody could read it, `empty`,
 * `emptied` when only the person's own value is empty, or `there`. `change` says that the value is the person's own:
 * `to-send`, `conflict` when the platform changed too, or `not-known` when nobody could read what the platform has.
 */
export function valueOf(field) {
  if (!field) return { state: 'none' };
  const change = changeOf(field);
  const value = shownOf(field);
  return { state: stateOf(value, change), value, change, read: field.read };
}

function changeOf(field) {
  if (!isInConflict(field) && !isToSend(field)) return null;
  if (field.read === null) return 'not-known';
  return isInConflict(field) ? 'conflict' : 'to-send';
}

function stateOf(value, change) {
  if (value !== null && value.length > 0) return 'there';
  if (change) return 'emptied';
  return value === null ? 'unknown' : 'empty';
}

/** What a task gets on its way, and the step from which another part of the page has it. */
const COMES = Object.freeze([['analysis', 'in-analysis'], ['code', 'in-development'], ['files', 'analysis-ready']]);
/** The reasons of a step that is only the first one because nothing says which it is. */
const NOWHERE = Object.freeze(['task.why.unread', 'task.why.unmapped', 'task.why.unknown']);

/** The reasons that say plainly how far the work is. For all others the earlier of two steps is shown, and what comes after it may be there. */
const PLAIN = Object.freeze(['task.why.planned', 'task.why.drafting', 'task.why.to-approve']);

/** What is not there yet because its time has not come, as far as `unread` facts let anybody say it; null when nobody knows the step. */
export function laterOf({ at, why: [reason], lapsed }, unread = []) {
  if (NOWHERE.includes(reason)) return null;
  if (!PLAIN.includes(reason) || lapsed || ['analysis', 'delivery'].some((fact) => unread.includes(fact))) return [];
  return COMES.filter(([, from]) => LINE.indexOf(at) < LINE.indexOf(from)).map(([name]) => name);
}

/** The page of a task on its platform, as the browser will ask for it, or null. */
export function pageOf(task) {
  const url = task?.source.url;
  if (typeof url !== 'string' || !URL.canParse(url)) return null;
  const { protocol, username, password, href, host } = new URL(url);
  return protocol === 'https:' && !username && !password ? { address: href, host } : null;
}

/** The oldest first, as `Timeline` takes them. Each keeps its place in the record, by which `placesIn` names it. */
export const oldestFirst = (comments) => comments.map((comment, index) => ({ ...comment, index })).toSorted((one, other) => Date.parse(one.at) - Date.parse(other.at) || one.index - other.index);
