/**
 * The one path for writing on a platform (`PlatformWrites`, interface 2.2): shown before, asked in a dialog of the system, read
 * again, sent once, read back, and written in the history. No other file of the app may call a `PlatformWriter`.
 *
 * What it holds, for every platform:
 *   - What is sent is the frozen copy that was shown. A preview is used once.
 *   - Before an adapter starts, its call is on the disk as `unknown`. So an answer that never came, a crash and a full disk all
 *     leave the same: something that nobody knows, and that is not sent again.
 *   - While one write is unknown, nothing is sent for its task and its item on the platform (core/tasks/write-holds.mjs). `look`
 *     finds out by reading, or a person lets it go.
 *   - Who asked for it can be asked again after the yes (`stillAllowed`): a dialog can stay open for an hour, and only true sends.
 *   - One write at a time for each task and each item, also after a restart: a program that is still there from before is waited for.
 *
 * write-sender.mjs sends, write-looker.mjs finds out, and write-keeper.mjs has the disk and the rule of what is held.
 */
import { CommandError } from '../../core/command-error.mjs';
import { dialogOf } from '../../core/tasks/write-dialog.mjs';
import { areInTheWay, namesItsItems } from '../../core/tasks/write-holds.mjs';
import { detailFrom, doneOf, notSent, reasonFrom, resultOf, taskOf, whyNotChange, whyNotSame } from '../../core/tasks/write-rules.mjs';
import { createItIsThis } from './write-chooser.mjs';
import { createKeeper } from './write-keeper.mjs';
import { createLetGo, createLook } from './write-looker.mjs';
import { createSender } from './write-sender.mjs';

/** Whoever goes on preparing without ever sending does not fill the memory. */
const MOST_PREVIEWS = 50;

function frozen(value) {
  if (typeof value === 'object' && value !== null) { for (const part of Object.values(value)) frozen(part); Object.freeze(value); }
  return value;
}
const no = (reason, detail) => ({ state: 'no', reason: reasonFrom(reason), ...(detailFrom(detail) ? { detail } : {}) });
/** `writeId` is the write that has to be looked at first. */
const held = ({ detail, writeId }) => ({ ...no('not-allowed', detail), ...(writeId ? { writeId } : {}) });
const planned = (writer, job) => writer.plan(job).catch(() => ({ state: 'no', reason: 'unexpected-answer', detail: 'program-error' }));

/** Reads what a change would do, and keeps what was shown under an id: `previews` has `{ shown, plan, writer, done, result }`. */
function createPreparer({ keeper, previews }) {
  async function preview({ writer, change, writeId, task, done }) {
    const plan = frozen(structuredClone(await planned(writer, { change, writeId, task, done })));
    if (plan.state !== 'ready') return no(plan.reason, plan.detail);
    const shown = frozen({ id: writer.newId(), writeId, task, account: plan.account.name, change, calls: plan.calls, done: done.length });
    for (const id of [...previews.keys()].slice(0, -MOST_PREVIEWS)) previews.delete(id);
    previews.set(shown.id, { shown, plan, writer, done, result: null });
    return { state: 'ready', preview: shown };
  }
  return {
    async prepare(given, about) {
      const wrong = whyNotChange(given, about) ?? (namesItsItems(given) ? null : 'bad-change');
      if (wrong) return no('not-allowed', wrong);
      const change = frozen(structuredClone(given));
      const writer = keeper.writerOf(change);
      if (!writer) return no('program-missing');
      const [writeId, task] = [writer.newId(), taskOf(change, about)];
      const stopped = await keeper.stop({ writeId, change, task, calls: [] });
      return stopped ? held(stopped) : preview({ writer, change, writeId, task, done: [] });
    },
    async resume(writeId) {
      if (await keeper.list() === null) return held({ detail: 'list-not-read' });
      const record = await keeper.find(writeId);
      if (!record) return no('not-allowed', 'not-there');
      const stopped = await keeper.stop(record);
      if (stopped) return held(stopped);
      const writer = keeper.writerOf(record.change);
      if (!writer) return no('program-missing');
      return preview({ writer, change: frozen(record.change), writeId, task: record.task, done: frozen(doneOf(record)) });
    },
  };
}

/** Asks, unless a rule lets it go, and reads again. Null when it can go on, or why nothing is sent: `{ outcome, reason, detail }`. */
async function whyNot({ keeper, askToConfirm, rule, stillAllowed }, { shown, plan, writer, done }) {
  const stopped = await keeper.stop({ ...shown, calls: done });
  if (stopped) return { reason: 'not-allowed', detail: stopped.detail };
  // Two previews of what is left of one write: after the first was sent, the second would send the same calls.
  const record = await keeper.find(shown.writeId);
  if ((record ? doneOf(record).length : 0) !== done.length) return { reason: 'changed', detail: 'changed-since' };
  if (rule.how !== 'alone' && !await askToConfirm(dialogOf(shown, { isFirst: rule.how === 'first' }))) return { outcome: 'cancelled' };
  if (await Promise.resolve().then(stillAllowed).catch(() => false) !== true) return { reason: 'changed', detail: 'changed-since' };
  const again = await planned(writer, { change: shown.change, writeId: shown.writeId, task: shown.task, done });
  if (again.state !== 'ready') return again;
  const differs = whyNotSame(plan, again);
  return differs && { reason: 'changed', detail: differs };
}

/** The service of what happens by itself, and what it says of a change with a reason: `{ how, ended }`. Every other change asks. */
function createRuling() {
  let rules = null;
  return {
    /** Given once, by services/tasks/automatic.mjs when the app starts: a part that comes later cannot put its own in its place. */
    giveRules(ask) {
      if (rules) throw new Error('twice the rules of what happens by itself');
      rules = ask;
    },
    async of({ shown: { change, task }, plan }) {
      if (!change.because || !rules) return { how: 'ask', ended: async () => {} };
      const { how, ended } = await rules({ change, task, account: plan.account.accountId });
      // By then it has been sent: an error would let the same preview go a second time.
      return { how, ended: async (outcome) => { try { await ended(outcome); } catch { /* the service of the rules tells what it could not keep */ } } };
    },
  };
}

/** `project.changing` refuses what is made with it while the page shows the example (createProject in src/main/commands.mjs). */
export function createWrites({ dataStore, askToConfirm, onQuit = () => {}, project: { changing = (act) => act } = {}, tasks: { history, store }, now = () => new Date(), uptime = () => performance.now(), ...adapters }) {
  const keeper = createKeeper({ dataStore, history, now, uptime, adapters });
  const previews = new Map();
  const busy = new Set();
  const going = new Set();
  let leaving = false;
  onQuit(() => { leaving = true; return Promise.allSettled([...going]); });
  // Asked again here: the example can be opened while the question is there.
  const look = createLook(keeper);
  const sendAll = changing(createSender({ keeper, isLeaving: () => leaving }));

  const ruling = createRuling();

  async function sendOne(one, stillAllowed) {
    const { shown, plan, done } = one;
    const about = { ...shown, calls: done };
    const nothing = ({ outcome, reason, detail }, by = 'press') => resultOf({ writeId: shown.writeId, account: plan.account, at: keeper.time(), by, calls: [...done, ...plan.calls.map((call) => notSent(call, reason, detail))] }, outcome);
    if (leaving) return nothing({ reason: 'stopped' });
    if ([...busy].some((other) => areInTheWay(about, other))) return nothing({ reason: 'not-allowed', detail: 'one-at-a-time' });
    busy.add(about);
    try {
      const rule = await ruling.of(one);
      const by = rule.how === 'alone' ? 'rule' : 'press';
      const stopped = await whyNot({ keeper, askToConfirm, rule, stillAllowed }, one);
      const work = stopped ? Promise.resolve(nothing(stopped, by)) : sendAll(one, by);
      going.add(work);
      try { const result = await work; await rule.ended(result.outcome); return result; } finally { going.delete(work); }
    } finally { busy.delete(about); }
  }
  return {
    ...createPreparer({ keeper, previews }),
    giveRules: ruling.giveRules,
    async send(previewId, { stillAllowed = () => true } = {}) {
      const one = previews.get(previewId);
      if (!one) throw new CommandError('unexpected');
      one.result ??= sendOne(one, stillAllowed).catch((error) => { one.result = null; throw error; });
      return one.result;
    },
    look,
    itIsThis: createItIsThis({ keeper, look, askToConfirm, history, store }),
    letGo: createLetGo({ keeper, askToConfirm }),
    async open() {
      const list = await keeper.list();
      return list === null ? { state: 'not-read' } : { state: 'ok', writes: list.map((one) => ({ ...resultOf(one), task: one.task, kind: one.change.kind, place: one.change.place, target: one.change.target })) };
    },
  };
}
