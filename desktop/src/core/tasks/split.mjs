/**
 * A task that is too large, divided by hand (screen E-07). `split` is `{ parts: [{ title }], put }`, and `put[i]` is the part that
 * has condition `i`: so each condition is in exactly one part, and none can be lost or be there twice.
 *
 * The task that is divided stays open and as it is. Nothing here changes it.
 */
import { LONGEST_TITLE, problemOf } from './create.mjs';

/** Where the parts of a task are made: `here` with one that is only here, else the platform where it is, null where the app cannot. */
export const partsGoTo = ({ source: { provider } }) => ({ local: 'here', github: 'github', jira: 'jira' })[provider] ?? null;
/** One of a platform has no conditions of its own, and the person writes them. With a single one there is nothing to divide. */
export const canDivide = (task) => partsGoTo(task) !== null && task.fields.conditions?.read?.length !== 1;

export const FEWEST_PARTS = 2;
export const MOST_PARTS = 10;
export const MOST_CONDITIONS = 100;

/** The conditions of a task: its own, or those that the person writes, one to a line, for a platform that has none. */
export function conditionsFor(task, typed = '') {
  const own = task.fields.conditions?.read ?? [];
  return own.length > 0 ? own : typed.split('\n').map((line) => line.trim()).filter(Boolean);
}

/** All of them begin in the first part: the app proposes nothing. */
export const newSplit = (count) => ({ parts: Array.from({ length: FEWEST_PARTS }, () => ({ title: '' })), put: Array.from({ length: count }, () => 0) });
/** The same for another number of conditions, while they are being typed. */
export const fitted = (split, count) => ({ ...split, put: Array.from({ length: count }, (_, i) => split.put[i] ?? 0) });
export const conditionsOf = ({ put }, conditions, part) => conditions.filter((_, i) => put[i] === part);

export const withPart = (split) => (split.parts.length >= MOST_PARTS ? split : { ...split, parts: [...split.parts, { title: '' }] });
/** Its conditions go to the part before it, or to the one that comes first now. */
export function withoutPart(split, gone) {
  if (split.parts.length <= FEWEST_PARTS) return split;
  return { parts: split.parts.filter((_, i) => i !== gone), put: split.put.map((part) => (part >= gone ? Math.max(0, part - 1) : part)) };
}
export const named = (split, part, title) => ({ ...split, parts: split.parts.map((one, i) => (i === part ? { ...one, title } : one)) });
export const moved = (split, condition, part) => ({ ...split, put: split.put.map((one, i) => (i === condition ? part : one)) });

const alike = (title) => title.trim().toLowerCase();
/**
 * `[{ part, why }]`: `missing`, `hidden`, `long` and `same` are of the title, `empty` of a part without conditions. Two parts with one
 * title are refused: nobody could tell them apart on the platform, and neither could the app when an answer does not come.
 */
export function problemsOfSplit({ parts, put }) {
  return parts.flatMap(({ title }, part) => {
    const wrong = problemOf(title, { needed: true, most: LONGEST_TITLE }) ?? (parts.findIndex((one) => alike(one.title) === alike(title)) < part ? 'same' : null);
    return [...(wrong ? [{ part, why: wrong }] : []), ...(put.includes(part) ? [] : [{ part, why: 'empty' }])];
  });
}

/** The window is not believed: every condition of the task has a part that is there, and nothing is wrong in any. */
export function isSplit(split, conditions) {
  const { parts, put } = Object(split);
  return Array.isArray(parts) && parts.length >= FEWEST_PARTS && parts.length <= MOST_PARTS && parts.every((one) => typeof one?.title === 'string')
    && conditions.length > 1 && conditions.length <= MOST_CONDITIONS && conditions.every((one) => problemOf(one, { needed: true }) === null)
    && Array.isArray(put) && put.length === conditions.length && put.every((part) => Number.isInteger(part) && part >= 0 && part < parts.length)
    && problemsOfSplit(split).length === 0;
}

/** `[{ title, conditions }]` */
export const partsOf = (split, conditions) => split.parts.map(({ title }, part) => ({ title: title.trim(), conditions: conditionsOf(split, conditions, part) }));
