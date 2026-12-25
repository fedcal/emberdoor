/**
 * What a person changed here, as the changes that the service of the writes takes (interface 2.2). Only what is to be sent: a field in
 * conflict waits for a choice. Pure. A field that no change can carry stays here, and the page says so.
 */
import { namesAt } from '../../core/tasks/merge-fields.mjs';

/** The kind of change that carries each field on GitHub. The others have none: GitHub has no such field, or no slice writes it yet. */
const KIND = Object.freeze({ title: 'fields', text: 'fields', labels: 'fields', assignees: 'assignee', state: 'state' });
const REASONS = Object.freeze(['completed', 'not_planned']);

/** An issue that is on no board is open or closed, and closing it has a reason: the record writes both as `closed:completed`. */
function moveOf({ read, mine }, item) {
  if (item !== null) return { kind: 'state', with: { item, from: read, to: mine } };
  const [[from], [to, reason]] = [read.split(':'), mine.split(':')];
  return to === 'closed' && REASONS.includes(reason) ? { kind: 'close', with: { reason } } : { kind: 'state', with: { item, from, to } };
}

/** Another reason for an issue that is closed already: the service would answer that it is closed, and write nothing. */
const isOnlyReason = ({ source: { projectItem }, fields }, name) => name === 'state' && projectItem === null && [fields.state.read, fields.state.mine].every((value) => value?.split(':')[0] === 'closed');
export const canBeSent = (task, name) => task.source.provider === 'github' && Object.hasOwn(KIND, name) && !isOnlyReason(task, name);

/** `[{ change, values }]`: `values` are those of the person, by the name of the field, as they are now. */
export function changesOf(task) {
  const { id, source: { place, projectItem }, fields } = task;
  const names = namesAt(task, 'to-send').filter((name) => canBeSent(task, name));
  const of = (kind) => names.filter((name) => KIND[name] === kind);
  const valuesOf = (some) => Object.fromEntries(some.map((name) => [name, fields[name].mine]));
  const fromTo = ({ read, mine }) => ({ from: read, to: mine });
  const all = [
    { of: of('fields'), what: () => ({ kind: 'fields', with: Object.fromEntries(of('fields').map((name) => [name, fromTo(fields[name])])) }) },
    { of: of('assignee'), what: () => ({ kind: 'assignee', with: fromTo(fields.assignees) }) },
    { of: of('state'), what: () => moveOf(fields.state, projectItem) },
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
