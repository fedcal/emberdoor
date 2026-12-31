/**
 * Every start asks the person, in a dialog of the system: which task and phase, in which folder, on which version of the
 * analysis, with which account and up to which cost. The yes is spent by that one start, and nothing of it is kept.
 *
 *   start(order)    as the port answers it, or no with one of these:
 *     no-limit      the order has no limit of cost
 *     wrong-folder  the folder is not a worktree of this task, on a branch of this task
 *     unknown-run   what it wants to go on with was not started here for this task and folder
 *     already-merged, task-cancelled   by the delivery record, also after the yes. One that could not be read, or that GitHub does
 *                   not agree with, stops nobody, and the dialog says it
 *     changed       the folder, its gates or the analysis are not any more what the dialog said
 *     declined      the person said no, or closed the dialog
 *
 * The order is copied before anything is looked at, so what the person reads is what starts. The approval is looked at here,
 * so that nobody is asked about a start that cannot be, and again by the port, after the yes.
 */
import { isOneTool, widestFirst } from '../../core/engine/gates.mjs';
import { analysisBefore, inTheWayOf, isPlaceOf, needsApproval } from '../../core/engine/order-rules.mjs';
import { readOrder } from '../../core/engine/events.mjs';
import { REASONS } from '../../core/engine/starts.mjs';
import { firstOf } from '../../core/first-of.mjs';
import { whyNoWork } from '../../core/tasks/delivery-answer.mjs';
import { createRecords } from '../records.mjs';

/** Only that the long explanation was read in a project. It allows nothing. */
const PROJECTS = 'engine-projects';
/** The conversations of a task that were started here: `[{ conversation, folder }]`. */
const CONVERSATIONS = 'engine-conversations';
const MOST_KEPT = 200;

const no = (reason) => Object.freeze({ state: 'no', reason });
const listIn = ({ value }) => (Array.isArray(value) ? value : []);
const keyOf = (taskId) => taskId.slice(taskId.lastIndexOf('#') + 1);

/** The project wrote the pattern: it does not close the quotes that it is shown in, and so says nothing in the words of the app. */
const quoted = (pattern) => pattern.replace(/[«»‹›“”„‟"]/g, '\'');
/** As many patterns as leave room for the other lines: a dialog has 20 at most (main/confirm.mjs, which also cleans what the project wrote). */
const MOST_NAMED = 5;
function exemptLines(exempt) {
  const all = widestFirst(exempt);
  const { first, more } = firstOf(all, MOST_NAMED);
  const others = all.slice(MOST_NAMED).every(isOneTool) ? 'exempt-more' : 'exempt-more-wide';
  return all.length === 0 ? [] : [['confirm.engine.start.exempt'], ...first.map((one) => ['confirm.engine.start.exempt-tool', { tool: quoted(one) }]), ...(more === 0 ? [] : [[`confirm.engine.start.${others}`, { more: String(more) }]])];
}

/** With no check of the product at work, one line in the dialog is not enough: this is asked alone, before it. */
const UNGATED = Object.freeze(['off', 'none', 'not-read']);
const ungatedDialog = (state) => ({ title: ['confirm.engine.start.ungated.title'], lines: [[`confirm.engine.start.gates-${state}`], ['confirm.engine.start.ungated.what']], button: ['confirm.engine.start.ungated.button'] });

function dialogOf(order, { version, gates, isKnown, isDeliveryRead }, number) {
  const { taskId, phase, folder, limitUsd, resume } = order;
  const lines = [
    ['confirm.engine.start.task', { task: keyOf(taskId) }], [`confirm.engine.start.phase.${phase}`], ['confirm.engine.start.folder', { folder }],
    typeof version === 'number' ? [`confirm.engine.start.analysis${needsApproval(phase) ? '-approved' : ''}`, { version: String(version) }] : [`confirm.engine.start.analysis-${version}`],
    ...(isDeliveryRead ? [] : [['confirm.engine.start.delivery-not-read']]),
    ['confirm.engine.start.account'], ['confirm.engine.start.limit', { limit: number(limitUsd) }],
    ...(resume === null ? [] : [['confirm.engine.start.resume']]),
    ...(gates.state === 'on' ? [] : [[`confirm.engine.start.gates-${gates.state}`]]), ...exemptLines(gates.exempt),
    ...(isKnown ? [] : [['confirm.engine.start.left-out'], ['confirm.engine.start.still-there'], ['confirm.engine.start.conventions']]),
    ['confirm.engine.start.once'],
  ];
  return { title: ['confirm.engine.start.title'], lines, button: ['confirm.engine.start.button'] };
}

/** The starts about which a person is being asked now: a second one for the same task or folder waits for nobody. */
function createAsking() {
  let all = [];
  return {
    has: ({ taskId, folder }) => all.some((one) => one.taskId === taskId || one.folder === folder),
    async during(order, work) { all = [...all, order]; try { return await work(); } finally { all = all.filter((one) => one !== order); } },
  };
}

/** A conversation has the id of its first run, also after it was gone on with. */
function createConversations(dataStore) {
  const records = createRecords(dataStore, { collection: CONVERSATIONS, format: 1, isWhole: Array.isArray });
  return {
    has: async ({ taskId, folder, resume }) => resume === null || listIn(await records.load(taskId)).some((one) => one?.conversation === resume && one.folder === folder),
    async keep({ taskId, folder, resume }, runId) {
      const conversation = resume ?? runId;
      const others = listIn(await records.load(taskId)).filter((one) => one?.conversation !== conversation);
      await records.save(taskId, [...others, { conversation, folder }].slice(-MOST_KEPT));
    },
  };
}

/** Whether what the person said yes to is still so. A delivery that can be read by now is no change: the dialog had said the worse. */
const isAsAgreed = (seen, now) => JSON.stringify({ ...now, isDeliveryRead: seen.isDeliveryRead && now.isDeliveryRead }) === JSON.stringify(seen);

/**
 *   placeOf(folder), gatesAt(folder, place)    computer/engine/place.mjs
 *   factsOf(taskId), approved(order)           the facts of the task as they are now, and services/engine/approved.mjs
 *   number(value)                              a number as the person reads it
 */
export function createStart({ port, placeOf, gatesAt, factsOf, approved, dataStore, askToConfirm, number, note }) {
  const projects = createRecords(dataStore, { collection: PROJECTS, format: 1 });
  const conversations = createConversations(dataStore);
  const asking = createAsking();
  /** What the dialog says of the folder and the analysis. It is looked at again after the yes. */
  async function look(order) {
    const place = await placeOf(order.folder);
    if (!isPlaceOf(order, place)) return { reason: 'wrong-folder' };
    const [gates, facts] = await Promise.all([gatesAt(order.folder, place).catch(() => { note('gates-not-read'); return { state: 'not-read', exempt: [] }; }), factsOf(order.taskId)]);
    const ended = facts && whyNoWork(facts);
    if (ended && ended !== 'not-read') return { reason: ended, isOver: true };
    return { place, gates, version: analysisBefore(order, facts), isDeliveryRead: ended !== 'not-read' };
  }

  /** What refuses it before anybody is asked, or what the dialog has to say. */
  async function before(order) {
    const seen = await look(order);
    if (seen.reason) return seen;
    const holds = !needsApproval(order.phase) || (order.approval !== null && await approved(order));
    if (holds !== true) return { reason: REASONS.includes(holds) ? holds : 'not-approved' };
    if (!await conversations.has(order)) return { reason: 'unknown-run' };
    return { seen, isKnown: (await projects.load(seen.place.main)).value?.explained === true };
  }
  /** Neither stops a run that has begun: without them the explanation comes again, and the conversation cannot be gone on with. */
  const keep = (name, work) => work().catch(() => note(name));

  async function ask(order) {
    const { reason, seen, isKnown } = await before(order);
    if (reason) return no(reason);
    if (UNGATED.includes(seen.gates.state) && !await askToConfirm(ungatedDialog(seen.gates.state))) return no('declined');
    if (!await askToConfirm(dialogOf(order, { ...seen, isKnown }, number))) return no('declined');
    if (!isKnown) await keep('explanation-not-kept', () => projects.save(seen.place.main, { explained: true }));
    const now = await look(order);
    if (now.isOver) return no(now.reason);
    if (!isAsAgreed(seen, now)) return no('changed');
    const answer = await port.start(order);
    if (answer.state === 'started') await keep('run-not-recorded', () => conversations.keep(order, answer.runId));
    return answer;
  }
  return async (raw) => {
    const order = readOrder(raw);
    if (order === null) return no('failed');
    if (order.limitUsd === null) return no('no-limit');
    const held = asking.has(order) ? 'running' : inTheWayOf(port.holds(), order);
    if (held !== null) return no(held);
    return asking.during(order, () => ask(order).catch(() => { note('start-not-looked-at'); return no('failed'); }));
  };
}
