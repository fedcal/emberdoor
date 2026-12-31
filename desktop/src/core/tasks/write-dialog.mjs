/**
 * What the dialog of a write says, as `createAskToConfirm` (src/main/confirm.mjs) takes it: keys of the app's texts and values.
 * It says the account, the place, each change, and as much of a long text as there is room for. What does not fit is never
 * left out in silence: the dialog says how much is missing, and that the page has all of it.
 *
 * The texts are in src/parts/task/write-words.mjs. What a platform or a person wrote is a value, never a key.
 */
import { marksInDifference } from '../byte-order-mark.mjs';
import { hidesSomething } from '../plain.mjs';
import { providerOf } from './write-rules.mjs';

/** The dialog refuses more, and cuts a value that is longer than 200 characters. */
const MOST_LINES = 20;
const WIDTH = 190;
export const PLATFORM_NAMES = Object.freeze({ github: 'GitHub', jira: 'Jira' });
/** Every `what` of a call and every name of its `more` that the texts have a word for. A slice that adds one adds its line here and there. */
export const WHATS = Object.freeze(['state', 'status', 'assignees', 'title', 'text', 'labels', 'comment', 'issue', 'create', 'project', 'branch', 'commit', 'merge']);
export const MORES = Object.freeze(['text', 'kind', 'assignee', 'message', 'author', 'commits', 'files', 'commit', 'base', 'source', 'way']);

const say = (name, values) => [`confirm.task.write.${name}`, values];
const lengthOf = (text) => [...text].length;
const isShort = (text) => !/[\r\n]/.test(text) && lengthOf(text) <= WIDTH;

/** The lines of a text, each one short enough for the dialog. */
function linesOf(text) {
  return text.split(/\r\n|\r|\n/).flatMap((line) => {
    const letters = [...line.replaceAll('\t', '    ')];
    return Array.from({ length: Math.max(1, Math.ceil(letters.length / WIDTH)) }, (_, i) => letters.slice(i * WIDTH, (i + 1) * WIDTH).join(''));
  });
}

/** `{ line }` for what fits in a sentence, `{ line, text }` for what needs lines of its own. */
function saidOf(name, before, after) {
  if (after === null) return { line: say(`${name}.none`, { before: before ?? '' }) };
  if (after === '') return { line: say(`${name}.empty`) };
  if (!isShort(after) || (before !== null && !isShort(before))) return { line: say(before === null ? `${name}.long` : `${name}.over`, { count: lengthOf(after), old: lengthOf(before ?? '') }), text: after };
  return { line: before === null || before === '' ? say(`${name}.new`, { after }) : say(`${name}.set`, { before, after }) };
}

function linesWithin(text, room) {
  const all = linesOf(text);
  if (all.length <= room) return all.map((line) => say('line', { text: line }));
  return [...all.slice(0, room - 1).map((line) => say('line', { text: line })), say('cut', { count: all.length - room + 1 })];
}

/**
 * These hold one name on each line. In one sentence they stand side by side, so that who goes away is seen as well as who comes.
 * Each one is in its own quotation marks, with those inside a name marked: one label called `a, b` never looks like two.
 */
const LISTS = ['assignees', 'labels'];
const sideBySide = (value) => value?.split('\n').map((name) => JSON.stringify(name)).join(', ') ?? null;
function changeOf({ what, before, after }) {
  return LISTS.includes(what) ? saidOf(`what.${what}`, sideBySide(before), sideBySide(after)) : saidOf(`what.${what}`, before, after);
}

/** Characters that are not seen are drawn as a mark by the dialog. A line end and a tab are not among them here. */
const hides = (text) => text !== null && hidesSomething(text.replace(/[\r\n\t]/g, ' '));

/** The mark at the start of a file is said, and not drawn as a sign that nobody sees. */
function withoutMarks(calls) {
  const marks = new Set();
  const read = calls.map(({ more, ...call }) => (more ? { ...call, more: more.map((one) => {
    if (one.name !== 'files') return one;
    const { text, marks: found } = marksInDifference(one.value);
    found.forEach((mark) => marks.add(mark));
    return { ...one, value: text };
  }) } : call));
  return { read, marks: [...marks] };
}

/** `isFirst`: after this yes the same goes by itself, by a rule of the group. */
export function dialogOf({ account, change: { kind, place, target }, calls: given, done }, { isFirst = false } = {}) {
  const { read: calls, marks } = withoutMarks(given);
  const said = calls.flatMap(({ more = [], ...call }) => [changeOf(call), ...more.map(({ name, value }) => saidOf(`more.${name}`, null, value))]);
  const values = calls.flatMap(({ before, after, more = [] }) => [before, after, ...more.map(({ value }) => value)]);
  const top = [
    say('account', { account, platform: PLATFORM_NAMES[providerOf(place)] }),
    target === null ? say('place', { place }) : say('target', { place, target: target.startsWith(`${providerOf(place)}:`) ? target.slice(target.indexOf('#') + 1) : target }),
    ...(isFirst ? [say('first-rule')] : []),
    ...(done > 0 ? [say('rest', { done })] : []),
    ...(values.some(hides) ? [say('hidden')] : []),
    ...marks.map((mark) => say(`mark.${mark}`)),
  ];
  const long = said.filter(({ text }) => text !== undefined);
  const room = long.length === 0 ? 0 : Math.max(1, Math.floor((MOST_LINES - top.length - said.length) / long.length));
  return { title: say(`title.${kind}`), lines: [...top, ...said.flatMap(({ line, text }) => [line, ...(text === undefined ? [] : linesWithin(text, room))])], button: say('button') };
}

/** The one that a person points at. `isWhole` is false when some lines about earlier writes could not be read: it may be of one of those. */
export function itIsThisDialog({ change: { kind, place } }, { number, after, isWhole }) {
  const platform = PLATFORM_NAMES[providerOf(place)];
  return { title: say('it-is-this', { number }), lines: [say(`title.${kind}`), say('place', { place }), ...(isShort(after ?? '') && after ? [say('line', { text: after })] : []), ...(isWhole ? [] : [say('it-is-this.not-whole')]), say('it-is-this.explain', { platform })], button: say('it-is-this.button') };
}

/** `record` is the write that nobody knows the end of, or null for a list that cannot be read. `timeKnown`: whether it can be true when it began. `programThere`: a program has the number of the one that sent it. */
export function letGoDialog(record, { timeKnown = true, programThere = false } = {}) {
  if (record === null) return { title: say('let-go.list'), lines: [say('let-go.list.explain')], button: say('let-go.button') };
  const { kind, place, target } = record.change;
  const platform = PLATFORM_NAMES[providerOf(place)];
  const { candidates, detail } = record.calls.find((call) => call.candidates) ?? {};
  const mayBeIt = candidates ? [say(detail === 'too-many' ? 'let-go.some-candidates' : 'let-go.candidates', { numbers: candidates.join(', ') })] : [];
  return { title: say('let-go', { platform }), lines: [say(`title.${kind}`), say('place', { place }), ...(target === null ? [] : [say('let-go.target', { target })]), ...mayBeIt, ...(timeKnown ? [] : [say('let-go.time')]), ...(programThere ? [say('let-go.program')] : []), say('let-go.explain', { platform })], button: say('let-go.button') };
}
