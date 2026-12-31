/**
 * The engine that does the work, as everything else in the app knows it: `TaskEngine`, interface 3 of
 * docs/requirements/app-tasks-interfaces.md. Nothing outside src/computer/engine/ knows which program is behind it.
 *
 *   check(project)          what is there, without starting a model
 *   start(order)            one phase of one task: { state: 'started', runId } or { state: 'no', reason }
 *   question(id)            what an open question is about, with its `print`, or null
 *   answer(id, reply)       to one question, once: 'taken', 'too-late' or 'not-known'. A yes or a choice gives back, as
 *                           `shown`, the `print` that came with the text which the person had on the screen
 *   tell(runId, text)       to the whole team: 'taken', 'over' or 'not-known'
 *   stop(runId, when)       'now' or 'after-this-phase'; answers 'stopped' when the run is over, 'asked' when it will stop
 *                           after the phase, 'over' when there was nothing to stop, and 'not-known' after ten seconds
 *   holds()                 every folder in which a program is at work, or may be. Null where nobody knows which folder, task,
 *                           phase or time it is; one with a folder that is null is in the way of every start
 *   release(folder, { runId, by, at })   frees a folder that may still be at work, after a person has confirmed it:
 *                           'released', 'free', 'running' or 'other-run'. It writes nothing: who calls writes first
 *   subscribe(listener)     the events of every run, and `holds-changed`, which is of no run: `holds()` answers another
 *                           thing now. Gives back what ends it
 *
 * `createEngine` puts what must hold for any program in front of one. A `program` has `check`, `start`, `answer`, `tell`
 * and `stop`, and two of its own: `left()`, the runs of an earlier start of the app that may still be there, and
 * `forget(runId)`, after which `left` does not name that run again. Its `start` gets { runId, order, say } and answers
 * { state: 'started' } or { state: 'no', reason }, and it says what happens with `say(news, about)`: an event without its
 * run, number, time and cause, and for a question what it is about. The rest is done here (starts.mjs begins a phase and
 * holds its folder, run.mjs follows it):
 *   the approval, and then the results that are there already, are looked at just before the program is asked to start;
 *   the events are numbered, and one that is refused leaves its number out, so who listens knows that something was lost;
 *   news of an earlier run of a worker counts as nothing, and an agent outside the team of the order loses its name;
 *   sixty seconds without news are told as `quiet`, of one worker or, without a worker, of everybody;
 *   `phase-ended` is told once, just before `run-ended`: until then the program can go on, so what it says of the end of
 *     its phase is kept, and the worst counts when it says it more than once. `causeOf` decides how the phase ended;
 *   a question takes one answer, and only one that fits it;
 *   no call to the program waits for ever.
 * A program must say `run-ended` when it is gone: until then, or until a stop has settled, its folder is held.
 */
import { readCheck } from './events.mjs';
import { inTime, LONGEST_CHECK_MS, LONGEST_STOP_MS } from './run.mjs';
import { createStarts } from './starts.mjs';

export { LONGEST_CHECK_MS, LONGEST_STOP_MS, MOST_HELD } from './run.mjs';
export { LONGEST_START_MS, REASONS } from './starts.mjs';
export const ENGINE_PARTS = Object.freeze(['check', 'start', 'question', 'answer', 'tell', 'stop', 'holds', 'heldNow', 'release', 'subscribe']);
export const STOPS = Object.freeze(['now', 'after-this-phase']);
/** What the port tells `note`: names only, for the log and to be counted. */
export const NOTES = Object.freeze(['news-refused', 'news-too-late', 'earlier-run', 'agent-not-in-team', 'question-unknown', 'check-failed', 'listener-failed', 'program-failed', 'program-late', 'left-unreadable', 'run-id-repeated']);

/** What the program answers when that is one of `known`. One that fails, or does not answer in time, has said nothing that can be told. */
async function askProgram({ clock, note }, ms, work, known) {
  const answer = await inTime(clock, ms, work, () => { note('program-late'); return null; }).catch(() => { note('program-failed'); return null; });
  return known === undefined || known.includes(answer) ? answer : 'not-known';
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
 *   newId()     the id of a run, never the same twice, not even after a restart: one that repeats starts nothing
 *   print(text) the SHA-256 of a text, as 64 hexadecimal digits, at once
 *   approved(order)    whether the approval holds now: only `true` is a yes, and `platform-not-read` is why nobody can say
 *   resultsNow(order)  a text that is another one whenever a commit, a document or a handoff of the phase is another
 *   delivered(order, before, runId)   how the result of the phase is: 'passed', 'missing', 'invalid' or 'blocked'. `before`
 *               is what `resultsNow` said before the start: what was there already is 'missing', and so is what does not
 *               name `runId`, because a run that was given up can still write
 *   branchNow(order)   a text that is another one whenever the commit or a file of the branch is another, new files too;
 *               for the two phases of an analysis without the folder of that analysis
 *   note(name)  one of NOTES
 */
export function createEngine(given) {
  const { program, note } = given;
  const { tell, subscribe } = createNews(note);
  const runs = new Map();
  const starts = createStarts({ given, runs, tell });
  const askedIn = (questionId) => [...runs.values()].find(({ questions }) => questions.isOpen(questionId));

  return Object.freeze({
    check: async (project) => readCheck(await askProgram(given, LONGEST_CHECK_MS, () => program.check(project))),
    start: starts.start,
    question: async (questionId) => askedIn(questionId)?.questions.read(questionId) ?? null,
    async answer(questionId, raw) {
      const run = askedIn(questionId);
      if (!run) return 'too-late';
      const reply = run.questions.replyTo(questionId, raw);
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
    async stop(runId, when) {
      if (!STOPS.includes(when)) throw new TypeError(`a run stops ${STOPS.join(' or ')}`);
      return starts.stop(runId, when);
    },
    holds: starts.holds,
    heldNow: starts.heldNow,
    release: starts.release,
    subscribe,
  });
}
