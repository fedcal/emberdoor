/**
 * The reading copy of a task (interface 1.1 in docs/requirements/app-tasks-interfaces.md): what the app keeps of it
 * in its own data. All its texts come from outside, so whoever draws one cleans it first (src/core/plain.mjs).
 */
export const PROVIDERS = Object.freeze(['github', 'jira', 'local']);
/** The format of the record, for `createRecords`. */
export const TASK_FORMAT = 1;
export const MOST_COMMENTS = 500;
const LONGEST = 256 * 1024;

/** Also the folder of the task in docs/tasks and the name of its branches: nothing that git or Windows reads in another way. */
const KEY = /^(?!.*\.\.)(?!.*\.(?:lock)?$)(?!head$)(?!(?:con|prn|aux|nul|(?:com|lpt)[0-9])(?:\.|$))[a-z0-9][a-z0-9._-]{0,62}$/i;
const LOCAL_KEY = /^LOCAL-t[2-9b-df-hjkmnp-tv-xz]{5}$/;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
/** `$` alone would let a line end after it. */
const isWhole = (pattern, text) => typeof text === 'string' && !text.includes('\n') && pattern.test(text);
export const isTaskKey = (key) => isWhole(KEY, key);
export const isLocalKey = (key) => isWhole(LOCAL_KEY, key);
export const isTime = (at) => isWhole(TIME, at) && !Number.isNaN(Date.parse(at));

/** Two readings of one item give the same id. */
export const idOf = ({ provider, place, sourceId }) => `${provider}:${place}#${sourceId}`;

export const same = (one, other) => JSON.stringify(one ?? null) === JSON.stringify(other ?? null);
/** People and labels have no order of their own, and a platform may give them in another one. Conditions have one. */
const UNORDERED = ['assignees', 'labels'];
export const isSameValue = (name, one, other) => (UNORDERED.includes(name) && Array.isArray(one) && Array.isArray(other) ? same(one.toSorted(), other.toSorted()) : same(one, other));
const isChanged = (field) => Object.hasOwn(field, 'mine') && !same(field.mine, field.read);
/** The platform changed under the person's value: they choose, field by field. */
export const isInConflict = (field) => isChanged(field) && !same(field.base, field.read);
/** The person's value, not there yet. Nothing sends it without a press. */
export const isToSend = (field) => isChanged(field) && same(field.base, field.read);
export const shownOf = (field) => (Object.hasOwn(field, 'mine') ? field.mine : field.read);

/** What an approval is about, as the text whose SHA-256 is `taskNow` (interface 1.3). */
export const textToHash = ({ fields: { title, text, conditions } }) => JSON.stringify([title.read, text.read, conditions ? conditions.read : []]);

/** Whether all the words of a reading are there. A part that has none, such as a picture, takes none away. */
export const isTextWhole = ({ fields: { title, text }, unread }) => title.read !== null && text.read !== null && !unread.includes('text: nested too deeply');

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
/** In bytes, as the disk counts them. No TextEncoder: every platform has this. */
const bytesOf = (text) => encodeURIComponent(text.toWellFormed()).replace(/%[0-9A-F]{2}/g, 'x').length;
const isText = (value) => typeof value === 'string' && value.length <= LONGEST && bytesOf(value) <= LONGEST;
const isTexts = (value) => Array.isArray(value) && value.every((one) => typeof one === 'string') && isText(value.join(''));
const SINGLE = ['title', 'text', 'state', 'priority', 'milestone', 'kind'];
const SEVERAL = ['assignees', 'labels', 'conditions'];
const ALWAYS = ['title', 'text', 'state', 'assignees'];
/** The kinds of a task that is only here, which the app translates. That of a platform is the platform's own word. */
export const LOCAL_KINDS = Object.freeze(['story', 'task', 'bug']);

function isField(name, field, local) {
  const isOne = local && name === 'kind' ? (value) => LOCAL_KINDS.includes(value) : isText;
  const fits = SINGLE.includes(name) ? isOne : SEVERAL.includes(name) ? isTexts : () => false;
  const names = isObject(field) ? Object.keys(field) : [];
  return names.includes('read') && names.includes('base') === names.includes('mine') && names.every((one) => ['read', 'base', 'mine'].includes(one) && (field[one] === null || fits(field[one])));
}

function isPage(url) {
  if (typeof url !== 'string' || !URL.canParse(url)) return false;
  const { protocol, username, password } = new URL(url);
  return protocol === 'https:' && username === '' && password === '';
}

const isComment = (one) => isObject(one) && Object.keys(one).sort().join() === 'at,author,id,text' && isText(one.id) && isText(one.author) && isText(one.text) && isTime(one.at);

/** Each name of a record, and whether its value may be there. `local` is a task that is only on this computer. */
const SOURCE = {
  provider: (value) => PROVIDERS.includes(value),
  place: (value, local) => (local ? value === '' : isText(value) && value !== ''),
  sourceId: (value) => isText(value) && value !== '',
  projectItem: (value, local) => value === null || (!local && isText(value)),
  url: (value, local) => (local ? value === null : isPage(value)),
};
const RECORD = {
  key: (value, local) => (local ? isLocalKey(value) : isTaskKey(value)),
  comments: (value) => Array.isArray(value) && value.length <= MOST_COMMENTS && value.every(isComment),
  unread: (value) => Array.isArray(value) && value.every((one) => isText(one) && one !== ''),
  readAt: (value, local) => (local ? value === null : isTime(value)),
  /** Absent in most records: since when the platform, asked for this very task, does not show it. */
  notFoundSince: (value, local) => value === undefined || (!local && isTime(value)),
};

const wrongIn = (value, rules, local, before = '') => [...new Set([...Object.keys(rules), ...Object.keys(value)])].filter((name) => !Object.hasOwn(rules, name) || !rules[name](value[name], local)).map((name) => `${before}${name}`);

/** The accounts of a record that may have a name: who has the task, there or as the person wrote it, and who wrote a comment. */
export const accountsOf = ({ fields: { assignees }, comments }) => [...new Set([...['read', 'base', 'mine'].flatMap((one) => assignees[one] ?? []), ...comments.map(({ author }) => author)])];

/** `names` is only for the eye: a name for each account that the record has. */
function areNames(names, task) {
  const accounts = new Set(accountsOf(task));
  return isObject(names) && Object.entries(names).every(([account, name]) => accounts.has(account) && isText(name) && name !== '');
}

/** The record with the names of its own people only. One for anybody else would make it a damaged one, and says nothing that is needed. */
export function withOwnNames({ names, ...task }) {
  const own = isObject(names) ? accountsOf(task).filter((id) => Object.hasOwn(names, id) && isText(names[id]) && names[id] !== '') : [];
  return own.length > 0 ? { ...task, names: Object.fromEntries(own.map((id) => [id, names[id]])) } : task;
}

/** The names of what is wrong in a record, or an empty list. A damaged one hides only itself, and is named. */
export function problemsOf(task) {
  const wrong = problemsBeforeNames(task);
  // The names are compared with the rest, so the rest comes first.
  return wrong.length === 0 && Object.hasOwn(task, 'names') && !areNames(task.names, task) ? ['names'] : wrong;
}

function problemsBeforeNames(task) {
  if (!isObject(task)) return ['task'];
  const { id, source, fields, names: _, ...rest } = task;
  if (!isObject(source)) return ['source'];
  if (!isObject(fields)) return ['fields'];
  const local = source.provider === 'local';
  const inSource = wrongIn(source, SOURCE, local, 'source.');
  const names = [...new Set([...ALWAYS, ...Object.keys(fields)])];
  const inFields = names.filter((name) => !isField(name, fields[name], local)).map((name) => `fields.${name}`);
  return [...(inSource.length === 0 && id !== idOf(source) ? ['id'] : []), ...inSource, ...inFields, ...wrongIn(rest, RECORD, local)];
}

/** For who saves records that must all be kept: `answer` is what the store's `save` said, and one refused stops the work there. */
export function allKept(answer) {
  const [first] = answer?.refused ?? [];
  if (first) throw new Error(`not the record of a task: ${first.problems.join(', ')}`);
  return answer;
}
