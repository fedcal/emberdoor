/**
 * What `jira-task.mjs` accepts: every field is checked against a closed form before a key is read or a call is made.
 */
import { KEY_NAME } from './jira-key.mjs';

export const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const only = (value, names) => isObject(value) && Object.keys(value).every((k) => names.includes(k));
export const matches = (pattern) => (v) => typeof v === 'string' && pattern.test(v);
const PROJECT = '[A-Z][A-Z0-9_]{1,49}';
const NUMBER = '[1-9][0-9]{0,11}';
export const isProjectKey = matches(new RegExp(`^${PROJECT}$`));
/** Is this the key of a task of `project`? It becomes a folder and the name of a branch (interface 1.1). */
export const isKeyOf = (project, key) => isProjectKey(project) && matches(new RegExp(`^${project}-${NUMBER}$`))(key);
const ACCOUNT = matches(/^[A-Za-z0-9][A-Za-z0-9:._-]{3,127}$/);
const isAccountOrNobody = (v) => v === null || ACCOUNT(v);
export const isId = matches(/^[0-9]{1,20}$/);
export const isName = (v) => typeof v === 'string' && v.length > 0 && v.length <= 255;
/** Text that comes back as it was sent: no control characters, no spaces around it. */
const isPlain = (max) => (v) => typeof v === 'string' && v.length <= max && v === v.trim() && !/[\u0000-\u0009\u000b-\u001f\u007f]/.test(v);
const isTime = (v) => matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)(v) && Number.isFinite(Date.parse(v));

export const projectOf = (place, site) => new RegExp(`^${site.replaceAll('.', '\\.')}/(${PROJECT})$`).exec(String(place))?.[1] ?? null;
export function taskKeyOf(id, site) {
  const found = new RegExp(`^jira:([^#]+)#((${PROJECT})-${NUMBER})$`).exec(String(id));
  return found && projectOf(found[1], site) === found[3] ? found[2] : null;
}

const WITH = {
  state: { transition: isId, from: isName, to: isName },
  assignee: { from: isAccountOrNobody, to: isAccountOrNobody },
  comment: { text: (v) => isPlain(30_000)(v) && v !== '' },
  create: { type: isId, title: (v) => isPlain(255)(v) && v !== '' && !v.includes('\n'), text: isPlain(30_000) },
};
function isChange(change, { site }) {
  if (!only(change, ['kind', 'place', 'target', 'with', 'because']) || !Object.hasOwn(WITH, String(change.kind))) return false;
  const rules = WITH[change.kind];
  const project = projectOf(change.place, site);
  const target = change.kind === 'create' ? change.target === null : taskKeyOf(change.target, site)?.startsWith(`${project}-`);
  return Boolean(project && target && only(change.with, Object.keys(rules)) && Object.entries(rules).every(([name, ok]) => ok(change.with[name])));
}

const COMMON = {
  site: matches(/^[a-z0-9][a-z0-9-]{0,62}\.atlassian\.net$/),
  // It is an argument of the store's tool, so it cannot look like an option.
  email: matches(/^[^\s:@\u0000-\u001f-][^\s:@\u0000-\u001f]{0,63}@[^\s:@\u0000-\u001f]{1,190}$/),
  key: matches(KEY_NAME),
  cloudId: (v) => v === undefined || matches(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/)(v),
};
/** The times of the attempts before this one. */
const isSentAt = (v) => v === null || (only(v, ['first', 'last']) && isTime(v.first) && isTime(v.last) && Date.parse(v.first) <= Date.parse(v.last));
const PLACE = { place: (v, { site }) => projectOf(v, site) !== null };
const TASK = { id: (v, { site }) => taskKeyOf(v, site) !== null };
const isFilter = (v) => v === undefined || (only(v, ['open', 'days', 'mine']) && [v.open, v.mine].every((x) => [undefined, true, false].includes(x)) && (v.days === undefined || (Number.isInteger(v.days) && v.days > 0 && v.days <= 3650))); // not a business value: a bound on a number of days that goes into a search
const LIST = { ...PLACE, filter: isFilter, next: (v) => v === undefined || v === null || (isName(v) || (typeof v === 'string' && v.length <= 8192 && v !== '')), pages: (v) => v === undefined || (Number.isInteger(v) && v >= 1 && v <= 10) };
const WRITING = { change: isChange, accountId: ACCOUNT, writeId: matches(/^[A-Za-z0-9][A-Za-z0-9_-]{15,99}$/), sentAt: isSentAt };
const NEEDS = { places: {}, abilities: PLACE, types: PLACE, list: LIST, read: TASK, transitions: TASK, write: WRITING, look: WRITING };

/** The name of the first field that is not right, or null. The value is never repeated: somebody may have typed the key there. */
export function wrongField(input) {
  if (!isObject(input)) return 'the input';
  if (!Object.hasOwn(NEEDS, String(input.do))) return 'do';
  const rules = { ...COMMON, ...NEEDS[input.do] };
  if (!only(input, ['do', ...Object.keys(rules)])) return 'an unknown field';
  return Object.keys(rules).find((name) => !rules[name](input[name], input)) ?? null;
}

