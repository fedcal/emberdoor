/**
 * What a person changed here, as the changes that the service of the writes takes (interface 2.2). Only what is to be sent: a field in
 * conflict waits for a choice. Pure. A field that no change can carry stays here, and the page says so. So does a value that the
 * service would refuse, such as an empty title or one that nobody knows (null): it does not stop the others.
 */
import { isGithubChange } from '../../core/tasks/github-write-paths.mjs';
import { isJiraChange } from '../../core/tasks/jira-task.mjs';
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
const fromTo = ({ read, mine }) => ({ from: read, to: mine });
const oneOf = ({ read, mine }) => ({ from: read[0] ?? null, to: mine[0] ?? null });
const WHAT = Object.freeze({
  fields: ({ fields }, names) => ({ kind: 'fields', with: Object.fromEntries(names.map((name) => [name, fromTo(fields[name])])) }),
  assignee: (task) => ({ kind: 'assignee', with: (isOnJira(task) ? oneOf : fromTo)(task.fields.assignees) }),
  state: (task) => (isOnJira(task) ? { kind: 'state', with: fromTo(task.fields.state) } : moveOf(task.fields.state, task.source.projectItem)),
});
const changeOf = (task, kind, names) => ({ place: task.source.place, target: task.id, because: '', ...WHAT[kind](task, names) });

/** Whether the service would take this value. A state of Jira has no step yet, so there only the name of the state is looked at. */
function isTaken(task, name) {
  const kind = KINDS[task.source.provider][name];
  if (isOnJira(task) && kind === 'state') return task.fields.state.mine !== '';
  return (isOnJira(task) ? isJiraChange : isGithubChange)(changeOf(task, kind, [name]));
}
/** Whether the platform has a change for this field, and the service would take it with this value. */
export const canBeSent = (task, name) => Object.hasOwn(KINDS[task.source.provider] ?? {}, name) && task.fields[name].mine !== null
  && !isOnlyReason(task, name) && !isTooMany(task, name) && isTaken(task, name);

/**
 * `[{ change, values }]`: `values` are those of the person, by the name of the field, as they are now. A state of Jira has no step yet:
 * which ones there are is known only to Jira, and is asked just before the preview.
 */
export function changesOf(task) {
  const names = namesAt(task, 'to-send').filter((name) => canBeSent(task, name));
  const kinds = KINDS[task.source.provider] ?? {};
  return Object.keys(WHAT).map((kind) => [kind, names.filter((name) => kinds[name] === kind)]).filter(([, some]) => some.length > 0)
    .map(([kind, some]) => ({ change: changeOf(task, kind, some), values: Object.fromEntries(some.map((name) => [name, task.fields[name].mine])) }));
}

/** The name of a call, and of the field that it writes. */
const FIELD_OF = Object.freeze({ title: 'title', text: 'text', labels: 'labels', state: 'state', status: 'state', assignees: 'assignees' });
/** Of the values that were sent, those that the platform has now, as it was read back. */
export function valuesDone(values, calls) {
  const done = new Set(calls.filter(({ outcome }) => outcome === 'done').map(({ what }) => FIELD_OF[what]));
  return Object.fromEntries(Object.entries(values).filter(([name]) => done.has(name)));
}
