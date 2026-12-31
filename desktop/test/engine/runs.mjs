/**
 * Whole runs for the stand-in to replay: written by hand, with invented names, never recorded from a real one.
 *
 * A run is a list of `{ after, news, about }`: the milliseconds since the one before, what the program says, and for a
 * question what it is about. A question stops the replay until every hand that is up was answered, but for what is marked
 * `meanwhile`; with `no`, a person who refuses gets that list in place of the rest.
 * A run whose list ends without `run-ended` is one that says nothing more.
 */
const step = (after, kind, more = {}) => Object.freeze({ after, news: Object.freeze({ kind, ...more }) });
const worker = (id, agent, parent = null, run = 1) => Object.freeze({ id, run, agent, parent });

export const ANALYST = worker('t-1', 'emberdoor-pmo:requirements-analyst');
export const ARCHITECT = worker('t-2', 'emberdoor-dev:solution-architect', 't-1');
const TESTER = worker('t-3', 'emberdoor-quality:test-strategist');
/** The analyst, resumed under the same id. */
const ANALYST_AGAIN = worker('t-1', 'emberdoor-pmo:requirements-analyst', null, 2);
/** Who may have a name in these runs: the team of the order. */
export const TEAM = Object.freeze([ANALYST.agent, ARCHITECT.agent, TESTER.agent, ...Array.from({ length: 7 }, (_, i) => `emberdoor-dev:trade-${i + 1}`)]);

/** Each piece of news says who the worker is in full, as the adapter for Claude Code does (claude-handoffs.checks.mjs). */
const who = (one) => ({ worker: one });
const start = (one, after = 1_000) => step(after, 'worker-started', { worker: one });
const uses = (one, tool, after = 2_000) => step(after, 'worker-busy', { ...who(one), tool });
const ends = (one, status, after = 3_000) => step(after, 'worker-ended', { ...who(one), status });
export const HANDOFF = '.emberdoor/blackboard/tasks/PRE-70/0001.json';
/** The tool of the plugin with which a document is delivered. */
export const WRITES = 'mcp__plugin_emberdoor-core_emberdoor__blackboard_write';
const RESULT = step(500, 'phase-ended', { status: 'completed' });
const FINISHED = step(100, 'run-ended', { ended: 'finished' });

/** An analysis from the first message to the last: two workers, a document that passes between them, a slow service. */
export const ANALYSIS = Object.freeze([
  step(500, 'ready'),
  start(ANALYST), uses(ANALYST, 'Read'), uses(ANALYST, 'Grep'),
  step(1_000, 'waiting-for-service'),
  uses(ANALYST, 'Write', 20_000), uses(ANALYST, WRITES), ends(ANALYST, 'completed'),
  step(200, 'handoff', { ...who(ANALYST), handoff: { file: HANDOFF, valid: true } }),
  start(ARCHITECT), uses(ARCHITECT, 'mcp__plugin_emberdoor-core_emberdoor__memory_search'), ends(ARCHITECT, 'completed'),
  RESULT, FINISHED,
]);

export const PERMISSION = Object.freeze({ about: 'permission', tool: 'Bash', lines: [{ name: 'command', text: 'npm test' }], whole: true });
export const CHOICE = Object.freeze({
  about: 'choice', whole: true,
  asks: [
    { key: 'a', text: 'Which export?', several: false, options: [{ key: 'csv', label: 'CSV', more: 'One line for each booking' }, { key: 'pdf', label: 'PDF', more: '' }] },
    { key: 'b', text: 'Which months?', several: true, options: [{ key: 'now', label: 'This one', more: '' }, { key: 'last', label: 'The last one', more: '' }] },
  ],
});
/** An answer that fits each of them, when it goes with the print of the question (`agree` in stand-in.mjs). */
export const YES = Object.freeze({ permission: { allow: true }, choice: { choices: { a: ['csv'], b: ['now', 'last'] } } });

const asks = (one, id, about, after = 1_000) => Object.freeze({ ...step(after, 'question', { ...who(one), tool: about === PERMISSION ? 'Bash' : 'AskUserQuestion', question: { id, about: about.about } }), about });
const orElse = (one, no) => Object.freeze({ ...one, no });
const REFUSED = Object.freeze([ends(ANALYST, 'stopped'), step(100, 'phase-ended', { status: 'failed' }), step(100, 'run-ended', { ended: 'refused' })]);

/** A raised hand for a permission, then one with choices. Each waits as long as the person does. */
export const QUESTIONS = Object.freeze([
  step(500, 'ready'), start(ANALYST),
  orElse(asks(ANALYST, 'q-1', PERMISSION), REFUSED), uses(ANALYST, 'Bash'),
  orElse(asks(ANALYST, 'q-2', CHOICE), REFUSED), uses(ANALYST, 'Write'), ends(ANALYST, 'completed'),
  RESULT, FINISHED,
]);

/** The program is gone while two workers were at work: nobody ever says how they ended. */
export const CRASH = Object.freeze([step(500, 'ready'), start(ANALYST), uses(ANALYST, 'Read'), start(ARCHITECT), step(4_000, 'run-ended', { ended: 'program-ended' })]);

/** The program is there and says nothing more. */
export const SILENCE = Object.freeze([step(500, 'ready'), start(ANALYST), uses(ANALYST, 'Bash')]);

const meanwhile = (one) => Object.freeze({ ...one, meanwhile: true });
/**
 * Closer to how Claude Code works, by its public pages (code.claude.com/docs/en/sub-agents and agent-sdk/typescript, read
 * on 2026-12-25), and still written by hand: workers go on in the background after the answer that started them, so the run
 * has a result before they end, and another after each report; two of them ask at the same time; the end of one is told
 * twice; and one that had ended is resumed under the same id, with an end of its first run that comes late. Only the last
 * result is the end of the phase.
 */
export const UNTIDY = Object.freeze([
  step(500, 'ready'), start(ANALYST), start(ARCHITECT, 10), start(TESTER, 10), RESULT,
  uses(ANALYST, 'Read'), uses(TESTER, 'Grep', 100),
  asks(ANALYST, 'q-1', PERMISSION, 500), meanwhile(uses(TESTER, 'Read')), meanwhile(asks(ARCHITECT, 'q-2', PERMISSION, 500)), meanwhile(uses(TESTER, 'Grep')),
  uses(ARCHITECT, 'Bash'), ends(ANALYST, 'completed'), RESULT,
  ends(TESTER, 'completed'), ends(TESTER, 'completed', 5), start(ANALYST_AGAIN), ends(ANALYST, 'completed', 5), uses(ANALYST_AGAIN, 'Edit'), uses(ANALYST_AGAIN, WRITES, 100), RESULT,
  ends(ARCHITECT, 'completed'), ends(ANALYST_AGAIN, 'completed'),
  step(200, 'handoff', { ...who(ANALYST_AGAIN), handoff: { file: HANDOFF, valid: true } }), RESULT, FINISHED,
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
    RESULT, FINISHED,
  ]);
}
