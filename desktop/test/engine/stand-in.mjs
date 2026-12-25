/**
 * An engine without a model: it replays a run of runs.mjs through the app's own port (src/core/engine/port.mjs), so what
 * numbers the events, says that nobody was heard and refuses what is malformed is the code that the real one will use.
 *
 *   const { engine, clock } = createStandIn({ run: QUESTIONS });
 *   engine.subscribe(listener); await engine.start(ORDER); await clock.advance(5_000);
 *
 * Nothing happens until the clock moves. It never starts a program, reads a file or waits for real time.
 */
import { createHash } from 'node:crypto';
import { createEngine } from '../../src/core/engine/port.mjs';
import { handClock } from './clock.mjs';
import { ANALYSIS, TEAM } from './runs.mjs';

/** What `createEngine` asks for as `print`. */
export const print = (text) => createHash('sha256').update(text).digest('hex');
/** A listener that hears the events of runs only, and not that the holds have changed. */
export const ofRuns = (listener) => (event) => { if (event.kind !== 'holds-changed') listener(event); };
/** Answers as a page does: it reads the question, and gives back the print that came with it. `yes` is one of YES. */
export async function agree(engine, id, yes) {
  const question = await engine.question(id);
  return engine.answer(id, { ...yes, shown: question?.print });
}

/** An order that is right: the example of the interface, with an approval that holds and the team of the runs. */
export const ORDER = Object.freeze({
  taskId: 'jira:example.atlassian.net/PRE#PRE-70', phase: 'code', folder: '/Users/example/work/orders-pre-70', team: TEAM,
  materials: [{ what: 'docs/tasks/PRE-70/analisi.md', outside: false }, { what: 'text of the task', outside: true }],
  approval: 'docs/tasks/PRE-70/approvals/1.json', resume: null, limitUsd: null,
});
const READY = Object.freeze({ program: 'ok', signedIn: 'ok', plugins: 'ok', version: '2.1.358' });

const STOPPED = Object.freeze({ kind: 'run-ended', ended: 'stopped' });

/** Plays the list of one run. `stopping` is set by a stop at the end of the phase. */
function player({ run, say, clock, onOver }) {
  let left = run;
  let played = 0;
  let stopping = false;
  let cancel = null;
  /** The hands that are up, by the id of the question. */
  const up = new Map();
  const pause = () => { cancel?.(); cancel = null; };
  const last = (news) => { pause(); left = []; up.clear(); onOver(); say(news); };

  function play({ news, about, no }) {
    if (news?.kind === 'run-ended' && news.ended) return last(news);
    if (news?.kind === 'question' && news.question?.id) up.set(news.question.id, { question: news.question, no });
    say(news, about);
    return news?.kind === 'phase-ended' && stopping ? last(STOPPED) : next();
  }
  function next() {
    const one = left[played];
    if (one && cancel === null && (up.size === 0 || one.meanwhile)) cancel = clock.after(one.after, () => { cancel = null; played += 1; play(one); });
  }
  return {
    next,
    waitsFor: (id) => up.has(id),
    answer(id, { allow }) {
      const { question, no } = up.get(id);
      up.delete(id);
      if (allow === false && no) { pause(); left = no; played = 0; }
      say({ kind: 'question-closed', question });
      next();
    },
    stop(when) {
      if (when === 'after-this-phase') { stopping = true; return; }
      say({ kind: 'phase-ended', status: 'stopped' });
      last(STOPPED);
    },
  };
}

/** The other side of the port, as src/computer/engine/ will have it. `calls` is what it was asked, in order. */
function replaying({ run, refuses, ready, left, clock, calls }) {
  const open = new Map();
  const noted = (name, ...given) => calls.push(Object.freeze([name, ...given]));
  return {
    async check(project) { noted('check', project); return ready; },
    async start({ runId, order, say }) {
      noted('start', runId, order);
      if (refuses) return { state: 'no', reason: refuses };
      const one = player({ run, say, clock, onOver: () => open.delete(runId) });
      open.set(runId, one);
      one.next();
      return { state: 'started' };
    },
    async answer(questionId, reply) {
      noted('answer', questionId, reply);
      const one = [...open.values()].find((each) => each.waitsFor(questionId));
      one?.answer(questionId, reply);
      return one ? 'taken' : 'too-late';
    },
    async tell(runId, text) { noted('tell', runId, text); return open.has(runId) ? 'taken' : 'over'; },
    async stop(runId, when) { noted('stop', runId, when); open.get(runId)?.stop(when); },
    async left() { return left; },
    async forget(runId) { noted('forget', runId); },
  };
}

/**
 * `run` what is replayed; `ready` what `check` answers; `refuses` a reason, for a start that does not happen;
 * `left` the holds of an earlier start of the app; `approved`, `resultsNow`, `delivered` and `branchNow` stand for what the
 * app gives to the port to look with.
 * Gives back the engine, its clock, `calls`, and `notes`, the names of what the port could not use.
 */
export function createStandIn({
  run = ANALYSIS, ready = READY, refuses = null, left = [], clock = handClock(),
  approved = async () => true, resultsNow = async () => 'none', delivered = async () => 'passed', branchNow = async () => 'commit-1',
} = {}) {
  const calls = [];
  const notes = [];
  let made = 0;
  const program = replaying({ run, refuses, ready, left, clock, calls });
  const newId = () => { made += 1; return `r-${made}`; };
  const engine = createEngine({ program, clock, newId, print, approved, resultsNow, delivered, branchNow, note: (name) => notes.push(name) });
  return Object.freeze({ engine, clock, calls, notes });
}
