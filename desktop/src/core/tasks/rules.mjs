/**
 * The two files in which a group keeps the rules of its tasks: who approves and which steps may go on alone (`task-rules.v1`),
 * and which state of the platform each step is. This is the only place that knows their form.
 *
 *   taskRulesOf(found)              what the rules say, from an answer of computer/tasks/main-branch-file.mjs and from nothing else
 *   changeOf(name, before, next)    { problems, difference } of a new text, before a person is asked
 *
 * The app cannot import from a plugin, so the contract and the rules that no schema can hold are written here again. A
 * test compares SHAPES with the schema, and runs the cases of the plugin against all of it.
 *
 * A problem is `{ at, code, line }`: `at` is a place in the file, whose names come from outside, and `line` is there
 * when the text could not be read as far as its values.
 */
import { hidesSomething } from '../plain.mjs';
import { JsonProblem, readText, valueOf } from '../json-text.mjs';
import { changesIn } from '../line-changes.mjs';
import { COVER, looksLikeToken, withoutTokens } from '../secrets.mjs';

export const RULES_NAME = 'tasks.json';
export const TRACKER_NAME = 'tracker.json';
/** The only files of a project that these parts read from the main branch or write. */
export const PROJECT_FILES = Object.freeze([RULES_NAME, TRACKER_NAME]);
/** A longer file is not read, and none is written. */
export const MAX_BYTES = 256 * 1024;

export function needName(name) {
  if (!PROJECT_FILES.includes(name)) throw new Error('no such file of the tasks');
  return name;
}

const record = (required, properties) => ({ type: 'object', additionalProperties: false, required, properties });
const ACCOUNT = record(['provider', 'accountId'], { provider: { type: 'string', pattern: '^[a-z0-9][a-z0-9-]{0,62}$' }, accountId: { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9:._-]{0,127}$' } });
const MODE = { enum: ['ask', 'alone-and-tell'] };

/** The contract, without its descriptions. */
export const SHAPES = Object.freeze({
  'task-rules.v1': record(['schema', 'members', 'approvers'], {
    schema: { const: 'task-rules.v1' },
    members: { type: 'array', maxItems: 500, items: ACCOUNT },
    approvers: record(['analysis'], { analysis: { type: 'array', maxItems: 100, items: ACCOUNT } }),
    automatic: { type: 'object', additionalProperties: false, properties: { taking: MODE, analysisReady: MODE, merged: MODE, done: MODE } },
    limits: { type: 'object', additionalProperties: false, properties: { openTasksEach: { type: 'integer', minimum: 1, maximum: 50 }, splitAfterDays: { type: 'number', minimum: 0.5, maximum: 60 } } },
    analysisLanguage: { enum: ['en', 'it'] },
  }),
});
/** The map of the states has no contract yet: here it is an object, and what is in it is for who uses it. */
const ANY_OBJECT = Object.freeze({ type: 'object' });

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const problem = (at, code, line = null) => Object.freeze({ at, code, line });

const IS = { object: isRecord, array: Array.isArray, string: (value) => typeof value === 'string', integer: Number.isInteger, number: Number.isFinite };
const between = ({ minimum, maximum = Infinity }, value, at) => (value < minimum || value > maximum ? [problem(at, 'range')] : []);
const INSIDE = {
  object: ({ required = [], properties }, value, at) => (properties ? [
    ...required.filter((key) => !Object.hasOwn(value, key)).map((key) => problem(`${at}/${key}`, 'missing')),
    ...Object.keys(value).flatMap((key) => (Object.hasOwn(properties, key) ? misfits(properties[key], value[key], `${at}/${key}`) : [problem(`${at}/${key}`, 'unknown')])),
  ] : []),
  array: ({ maxItems, items }, value, at) => (value.length > maxItems ? [problem(at, 'too-many')] : value.flatMap((one, i) => misfits(items, one, `${at}/${i}`))),
  string: ({ pattern }, value, at) => (!new RegExp(pattern).test(value) ? [problem(at, 'form')] : []),
  integer: between,
  number: between,
};

/** Where `value` is not what `shape` says. It knows the words that the contract uses, and a test holds the two together. */
function misfits(shape, value, at) {
  if (shape.enum || Object.hasOwn(shape, 'const')) return (shape.enum ?? [shape.const]).includes(value) ? [] : [problem(at, 'value')];
  return IS[shape.type](value) ? INSIDE[shape.type](shape, value, at) : [problem(at, 'type')];
}

const isNumber = (id) => /^[1-9][0-9]*$/.test(id);
/** What a platform documents about the id of an account: never a login, which somebody else can take. A platform that is not here is not judged. */
const ACCOUNT_IDS = { github: isNumber, gitlab: isNumber, jira: (id) => id !== 'unknown' };
const accountProblems = ({ provider, accountId }, at) => (Object.hasOwn(ACCOUNT_IDS, provider) && !ACCOUNT_IDS[provider](accountId) ? [problem(`${at}/accountId`, 'account')] : []);

/** What no schema holds, for a value that has the form of its contract. */
const BEYOND = {
  'task-rules.v1': ({ members, approvers }) => [...members.flatMap((one, i) => accountProblems(one, `#/members/${i}`)), ...approvers.analysis.flatMap((one, i) => accountProblems(one, `#/approvers/analysis/${i}`))],
};

/** The value of a text and what is wrong with it. As the framework reads it: no comments, and no name twice. */
function read(text, shape) {
  try {
    const { root, strict } = readText(text);
    const value = valueOf(root);
    return { value, problems: strict ? misfits(shape, value, '#') : [problem('#', 'comment')] };
  } catch (error) {
    if (!(error instanceof JsonProblem)) throw error;
    return { value: null, problems: [problem('#', error.code, error.line)] };
  }
}

/** `task-rules.v` for `task-rules.v2`, and null for what has no number. */
const familyOf = (contract) => /^(.*)(?<!\d)\d+$/.exec(contract)?.[1] ?? null;

/** `{ state: 'good' | 'damaged' | 'newer', value, problems }`; the value only when it is good. */
function documentIn(text, contract) {
  const { value, problems } = read(text, SHAPES[contract]);
  if (isRecord(value) && value.schema !== contract && familyOf(value.schema) === familyOf(contract)) return { state: 'newer', value: null, problems: [problem('#/schema', 'newer')] };
  const all = problems.length > 0 ? problems : BEYOND[contract](value);
  return all.length > 0 ? { state: 'damaged', value: null, problems: all } : { state: 'good', value, problems: all };
}

/** Why the main branch gave no text, as main-branch-file.mjs says it. */
const NOT_READ = ['absent', 'no-git', 'no-repository', 'no-main-branch', 'link', 'size', 'text', 'unreadable'];
const ASK = Object.freeze({ taking: 'ask', analysisReady: 'ask', merged: 'ask', done: 'ask' });
const NO_LIMITS = Object.freeze({ openTasksEach: null, splitAfterDays: null });
/** `members` is null, not empty: who is in the group is not known, and that counts as a group of more than one. */
const NOBODY = Object.freeze({ members: null, approvers: Object.freeze([]), automatic: ASK, limits: NO_LIMITS, analysisLanguage: null });
const answer = (state, { branch = null, commit = null }, more = {}) => Object.freeze({ state, problems: [], branch, commit, ...NOBODY, ...more });

/**
 * `{ state, problems, branch, commit, members, approvers, automatic, limits, analysisLanguage }`. Somebody is among the
 * `approvers` only when the state is `found`: every other one, `empty`, `absent`, `damaged`, `newer` and each way of not being
 * read, has nobody there. A text without the commit it is from, such as one of the working folder, is not read.
 */
export function taskRulesOf(found) {
  if (found.state !== 'read' || typeof found.text !== 'string' || !found.commit) return answer(NOT_READ.includes(found.state) ? found.state : 'unreadable', found);
  const { state, value, problems } = documentIn(found.text, 'task-rules.v1');
  if (state !== 'good') return answer(state, found, { problems });
  const { members, approvers: { analysis }, automatic, limits, analysisLanguage = null } = value;
  return answer(analysis.length > 0 ? 'found' : 'empty', found, { members, approvers: analysis, automatic: { ...ASK, ...automatic }, limits: { ...NO_LIMITS, ...limits }, analysisLanguage });
}

const MARK = '\uFEFF';
/** More than this no page draws, and what cannot be shown is not written. */
const MOST_LINES = 5_000;

/** The ends of the lines as something that is seen, so that a difference in them is one. */
const withEnds = (text) => `${text.replaceAll('\r\n', '\uE000\n')}${text.endsWith('\n') ? '' : '\uE001'}`;
const sizeOf = ({ added, removed }) => added + removed;
const hasWindowsEnds = (text) => text.includes('\r\n');
const hasPlainEnds = (text) => /(?<!\r)\n/.test(text);

/** Whether `next` changes the end of a line, which the difference does not show. A new file has the plain ones. */
function changesUnseen(before, next, shown) {
  if (before === '') return next.includes('\r') || !next.endsWith('\n');
  if (hasWindowsEnds(next) && !hasWindowsEnds(before)) return true;
  if (hasPlainEnds(next) && !hasPlainEnds(before) && hasWindowsEnds(before)) return true;
  return sizeOf(changesIn(withEnds(before), withEnds(next))) !== sizeOf(shown);
}

/** A text that shows one thing and holds another is not offered at all. A mark at the start stays when it was there. */
function hides(before, next) {
  const text = before.startsWith(MARK) && next.startsWith(MARK) ? next.slice(1) : next;
  return hidesSomething(text.replace(/\r\n|[\n\t]/g, ' '));
}

function textProblems(name, before, next) {
  if (hides(before, next)) return [problem('#', 'hidden')];
  if (looksLikeToken(next)) return [problem('#', 'secret')];
  return name === RULES_NAME ? documentIn(next, 'task-rules.v1').problems : read(next, ANY_OBJECT).problems;
}

/**
 * What a person is shown before `next` takes the place of `before`, which is null for a file that is not there:
 * `{ problems, difference: { creates, added, removed, lines } }`. The difference is null when there is a problem, and when
 * the two texts are the same. It is whole: what it does not show as it is, is a problem.
 */
export function changeOf(name, before, next) {
  needName(name);
  if (before === next) return { problems: [], difference: null };
  const old = before ?? '';
  const problems = textProblems(name, old, next);
  if (problems.length > 0) return { problems, difference: null };
  const { added, removed, lines } = changesIn(old, next);
  if (changesUnseen(old, next, { added, removed })) return { problems: [problem('#', 'unseen')], difference: null };
  if (lines.length > MOST_LINES) return { problems: [problem('#', 'too-long')], difference: null };
  // Only a line that goes away can have a credential in it.
  const shown = lines.map((line) => (line.kind === 'removed' ? { ...line, text: withoutTokens(line.text, COVER) } : line));
  return { problems: [], difference: { creates: before === null, added, removed, lines: shown } };
}
