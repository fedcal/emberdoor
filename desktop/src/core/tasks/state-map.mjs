/**
 * Which state of the platform each step of a task is. Pure. desktop/docs/tasks/state-map.md says how to use it.
 *
 * `.emberdoor/tracker.json` has two keys of this app: `stepStates`, the state that each step is written as, and
 * `otherStates`, the states that only say a step when they are read. The key `stateMap`, which other tools read the
 * other way round, is left as it is. The `tracker.stateMap` of the delivery file counts only when tracker.json says
 * nothing, until the two are joined.
 */
import { readText, removeAt, setAt, valueOf } from '../json-text.mjs';
import { STEPS } from './steps.mjs';

export const MAP_KEY = 'stepStates';
export const OTHERS_KEY = 'otherStates';

/** The word of the framework that stands for each step (interface 1.3). */
const WORDS = Object.freeze({
  'to-do': 'planned', 'in-analysis': 'in_analysis', 'analysis-ready': 'analysis_ready', 'in-development': 'in_development', 'ready-to-merge': 'mergeable', merged: 'merged',
  'to-try': 'in_acceptance', 'ready-for-production': 'accepted', 'going-out': 'deploying', done: 'delivered', stopped: 'blocked', cancelled: 'cancelled',
});
/** The neutral words of the delivery file that say a step without a doubt. `accepted` and `rejected` say none. */
const NEUTRAL = Object.freeze({ planned: ['to-do'], ready: ['to-do'], 'in-progress': ['in-analysis', 'in-development'], blocked: ['stopped'], cancelled: ['cancelled'], done: ['done'] });
/** The names by which a state is proposed for a step, the first that the platform has. */
const WORKING = Object.freeze(['in progress', 'in corso']);
const NAMES = Object.freeze({
  'to-do': ['todo', 'to do', 'da fare'],
  'in-analysis': ['in analysis', 'in analisi', ...WORKING],
  'analysis-ready': ['analysis ready', 'analisi da leggere', ...WORKING],
  'in-development': ['in development', 'in sviluppo', ...WORKING],
  'ready-to-merge': ['ready to merge', 'in review', ...WORKING],
  merged: ['merged', 'in review', ...WORKING],
  'to-try': ['testing', 'to test', 'da provare', ...WORKING],
  'ready-for-production': ['ready for production', ...WORKING],
  'going-out': ['deploying', 'releasing', ...WORKING],
  done: ['done', 'fatto'],
  stopped: ['blocked', 'bloccata', ...WORKING],
  cancelled: ['wont do', 'cancelled', 'annullata', 'done'],
});

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const own = (table, name) => (typeof name === 'string' && Object.hasOwn(table, name) ? table[name] : null);
const isStep = (step) => STEPS.includes(step);
const parsed = (text) => { try { const value = valueOf(readText(text).root); return isRecord(value) ? value : null; } catch { return null; } };

const isMap = (map) => isRecord(map) && Object.entries(map).every(([step, state]) => isStep(step) && typeof state === 'string' && state !== '');
const isOthers = (others) => isRecord(others) && Object.values(others).every(isStep);

/** `{ state, map, others }` of the text of a tracker.json: `read`, `absent` when it says nothing of the steps, or `damaged`. */
export function readMap(text) {
  const none = (state) => ({ state, map: {}, others: {} });
  if (text === null) return none('absent');
  const file = parsed(text);
  if (!file) return none('damaged');
  if (file[MAP_KEY] === undefined && file[OTHERS_KEY] === undefined) return none('absent');
  const [map, others] = [file[MAP_KEY] ?? {}, file[OTHERS_KEY] ?? {}];
  return isMap(map) && isOthers(others) ? { state: 'read', map, others } : none('damaged');
}

/** The platform that the text of a tracker.json names, or null. Two platforms can have states of the same name. */
export const providerIn = (text) => parsed(text)?.provider ?? null;

/** `{ state of the platform: neutral word }` of the text of a delivery file; empty when there is none to read. */
export function deliveryMapIn(text) {
  const map = text === null ? null : parsed(text)?.tracker?.stateMap;
  return isRecord(map) ? Object.fromEntries(Object.entries(map).filter(([, neutral]) => own(NEUTRAL, neutral))) : {};
}

/** For each state of the platform, the steps that it says when it is read. */
function readingsOf(pairs) {
  const reads = new Map();
  for (const [state, step] of pairs) reads.set(state, STEPS.filter((one) => one === step || reads.get(state)?.includes(one)));
  return reads;
}

/** The two files disagree on a state when no step that tracker.json gives it is one that the delivery file means. */
const disagreementsOf = (reads, neutral) => Object.entries(neutral)
  .filter(([state, word]) => reads.has(state) && !reads.get(state).some((step) => NEUTRAL[word].includes(step)))
  .map(([state, word]) => ({ state, delivery: word, steps: reads.get(state) }));

const readsOfChoice = ({ map, others }) => readingsOf([...Object.entries(map).map(([step, state]) => [state, step]), ...Object.entries(others)]);

/** Where the delivery file (its text, or null) says something else than this choice, which is not on the main branch yet. */
export const disagreementsIn = (choice, delivery) => disagreementsOf(readsOfChoice(choice), deliveryMapIn(delivery));

/** The only state that the delivery file has for a step, or none. */
function fromDelivery(neutral) {
  const meant = (step) => Object.keys(neutral).filter((state) => NEUTRAL[neutral[state]].includes(step));
  return Object.fromEntries(STEPS.flatMap((step) => (meant(step).length === 1 ? [[step, meant(step)[0]]] : [])));
}

/**
 * What the two files say together. `found` is tracker.json as the main branch has it (main-branch-file.mjs), `delivery`
 * the text of the delivery file or null. `unreadable` when what counts could not be read: that is not "nothing matches".
 */
export function mapsOf({ found, delivery }) {
  const tracker = found.state === 'read' ? readMap(found.text) : { state: found.state === 'absent' ? 'absent' : 'damaged' };
  if (tracker.state === 'damaged') return { state: 'unreadable', why: found.state === 'read' ? 'damaged' : found.state };
  const neutral = deliveryMapIn(delivery);
  if (tracker.state === 'read') {
    const reads = readsOfChoice(tracker);
    return { state: 'known', source: 'tracker', map: tracker.map, others: tracker.others, reads, disagreements: disagreementsOf(reads, neutral) };
  }
  const reads = readingsOf(Object.entries(neutral).flatMap(([state, word]) => NEUTRAL[word].map((step) => [state, step])));
  return { state: 'known', source: Object.keys(neutral).length > 0 ? 'delivery' : 'none', map: fromDelivery(neutral), others: {}, reads, disagreements: [] };
}

/** The state of the platform that a step is written as, or null: "not matched". */
export const stateFor = (maps, step) => (maps.state === 'known' ? own(maps.map, step) : null);

/** Whether a state of the platform says this step and no other. One that says several says none of them for sure. */
export const saysOnly = (maps, state, step) => maps.state === 'known' && maps.reads.get(state)?.join() === step;

/** The words of the framework that a state of the platform stands for (`TaskFacts.mapped`), or null. */
export const wordsFor = (maps, state) => (maps.state === 'known' ? maps.reads.get(state)?.map((step) => WORDS[step]) ?? null : null);

const folded = (name) => name.toLowerCase().replace(/['’]/g, '').replace(/[-_\s]+/g, ' ').trim();

/** A state for each step whose names the platform has. It is a proposal: it counts once a person saves it. */
export function proposalFor(states) {
  const named = new Map(states.map((state) => [folded(state), state]));
  return Object.fromEntries(STEPS.flatMap((step) => {
    const name = NAMES[step].find((one) => named.has(one));
    return name ? [[step, named.get(name)]] : [];
  }));
}

/** The states of the platform that no step has. */
export function leftOut(states, map, others) {
  const taken = new Set([...Object.values(map), ...Object.keys(others)]);
  return states.filter((state) => !taken.has(state));
}

/** An issue outside a board has one of these, or `closed:` and a reason. */
const ISSUE_STATES = Object.freeze(['open', 'closed']);

/**
 * The states that are only read, never written: those that tasks have and the board does not, and without options those
 * of an issue. `held` are the states of the tasks that are kept.
 */
export const extraStates = (options, held) => [...new Set([...(options ? [] : ISSUE_STATES), ...[...held].sort().filter((state) => !options?.includes(state))])];

/**
 * What the window sends, only for steps that exist and states that there are; else null. Empty is "no state". A step is
 * written as one of `states`; `extra` can only be given a meaning.
 */
export function chosenOf(sent, states, extra = []) {
  const { map = {}, others = {} } = isRecord(sent) ? sent : { map: null };
  if (!isRecord(map) || !isRecord(others)) return null;
  const given = (object) => Object.entries(object).filter(([, value]) => value !== '');
  const [steps, meant] = [given(map), given(others)];
  const good = steps.every(([step, state]) => isStep(step) && states.includes(state)) && meant.every(([state, step]) => (states.includes(state) || extra.includes(state)) && isStep(step));
  return good ? { map: Object.fromEntries(steps), others: Object.fromEntries(meant) } : null;
}

/** One key of the object `name` for each value, and none besides them. */
function replaced(text, name, values) {
  const before = valueOf(readText(text).root)[name];
  if (before === undefined) return Object.keys(values).length > 0 ? setAt(text, [name], values) : text;
  const gone = Object.keys(before).filter((key) => !Object.hasOwn(values, key));
  const without = gone.reduce((so, key) => removeAt(so, [name, key]), text);
  return Object.entries(values).reduce((so, [key, value]) => (before[key] === value ? so : setAt(so, [name, key], value)), without);
}

/** The text of tracker.json with this choice. `before` is one that `readMap` does not call damaged, or null; `provider` is the platform of the states. */
export function nextText(before, { map, others }, provider = 'github') {
  const noOthers = Object.keys(others).length === 0;
  if (before === null) return `${JSON.stringify({ provider, [MAP_KEY]: map, ...(!noOthers && { [OTHERS_KEY]: others }) }, null, 2)}\n`;
  // A provider that is there already was written for another tool, which reads it first: it stays.
  const ours = valueOf(readText(before).root).provider === undefined ? setAt(before, ['provider'], provider) : before;
  const next = replaced(replaced(ours, MAP_KEY, map), OTHERS_KEY, others);
  return noOthers && valueOf(readText(next).root)[OTHERS_KEY] ? removeAt(next, [OTHERS_KEY]) : next;
}
