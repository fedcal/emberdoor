/**
 * One run: one process of Claude Code, from its launch to the one `run-ended`, which is said when nothing of it is left.
 *
 * It gets its work only after its first message was read. Whether the program says that message before anything is on its
 * input is not in the documentation, so a line that asks for nothing is written first (docs/engine.md).
 *
 * The program ends by itself when its input is closed and it has nothing left to do. A result is not the end: agents go on
 * in the background, and each of them can bring another turn with another result. So the input is closed at the first
 * result after which nothing is at work, and the program has a minute to leave.
 */
import { timeOf } from '../../../core/engine/events.mjs';
import { factsOf, ORDER_VARIABLE, orderText, skillOf, wordsOf, workOf } from './options.mjs';
import { createOutcome, hasOtherMode, isFirst, wrongIn } from './outcome.mjs';
import { launch } from './program.mjs';

export const LIMITS = Object.freeze({
  /** For the first message: plugins and servers are loaded before it. */
  firstMs: 3 * 60_000,
  /** To leave, once there is nothing left to do. */
  leaveMs: 60_000,
  /** One that has closed its output says nothing any more, not even that it leaves. */
  silentMs: 2_000,
});
const pause = (ms) => { let timer; const over = new Promise((resolve) => { timer = setTimeout(resolve, ms, null); }); return { over, cancel: () => clearTimeout(timer) }; };
/** What `promise` gives, or null after `ms`. */
async function inTime(promise, ms) {
  const { over, cancel } = pause(ms);
  try { return await Promise.race([promise, over]); } finally { cancel(); }
}

/** What is at work beside the conversation, as the program lists it. What it runs for itself is not work of the phase. */
function createBackground() {
  let count = 0;
  return {
    hear({ type, subtype, tasks }) { if (type === 'system' && subtype === 'background_tasks_changed' && Array.isArray(tasks)) count = tasks.filter((one) => one?.ambient !== true).length; },
    isEmpty: () => count === 0,
  };
}

/**
 * Whether it has nothing left to do. `leave` closes its input, once, and `stays` is called when it is still there a minute
 * after the last thing that it said. What goes on in the background is waited for.
 */
function createLeaving({ leaveMs, leave, stays }) {
  const background = createBackground();
  let waiting = null;
  function wait() {
    waiting?.cancel();
    const mine = pause(leaveMs);
    waiting = mine;
    mine.over.then(() => { if (waiting !== mine) return; if (background.isEmpty()) stays(); else wait(); });
  }
  return {
    hear(message) {
      background.hear(message);
      if (waiting) wait(); else if (message.type === 'result' && background.isEmpty()) { leave(); wait(); }
    },
    isAsked: () => waiting !== null,
    end() { waiting?.cancel(); waiting = pause(0); },
  };
}

/** Reads each line of the program. `state` is what the run knows of itself, and `force` ends it. */
function createHearing({ skill, version, state, say, note, follow, force, leaving }) {
  const outcome = createOutcome();
  const { promise: first, resolve: hasFirst } = Promise.withResolvers();
  function hearWork(message) {
    const news = outcome.hear(message);
    follow(message);
    if (news) say(news);
    leaving.hear(message);
  }
  function hear(message) {
    if (state.forced !== null) return;
    // Something was said and nobody can read it: the port has to count it, because it can have been a failure.
    if (message === null) { note('line-unreadable'); if (state.isAtWork) say(null); return; }
    const wrong = isFirst(message) ? wrongIn(message, skill, version) : hasOtherMode(message) ? 'mode' : null;
    if (wrong && state.isAtWork) force(wrong);
    else if (isFirst(message)) hasFirst(message);
    else if (state.isAtWork) hearWork(message);
  }
  return { hear, first, ended: outcome.ended, end: () => hasFirst(null) };
}

/** What `run-ended` says. A stop counts also when the program had just ended its work well: the person wanted it. */
function endedBy({ forced, isLast }, said) {
  if (['stopped', 'mode', 'plugins-missing'].includes(forced)) return forced;
  if (forced !== null) return 'program-ended';
  return isLast && said === 'finished' ? 'stopped' : said;
}

const whyNot = (message, skill, version) => (message === null ? 'failed' : wrongIn(message, skill, version));

function sayEnd({ state, say, isUnread }, said) {
  if (state.forced === 'stopped' && state.isAtWork) say({ kind: 'phase-ended', status: 'stopped' });
  say({ kind: 'run-ended', ended: endedBy(state, said), ...(isUnread() ? { unread: true } : {}) });
}

/** A stop can also come when the process is gone and the last handoffs are being read: nobody waits for them then. */
function createClosing(close) {
  const { promise: isCut, resolve: cut } = Promise.withResolvers();
  return { cut, close: async (isStopped) => Promise.race([close(isStopped), isCut.then(() => close(true))]) };
}

/**
 * `follow(message)` is told every line after the work was given, and `close(isCut)` when nothing is left, where
 * `isCut` says that a person waits for the end: they are for what a run
 * has besides its process, such as its workers. `isUnread()` is asked after it: whether documents may be there that were
 * not told. `say` is the one of the port.
 */
export function createRun({ runId, order, version = null, say, marks, note, follow, close, isUnread = () => false, limits = LIMITS }) {
  /** `forced`: why this app ends it. `isLast`: the person wants no phase after this one. */
  const state = { forced: null, isAtWork: false, isLast: false, isOver: false };
  let [process, gone, closing] = [null, null, createClosing(close)];

  const canWork = () => state.forced === null && !state.isOver;
  function force(why) { if (!canWork()) return; state.forced = why; process.end().catch(() => note('not-ended')); }
  const forceIfThere = (why) => { if (!process.hasEnded()) force(why); }; // Gone by itself is not late, however long its children take.
  const leaving = createLeaving({ leaveMs: limits.leaveMs, leave: () => process.leave(), stays: () => forceIfThere('stays') });
  const hearing = createHearing({ skill: skillOf(order.phase), version, state, say, note, follow, force, leaving });

  async function finish({ code }) {
    state.isOver = true;
    leaving.end();
    hearing.end();
    await closing.close(state.forced === 'stopped').catch(() => note('not-closed'));
    await marks.forget(runId).catch(() => note('mark-not-deleted'));
    sayEnd({ state, say, isUnread }, hearing.ended(code));
  }

  return Object.freeze({
    /** In the same step in which it is known that it may start. False when nothing was started. */
    launch({ program, args, env, start, times }) {
      process = launch({ program, args, cwd: order.folder, env: { ...env, [ORDER_VARIABLE]: orderText({ runId, order }) }, runId, onLine: hearing.hear, start, times });
      if (process === null) return false;
      gone = process.gone.then(finish);
      process.silent.then(() => pause(limits.silentMs).over).then(() => forceIfThere('silent'));
      return true;
    },
    gone: () => gone,
    /** Writes the file of the process and reads the first message: null when the work can be given, or why not. */
    async open() {
      await marks.keep({ runId, order, pid: process.pid, born: await process.born(), since: timeOf(Date.now()) });
      if (!canWork()) return 'failed';
      process.write(factsOf({ runId, order }));
      return whyNot(await inTime(hearing.first, limits.firstMs), skillOf(order.phase), version);
    },
    work() {
      if (!canWork()) return false;
      state.isAtWork = true;
      say({ kind: 'ready' });
      process.write(workOf({ order }));
      return true;
    },
    tell(text) { if (!state.isAtWork || !canWork() || leaving.isAsked()) return 'over'; process.write(wordsOf(text)); return 'taken'; },
    /** Kept when nothing is left of it; it fails when something is. */
    async end(why) { state.forced ??= why; if (state.forced === 'stopped') closing.cut(); if (!state.isOver) await process.end(); await gone; },
    last() { state.isLast = true; },
  });
}
