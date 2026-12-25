/** A task that is only on this computer: what the person types, what is missing in it, and the record made of it. */
import { hidesSomething } from '../../core/plain.mjs';
import { idOf } from '../../core/tasks/task.mjs';

/** `first` and `second` are the conditions. */
export const EMPTY_DRAFT = Object.freeze({ title: '', text: '', first: '', second: '' });
const FIELDS = Object.keys(EMPTY_DRAFT);
const NEEDED = ['title', 'first'];

const problemIn = (name, text) => {
  if (NEEDED.includes(name) && text.trim() === '') return 'missing';
  // Only why it is needed has more than one line.
  return hidesSomething(name === 'text' ? text.replaceAll('\n', ' ') : text) ? 'hidden' : null;
};

/** Whether the form, or the task it has just made, is in the place of the list. */
export const isCreating = ({ newTask }) => Boolean(newTask?.open || newTask?.made);

/** Whether closing the form for good would lose something that was typed. */
export const isTyped = ({ newTask }) => FIELDS.some((name) => (newTask?.draft?.[name] ?? '').trim() !== '');

/** `{ field: 'missing' | 'hidden' }`, in the order of the form; empty when it can be created. */
export const problemsIn = (draft) => Object.fromEntries(FIELDS.map((name) => [name, problemIn(name, draft[name])]).filter(([, problem]) => problem));

/** The window is not believed: anything else than these four texts is no draft. */
export const isDraft = (value) => typeof value === 'object' && value !== null && FIELDS.every((name) => typeof value[name] === 'string') && Object.keys(problemsIn(value)).length === 0;

export function localTask(key, { title, text, first, second }) {
  const source = { provider: 'local', place: '', sourceId: key, projectItem: null, url: null };
  const conditions = [first, second].map((one) => one.trim()).filter(Boolean);
  return {
    id: idOf(source), key, source,
    fields: { title: { read: title.trim() }, text: { read: text.trim() }, state: { read: null }, assignees: { read: [] }, conditions: { read: conditions } },
    comments: [], unread: [], readAt: null,
  };
}
