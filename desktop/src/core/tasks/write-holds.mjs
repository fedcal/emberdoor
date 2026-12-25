/**
 * What a write holds while it goes, and after an answer that never came: its task and its item on the platform, and nothing else
 * (interface 2.2). Two writes with a name in common are never under way together.
 *
 * A write is `{ writeId, change, task, calls }`, with the calls that are over. Names are compared without the letter case:
 * GitHub and Jira do not tell places, tasks and environments apart by it, and to hold one branch too many is the safe side.
 */
import { providerOf } from './write-rules.mjs';

const isName = (value) => typeof value === 'string' && value !== '' && value.length <= 300;

/**
 * What several tasks share, by kind: branches or an `environment`. The branch that `move-main` moves is its target. A merge holds
 * the one that receives it and the one that it comes from, by its name: its `head` is only a commit.
 */
const SHARED = Object.freeze({
  merge: ({ base, source }) => ({ base, source }),
  'start-deployment': ({ environment }) => ({ environment }),
  'answer-deployment': ({ environment }) => ({ environment }),
});
const sharedOf = ({ kind, with: given }) => SHARED[kind]?.(given) ?? {};

/** Whether the change says everything that it holds. Without it nobody could tell which other write has to wait. */
export function namesItsItems(change) {
  return (change.kind === 'create' ? change.target === null : isName(change.target)) && Object.values(sharedOf(change)).every(isName);
}

const isTaskId = (name) => /^(?:github|jira):/.test(name);
/** A branch has no space in its name, so an environment is never taken for one. */
function namesOf({ change, task, calls }) {
  const { kind, place, target } = change;
  const { base, source, environment } = sharedOf(change);
  const made = kind === 'create' ? calls[0]?.made : undefined;
  return [
    task,
    target && (isTaskId(target) ? target : `${place} ${target}`),
    made && `${providerOf(place)}:${place}#${made}`,
    base && `${place} ${base}`,
    source && `${place} ${source}`,
    environment && `${place} environment ${environment}`,
  ].filter(Boolean).map((name) => name.toLowerCase());
}

/**
 * A new task that has no number yet: nobody could tell it from a second one in the same place. Two of them go on together only when
 * each is of a task of its own here and their titles differ: with one title the number of the one could be taken for the other's.
 */
const isNameless = ({ change: { kind }, calls }) => kind === 'create' && !calls[0]?.made;
const isOfOwnTask = ({ task }) => task !== null && task.startsWith('local:');
const isAlike = (some, others) => String(some).trim().toLowerCase() === String(others).trim().toLowerCase();
const looksTheSame = (one, other) => [one, other].every(isNameless) && isAlike(one.change.place, other.change.place)
  && (![one, other].every(isOfOwnTask) || isAlike(one.change.with.title, other.change.with.title));

/** Whether the one has to wait for the other. */
export function areInTheWay(one, other) {
  const names = namesOf(one);
  return one.writeId === other.writeId || namesOf(other).some((name) => names.includes(name)) || looksTheSame(one, other);
}
