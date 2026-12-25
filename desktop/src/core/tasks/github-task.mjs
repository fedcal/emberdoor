/**
 * What an answer of GitHub becomes in the app: the record of interface 1.1. A thing in another form is null and counted
 * as not read, never half taken. GitHub has no conditions, so a task from there has no such field.
 */
import { accountsOf, idOf, isSameValue, isTime, MOST_COMMENTS, problemsOf } from './task.mjs';

export const RECENT_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isId = (value) => Number.isSafeInteger(value) && value > 0;
const isText = (value) => typeof value === 'string';
const textsOf = (list, name) => (Array.isArray(list) && list.every((one) => isText(one?.[name]) || isId(one?.[name])) ? list.map((one) => String(one[name])) : null);

/** `closed:not_planned` keeps what the platform says, so that work that was cancelled is never counted as done. */
function stateOf({ state, state_reason: reason }) {
  if (state !== 'open' && state !== 'closed') return null;
  return state === 'closed' && isText(reason) && reason !== '' ? `closed:${reason}` : state;
}

/** `{ [account id]: name }` out of the people of an answer. GitHub gives always a login, and only sometimes a name. */
const namesOf = (people) => Object.fromEntries(people.map((one) => [one?.id, [one?.name, one?.login].find((name) => isText(name) && name !== '')]).filter(([id, name]) => isId(id) && name));

/** The record with the names of the people it has. One for anybody else would make it a damaged record. */
function withNames({ names: _, ...task }, known) {
  const names = Object.fromEntries(accountsOf(task).filter((id) => Object.hasOwn(known, id)).map((id) => [id, known[id]]));
  return Object.keys(names).length > 0 ? { ...task, names } : task;
}

/** Null when the answer is not an issue that can be kept whole. */
export function taskOfIssue(issue, { repository, at, status = null, projectItem = null }) {
  if (!isRecord(issue) || !isId(issue.number)) return null;
  const { number, title, body, milestone, type, html_url: url } = issue;
  const assignees = textsOf(issue.assignees, 'id');
  // GitHub's schema allows a label that is only its name.
  const labels = textsOf(Array.isArray(issue.labels) ? issue.labels.map((one) => (isText(one) ? { name: one } : one)) : issue.labels, 'name');
  const state = stateOf(issue);
  const good = isText(title) && (body === null || isText(body)) && state && assignees && labels && isText(url) && url.startsWith('https://github.com/');
  if (!good) return null;
  const source = { provider: 'github', place: repository, sourceId: String(number), projectItem, url };
  const task = withNames({
    id: idOf(source), key: String(number), source,
    fields: {
      title: { read: title }, text: { read: body ?? '' }, state: { read: status ?? state }, assignees: { read: assignees },
      labels: { read: labels }, milestone: { read: isText(milestone?.title) ? milestone.title : null },
      // Only the type that GitHub gives an issue: a label with such a word is a label.
      ...(isText(type?.name) && type.name !== '' && { kind: { read: type.name } }),
    },
    comments: [], unread: issue.comments === 0 ? [] : ['comments'], readAt: at,
  }, namesOf(issue.assignees));
  return problemsOf(task).length === 0 ? task : null;
}

/** A comment, or null. Who wrote it may be gone: GitHub then gives no `user`. */
export function commentOf(comment) {
  if (!isRecord(comment) || !isId(comment.id) || !isTime(comment.created_at)) return null;
  return { id: String(comment.id), author: isId(comment.user?.id) ? String(comment.user.id) : '', at: comment.created_at, text: isText(comment.body) ? comment.body : '' };
}

/** The task with what was read of its comments, as GitHub gave them and `commentOf` takes them. `whole` is false when some were not read. */
export function withComments(task, given, whole) {
  const kept = given.slice(0, MOST_COMMENTS);
  const names = { ...task.names, ...namesOf(kept.map(({ user }) => user)) };
  const next = withNames({ ...task, comments: kept.map(commentOf), unread: whole && kept.length === given.length ? [] : ['comments'] }, names);
  // A comment too long to be kept: the task stays without it, and says so.
  return problemsOf(next).length === 0 ? next : { ...task, unread: ['comments'] };
}

/** Open, and touched in the last 90 days: what the app proposes first. */
export const isRecent = (issue, now) => issue.state === 'open' && Date.parse(issue.updated_at) >= now.getTime() - RECENT_DAYS * DAY_MS;
export const sinceOf = (now) => new Date(now.getTime() - RECENT_DAYS * DAY_MS).toISOString().replace(/\.\d{3}Z$/, 'Z');

/**
 * One item of a board: `task`, `draft`, `left` (a pull request, an archived item, an issue of another repository, whose
 * number would be taken for one of this) or `unseen`, which the platform counts and does not show.
 */
export function sortItem(item, { repository }) {
  const none = (kind) => ({ kind, issue: null, status: null, projectItem: null });
  if (!isRecord(item) || !isId(item.id)) return none('unseen');
  if (item.content_type === 'DraftIssue') return none('draft');
  if (item.content_type === 'PullRequest' || item.archived_at) return none('left');
  if (!isRecord(item.content)) return none('unseen');
  if (String(item.content.repository_url).toLowerCase() !== `https://api.github.com/repos/${repository}`.toLowerCase()) return none('left');
  const value = Array.isArray(item.fields) ? item.fields.find((field) => field?.name === 'Status' && field.data_type === 'single_select')?.value : null;
  return { kind: 'task', issue: item.content, status: isText(value?.name?.raw) ? value.name.raw : null, projectItem: isText(item.node_id) ? item.node_id : String(item.id) };
}

/**
 * A field with what is read now. What the person wrote stays beside it until the platform has the same: left there, it
 * would look like a conflict when somebody changes the value again.
 */
function readInto(name, before, read) {
  const now = before && isSameValue(name, before.read, read) ? before.read : read;
  return before && Object.hasOwn(before, 'mine') && !isSameValue(name, before.mine, now) ? { ...before, read: now } : { read: now };
}

/**
 * A new record for a task that is there already: only what was read changes, and `base` and `mine` stay, so nothing the
 * person wrote is lost. A reading of the issue alone does not know the board, so what the board said stays too. A kind
 * that GitHub no longer gives goes away, and so does `notFoundSince`: the task was found.
 */
export function keptWith(before, fresh) {
  const boardOnly = fresh.source.projectItem === null && before.source.projectItem !== null;
  const names = [...new Set([...Object.keys(before.fields), ...Object.keys(fresh.fields)])].filter((name) => name !== 'kind' || fresh.fields.kind || Object.hasOwn(before.fields.kind, 'mine'));
  const fieldOf = (name) => {
    if (name === 'kind') return readInto(name, before.fields.kind, fresh.fields.kind?.read ?? null);
    if (!fresh.fields[name] || (name === 'state' && boardOnly)) return before.fields[name];
    return readInto(name, before.fields[name], fresh.fields[name].read);
  };
  return withNames({
    ...fresh,
    source: boardOnly ? { ...fresh.source, projectItem: before.source.projectItem } : fresh.source,
    fields: Object.fromEntries(names.map((name) => [name, fieldOf(name)])),
    comments: fresh.unread.includes('comments') ? before.comments : fresh.comments,
  }, { ...before.names, ...fresh.names });
}
