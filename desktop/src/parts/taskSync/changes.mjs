/**
 * What a person changed here, as the changes that the service of the writes takes (interface 2.2). Only what is to be sent: a field in
 * conflict waits for a choice. Pure. A field that no change can carry stays here, and the page says so.
 */
import { namesAt } from '../../core/tasks/merge-fields.mjs';

/** The kind of change that carries each field, on each platform. The others have none: the platform has no such field, or nothing writes it yet. */
const KINDS = Object.freeze({
  github: Object.freeze({ title: 'fields', text: 'fields', labels: 'fields', assignees: 'assignee', state: 'state' }),
  jira: Object.freeze({ assignees: 'assignee', state: 'state' }),
});
const REASONS = Object.freeze(['completed', 'not_planned']);

const isOnJira = ({ source }) => source.provider === 'jira';
/** Jira has one person for a task, or nobody. */
const isTooMany = (task, name) => isOnJira(task) && name === 'assignees' && task.fields.assignees.mine?.length > 1;

/** An issue that is on no board is open or closed, and closing it has a reason: the record writes both as `closed:completed`. */
function moveOf({ read, mine }, item) {
  if (item !== null) return { kind: 'state', with: { item, from: read, to: mine } };
  const [[from], [to, reason]] = [read.split(':'), mine.split(':')];
  return to === 'closed' && REASONS.includes(reason) ? { kind: 'close', with: { reason } } : { kind: 'state', with: { item, from, to } };
}

/** Another reason for an issue that is closed already: the service would answer that it is closed, and write nothing. */
const isOnlyReason = ({ source: { projectItem }, fields }, name) => name === 'state' && projectItem === null && [fields.state.read, fields.state.mine].every((value) => value?.split(':')[0] === 'closed');
export const canBeSent = (task, name) => Object.hasOwn(KINDS[task.source.provider] ?? {}, name) && !isOnlyReason(task, name) && !isTooMany(task, name);

/**
 * `[{ change, values }]`: `values` are those of the person, by the name of the field, as they are now. A state of Jira has no step yet:
 * which ones there are is known only to Jira, and is asked just before the preview.
 */
export function changesOf(task) {
  const { id, source: { provider, place, projectItem }, fields } = task;
  const names = namesAt(task, 'to-send').filter((name) => canBeSent(task, name));
  const of = (kind) => names.filter((name) => KINDS[provider][name] === kind);
  const valuesOf = (some) => Object.fromEntries(some.map((name) => [name, fields[name].mine]));
  const fromTo = ({ read, mine }) => ({ from: read, to: mine });
  const oneOf = ({ read, mine }) => ({ from: read[0] ?? null, to: mine[0] ?? null });
  const all = [
    { of: of('fields'), what: () => ({ kind: 'fields', with: Object.fromEntries(of('fields').map((name) => [name, fromTo(fields[name])])) }) },
    { of: of('assignee'), what: () => ({ kind: 'assignee', with: isOnJira(task) ? oneOf(fields.assignees) : fromTo(fields.assignees) }) },
    { of: of('state'), what: () => (isOnJira(task) ? { kind: 'state', with: fromTo(fields.state) } : moveOf(fields.state, projectItem)) },
  ];
  return all.filter(({ of: some }) => some.length > 0).map(({ of: some, what }) => ({ change: { place, target: id, because: '', ...what() }, values: valuesOf(some) }));
}

/** The name of a call, and of the field that it writes. */
const FIELD_OF = Object.freeze({ title: 'title', text: 'text', labels: 'labels', state: 'state', status: 'state', assignees: 'assignees' });
/** Of the values that were sent, those that the platform has now, as it was read back. */
export function valuesDone(values, calls) {
  const done = new Set(calls.filter(({ outcome }) => outcome === 'done').map(({ what }) => FIELD_OF[what]));
  return Object.fromEntries(Object.entries(values).filter(([name]) => done.has(name)));
}
