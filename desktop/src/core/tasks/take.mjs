/**
 * What taking a task changes (screen E-09). Pure. The changes are those of interface 2.2; the person comes first, because
 * a change of who has it is refused when somebody else took it meanwhile, and then nothing else is sent.
 */
import { stateFor } from './state-map.mjs';

/** The state of a local task that was taken: a word of the framework, as `mapped` gives it back. */
export const TAKEN = 'in_analysis';
/** Begun and not over. A task that stopped does not count. */
export const isOpenWork = (step) => !['to-do', 'done', 'cancelled', 'stopped'].includes(step);
export const overLimit = (open, limit) => limit !== null && open >= limit;
/** An issue says one of these; a state of a board is anything else. */
const isIssueState = (state) => state === 'open' || /^closed(?::|$)/.test(state);

const plan = (state, more = {}) => ({ state, holders: [], changes: [], ...more });

const isOnJira = ({ source }) => source.provider === 'jira';

/** GitHub has a list of people for a task, and Jira one person or nobody. */
function assigneeChange(task, me) {
  const from = task.fields.assignees.read;
  if (from.includes(me.accountId)) return [];
  const people = isOnJira(task) ? { from: from[0] ?? null, to: me.accountId } : { from, to: [me.accountId] };
  return [{ kind: 'assignee', place: task.source.place, target: task.id, with: people }];
}

/** On Jira a state is reached by a step that it offers now for this task. No other one is tried: `not-offered`, or `needs-fields` when it wants something more. */
export function stepChange(task, to, offered) {
  const from = task.fields.state.read;
  if (from === to) return { changes: [] };
  const there = offered.filter((one) => one.to === to);
  const step = there.find(({ needs }) => needs.length === 0);
  if (!step) return { state: there.length > 0 ? 'needs-fields' : 'not-offered' };
  return { changes: [{ kind: 'state', place: task.source.place, target: task.id, with: { transition: step.id, from, to } }] };
}

/** `{ changes }`, or `{ state }` when the state of the board cannot be planned. An issue outside a board keeps its own. */
function stateChange(task, maps, offered) {
  const { projectItem, place } = task.source;
  if (!projectItem && !isOnJira(task)) return { changes: [] };
  if (maps.state !== 'known') return { state: 'map-unread' };
  const to = stateFor(maps, 'in-analysis');
  if (to === null) return { state: 'no-map' };
  if (isOnJira(task)) return stepChange(task, to, offered);
  const read = task.fields.state.read;
  const from = read === null || isIssueState(read) ? null : read;
  return { changes: from === to ? [] : [{ kind: 'state', place, target: task.id, with: { item: projectItem, from, to } }] };
}

/**
 * `{ state, holders, changes }`. `state`: `ready`, `mine` (nothing to change), `taken` (somebody else has it, and the
 * person did not choose to take it over), `local`, `no-map`, `map-unread`, `no-me`, `holder-unread`,
 * and on Jira `not-offered` or `needs-fields`. `offered` are the steps that Jira offers now.
 */
export function takeOf({ task, me, maps, takeOver = false, offered = [] }) {
  if (task.source.provider === 'local') return plan(task.fields.state.read === TAKEN ? 'mine' : 'local');
  if (!me) return plan('no-me');
  const people = task.fields.assignees.read;
  if (people === null) return plan('holder-unread');
  const holders = people.includes(me.accountId) ? [] : people;
  if (holders.length > 0 && !takeOver) return plan('taken', { holders });
  const board = stateChange(task, maps, offered);
  if (board.state) return plan(board.state, { holders });
  const changes = [...assigneeChange(task, me), ...board.changes];
  return plan(changes.length > 0 ? 'ready' : 'mine', { holders, changes });
}
