/**
 * Whole runs for the stand-in to replay: written by hand, with invented names, never recorded from a real one.
 *
 * A run is a list of `{ after, news }`: the milliseconds since the one before, and what the program says. A question
 * stops the replay until every hand that is up was answered, but for what is marked `meanwhile`; with `no`, a person who
 * refuses gets that list in place of the rest.
 * A run whose list ends without `run-ended` is one that says nothing more.
 */
const step = (after, kind, more = {}) => Object.freeze({ after, news: Object.freeze({ kind, ...more }) });
const worker = (id, agent, parent = null) => Object.freeze({ id, agent, parent });

export const ANALYST = worker('t-1', 'emberdoor-pmo:requirements-analyst');
export const ARCHITECT = worker('t-2', 'emberdoor-dev:solution-architect', 't-1');
const start = (one, after = 1_000) => step(after, 'worker-started', { worker: one });
const uses = (one, tool, after = 2_000) => step(after, 'worker-busy', { worker: { id: one.id }, tool });
const ends = (one, status, after = 3_000) => step(after, 'worker-ended', { worker: { id: one.id }, status });
export const HANDOFF = '.emberdoor/blackboard/PRE-70/requirements-analyst.json';

/** An analysis from the first message to the last: two workers, a document that passes between them, a slow service. */
export const ANALYSIS = Object.freeze([
  step(500, 'ready'),
  start(ANALYST), uses(ANALYST, 'Read'), uses(ANALYST, 'Grep'),
  step(1_000, 'waiting-for-service'),
  uses(ANALYST, 'Write', 20_000), ends(ANALYST, 'completed'),
  step(200, 'handoff', { worker: { id: ANALYST.id }, handoff: { file: HANDOFF, valid: true } }),
  start(ARCHITECT), uses(ARCHITECT, 'mcp__plugin_emberdoor-core_emberdoor__memory_search'), ends(ARCHITECT, 'completed'),
  step(500, 'phase-ended', { status: 'completed' }),
  step(100, 'run-ended', { ended: 'finished' }),
]);

const asks = (id, about, no) => Object.freeze({ ...step(1_000, 'question', { worker: { id: ANALYST.id }, tool: about === 'permission' ? 'Bash' : 'AskUserQuestion', question: { id, about } }), no });
const REFUSED = Object.freeze([ends(ANALYST, 'stopped'), step(100, 'phase-ended', { status: 'failed' }), step(100, 'run-ended', { ended: 'refused' })]);

/** A raised hand for a permission, then one with choices. Each waits as long as the person does. */
export const QUESTIONS = Object.freeze([
  step(500, 'ready'), start(ANALYST),
  asks('q-1', 'permission', REFUSED), uses(ANALYST, 'Bash'),
  asks('q-2', 'choice', REFUSED), uses(ANALYST, 'Write'), ends(ANALYST, 'completed'),
  step(500, 'phase-ended', { status: 'completed' }), step(100, 'run-ended', { ended: 'finished' }),
]);

/** The program is gone while two workers were at work: nobody ever says how they ended. */
export const CRASH = Object.freeze([step(500, 'ready'), start(ANALYST), uses(ANALYST, 'Read'), start(ARCHITECT), step(4_000, 'run-ended', { ended: 'program-ended' })]);

/** The program is there and says nothing more. */
export const SILENCE = Object.freeze([step(500, 'ready'), start(ANALYST), uses(ANALYST, 'Bash')]);

const TESTER = worker('t-3', 'emberdoor-quality:test-strategist');
const meanwhile = (one) => Object.freeze({ ...one, meanwhile: true });
const wants = (one, id) => step(500, 'question', { worker: { id: one.id }, tool: 'Bash', question: { id, about: 'permission' } });
const RESULT = step(500, 'phase-ended', { status: 'completed' });

/**
 * Closer to how Claude Code works, by its public pages (code.claude.com/docs/en/sub-agents and agent-sdk/typescript, read
 * on 2026-12-25), and still written by hand: workers go on in the background after the answer that started them, so the run
 * has a result before they end, and another after each report; two of them ask at the same time; the end of one is told
 * twice; and one that had ended is resumed under the same id. Only the last result is the end of the phase.
 */
export const UNTIDY = Object.freeze([
  step(500, 'ready'), start(ANALYST), start(ARCHITECT, 10), start(TESTER, 10), RESULT,
  uses(ANALYST, 'Read'), uses(TESTER, 'Grep', 100),
  wants(ANALYST, 'q-1'), meanwhile(uses(TESTER, 'Read')), meanwhile(wants(ARCHITECT, 'q-2')), meanwhile(uses(TESTER, 'Grep')),
  uses(ARCHITECT, 'Bash'), ends(ANALYST, 'completed'), ends(ANALYST, 'completed', 5), RESULT,
  ends(TESTER, 'completed'), start(ANALYST), uses(ANALYST, 'Edit'), RESULT,
  ends(ARCHITECT, 'completed'), ends(ANALYST, 'completed'),
  step(200, 'handoff', { worker: { id: ANALYST.id }, handoff: { file: HANDOFF, valid: true } }), RESULT,
  step(100, 'run-ended', { ended: 'finished' }),
]);

/** The gates of Emberdoor did not load: the run is over before anybody sat down. */
export const NO_GATES = Object.freeze([step(500, 'run-ended', { ended: 'plugins-missing' })]);

/** A run of exactly `events` events with `workers` workers, who are heard in turn and all end. */
export function crowd({ workers = 40, events = 5_000 } = {}) {
  const everyone = Array.from({ length: workers }, (_, i) => worker(`t-${i + 1}`, `emberdoor-dev:trade-${(i % 7) + 1}`));
  const fixed = 1 + workers * 2 + 2;
  if (events < fixed) throw new RangeError(`${workers} workers need at least ${fixed} events`);
  return Object.freeze([
    step(100, 'ready'),
    ...everyone.map((one) => start(one, 10)),
    ...Array.from({ length: events - fixed }, (_, i) => uses(everyone[i % workers], ['Read', 'Edit', 'Bash'][i % 3], 100)),
    ...everyone.map((one) => ends(one, 'completed', 10)),
    step(10, 'phase-ended', { status: 'completed' }), step(10, 'run-ended', { ended: 'finished' }),
  ]);
}
