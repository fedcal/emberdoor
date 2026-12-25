/**
 * Which neutral word each state of the tracker is: `tracker.json` and the `tracker.stateMap` of the delivery file,
 * joined. Pure. Node standard library only.
 *
 *   joinMaps(file, stateMap) -> { stateMap, differ: [state], unreadable }   `file` as lib/group-files.mjs gives it
 *
 * `tracker.json` counts (docs/adr/0013, section 3). Its keys for this are `stepStates`, the state that each step of a
 * task is written as, and `otherStates`, the states that only say a step when they are read. Its key `stateMap` is
 * for other tools, in other words, and is not looked at. Two files that say different things of one state are an
 * error, by the same rule as the app's (desktop/src/core/tasks/state-map.mjs). Where both say the same, the word of
 * the delivery file stays, because it can be finer: `ready` and `planned` are one step. So does a state that only
 * the delivery file has.
 */
/** For each step: the words of the delivery file that mean it, and the one it is read as. */
const STEPS = Object.freeze({
  'to-do': [['planned', 'ready'], 'planned'],
  'in-analysis': [['in-progress'], 'planned'],
  'analysis-ready': [[], 'planned'],
  'in-development': [['in-progress'], 'in-progress'],
  'ready-to-merge': [[], 'in-progress'],
  merged: [[], 'in-progress'],
  'to-try': [[], 'in-progress'],
  'ready-for-production': [[], 'in-progress'],
  'going-out': [[], 'in-progress'],
  done: [['done'], 'done'],
  stopped: [['blocked'], 'blocked'],
  cancelled: [['cancelled'], 'cancelled'],
});
/** Words that say no step, so they cannot differ from one. */
const NO_STEP = ['accepted', 'rejected'];

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStep = (v) => typeof v === 'string' && Object.hasOwn(STEPS, v);

/** { state of the tracker: [step] }, or null when the file is not what it should be. */
function stepsIn(text) {
  let file;
  try { file = JSON.parse(text.replace(/^\ufeff/, '')); } catch { return null; }
  if (!isRecord(file)) return null;
  const { stepStates = {}, otherStates = {} } = file;
  const good = isRecord(stepStates) && isRecord(otherStates) && Object.values(otherStates).every(isStep)
    && Object.entries(stepStates).every(([step, state]) => isStep(step) && typeof state === 'string' && state !== '');
  if (!good) return null;
  const pairs = [...Object.entries(stepStates).map(([step, state]) => [state, step]), ...Object.entries(otherStates)];
  return new Map([...new Set(pairs.map(([state]) => state))].map((state) => [state, pairs.filter(([s]) => s === state).map(([, step]) => step)]));
}

/** One word for a state that can stand for several steps: the one for work that began. An end and something else is no word. */
function wordOf(steps) {
  const words = [...new Set(steps.map((step) => STEPS[step][1]))];
  if (words.length === 1) return words[0];
  return words.every((w) => ['planned', 'in-progress'].includes(w)) ? 'in-progress' : null;
}

export function joinMaps(file, stateMap = {}) {
  const same = { stateMap, differ: [], unreadable: false };
  if (file.state === 'absent') return same;
  const reads = file.state === 'read' ? stepsIn(file.text) : null;
  if (!reads) return { ...same, unreadable: true };
  const spoken = (state) => Object.hasOwn(stateMap, state) && !NO_STEP.includes(stateMap[state]);
  const differ = [...reads].filter(([state, steps]) => spoken(state) && !steps.some((step) => STEPS[step][0].includes(stateMap[state]))).map(([state]) => state);
  const ours = [...reads].filter(([state]) => !spoken(state)).map(([state, steps]) => [state, wordOf(steps)]);
  const kept = Object.entries(stateMap).filter(([state]) => !ours.some(([s]) => s === state));
  return { stateMap: Object.fromEntries([...kept, ...ours.filter(([, word]) => word)]), differ, unreadable: false };
}
