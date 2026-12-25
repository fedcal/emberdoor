/** What the page says of a task, worked out from its record (interface 1.1) and its step. Pure; what is suspect is in core/tasks/suspect-text.mjs. */
import { LINE } from '../../core/tasks/steps.mjs';
import { isInConflict, isToSend, shownOf } from '../../core/tasks/task.mjs';

/**
 * A field as one of four things: `none` when the platform has no such field, `unknown` when nobody could read it, `empty`,
 * or `there`. `change` says that the value is the person's own: `to-send`, or `conflict` when the platform changed too.
 */
export function valueOf(field) {
  if (!field) return { state: 'none' };
  const change = isInConflict(field) ? 'conflict' : isToSend(field) ? 'to-send' : null;
  const value = shownOf(field);
  const state = value === null && !change ? 'unknown' : value === null || value.length === 0 ? 'empty' : 'there';
  return { state, value, change, read: field.read };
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

/** The newest first. Each keeps its place in the record, by which `placesIn` names it. */
export const newestFirst = (comments) => comments.map((comment, index) => ({ ...comment, index })).toSorted((one, other) => Date.parse(other.at) - Date.parse(one.at) || other.index - one.index);
