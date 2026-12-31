/**
 * What a person says about a project that the delivery file has no field for: the idea, in one text, and the people, a
 * name on each line and nothing to reach them by. The app keeps it as a draft in its own folder, never in the project.
 */
import { saysSecret } from './secrets.mjs';

export const DRAFT_FORMAT = 'app-draft.v1';
export const IDEA_MAX = 600;
export const PEOPLE_MAX = 30;
export const NAME_MAX = 80;
const EMPTY = Object.freeze({ idea: '', people: '' });
/** An address for mail or for the web, or a number long enough to be called. */
const CONTACT = /[@]|:\/\/|www\.|(?:\d[ ().+-]?){6,}/i;

export const namesIn = (people) => people.split('\n').map((name) => name.trim()).filter((name) => name !== '');

/** `{ field, code }` for each thing that is not taken. */
export function problemsOf({ idea, people }) {
  const names = namesIn(people);
  const wrongIn = (field, text, long) => (long && 'long') || (saysSecret(text) && 'secret') || (CONTACT.test(text) && field === 'people' && 'contact') || null;
  return [
    ['idea', wrongIn('idea', idea, idea.length > IDEA_MAX)],
    ['people', wrongIn('people', people, names.length > PEOPLE_MAX || names.some((name) => name.length > NAME_MAX))],
  ].filter(([, code]) => code).map(([field, code]) => ({ field, code }));
}

/** Null when the window sent something that is not two texts. */
export function typed(request) {
  const { idea, people } = request?.draft ?? {};
  return typeof idea === 'string' && typeof people === 'string' ? { idea: idea.trim(), people: namesIn(people).join('\n') } : null;
}

/** What is shown of a stored value: one of another form is no draft. */
export const fromStored = (value) => (value?.schema === DRAFT_FORMAT && typeof value.idea === 'string' && Array.isArray(value.people) && value.people.every((name) => typeof name === 'string')
  ? { idea: value.idea, people: value.people.join('\n') } : EMPTY);

export const toStored = ({ idea, people }) => ({ schema: DRAFT_FORMAT, idea, people: namesIn(people) });
