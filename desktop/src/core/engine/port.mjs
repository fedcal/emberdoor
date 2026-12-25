/**
 * The engine that does the work, as everything else in the app knows it: `TaskEngine`, interface 3 of
 * docs/requirements/app-tasks-interfaces.md. Nothing outside src/computer/engine/ knows which program is behind it.
 *
 *   check(project)          what is there, without starting a model
 *   start(order)            one phase of one task: { state: 'started', runId } or { state: 'no', reason }
 *   question(id)            what an open question is about, or null
 *   answer(id, reply)       to one question, once: 'taken', 'too-late' or 'not-known'
 *   tell(runId, text)       to the whole team: 'taken', 'over' or 'not-known'
 *   stop(runId, when)       'now' or 'after-this-phase'; answers 'stopped' when the run is over, 'asked' when it will stop
 *                           after the phase, 'over' when there was nothing to stop, and 'not-known' after ten seconds
 *   subscribe(listener)     the events of every run; gives back what ends it
 *
 * `createEngine` puts what must hold for any program in front of one. A `program` has the same parts but `question` and
 * `subscribe`: its `start` gets { runId, order, say } and answers { state: 'started' } or { state: 'no', reason }, and it
 * says what happens with `say(news, about)`: an event without its run, number, time and cause, and for a question what it
 * is about. The rest is done here:
 *   the approval is checked just before the program is asked to start;
 *   the events are numbered, and one that is refused leaves its number out, so who listens knows that something was lost;
 *   news of an earlier run of a worker counts as nothing, and an agent outside the team of the order loses its name;
 *   sixty seconds without news are told as `quiet`, of one worker or, without a worker, of everybody;
 *   `phase-ended` is told once, just before `run-ended`: until then the program can go on, so what it says of the end of
 *     its phase is kept, and the worst counts when it says it more than once. `causeOf` decides how the phase ended;
 *   a question takes one answer, and only one that fits it;
 *   no call to the program waits for ever.
 * A program must always say `run-ended` when it is gone: until then its task is `running`, and no other phase starts.
 */
import { isSilent, QUIET_AFTER_MS, readCheck, readNews, readOrder, readQuestion, readReply, timeOf, VERSION, worse } from './events.mjs';
import { hold, isHeld, moved, NO_HOLDS, stateOf } from './holds.mjs';

export const ENGINE_PARTS = Object.freeze(['check', 'start', 'question', 'answer', 'tell', 'stop', 'subscribe']);
export const REASONS = Object.freeze(['switched-off', 'program-missing', 'too-old', 'signed-out', 'plugins-missing', 'mode', 'not-approved', 'running', 'declined', 'failed']);
/** These may not change the branch, and an analysis nothing but its own folder, which `branchNow` leaves out for it. */
const BRANCH_STAYS = Object.freeze(['draft', 'analysis', 'analysis-changes', 'checks', 'prepare-release']);
export const STOPS = Object.freeze(['now', 'after-this-phase']);
/** What the port tells `note`: names only, for the log and to be counted. */
export const NOTES = Object.freeze(['news-refused', 'news-too-late', 'earlier-run', 'agent-not-in-team', 'question-unknown', 'check-failed', 'listener-failed', 'program-failed', 'program-late']);

/** These make or change the analysis, so no approval of it can be asked for. */
const BEFORE_APPROVAL = Object.freeze(['draft', 'analysis', 'analysis-changes']);
/** A check that never answers must not hold a run for ever. */
export const LONGEST_CHECK_MS = 60_000;
/** For what a person has asked and waits for: a stop, an answer, a message. */
export const LONGEST_STOP_MS = 10_000;
/** The program can need this long to start; nobody is asked anything in this time. */
export const LONGEST_START_MS = 10 * 60_000;
/** How many news are held for a program that speaks before its start has answered. */
export const MOST_HELD = 200;

/** What `work` answers, or what `late` does after `ms`. It fails when `work` fails in time. */
const inTime = (clock, ms, work, late) => new Promise((resolve, reject) => {
  const cancel = clock.after(ms, () => resolve(late()));
  Promise.resolve().then(work).then((answer) => { cancel(); resolve(answer); }, (error) => { cancel(); reject(error); });
});
/** What a check of the app answers; undefined when it fails or takes too long. */
function answerOf({ clock, note }, work) {
  const lost = () => { note('check-failed'); return undefined; };
  return inTime(clock, LONGEST_CHECK_MS, work, lost).catch(lost);
}
/** What the program answers when that is one of `known`. One that fails, or does not answer in time, has said nothing that can be told. */
async function askProgram({ clock, note }, ms, work, known) {
  const answer = await inTime(clock, ms, work, () => { note('program-late'); return null; }).catch(() => { note('program-failed'); return null; });
  return known === undefined || known.includes(answer) ? answer : 'not-known';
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
 * The questions of one run. An id is used once: the answer to an earlier question can never fit a later one. `text` is
 * what it is about, kept here only and only until there is an answer: null when the question is not open.
 */
function createQuestions() {
  const asked = new Map();
  const change = (id, more) => asked.set(id, { ...asked.get(id), text: null, ...more });
  const textOf = (id) => asked.get(id)?.text ?? null;
  return {
    textOf,
    isOpen: (id) => textOf(id) !== null,
    areUp: () => [...asked.values()].some(({ text }) => text !== null),
    has: (id) => asked.has(id),
    isClosed: (id) => asked.get(id)?.closed !== false,
    aboutOf: (id) => asked.get(id)?.about,
    ask: ({ id, about }, worker, text) => asked.set(id, { about, worker: worker?.id, text, closed: false }),
    answered: (id) => change(id),
    close: (id) => change(id, { closed: true }),
    closeOf(worker) { for (const [id, one] of asked) if (one.worker === worker) change(id, { closed: true }); },
    end() { for (const id of asked.keys()) change(id, { closed: true }); },
  };
}

/** How the branch is now, or null when that cannot be said. */
async function branchOf(given, order) {
  const state = await answerOf(given, () => given.branchNow(order));
  return typeof state === 'string' && state !== '' ? state : null;
}

const NO_RESULT = Object.freeze({ missing: 'no-result', invalid: 'result-invalid', blocked: 'blocked' });
const FAILED_BY = Object.freeze(['branch-changed', 'program-failed', ...Object.values(NO_RESULT)]);

/**
 * Why a phase did not end well, or null: the rows of the table of the interface, in its order, and the first that is true
 * decides. `before` is how the branch was, or null when the phase may change it. `claim` is what the program said.
 */
async function causeOf({ given, order, before }, claim, ended) {
  const after = before === null ? null : await branchOf(given, order);
  if (after !== before && after !== null) return 'branch-changed';
  const { said, isWorkOver } = claim.now();
  if (said === 'failed') return 'program-failed';
  if (said === 'stopped') return 'stopped';
  if (ended !== 'finished' && ended !== 'stopped') return 'cut-short';
  if (said !== 'completed') return 'not-told';
  if (!isWorkOver) return 'work-not-over';
  const result = await answerOf(given, () => given.delivered(order));
  if (Object.hasOwn(NO_RESULT, String(result))) return NO_RESULT[result];
  return result === 'passed' && after === before ? null : 'could-not-check';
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
    now: () => ({ said, isWorkOver: isLast && !hasLost && atWork.size === 0 }),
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

  function follow({ kind, worker, question }, text) {
    if (worker) {
      if (runOf.get(worker.id) < worker.run) questions.closeOf(worker.id);
      runOf.set(worker.id, worker.run);
    }
    if (kind === 'question') questions.ask(question, worker, text);
    // The person answered: that says nothing of who is at work.
    if (kind === 'question-closed') { questions.close(question.id); return; }
    if (kind === 'worker-ended') { questions.closeOf(worker.id); silence.forget(worker.id); }
    silence.hear(ALL);
    if (worker && kind !== 'worker-ended' && kind !== 'handoff') silence.hear(worker.id);
  }
  return {
    send,
    isEarlier: (worker) => worker !== undefined && runOf.get(worker.id) > worker.run,
    publish(news, text) { follow(news, text); send(news); },
    leaveOut() { seq += 1; },
    hear: () => silence.hear(ALL),
    end() { isOver = true; silence.end(); },
  };
}

/** What a program says before its start has answered, in order. The end of the run is kept beyond the most. */
function createHeld() {
  const first = [];
  let [beyond, end] = [0, null];
  return {
    keep(raw, about) {
      if (first.length < MOST_HELD) first.push([raw, about]);
      else if (end === null && readNews(raw)?.kind === 'run-ended') end = raw;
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

/** One run, from the order to the last event. `take` is what the program says things with, `onGone` frees its task. */
function createRun({ runId, order, before, given, tell, isAsked, onGone }) {
  const { note } = given;
  const [questions, claim] = [createQuestions(), createClaim()];
  const voice = createVoice({ runId, order, given, tell, questions });
  /** `gone` when the program said its last word, `over` when that was told. */
  let [isGone, isOver] = [false, false];
  const { promise: gone, resolve: leave } = Promise.withResolvers();
  let held = createHeld();

  const leaveOut = () => { claim.loses(); voice.leaveOut(); note('news-refused'); };
  const drop = () => { isOver = true; held = null; questions.end(); voice.end(); };
  /** The program is gone: only now can nothing change any more, so only now is it looked at how the phase ended. */
  async function endRun(news) {
    isGone = true;
    leave();
    questions.end();
    const ending = endingOf(await causeOf({ given, order, before }, claim, news.ended));
    voice.send(ending);
    drop();
    onGone();
    voice.send(news);
  }
  function take(raw, about) {
    const news = readNews(raw);
    // Before the start has answered, and of a run that was given up, one thing counts at once: that its program is gone.
    if ((held || isOver) && news?.kind === 'run-ended') onGone();
    if (isGone || isOver) { note('news-too-late'); return; }
    if (held) { held.keep(raw, about); return; }
    // Only the port says that nobody was heard, and an id that was used is not a new question.
    if (news === null || news.kind === 'quiet' || (news.kind === 'question' && isAsked(news.question.id))) leaveOut();
    else if (voice.isEarlier(news.worker)) note('earlier-run');
    else if (news.kind === 'question-closed' && questions.isClosed(news.question.id)) note('question-unknown');
    else if (news.kind === 'phase-ended') { claim.says(news.status, questions.areUp()); voice.hear(); } else if (news.kind === 'run-ended') endRun(news);
    else {
      claim.follow(news);
      voice.publish(named(news, order, note), news.kind === 'question' ? readQuestion(news, about) : null);
    }
  }
  /** An answer was given, or came too late: the hand goes down, also when the program does not say so. */
  function lower(id) {
    if (!isOver && !questions.isClosed(id)) voice.publish({ kind: 'question-closed', question: Object.freeze({ id, about: questions.aboutOf(id) }) });
  }
  function open() {
    const early = held;
    held = null;
    voice.hear();
    early.say(take, leaveOut);
  }
  return { questions, take, lower, drop, open, gone, isGone: () => isGone };
}

const no = (reason) => Object.freeze({ state: 'no', reason: REASONS.includes(reason) ? reason : 'failed' });

/** What an answer to the start is for the hold. One that cannot be read may have begun something. */
function holdNewsOf(state) {
  if (state === 'started') return state;
  return state === 'no' ? 'refused' : 'failed';
}

/** Starts phases, one at a time for a task (holds.mjs). `runs` are those that go on, by their id. */
function starter({ given, runs, tell }) {
  const { program, newId, approved, note, clock } = given;
  let holds = NO_HOLDS;
  const step = (runId, news) => { holds = moved(holds, runId, news); return stateOf(holds, runId); };
  const isAsked = (id) => [...runs.values()].some(({ questions }) => questions.has(id));
  const stop = (runId) => Promise.resolve().then(() => program.stop(runId, 'now')).catch(() => { note('program-failed'); throw new Error('not stopped'); });

  /** What the program answers to the start, in time or not. Whatever began and is waited for by nobody has to go. */
  async function ask(run, runId, order) {
    const answer = await Promise.resolve().then(() => program.start({ runId, order, say: run.take })).catch(() => { note('program-failed'); return null; });
    const state = step(runId, holdNewsOf(answer?.state));
    if (state === 'leaving' || (state === 'free' && answer?.state === 'started')) stop(runId).then(() => step(runId, 'stopped'), () => {});
    return answer;
  }
  /** Too late: this stop frees nothing, because the start is still open and can begin after it. */
  function giveUp(runId) {
    note('program-late');
    if (step(runId, 'late') === 'late') stop(runId).catch(() => {});
    return null;
  }
  async function begin(order, runId) {
    const refuse = (reason) => { step(runId, 'refused'); return no(reason); };
    const stays = BRANCH_STAYS.includes(order.phase);
    const before = stays ? await branchOf(given, order) : null;
    // Without it nobody could say at the end that the branch is the same.
    if (stays && before === null) return refuse('failed');
    const isApproved = BEFORE_APPROVAL.includes(order.phase) || (order.approval !== null && (await answerOf(given, () => approved(order))) === true);
    if (!isApproved) return refuse('not-approved');
    const run = createRun({ runId, order, before, given, tell, isAsked, onGone: () => { runs.delete(runId); step(runId, 'gone'); } });
    const answer = await inTime(clock, LONGEST_START_MS, () => ask(run, runId, order), () => giveUp(runId));
    if (answer?.state !== 'started') { run.drop(); return no(answer?.reason); }
    runs.set(runId, run);
    run.open();
    return Object.freeze({ state: 'started', runId });
  }
  return async (raw) => {
    const order = readOrder(raw);
    if (order === null) return no('failed');
    if (isHeld(holds, order.taskId)) return no('running');
    const runId = newId();
    holds = hold(holds, { runId, taskId: order.taskId });
    return begin(order, runId);
  };
}

/** Who listens. An event that a listener causes waits until everybody has heard the one before. */
function createNews(note) {
  const listeners = new Set();
  const waiting = [];
  let telling = false;
  const tellOne = (event) => { for (const listener of [...listeners]) try { listener(event); } catch { note('listener-failed'); } };
  return {
    tell(event) {
      waiting.push(event);
      if (telling) return;
      telling = true;
      while (waiting.length > 0) tellOne(waiting.shift());
      telling = false;
    },
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}

/**
 * The engine in front of `program`. What it needs from the computer is given:
 *   clock       { now(), after(ms, act) }: the time in milliseconds, and a timer; `after` gives back what cancels it
 *   newId()     the id of a run, never the same twice
 *   approved(order)    whether the approval holds now: only `true` is a yes
 *   delivered(order)   how the result of the phase is: 'passed', 'missing', 'invalid' or 'blocked'
 *   branchNow(order)   a text that is another one whenever the commit or a file of the branch is another, new files too;
 *               for the two phases of an analysis without the folder of that analysis
 *   note(name)  one of NOTES
 */
export function createEngine(given) {
  const { program, note, clock } = given;
  const { tell, subscribe } = createNews(note);
  const runs = new Map();
  const askedIn = (questionId) => [...runs.values()].find(({ questions }) => questions.isOpen(questionId));

  return Object.freeze({
    check: async (project) => readCheck(await askProgram(given, LONGEST_CHECK_MS, () => program.check(project))),
    start: starter({ given, runs, tell }),
    question: async (questionId) => askedIn(questionId)?.questions.textOf(questionId) ?? null,
    async answer(questionId, raw) {
      const run = askedIn(questionId);
      if (!run) return 'too-late';
      const reply = readReply(run.questions.textOf(questionId), raw);
      if (reply === null) throw new TypeError('this reply does not fit the question');
      run.questions.answered(questionId);
      const said = await askProgram(given, LONGEST_STOP_MS, () => program.answer(questionId, reply), ['taken', 'too-late']);
      run.lower(questionId);
      return said;
    },
    async tell(runId, text) {
      if (runs.get(runId)?.isGone() !== false) return 'over';
      return askProgram(given, LONGEST_STOP_MS, () => program.tell(runId, text), ['taken', 'over']);
    },
    /**
     * `stopped` is said by the end of the run, never by the program's answer to the request. It fails when the program
     * says that it could not: the person must not believe that it did.
     */
    async stop(runId, when) {
      if (!STOPS.includes(when)) throw new TypeError(`a run stops ${STOPS.join(' or ')}`);
      const run = runs.get(runId);
      if (!run) return 'over';
      const gone = run.gone.then(() => 'stopped');
      if (run.isGone()) return gone;
      const request = async () => { await program.stop(runId, when); return when === 'now' ? gone : 'asked'; };
      return inTime(clock, LONGEST_STOP_MS, () => Promise.race([gone, request()]), () => { note('program-late'); return 'not-known'; });
    },
    subscribe,
  });
}
