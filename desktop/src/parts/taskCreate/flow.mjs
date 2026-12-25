/**
 * What the page of a new task does, one step after the other: the words, the preview, the sending, and what became of it. The
 * computer's side sends nothing without a preview of its own, and the dialog of the system asks once for each.
 *
 * `items` are the tasks on their way, one or the parts of one: `{ id, key, title, preview, result, placed, notKept, already }`. An
 * item with a `preview` waits for the person; one with a `result` was sent. `already` is the number of one that an earlier write
 * had made: nothing was sent again. With no items the page is the form.
 *
 * `kept` has what was typed to divide each other task, `{ [id]: { split, typed } }`, until it is divided.
 */
import { EMPTY_DRAFT, numberOf, problemsIn } from '../../core/tasks/create.mjs';
import { conditionsFor, fitted, newSplit, problemsOfSplit } from '../../core/tasks/split.mjs';
import { isUnknown } from '../../core/tasks/write-rules.mjs';

const CHOICE = Object.freeze({ where: 'there', board: null, status: null, kind: null, assignee: null });
export const NEW = Object.freeze({ mode: 'new', id: null, task: null, papers: null, ways: null, open: null, choice: CHOICE, draft: EMPTY_DRAFT, problems: {}, typed: '', split: null, kept: Object.freeze({}), items: null, here: null, note: null });

/** Whether something of it is on GitHub, or may be. */
export const isOut = ({ result, already }) => Boolean(already) || ['done', 'partly', 'unknown'].includes(result?.outcome);
export const isDone = ({ result, already }) => Boolean(already) || result?.outcome === 'done';
/** Not over: it has something to take up again or to look for. */
export const isOpen = (item) => isOut(item) && !isDone(item) && !item.result.letGo;
export const pendingIn = (items) => (items ?? []).filter(({ preview }) => preview);
/** The number of GitHub, as soon as anybody has said it, or null. */
export const numberIn = ({ already, placed, notKept, result }) => already ?? placed?.key ?? notKept?.key ?? numberOf(result ?? {});
/** GitHub made it, and what it has is not known to be what was sent. */
export const isToCheck = (item) => item.result?.outcome === 'unknown' && numberIn(item) !== null;
/** For a step no sure answer came: until somebody looks, nothing more of it can be sent. */
export const needsLook = ({ result }) => isUnknown(result);

export const viewOf = (kit) => kit.get().taskCreate ?? NEW;
export const merge = (kit, next) => kit.change({ taskCreate: { ...viewOf(kit), ...next } });

/** The answer of a command, or null when there is none: then the reason has been said. Also null once another project is open. */
async function ask(kit, command, input, working) {
  const { project } = kit.get();
  let answer = null;
  await kit.act(command, { project: project.path, ...input }, (data) => { answer = data; }, working);
  return kit.get().project === project ? answer : null;
}
async function read(kit, command, input) {
  const { project } = kit.get();
  const reply = await kit.request(command, { project: project.path, ...input });
  return kit.get().project === project ? reply : null;
}

/** What is not over. Asking also puts in its place what GitHub had made and the app could not keep. */
export async function loadOpen(kit) {
  if (!kit.get().project || kit.get().example) return;
  const reply = await read(kit, 'taskCreate.open');
  if (reply) merge(kit, { open: reply.ok ? reply.data : { state: 'not-read', writes: [], placed: [] } });
}

/** With one board that can be written on, or one of this repository, it is that one, with its first status: the page shows both and they can be changed. */
function firstChoice(ways, choice) {
  const boards = ways.boards?.state === 'read' ? ways.boards.all.filter(({ can }) => can) : [];
  const own = boards.filter(({ isOwn }) => isOwn);
  const [only] = [own, boards].find(({ length }) => length === 1) ?? [];
  return { ...choice, where: ways.state === 'no-platform' ? 'here' : choice.where, board: only?.id ?? null, status: only?.statuses[0] ?? null };
}
export async function loadWays(kit) {
  if (!kit.get().project) return;
  const reply = await read(kit, 'taskCreate.ways');
  if (!reply) return;
  const ways = reply.ok ? reply.data : { state: 'failed', error: reply.error };
  merge(kit, { ways, choice: firstChoice(ways, viewOf(kit).choice) });
}

async function loadTask(kit) {
  const { id } = viewOf(kit);
  if (id === null) return;
  const reply = await read(kit, 'taskCreate.task', { id });
  if (!reply || viewOf(kit).id !== id) return;
  const { task, papers } = reply.ok ? reply.data : { task: null, papers: null };
  const { split, typed } = viewOf(kit);
  const { length } = task ? conditionsFor(task, typed) : [];
  merge(kit, { task: task ?? 'gone', papers, split: split && task ? fitted(split, length) : split ?? newSplit(length) });
}
/** What was read of GitHub stays while the page is open: a reading of it counts for the person. */
export async function show(kit) {
  if (!kit.get().project || kit.get().example) return;
  await Promise.all([loadTask(kit), loadOpen(kit), viewOf(kit).ways?.state === 'ok' ? undefined : loadWays(kit)]);
}

const statusOf = (ways, board) => ways.boards.all.find(({ id }) => id === board)?.statuses[0] ?? null;
/** Another board has other states: its first one is chosen with it. */
export function choose(kit, change) {
  const { choice, ways } = viewOf(kit);
  merge(kit, { choice: { ...choice, ...change, ...(change.board === undefined ? {} : { status: change.board === null ? null : statusOf(ways, change.board) }) }, note: null });
}
const chosen = ({ choice: { board, status, kind, assignee } }) => ({ board: board && { id: board, status }, kind, assignee });

export const conditionsNow = ({ task, typed }) => (task && task !== 'gone' ? conditionsFor(task, typed) : []);
/** What is missing before anything is asked, and the keyboard goes to it. */
function isReady(kit) {
  const view = viewOf(kit);
  if (view.mode === 'send') return true;
  if (view.mode === 'split') {
    const [first] = problemsOfSplit(view.split);
    if (first) { merge(kit, { problems: { split: true } }); kit.say('taskCreate.split.wrong'); kit.moveTo(first.why === 'empty' ? `part-empty-${first.part}` : `part-title-${first.part}`); }
    return !first;
  }
  const problems = problemsIn(view.draft);
  merge(kit, { problems });
  const [first] = Object.keys(problems);
  if (first) { kit.say('tasks.new.wrong'); kit.moveTo(`new-${first}`); }
  return !first;
}

/** Why there is no preview: it stands on the page, with the way to what is not over. */
const refused = (kit, note) => { merge(kit, { note: { of: 'preview', ...note } }); kit.moveTo('create-note'); };
const showItems = (kit, items) => { merge(kit, { items, note: null }); kit.moveTo('title'); };
/** Nothing is left to show before it goes: GitHub has it already. */
const thereAlready = ({ already, placed, notKept }) => ({ already, placed: placed ?? null, notKept: notKept ?? null, preview: null, result: null });

export async function preview(kit) {
  if (!isReady(kit)) return;
  const view = viewOf(kit);
  const { mode, id, draft, split, typed, task } = view;
  const isParts = mode === 'split';
  const input = isParts ? { id, split, typed } : { id, draft };
  const answer = await ask(kit, isParts ? 'taskCreate.prepareParts' : 'taskCreate.prepare', { ...input, ...chosen(view) }, 'taskCreate.preparing');
  if (!answer) return;
  if (answer.already) {
    showItems(kit, [{ id, key: task.key, title: task.fields.title.read, ...thereAlready(answer) }]);
    kit.say('taskCreate.said.already');
    return;
  }
  if (answer.state !== 'ready') { refused(kit, answer); return; }
  const titleAt = (i) => (isParts ? split.parts[i].title.trim() : task?.fields?.title.read ?? draft.title.trim());
  showItems(kit, (answer.parts ?? [answer]).map((one, i) => ({ id: one.id, key: one.key, title: titleAt(i), preview: one.preview, result: null, placed: null })));
}

/** The parts that were not sent are tasks of this computer now: each is shown again before it goes. */
export async function previewMissing(kit) {
  const view = viewOf(kit);
  const items = [];
  for (const item of view.items) {
    if (isOut(item)) { items.push(item); continue; }
    const answer = await ask(kit, 'taskCreate.prepare', { id: item.id, ...chosen(view) }, 'taskCreate.preparing');
    if (!answer) return;
    if (answer.already) { items.push({ ...item, ...thereAlready(answer) }); continue; }
    if (answer.state !== 'ready') { refused(kit, answer); return; }
    items.push({ ...item, preview: answer.preview, result: null });
  }
  showItems(kit, items);
  if (items.every(isDone)) kit.say('taskCreate.said.already');
}

export function back(kit) {
  const { items } = viewOf(kit);
  const left = items.map((item) => ({ ...item, preview: null }));
  showItems(kit, left.some(isOut) ? left : null);
}

const put = (kit, id, next) => merge(kit, { items: viewOf(kit).items.map((item) => (item.id === id ? { ...item, ...next } : item)) });
/** A no to the rest of a write leaves it as it was. */
const heard = (item, { result, placed, notKept, already = null }) => ({ preview: null, result: result.outcome === 'cancelled' && isOut(item) ? item.result : result, placed: placed ?? item.placed, notKept: notKept ?? null, already });
/** The one sentence for how one of them is now. */
const wordOf = (item) => (item.already ? 'already' : isToCheck(item) ? 'made' : item.result.outcome);

/** What the page is after a sending. What was typed stays in the form when nothing has left. */
async function settle(kit, last) {
  const { items, mode } = viewOf(kit);
  const left = items.map((item) => ({ ...item, preview: null }));
  if (!left.some(isOut)) {
    merge(kit, { items: null, note: { of: 'send', result: last } });
    kit.say(`taskCreate.said.${last.outcome}`);
    kit.moveTo('create-note');
    return;
  }
  merge(kit, { items: left, ...(mode === 'new' ? { draft: EMPTY_DRAFT } : {}) });
  const word = left.length === 1 ? wordOf(left[0]) : left.every(isDone) ? 'done' : 'half';
  if (word === 'done') kit.confirm('taskCreate.said.done'); else kit.say(`taskCreate.said.${word}`);
  kit.moveTo('title');
  await loadOpen(kit);
}

/** One after the other, and it stops at the first that is not done: nothing more leaves until the person has seen why. */
export async function send(kit) {
  let last = null;
  for (const item of pendingIn(viewOf(kit).items)) {
    const answer = await ask(kit, 'taskCreate.send', { previewId: item.preview.id }, 'taskCreate.sending');
    if (!answer) break;
    last = answer.result;
    put(kit, item.id, heard(item, answer));
    if (last.outcome !== 'done' && !answer.already) break;
  }
  if (last && kit.get().taskCreate?.items) await settle(kit, last);
}

/** Only on this computer: the task, or the parts of one that is here too. */
export async function keepHere(kit) {
  if (!isReady(kit)) return;
  const { mode, id, draft, split, typed } = viewOf(kit);
  const isParts = mode === 'split';
  const answer = isParts
    ? await ask(kit, 'taskCreate.keepParts', { id, split, typed }, 'tasks.new.creating')
    : await ask(kit, 'tasks.create', { draft }, 'tasks.new.creating');
  if (!answer) return;
  merge(kit, { here: answer.parts ?? [{ id: `local:#${answer.key}`, key: answer.key, title: draft.title.trim() }], ...(isParts ? {} : { draft: EMPTY_DRAFT }) });
  kit.confirm('taskCreate.said.here');
  kit.moveTo('title');
}

/** Null when the list of the page does not have it: it is read again before anybody presses once more. */
function itemOf({ items, open }, writeId) {
  const mine = items?.find(({ result }) => result?.writeId === writeId);
  const found = mine ?? open?.writes.find((one) => one.writeId === writeId);
  if (mine || !found) return mine ?? null;
  const { id, key, title, ...result } = found;
  return { id, key, title, result, preview: null, placed: null };
}
/** The page of one write that is not over, whether it was begun now or before. One that holds those of the page is shown with them. */
const withItem = ({ items }, item) => (items?.some(({ id }) => id === item.id) ? items.map((one) => (one.id === item.id ? item : one)) : [...(items ?? []), item]);

export async function resume(kit, writeId) {
  const answer = await ask(kit, 'taskCreate.resume', { writeId }, 'taskCreate.preparing');
  if (!answer) return;
  if (answer.state !== 'ready') { refused(kit, answer); return; }
  const view = viewOf(kit);
  const item = itemOf(view, writeId);
  if (!item) { await loadOpen(kit); return; }
  showItems(kit, withItem(view, { ...item, preview: answer.preview }));
}

/** The write is as the computer's side has just found it, or as the person said, and the page is about it. */
async function heardOf(kit, writeId, answer, said) {
  const view = viewOf(kit);
  const item = itemOf(view, writeId);
  kit.say(said);
  if (!item) { await loadOpen(kit); return; }
  merge(kit, { items: withItem(view, { ...item, ...heard(item, answer), looked: true }), note: null });
  kit.moveTo('title');
  await loadOpen(kit);
}
export async function look(kit, writeId) {
  const answer = await ask(kit, 'taskCreate.look', { writeId }, 'taskCreate.looking');
  if (!answer) return;
  const { result } = answer;
  const word = isToCheck(answer) ? 'made' : needsLook(answer) ? 'unknown' : result.outcome;
  await heardOf(kit, writeId, answer, `taskCreate.looked.${word}`);
}

/** The person says which of those that look the same is the task. Whatever the answer, what the app has just read is on the page. */
export async function itIsThis(kit, writeId, number) {
  const answer = await ask(kit, 'taskCreate.itIsThis', { writeId, number }, 'taskCreate.looking');
  if (!answer) return;
  if (answer.result) await heardOf(kit, writeId, answer, `taskCreate.this.${answer.answer}`);
  else { kit.say(`taskCreate.this.${answer.answer}`); await loadOpen(kit); }
}

export async function letGo(kit, writeId) {
  const got = await ask(kit, 'taskCreate.letGo', { writeId }, 'app.working');
  if (!got) return;
  kit.say(`taskCreate.let-go.${got.answer}`);
  if (got.answer !== 'let-go') return;
  const { items } = viewOf(kit);
  merge(kit, { items: items?.length > 1 ? items.map((item) => (item.result?.writeId === writeId ? { ...item, result: { ...item.result, letGo: true } } : item)) : null });
  kit.moveTo('title');
  await loadOpen(kit);
}

/** Conditions that the person writes, for a task of a platform that has none. The parts keep what is still there. */
export const typeConditions = (kit, typed) => { const view = viewOf(kit); merge(kit, { typed, split: fitted(view.split, conditionsNow({ ...view, typed }).length) }); };
