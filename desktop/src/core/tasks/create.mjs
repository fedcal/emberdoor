/**
 * A new task: what a person types, what is missing in it, the record of one that is only on this computer, what GitHub or Jira gets of
 * it, and the record it has once it is there. Plain functions; who asks and sends is src/parts/taskCreate/.
 *
 * A task that goes to a platform is the same task: it takes the key of the platform, and its history has both (interface 1.1).
 */
import { hidesSomething } from '../plain.mjs';
import { keptWith } from './github-task.mjs';
import { isJiraKey, isJiraPlace } from './jira-task.mjs';
import { idOf, isLocalKey, LOCAL_KINDS } from './task.mjs';

/** `first` and `second` are the conditions. */
export const EMPTY_DRAFT = Object.freeze({ title: '', text: '', first: '', second: '' });
const FIELDS = Object.keys(EMPTY_DRAFT);
const NEEDED = ['title', 'first'];
/** What both platforms take as a title: Jira one character less than GitHub. A task that is only here has no more, so that it can go to either. */
export const LONGEST_TITLE = 255;

/** `missing`, `hidden`, `long`, or null. `lines`: it may have more than one. */
export function problemOf(text, { needed = false, lines = false, most = Infinity } = {}) {
  if (needed && text.trim() === '') return 'missing';
  if (hidesSomething(lines ? text.replaceAll('\n', ' ') : text)) return 'hidden';
  return text.trim().length > most ? 'long' : null;
}

/** `{ field: problem }`, in the order of the form; empty when it can be created. Only why it is needed has more than one line. */
export const problemsIn = (draft) => Object.fromEntries(FIELDS
  .map((name) => [name, problemOf(draft[name], { needed: NEEDED.includes(name), lines: name === 'text', most: name === 'title' ? LONGEST_TITLE : Infinity })])
  .filter(([, problem]) => problem));

/** The window is not believed: anything else than these four texts, and perhaps a kind, is no draft. */
export const isDraft = (value) => typeof value === 'object' && value !== null && FIELDS.every((name) => typeof value[name] === 'string') && Object.keys(problemsIn(value)).length === 0
  && (value.kind === undefined || value.kind === null || LOCAL_KINDS.includes(value.kind));

/** The record of a task that is only on this computer. */
export function localRecord(key, { title, text, conditions, kind = null }) {
  const source = { provider: 'local', place: '', sourceId: key, projectItem: null, url: null };
  return {
    id: idOf(source), key, source,
    fields: {
      title: { read: title.trim() }, text: { read: text.trim() }, state: { read: null }, assignees: { read: [] },
      conditions: { read: conditions.map((one) => one.trim()).filter(Boolean) }, ...(kind === null ? {} : { kind: { read: kind } }),
    },
    comments: [], unread: [], readAt: null,
  };
}
export const localTask = (key, { title, text, first, second, kind }) => localRecord(key, { title, text, conditions: [first, second], kind });

/**
 * The text of the task. Neither platform has a place for conditions that this app writes, so they are a list in it, and a part says
 * which task it is a part of. `words` is `{ conditions, partOf }`, already in the person's language: all of it is shown before it goes.
 * `isPlain` is for Jira, where the signs of a heading and of a box would be read as they are written.
 */
export function bodyOf({ text, conditions }, words, { isPlain = false } = {}) {
  const lines = isPlain ? [`${words.conditions}:`, ...conditions.map((one) => `- ${one}`)] : [`## ${words.conditions}`, '', ...conditions.map((one) => `- [ ] ${one}`)];
  return [text, conditions.length > 0 && lines.join('\n'), words.partOf].filter(Boolean).join('\n\n');
}

/**
 * The change of slice W1 that makes it. For GitHub `board` is `{ id, status }` or null, `kind` a type of the repository or null, and
 * `assignee` the number of an account or null. For Jira `kind` is the number of a type, which it always wants, and there is no more.
 */
export function createChange(task, { place, board = null, kind = null, assignee = null }, words) {
  const { title, text, conditions } = task.fields;
  const isPlain = isJiraPlace(place);
  const body = bodyOf({ text: text.read, conditions: conditions?.read ?? [] }, words, { isPlain });
  const github = () => ({ title: title.read, text: body, project: board, ...(kind === null ? {} : { kind }), ...(assignee === null ? {} : { assignee }) });
  return { kind: 'create', place, target: null, because: '', with: isPlain ? { type: kind, title: title.read, text: body.replaceAll('\t', '  ') } : github() };
}

const isNumber = (made) => /^[1-9]\d{0,14}$/.test(made ?? '');
/** What the call that makes a task answers with, on each platform. */
const MADE = Object.freeze({ issue: isNumber, create: isJiraKey });
/** The number that the platform gave to the task of a `create`, or null. It is told as soon as the first call was answered, whatever came after. */
export const numberOf = ({ calls = [] } = {}) => { const [first] = calls; return Object.hasOwn(MADE, first?.what ?? '') && MADE[first.what](first.made) ? first.made : null; };
/** A number as people write it: `#74` on GitHub, `PRE-70` on Jira. */
export const shownKey = (key) => (isNumber(key) ? `#${key}` : key);

/** Where the task with this number of a place is: the `source` of its record. */
export function sourceAt(place, number) {
  const isJira = isJiraPlace(place);
  const url = isJira ? `https://${place.split('/')[0]}/browse/${number}` : `https://github.com/${place}/issues/${number}`;
  return { provider: isJira ? 'jira' : 'github', place, sourceId: number, projectItem: null, url };
}

/** The last write of a history that gave this task a number: `{ id, place, calls }`, or null. A task has only one. */
export function placedBy(entries) {
  const found = entries.findLast((entry) => entry.what === 'write' && entry.write.kind === 'create' && numberOf(entry.write) !== null);
  return found ? { writeId: found.id, place: found.write.place, calls: found.write.calls, at: found.at } : null;
}

/**
 * What is proven of it when the platform could not be read: its words were read back when it was made, unless a person said which one it
 * is. The rest is not known.
 */
function provenRecord(local, { place, number, calls, at }) {
  const source = sourceAt(place, number);
  const isSame = calls[0].outcome === 'done' && !calls[0].saidBy;
  return {
    id: idOf(source), key: number, source,
    fields: { title: { read: isSame ? calls[0].after : null }, text: { read: null }, state: { read: null }, assignees: { read: null } },
    comments: [], unread: ['text', 'comments'], readAt: at,
  };
}

/**
 * The record of a task that was only here and now has a number. `read` is what the platform says of it now, or null when it could not be
 * asked, and `before` the record that the app may have of it already. The conditions stay: the platform has them only as words of the text.
 */
export function placedRecord(local, { place, number, calls, at, read = null, before = null }) {
  const [, onBoard, status] = calls;
  const fresh = read ?? provenRecord(local, { place, number, calls, at });
  const board = {
    ...(onBoard?.outcome === 'done' && onBoard.made ? { source: { ...fresh.source, projectItem: onBoard.made } } : {}),
    ...(status?.what === 'status' && status.outcome === 'done' ? { fields: { ...fresh.fields, state: { read: status.after } } } : {}),
  };
  const now = { ...fresh, ...board };
  const whole = before ? keptWith(before, now) : now;
  return { ...whole, fields: { ...whole.fields, conditions: whole.fields.conditions ?? local.fields.conditions ?? { read: [] } } };
}

/** The first line of the history under the new key: which task it was, in the words it had. */
export const movedLine = ({ id, key, fields }) => ({ what: 'moved', id: `moved:${id}`, from: { id, key, title: fields.title.read, text: fields.text.read, conditions: fields.conditions?.read ?? [] } });
/** The lines of the old history for the new one. Each has an `id`, so that doing it again puts none there twice. */
export const carriedLines = (entries, { id }) => entries.map((entry, i) => ({ ...entry, id: entry.id ?? `${id}/${i}` }));

/** Whether a name is the key of a task that was never sent. */
export const isOnlyHere = ({ key, source }) => source.provider === 'local' && isLocalKey(key);
