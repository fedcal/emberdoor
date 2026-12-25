/**
 * The engine that does the work, as everything else in the app knows it: `TaskEngine`, interface 3 of
 * docs/requirements/app-tasks-interfaces.md. Nothing outside src/computer/engine/ knows which program is behind it.
 *
 *   check(project)          what is there, without starting a model
 *   start(order)            one phase of one task: { state: 'started', runId } or { state: 'no', reason }
 *   answer(id, reply)       to one question, once: 'taken' or 'too-late'
 *   tell(runId, text)       to the whole team: 'taken' or 'over'
 *   stop(runId, when)       'now' or 'after-this-phase'
 *   subscribe(listener)     the events of every run; gives back what ends it
 *
 * `createEngine` puts what must hold for any program in front of one. A `program` has the same parts but `subscribe`:
 * its `start` gets { runId, order, say } and answers { state: 'started' } or { state: 'no', reason }, and it says what
 * happens with `say(news)`: an event without its run, number and time. The rest is done here:
 *   the approval is checked just before the program is asked to start;
 *   the events are numbered, and one that is refused leaves its number out, so who listens knows that something was lost;
 *   sixty seconds without news are told as `quiet`, of one worker or, without a worker, of everybody;
 *   `completed` is told of a phase only after its result was found;
 *   a phase that may not change the branch is `failed` when the branch is another at its end;
 *   a question takes one answer, and only one that fits it.
 * So a program says `phase-ended` only when nobody works on that phase any more.
 */
import { isInside, isName, isObject, isSilent, isTaskId, QUIET_AFTER_MS, readNews, timeOf, VERSION } from './events.mjs';

export const ENGINE_PARTS = Object.freeze(['check', 'start', 'answer', 'tell', 'stop', 'subscribe']);
export const PIECES = Object.freeze(['ok', 'missing', 'too-old', 'not-known']);
export const REASONS = Object.freeze(['switched-off', 'program-missing', 'too-old', 'signed-out', 'plugins-missing', 'mode', 'not-approved', 'running', 'declined', 'failed']);
export const PHASES = Object.freeze(['draft', 'analysis', 'analysis-changes', 'tests', 'code', 'documents', 'checks', 'changes', 'prepare-release']);
/** These may not change the branch: what was checked is what gets merged. */
const BRANCH_STAYS = Object.freeze(['draft', 'checks', 'prepare-release']);
export const STOPS = Object.freeze(['now', 'after-this-phase']);
/** What the port tells `note`: names only, for the log and to be counted. */
export const NOTES = Object.freeze(['news-refused', 'news-too-late', 'question-unknown', 'branch-changed', 'check-failed', 'listener-failed', 'program-failed']);

/** These make or change the analysis, so no approval of it can be asked for. */
const BEFORE_APPROVAL = Object.freeze(['draft', 'analysis', 'analysis-changes']);
/** A check that never answers must not hold a run for ever. */
export const LONGEST_CHECK_MS = 60_000;
const LEAST_USD = 0.01;
const ORDER_NEEDS = ['taskId', 'phase', 'folder', 'team', 'materials'];
const ORDER_FIELDS = [...ORDER_NEEDS, 'approval', 'resume', 'limitUsd'];

const sameKeys = (value, keys) => isObject(value) && Object.keys(value).toSorted().join() === keys.toSorted().join();
const isMaterial = (value) => sameKeys(value, ['what', 'outside']) && typeof value.what === 'string' && typeof value.outside === 'boolean';
const isFullPath = (value) => typeof value === 'string' && /^(?:\/|[A-Za-z]:[\\/]|\\\\)/.test(value);

/** An order as it is given to a program, or null when any part of it is not right. Nothing in it can be read as an option. */
export function readOrder(raw) {
  if (!isObject(raw) || ORDER_NEEDS.some((name) => !Object.hasOwn(raw, name)) || Object.keys(raw).some((name) => !ORDER_FIELDS.includes(name))) return null;
  const { taskId, phase, folder, team, materials, approval = null, resume = null, limitUsd = null } = raw;
  const right = isTaskId(taskId) && PHASES.includes(phase) && isFullPath(folder)
    && Array.isArray(team) && team.every(isName) && Array.isArray(materials) && materials.every(isMaterial)
    && (approval === null || isInside(approval)) && (resume === null || isName(resume)) && (limitUsd === null || (Number.isFinite(limitUsd) && limitUsd >= LEAST_USD));
  if (!right) return null;
  return Object.freeze({ taskId, phase, folder, team: Object.freeze([...team]), materials: Object.freeze(materials.map((one) => Object.freeze({ ...one }))), approval, resume, limitUsd });
}

/** The reply as it goes to the program, or null when it does not fit. A choice can be declined, never allowed. */
function readReply(about, raw) {
  if (sameKeys(raw, ['allow']) && typeof raw.allow === 'boolean' && (about === 'permission' || !raw.allow)) return Object.freeze({ allow: raw.allow });
  const chosen = about === 'choice' && sameKeys(raw, ['choices']) && isObject(raw.choices) && Object.keys(raw.choices).length > 0 && Object.values(raw.choices).every((one) => typeof one === 'string');
  return chosen ? Object.freeze({ choices: Object.freeze({ ...raw.choices }) }) : null;
}

/** What `work` answers; undefined when it fails or takes too long. */
const answerOf = ({ clock, note }, work) => new Promise((resolve) => {
  const give = (answer) => { cancel(); resolve(answer); };
  const lost = () => { note('check-failed'); give(undefined); };
  const cancel = clock.after(LONGEST_CHECK_MS, lost);
  Promise.resolve().then(work).then(give, lost);
});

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

/** The questions of one run. An id is used once: the answer to an earlier question can never fit a later one. */
function createQuestions() {
  const asked = new Map();
  const isOpen = (id) => asked.get(id)?.open === true;
  const change = (id, more) => asked.set(id, { ...asked.get(id), ...more });
  return {
    isOpen,
    has: (id) => asked.has(id),
    isClosed: (id) => asked.get(id)?.closed !== false,
    aboutOf: (id) => asked.get(id)?.about,
    workerOf: (id) => asked.get(id)?.worker,
    ask: ({ id, about }, worker) => asked.set(id, { about, worker, open: true, closed: false }),
    answered: (id) => change(id, { open: false }),
    close: (id) => change(id, { open: false, closed: true }),
    closeOf(worker) { for (const [id, one] of asked) if (one.worker?.id === worker) change(id, { open: false, closed: true }); },
  };
}

/** How the branch is now, or null when that cannot be said. */
async function branchOf(given, order) {
  const state = await answerOf(given, () => given.branchNow(order));
  return typeof state === 'string' && state !== '' ? state : null;
}

/** How a phase really ended. `before` is how the branch was, or null when the phase may change it. */
async function endingOf({ given, order, before }, said) {
  if (said === 'completed') {
    const found = await answerOf(given, () => given.delivered(order));
    if (found !== true) return found === false ? 'failed' : 'not-known';
  }
  if (before === null || said === 'failed') return said;
  const after = await branchOf(given, order);
  if (after === null) return 'not-known';
  if (after !== before) given.note('branch-changed');
  return after === before ? said : 'failed';
}

/** One run, from the order to the last event. `take` is what the program says things with. */
function createRun({ runId, order, before, given, tell, isAsked, onOver }) {
  const { clock, note } = given;
  const questions = createQuestions();
  let seq = 0;
  let over = false;
  /** What came before the program had started, or while a result is looked for. Null when nothing has to wait. */
  let held = [];

  const stamped = (news) => Object.freeze({ v: VERSION, runId, taskId: order.taskId, seq, at: timeOf(clock.now()), ...news });
  const send = (news) => { seq += 1; tell(stamped(news)); };
  const silence = listenFor(clock, (who) => send(who === ALL ? { kind: 'quiet' } : { kind: 'quiet', worker: Object.freeze({ id: who }) }));

  function follow({ kind, worker: named, question }) {
    const worker = named ?? (kind === 'question-closed' ? questions.workerOf(question.id) : undefined);
    if (kind === 'question') questions.ask(question, worker);
    if (kind === 'question-closed') questions.close(question.id);
    if (kind === 'worker-ended') { questions.closeOf(worker.id); silence.forget(worker.id); }
    if (kind === 'run-ended') { over = true; silence.end(); onOver(); return; }
    silence.hear(ALL);
    if (worker && kind !== 'worker-ended' && kind !== 'handoff') silence.hear(worker.id);
  }
  const publish = (news) => { follow(news); send(news); };

  function release() {
    const waiting = held;
    held = null;
    waiting.forEach(take);
  }
  async function endPhase(said) {
    held = [];
    publish({ kind: 'phase-ended', status: await endingOf({ given, order, before }, said) });
    release();
  }
  function take(raw) {
    if (over) { note('news-too-late'); return; }
    if (held) { held.push(raw); return; }
    const news = readNews(raw);
    // Only the port says that nobody was heard, and an id that was used is not a new question.
    if (news === null || news.kind === 'quiet' || (news.kind === 'question' && isAsked(news.question.id))) { seq += 1; note('news-refused'); return; }
    if (news.kind === 'question-closed' && questions.isClosed(news.question.id)) { note('question-unknown'); return; }
    if (news.kind === 'phase-ended' && (news.status === 'completed' || before !== null)) endPhase(news.status); else publish(news);
  }
  /** An answer was given, or came too late: the hand goes down, also when the program does not say so. */
  function lower(id) {
    if (!over && !questions.isClosed(id)) publish({ kind: 'question-closed', question: Object.freeze({ id, about: questions.aboutOf(id) }) });
  }
  return { questions, take, lower, open() { silence.hear(ALL); release(); } };
}

const no = (reason) => Object.freeze({ state: 'no', reason: REASONS.includes(reason) ? reason : 'failed' });

/** Starts phases, one at a time for a task. `runs` are those that go on, by their id. */
function starter({ given, runs, tell }) {
  const { program, newId, approved } = given;
  const taken = new Set();
  const isAsked = (id) => [...runs.values()].some(({ questions }) => questions.has(id));

  async function begin(order) {
    const stays = BRANCH_STAYS.includes(order.phase);
    const before = stays ? await branchOf(given, order) : null;
    // Without it nobody could say at the end that the branch is the same.
    if (stays && before === null) return no('failed');
    const isApproved = BEFORE_APPROVAL.includes(order.phase) || (order.approval !== null && (await answerOf(given, () => approved(order))) === true);
    if (!isApproved) return no('not-approved');
    const runId = newId();
    const run = createRun({ runId, order, before, given, tell, isAsked, onOver: () => { runs.delete(runId); taken.delete(order.taskId); } });
    const answer = await program.start({ runId, order, say: run.take });
    if (answer?.state !== 'started') return no(answer?.reason);
    runs.set(runId, run);
    run.open();
    return Object.freeze({ state: 'started', runId });
  }
  return async (raw) => {
    const order = readOrder(raw);
    if (order === null) return no('failed');
    if (taken.has(order.taskId)) return no('running');
    taken.add(order.taskId);
    const answer = await begin(order).catch(() => { given.note('program-failed'); return no('failed'); });
    if (answer.state === 'no') taken.delete(order.taskId);
    return answer;
  };
}

/** Only what is on the list, and a version only when it looks like one: the rest is not known, never fine. */
function readCheck(raw) {
  const piece = (name) => (PIECES.includes(raw?.[name]) ? raw[name] : 'not-known');
  const version = typeof raw?.version === 'string' && /^\d[0-9A-Za-z.+-]{0,63}$/.test(raw.version) ? raw.version : null;
  return Object.freeze({ program: piece('program'), signedIn: piece('signedIn'), plugins: piece('plugins'), version });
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
 *   approved(order), delivered(order)   whether the approval holds now, and whether the phase left a result that passes
 *               its check. Only `true` is a yes
 *   branchNow(order)   a text that is another one whenever the commit or a file of the branch is another, new files too
 *   note(name)  one of NOTES
 */
export function createEngine(given) {
  const { program, note } = given;
  const { tell, subscribe } = createNews(note);
  const runs = new Map();
  /** For what can only be `yes` or `no`: a program that fails has not said yes. */
  async function asked(work, other) {
    try { return await work(); } catch { note('program-failed'); return other; }
  }

  return Object.freeze({
    check: async (project) => readCheck(await asked(() => program.check(project), null)),
    start: starter({ given, runs, tell }),
    async answer(questionId, raw) {
      const run = [...runs.values()].find(({ questions }) => questions.isOpen(questionId));
      if (!run) return 'too-late';
      const reply = readReply(run.questions.aboutOf(questionId), raw);
      if (reply === null) throw new TypeError('this reply does not fit the question');
      run.questions.answered(questionId);
      const said = await asked(() => program.answer(questionId, reply), 'too-late');
      run.lower(questionId);
      return said === 'taken' ? 'taken' : 'too-late';
    },
    tell: async (runId, text) => (runs.has(runId) && (await asked(() => program.tell(runId, text), 'over')) === 'taken' ? 'taken' : 'over'),
    /** It fails when the program could not be stopped: the person must not believe that it was. */
    async stop(runId, when) {
      if (!STOPS.includes(when)) throw new TypeError(`a run stops ${STOPS.join(' or ')}`);
      if (runs.has(runId)) await program.stop(runId, when);
    },
    subscribe,
  });
}

/** With the switch off: every part is there, and nothing starts. */
export const switchedOff = () => Object.freeze({
  check: async () => readCheck(null),
  start: async () => no('switched-off'),
  answer: async () => 'too-late',
  tell: async () => 'over',
  stop: async () => {},
  subscribe: () => () => {},
});
