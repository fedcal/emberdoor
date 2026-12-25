/**
 * The files of a group beside its delivery file. Node standard library only.
 *
 *   oneOf(found)                  [text | null] -> { state: 'absent' } | { state: 'read', text } | { state: 'unreadable' }
 *   rulesFrom(file, kernel)       null | { state: 'read' | 'unreadable', members: [account], approvers: [account] }
 *   withRules(tenant, rules)      the delivery file with the rules as `taskRules`, which the format itself does not allow
 *
 * `tasks.json` (contract task-rules.v1) says who is in the group and who approves an analysis. A project that has
 * one starts the development of a task only from an approved analysis (docs/adr/0013). Three answers, because absent
 * and damaged are not the same: with no file nothing changes, and with one that cannot be read an analysis is
 * needed and nobody may approve it. The same when two state folders have one and they differ.
 */
export const RULES_NAME = 'tasks.json';
export const TRACKER_NAME = 'tracker.json';

/** `null` in the list is a file that is there and cannot be read. */
export function oneOf(found) {
  if (!found.length) return { state: 'absent' };
  return found.some((text) => text === null || text !== found[0]) ? { state: 'unreadable' } : { state: 'read', text: found[0] };
}

const NOBODY = Object.freeze({ state: 'unreadable', members: [], approvers: [] });

export function rulesFrom(file, kernel) {
  if (file.state === 'absent') return null;
  if (file.state !== 'read') return NOBODY;
  let rules;
  try { rules = JSON.parse(file.text.replace(/^\ufeff/, '')); } catch { return NOBODY; }
  const { schema, dir } = kernel.loadSchema('task-rules.v1');
  const wrong = [...kernel.validate(schema, rules, { schemaDir: dir }), ...kernel.contractProblems('task-rules.v1', rules)];
  return wrong.length ? NOBODY : { state: 'read', members: rules.members, approvers: rules.approvers.analysis };
}

export const withRules = (tenant, rules) => (rules ? { ...tenant, taskRules: rules } : tenant);
