/**
 * The steps of a task, and which one each state of the framework is: the table of interface 1.3
 * (docs/requirements/app-tasks-interfaces.md). Only data; the rule that reads it is step-of.mjs.
 */

/** From the first to the last. "Earlier" means nearer to the beginning of this list. */
export const LINE = Object.freeze(['to-do', 'in-analysis', 'analysis-ready', 'in-development', 'ready-to-merge', 'merged', 'to-try', 'ready-for-production', 'going-out', 'done']);
/** Not on the line: a task can stop anywhere before its merge. */
export const HALTS = Object.freeze(['stopped', 'cancelled']);
export const STEPS = Object.freeze([...LINE, ...HALTS]);

/** What the strip draws: seven places for ten steps. */
export const STATIONS = Object.freeze([
  ['to-do', ['to-do']], ['analysis', ['in-analysis', 'analysis-ready']], ['development', ['in-development']], ['merge', ['ready-to-merge', 'merged']],
  ['trial', ['to-try']], ['production', ['ready-for-production', 'going-out']], ['done', ['done']],
].map(([id, steps]) => Object.freeze({ id, steps: Object.freeze(steps) })));

/**
 * One state: its step; whose turn it is (`assignee`, `person` for whoever may, or the answer itself); the part whose
 * panel does what comes next, or null; and the reason, a text `task.why.<name>`.
 */
const state = (step, turn, action, why, at = null) => Object.freeze({ step, turn, action, why, at });

/** Every state of a task and of a release. The names of the two do not meet. */
export const STATES = Object.freeze({
  planned: state('to-do', 'assignee', 'analysis', 'planned'),
  in_analysis: state('in-analysis', 'assignee', 'analysis', 'drafting'),
  analysis_ready: state('analysis-ready', 'person', 'analysisApproval', 'to-approve'),
  assigned: state('in-development', 'assignee', 'result', 'to-develop'),
  in_development: state('in-development', 'assignee', 'result', 'developing'),
  in_verification: state('in-development', 'platform', 'result', 'checking'),
  dev_queued: state('in-development', 'platform', 'result', 'checking'),
  in_functional_test: state('in-development', 'platform', 'result', 'checking'),
  mergeable: state('ready-to-merge', 'person', 'taskMerge', 'mergeable'),
  merged: state('merged', 'person', 'taskPublish', 'merged'),
  /** Its step is that of its release. This is what is left when nobody could read the release. */
  in_release: state('merged', 'not-known', null, 'in-release'),
  delivered: state('done', 'nobody', null, 'delivered'),
  replaced: state('done', 'nobody', null, 'replaced'),
  blocked: state('stopped', 'assignee', 'taskBack', 'blocked'),
  cancelled: state('cancelled', 'nobody', null, 'cancelled'),

  cut: state('merged', 'person', 'taskPublish', 'merged'),
  in_acceptance: state('to-try', 'person', 'trial', 'to-try'),
  accepted: state('ready-for-production', 'person', 'production', 'accepted'),
  awaiting_approval: state('ready-for-production', 'person', 'production', 'accepted'),
  approval_expired: state('ready-for-production', 'person', 'production', 'expired'),
  deploying: state('going-out', 'platform', null, 'going-out'),
  verifying: state('going-out', 'platform', null, 'going-out'),
  live: state('done', 'nobody', null, 'delivered'),
  rolling_back: state('going-out', 'platform', null, 'rolling-back'),
  rolled_back: state('merged', 'person', 'taskPublish', 'no-release'),
  rollback_failed: state('stopped', 'person', 'production', 'rollback-failed', 'going-out'),
  rejected: state('in-development', 'assignee', 'result', 'rejected'),
  superseded: state('merged', 'person', 'taskPublish', 'no-release'),
});

const phase = (step, panel) => Object.freeze({ step, panel });
/** The phases of a run (interface 3), and the part that has its questions. */
export const PHASES = Object.freeze({
  draft: phase('to-do', 'taskDraft'),
  analysis: phase('in-analysis', 'analysisRun'),
  'analysis-changes': phase('in-analysis', 'analysisRun'),
  tests: phase('in-development', 'devRun'),
  code: phase('in-development', 'devRun'),
  documents: phase('in-development', 'devRun'),
  checks: phase('in-development', 'devRun'),
  changes: phase('in-development', 'devRun'),
  'prepare-release': phase('in-development', 'devRun'),
});

/** The main button of these only opens something to read, so it is there for whoever looks. */
export const TO_READ = Object.freeze({ 'in-analysis': 'analysis', 'in-development': 'result' });
/** A task that nobody has yet, and two sides that say different things. */
export const TAKE = 'taskTake';
export const SYNC = 'taskSync';
/** Where the analysis is answered, and where an answer is taken back. */
export const APPROVE = 'analysisApproval';

/**
 * What must be known before an action is offered: `there` are facts that must be there, `read` are facts that may be
 * absent, but not because nobody could read them. The word of a platform is a card that somebody moved: from the merge on
 * it takes the framework's own record as well. Whatever sends the task on also takes the answers: one that could
 * not be read may be a withdrawal. An action that is not here needs nothing more than its step.
 *
 * Before the merge the work goes on when the delivery record was not read, and the page says so (the maintainer, 31 December
 * 2026). To bring two sides together it is one of the two. From the merge on it has to be there, and `stepOf` also holds back
 * what the platform did not confirm.
 */
export const NEEDS = Object.freeze(Object.fromEntries(Object.entries({
  analysis: { read: ['analysis'] },
  [APPROVE]: { there: ['analysis', 'approvals', 'text'], read: ['run'] },
  [SYNC]: { read: ['analysis', 'approvals', 'delivery', 'mapped', 'run'] },
  taskMerge: { there: ['delivery'], read: ['analysis', 'approvals', 'mapped', 'run'] },
  taskPublish: { there: ['delivery'], read: ['approvals', 'run'] },
  trial: { there: ['delivery'], read: ['approvals'] },
  production: { there: ['delivery'], read: ['approvals'] },
  taskBack: { read: ['approvals'] },
}).map(([action, { there = [], read = [] }]) => [action, Object.freeze({ there: Object.freeze(there), read: Object.freeze(read) })])));

/** Every part that can be the main button. Each has the word of it, `<id>.next`. */
export const ACTIONS = Object.freeze([...new Set([TAKE, SYNC, ...Object.values(STATES).map(({ action }) => action), ...Object.values(PHASES).map(({ panel }) => panel)])].filter(Boolean));
