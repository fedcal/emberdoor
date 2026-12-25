/**
 * What may happen by itself (screen E-30, threat T39), as rules over what others have read. Pure.
 * desktop/docs/tasks/automatic.md says how a part asks for it.
 *
 * Four names and no other, those of `automatic` in `task-rules.v1`. An approval, the answer of a trial and production have no
 * name, and what only a person does (`NEVER_BY_RULE` in write-rules.mjs) is about none of them. Only `taking` lets something go
 * (REQ-DESK-195). What the other three are about is not decided, so they are read and written, and let nothing go.
 *
 * A change goes by itself only when the group says so on the main branch, the person did not ask to be asked, a first one of
 * the same kind was agreed in the dialog with the same account, and none failed for that task. Everything else asks.
 */
import { readText, setAt, valueOf } from '../json-text.mjs';
import { saysOnly, stateFor } from './state-map.mjs';

export const ASK = 'ask';
export const ALONE = 'alone-and-tell';
export const STEP_OF = Object.freeze({ taking: 'in-analysis', analysisReady: 'analysis-ready', merged: 'merged', done: 'done' });
export const NAMES = Object.freeze(Object.keys(STEP_OF));

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const own = (table, name) => (isObject(table) && typeof name === 'string' && Object.hasOwn(table, name) ? table[name] : undefined);
const eachOf = (table, fits) => isObject(table) && Object.entries(table).every(([name, value]) => fits(name, value));

const isOnly = (people, account) => people?.length === 1 && people[0] === account;
/**
 * For each kind, whether a change is no more than being at that step. The person takes only for themselves, and never from somebody.
 * A card is moved only when the person has the task alone, and only out of a state that the group matched to "to do" in tracker.json:
 * a card without a state, or in another column, was put there by somebody for a reason that nobody here knows.
 */
const FITS = Object.freeze({
  assignee: ({ from, to }, { account }) => from?.length === 0 && isOnly(to, account),
  state: ({ item, from, to }, { account, people, maps, step }) => Boolean(item) && isOnly(people, account)
    && maps.source === 'tracker' && saysOnly(maps, from, 'to-do') && to === stateFor(maps, step),
});
const KINDS = Object.freeze({ taking: ['assignee', 'state'], analysisReady: [], merged: [], done: [] });

/** Whether there is a rule of that name, and it can be about a change of that kind. */
export const canBeByRule = ({ kind, because }) => own(KINDS, because)?.includes(kind) ?? false;

/** What a project has at first. `mine`: where the person asks to be asked. `agreed`: the first times. `stopped`: the tasks that ask again. */
export const NOTHING_KEPT = Object.freeze({ mine: Object.freeze({}), agreed: Object.freeze({}), stopped: Object.freeze({}) });
/** In the place of what could not be read: whoever had asked to be asked still is. */
export const STRICT = Object.freeze({ ...NOTHING_KEPT, mine: Object.freeze(Object.fromEntries(NAMES.map((name) => [name, ASK]))) });

const isText = (value) => typeof value === 'string' && value !== '';
const isAgreed = (one) => isObject(one) && isText(one.account) && isText(one.place) && isText(one.at);
const isStop = (one) => isObject(one) && isText(one.at) && (one.outcome === null || isText(one.outcome));
export const isKept = (value) => isObject(value) && Object.keys(value).sort().join() === 'agreed,mine,stopped'
  && eachOf(value.mine, (name, how) => NAMES.includes(name) && how === ASK)
  && eachOf(value.agreed, (because, kinds) => eachOf(kinds, (kind, one) => canBeByRule({ kind, because }) && isAgreed(one)))
  && eachOf(value.stopped, (name, tasks) => NAMES.includes(name) && eachOf(tasks, (_, one) => isStop(one)));

const without = (table, name) => Object.fromEntries(Object.entries(table).filter(([key]) => key !== name));
/** `how` is `ask`, or null for "as the group". Who asks to be asked has a first time again afterwards. */
export const withMine = (kept, name, how) => (how === null ? { ...kept, mine: without(kept.mine, name) } : { ...kept, mine: { ...kept.mine, [name]: how }, agreed: without(kept.agreed, name) });
export const withAgreed = (kept, name, kind, one) => ({ ...kept, agreed: { ...kept.agreed, [name]: { ...kept.agreed[name], [kind]: one } } });
/** `outcome` is null while it goes by itself: if nobody hears of its end, it stays here. */
export const withStopped = (kept, name, task, one) => ({ ...kept, stopped: { ...kept.stopped, [name]: { ...kept.stopped[name], [task]: one } } });
export const withoutStopped = (kept, name, task) => ({ ...kept, stopped: { ...kept.stopped, [name]: without(kept.stopped[name] ?? {}, task) } });

/** Whether this computer alone says already that it asks, whatever the group says. `kept` is null when it could not be read. */
export const asksHere = (kept, name, task) => !kept || own(kept.mine, name) === ASK || own(kept.stopped[name], task) !== undefined;

/** The stricter of the two for each name. */
export const strictest = (rules, kept) => Object.fromEntries(NAMES.map((name) => [name, KINDS[name].length > 0 && own(rules.automatic, name) === ALONE && !asksHere(kept, name) ? ALONE : ASK]));

/**
 * `alone`, `first` (asked, and after this yes it goes by itself) or `ask`. `rules` is the answer of `taskRulesOf`, `account` the
 * id of who would write, `maps` the answer of `mapsOf` and `people` the ids of who has the task now, null when that is not known.
 */
export function howOf({ rules, kept, change, task, account, maps, people }) {
  const { kind, because: name, place, with: given } = change;
  if (!canBeByRule(change) || !task || strictest(rules, kept)[name] !== ALONE || asksHere(kept, name, task)) return ASK;
  if (!FITS[kind](given, { account, maps, people, step: STEP_OF[name] })) return ASK;
  const agreed = own(kept.agreed[name], kind);
  return agreed?.account === account && agreed.place === place ? 'alone' : 'first';
}

/** Whether what a window sends is a choice for the group: some of the names, each with one of the two words. */
export const isChoice = (choice) => eachOf(choice, (name, how) => NAMES.includes(name) && [ASK, ALONE].includes(how));

/** What the text of a tasks.json says of each name, or null when it is not one. Only to draw it: what counts is read by `taskRulesOf`. */
export function choiceIn(text) {
  let file;
  try { file = valueOf(readText(text).root); } catch { return null; }
  return isObject(file) ? Object.fromEntries(NAMES.map((name) => [name, own(file.automatic, name) === ALONE ? ALONE : ASK])) : null;
}

/**
 * The text of tasks.json with this choice, or null when there is no file: a new one would have to say who is in the group and
 * who approves, and nobody chose that here. `before` is one that `taskRulesOf` can read.
 */
export function nextRules(before, choice) {
  if (before === null) return null;
  const now = valueOf(readText(before).root).automatic;
  const changed = Object.entries(choice).filter(([name, how]) => (own(now, name) ?? ASK) !== how);
  return changed.reduce((text, [name, how]) => setAt(text, ['automatic', name], how), before);
}
