/**
 * One run, from the first news to the last event (port.mjs says what holds for it), and what starts.mjs needs too: how
 * long each call may take.
 */
import { canonical, isSilent, QUIET_AFTER_MS, readNews, readQuestion, readReply, timeOf, VERSION, worse } from './events.mjs';

/** A check that never answers must not hold a run for ever. */
export const LONGEST_CHECK_MS = 60_000;
/** For what a person has asked and waits for: a stop, an answer, a message. */
export const LONGEST_STOP_MS = 10_000;
/** How many news are held for a program that speaks before its start has answered. */
export const MOST_HELD = 200;

/** What `work` answers, or what `late` does after `ms`. It fails when `work` fails in time. */
export const inTime = (clock, ms, work, late) => new Promise((resolve, reject) => {
  const cancel = clock.after(ms, () => resolve(late()));
  Promise.resolve().then(work).then((answer) => { cancel(); resolve(answer); }, (error) => { cancel(); reject(error); });
});
/** What a check of the app answers; undefined when it fails or takes too long. */
export function answerOf({ clock, note }, work) {
  const lost = () => { note('check-failed'); return undefined; };
  return inTime(clock, LONGEST_CHECK_MS, work, lost).catch(lost);
}

/** Everybody, among those who are listened for: it has no name that a worker could have. */
const ALL = null;

/** Says once who was not heard for a while. One timer at most, and none when there is nobody to wait for. */
function listenFor(clock, onSilence) {
  const heard = new Map();
  let cancel = null;
  const plan = () => {
    cancel = heard.size === 0 ? null : clock.after(Math.max(1, Math.min(...heard.values()) + QUIET_AFTER_MS - clock.now()), look);
  };
  function look() {
    const now = clock.now();
    const silent = [...heard].filter(([, at]) => isSilent(at, now)).map(([who]) => who);
    // A run that is silent is so with all its workers: that is one thing to say, not forty-one.
    if (silent.includes(ALL)) heard.clear(); else silent.forEach((who) => heard.delete(who));
    (silent.includes(ALL) ? [ALL] : silent).forEach(onSilence);
    plan();
  }
  return {
    hear(who) { heard.set(who, clock.now()); if (cancel === null) plan(); },
    forget: (who) => heard.delete(who),
    end() { cancel?.(); cancel = null; heard.clear(); },
  };
}

/**
 * The questions of one run. An id is used once: the answer to an earlier question can never fit a later one. `shown` is
 * what it is about, kept here only and only until there is an answer: null when the question is not open. Until somebody
 * has read it nobody can say yes to it.
 */
function createQuestions() {
  const asked = new Map();
  const change = (id, more) => asked.set(id, { ...asked.get(id), shown: null, ...more });
  const isOpen = (id) => (asked.get(id)?.shown ?? null) !== null;
  return {
    isOpen,
    read(id) { const { shown } = asked.get(id); change(id, { shown, wasRead: true }); return shown; },
    /** The reply as it goes to the program, or null when it does not fit. */
    replyTo(id, raw) { const { shown, wasRead } = asked.get(id); return readReply(wasRead ? shown : { ...shown, whole: false }, raw); },
    areUp: () => [...asked.values()].some(({ shown }) => shown !== null),
    has: (id) => asked.has(id),
    isClosed: (id) => asked.get(id)?.closed !== false,
    aboutOf: (id) => asked.get(id)?.about,
    ask: ({ id, about }, worker, shown) => asked.set(id, { about, worker: worker?.id, shown, wasRead: false, closed: false }),
    answered: (id) => change(id),
    close: (id) => change(id, { closed: true }),
    closeOf(worker) { for (const [id, one] of asked) if (one.worker === worker) change(id, { closed: true }); },
    end() { for (const id of asked.keys()) change(id, { closed: true }); },
  };
}

/** How the branch is now, or null when that cannot be said. */
export async function branchOf(given, order) {
  const state = await answerOf(given, () => given.branchNow(order));
  return typeof state === 'string' && state !== '' ? state : null;
}

const NO_RESULT = Object.freeze({ missing: 'no-result', invalid: 'result-invalid', blocked: 'blocked' });
const FAILED_BY = Object.freeze(['branch-changed', 'program-failed', ...Object.values(NO_RESULT)]);

/**
 * Why a phase did not end well, or null: the rows of the table of the interface, in its order, and the first that is true
 * decides. `before` is how it was before the start: the branch, or null when the phase may change it, and the results that
 * were there already. `claim` is what the program said.
 */
async function causeOf({ runId, given, order, before: { branch, results } }, claim, ended) {
  const after = branch === null ? null : await branchOf(given, order);
  if (after !== branch && after !== null) return 'branch-changed';
  const { said, hasLost, isWorkOver } = claim.now();
  if (said === 'failed') return 'program-failed';
  if (said === 'stopped') return 'stopped';
  if (ended !== 'finished' && ended !== 'stopped') return 'cut-short';
  if (said !== 'completed') return 'not-told';
  if (hasLost) return 'news-lost';
  if (!isWorkOver) return 'work-not-over';
  const result = await answerOf(given, () => given.delivered(order, results, runId));
  if (Object.hasOwn(NO_RESULT, String(result))) return NO_RESULT[result];
  return result === 'passed' && after === branch ? null : 'could-not-check';
}
/** The one `phase-ended` of a run. A phase that was stopped needs no cause: somebody wanted it. */
function endingOf(cause) {
  if (cause === null || cause === 'stopped') return { kind: 'phase-ended', status: cause ?? 'completed' };
  return { kind: 'phase-ended', status: FAILED_BY.includes(cause) ? 'failed' : 'not-known', cause };
}

/** What the program said of the end of its phase, and whether a `completed` can be believed when the run is over. */
function createClaim() {
  const atWork = new Set();
  let said = null;
  let [isLast, hasLost] = [false, false];
  return {
    /** With a hand up the phase has not ended, whatever was said of it. */
    says(status, handsAreUp) { said = said === null ? status : worse(said, status); isLast = !handsAreUp; },
    /** Something was refused. It may have been a failure or a worker who still works, and no later word takes that back. */
    loses() { hasLost = true; },
    /** Whatever is said after the end of the phase, it had not ended yet. */
    follow({ kind, worker }) {
      isLast = false;
      if (kind === 'worker-ended') atWork.delete(worker.id);
      else if (worker && kind !== 'handoff' && kind !== 'question-closed') atWork.add(worker.id);
    },
    now: () => ({ said, hasLost, isWorkOver: isLast && atWork.size === 0 }),
  };
}

/** Numbers what is told of one run, and says who is not heard. After `end` nothing is told but by `send`. */
function createVoice({ runId, order, given: { clock }, tell, questions }) {
  let seq = 0;
  let isOver = false;
  /** Which run of each worker is the last. */
  const runOf = new Map();
  const stamped = (news) => Object.freeze({ v: VERSION, runId, taskId: order.taskId, seq, at: timeOf(clock.now()), ...news });
  const send = (news) => { seq += 1; tell(stamped(news)); };
  const silence = listenFor(clock, (who) => isOver || send(who === ALL ? { kind: 'quiet' } : { kind: 'quiet', worker: Object.freeze({ id: who, run: runOf.get(who) }) }));

  function follow({ kind, worker, question }, about) {
    if (worker) {
      if (runOf.get(worker.id) < worker.run) questions.closeOf(worker.id);
      runOf.set(worker.id, worker.run);
    }
    if (kind === 'question') questions.ask(question, worker, about);
    //The person answered: that says nothing of who is at work.
    if (kind === 'question-closed') { questions.close(question.id); return; }
    if (kind === 'worker-ended') { questions.closeOf(worker.id); silence.forget(worker.id); }
    silence.hear(ALL);
    if (worker && kind !== 'worker-ended' && kind !== 'handoff') silence.hear(worker.id);
  }
  return {
    send,
    isEarlier: (worker) => worker !== undefined && runOf.get(worker.id) > worker.run,
    publish(news, about) { follow(news, about); send(news); },
    leaveOut() { seq += 1; },
    hear: () => silence.hear(ALL),
    end() { isOver = true; silence.end(); },
  };
}

/** What a program may say. Only the port says that nobody was heard, and that a person gave a run up. */
function heardFrom(raw) {
  const news = readNews(raw);
  return news?.kind === 'quiet' || news?.ended === 'given-up' ? null : news;
}

/** What a question is about, with its print: which text an answer belongs to. Without one there is nothing to say yes to. */
function printed({ print, note }, news, raw) {
  const about = readQuestion(news, raw);
  try {
    const made = print(canonical({ ...about, id: news.question.id }));
    if (typeof made === 'string' && /^[0-9a-f]{64}$/.test(made)) return Object.freeze({ ...about, print: made });
  } catch { /* noted below, as one that is no print */ }
  note('check-failed');
  return Object.freeze({ ...about, whole: false, print: '' });
}

/** What a program says before its start has answered, in order. The end of the run is kept beyond the most. */
function createHeld() {
  const first = [];
  let [beyond, end] = [0, null];
  return {
    keep(raw, about) {
      if (first.length < MOST_HELD) first.push([raw, about]);
      else if (end === null && heardFrom(raw)?.kind === 'run-ended') end = raw;
      else if (end === null) beyond += 1;
    },
    say(take, leaveOut) {
      first.forEach(([raw, about]) => take(raw, about));
      for (let i = 0; i < beyond; i += 1) leaveOut();
      if (end !== null) take(end);
    },
  };
}

/** The news with an agent only when it is one of the team: any other name is something that a model wrote. */
function named(news, { team }, note) {
  const agent = news.worker?.agent ?? null;
  if (agent === null || team.includes(agent)) return news;
  note('agent-not-in-team');
  return Object.freeze({ ...news, worker: Object.freeze({ ...news.worker, agent: null }) });
}

/** How a run ends: what is looked at, and the two events that are the last. `drop` ends one of which nothing was told. */
function createEnding({ runId, given, order, before, claim, questions, voice, onGone, onOver }) {
  /** `gone` when the program said its last word, `over` when that was told, or when nothing more will be. */
  let [isGone, isOver] = [false, false];
  const drop = () => { isOver = true; questions.end(); voice.end(); };
  function tellEnd(cause, { ended, unread }) {
    voice.send(endingOf(cause));
    drop();
    onOver();
    voice.send({ kind: 'run-ended', ended, ...(unread ? { unread } : {}) });
  }
  /** The program is gone: only now can nothing change any more, so only now is it looked at how the phase ended. */
  async function endRun({ ended, unread }) {
    isGone = true;
    onGone();
    questions.end();
    tellEnd(await causeOf({ runId, given, order, before }, claim, ended), { ended, unread });
  }
  return {
    drop,
    endRun,
    /** A stop has settled, so the program is gone, also when it does not say so. */
    stopped() { if (!isGone && !isOver) { claim.says('stopped', false); endRun({ ended: 'stopped' }); } },
    /** A person released the folder: nobody knows whether the program is gone, and nothing is looked at. */
    giveUp: () => tellEnd('cut-short', { ended: 'given-up' }),
    isGone: () => isGone,
    isOver: () => isOver,
  };
}

/**
 * One run, from the order to the last event. `take` is what the program says things with. `onGone` is told that nothing
 * is left of the program, and `onOver`, just before the last event, that nothing is left to look at either.
 */
export function createRun({ runId, order, before, given, tell, isAsked, onGone, onOver }) {
  const { note } = given;
  const [questions, claim] = [createQuestions(), createClaim()];
  const voice = createVoice({ runId, order, given, tell, questions });
  const { drop, endRun, stopped, giveUp, isGone, isOver } = createEnding({ runId, given, order, before, claim, questions, voice, onGone, onOver });
  let held = createHeld();

  const leaveOut = () => { claim.loses(); voice.leaveOut(); note('news-refused'); };
  function take(raw, about) {
    const news = heardFrom(raw);
    // Before the start has answered, and of a run that was given up, one thing counts at once: that its program is gone.
    if (news?.kind === 'run-ended' && isOver()) onOver(); else if (news?.kind === 'run-ended') onGone();
    if (isGone() || isOver()) { note('news-too-late'); return; }
    if (held) { held.keep(raw, about); return; }
    // An id that was used is not a new question.
    if (news === null || (news.kind === 'question' && isAsked(news.question.id))) leaveOut();
    else if (voice.isEarlier(news.worker)) note('earlier-run');
    else if (news.kind === 'question-closed' && questions.isClosed(news.question.id)) note('question-unknown');
    else if (news.kind === 'phase-ended') { claim.says(news.status, questions.areUp()); voice.hear(); } else if (news.kind === 'run-ended') endRun(news);
    else {
      claim.follow(news);
      voice.publish(named(news, order, note), news.kind === 'question' ? printed(given, news, about) : null);
    }
  }
  /** An answer was given, or came too late: the hand goes down, also when the program does not say so. */
  function lower(id) {
    if (!isOver() &&!questions.isClosed(id)) voice.publish({ kind: 'question-closed', question: Object.freeze({ id, about: questions.aboutOf(id) }) });
  }
  function open() {
    const early = held;
    held = null;
    voice.hear();
    early.say(take, leaveOut);
  }
  return { questions, take, lower, drop() { held = null; drop(); }, open, stopped, giveUp, isGone };
}
