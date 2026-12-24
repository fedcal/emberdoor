// Instances for the contracts of the owned disciplines (ROADMAP M93), in the format of contracts.test.mjs.

const without = (obj, key) => Object.fromEntries(Object.entries(obj).filter(([k]) => k !== key));
const head = (schema) => ({ schema, producedBy: 'test-agent' });

const approach = (name, chosen) => ({ name, tradeoffs: 'simple, no progress bar', chosen });
const DESIGN = {
  ...head('design.v1'), intent: 'Export a report as CSV', why: 'Accountants retype figures by hand',
  size: 'small', goals: ['one-click export'],
  approaches: [approach('stream rows', true), approach('background job', false)],
  draft: false,
  observedBehaviour: [{ behaviour: 'exports one page only', evidence: 'src/report.js:40', status: 'observed', mark: 'change' }],
  approval: { by: 'Project owner', at: '2026-12-24', contentHash: `sha256:${'a'.repeat(64)}`, branch: 'feat/csv', commit: '2222222' },
};

const TASK = {
  id: 't1', title: 'Write the CSV rows', status: 'todo', modelTier: 'light',
  files: { create: ['src/csv.js'], modify: [], test: ['test/csv.test.js'] },
  interfaces: { produces: [{ name: 'toCsv', signature: 'toCsv(rows): string' }] },
  steps: [
    { kind: 'test', description: 'quotes a field that holds a comma' },
    { kind: 'run', description: 'watch it fail', command: 'node --test', expected: '1 failing' },
  ],
};
const PLAN = {
  ...head('plan.v2'), goal: 'CSV export',
  reuseSearch: [{ query: 'grep -rn csv src', found: 'no writer exists', decision: 'build' }],
  tasks: [TASK],
};

const DEBUG = {
  ...head('debug.v1'), symptom: 'the login test fails with a 500',
  reproduction: { command: 'npm test -- auth', observed: '500 on POST /login' },
  hypotheses: [{ statement: 'the variable is unset under test', experiment: 'print it inside the test', result: 'confirmed' }],
  status: 'fixed', rootCause: 'the variable is read before it is set',
  regressionTest: { name: 'npm test -- auth', failedBeforeFix: true },
};

const FINDING = {
  ...head('finding.v1'), id: 'spec-2222222-1', severity: 'high', title: 'A comma breaks the row',
  summary: 'Fields are not quoted.', failureScenario: 'The name "Rossi, Mario" shifts every column.', confidence: 'high',
};
const REVIEW = {
  ...head('review.v2'), target: 'feat/csv', base: '1111111', head: '2222222', dimension: 'spec',
  author: { kind: 'reviewer', name: 'code-reviewer' },
  mergeVerdict: 'not-ready', findings: [FINDING], declinedToJudge: [{ id: '2222222-u1', what: 'load behaviour: no fixture' }],
  dispositions: {
    fixed: [{ findingId: FINDING.id, testName: 'quotes a field that holds a comma', decidedBy: 'agent' }],
    held: [{ findingId: '2222222-u2', evidence: 'load test: 200 ms at p95', decidedBy: 'human' }],
    deferred: [{ findingId: '2222222-2', reason: 'next release', decidedBy: 'agent' }],
    parked: [{ findingId: '2222222-u1', ruling: 'no load test here', decidedBy: 'human' }],
  },
  summary: 'One blocker, fixed.',
};

export const DISCIPLINE_VALID = { 'design.v1': DESIGN, 'plan.v2': PLAN, 'debug.v1': DEBUG, 'review.v2': REVIEW };

export const DISCIPLINE_INVALID = {
  'design.v1': [
    ['an approach without tradeoffs', () => ({ ...DESIGN, approaches: [without(approach('stream rows', true), 'tradeoffs')] }), 'tradeoffs'],
    ['no goals', () => ({ ...DESIGN, goals: [] }), 'goals'],
    ['a single approach', () => ({ ...DESIGN, approaches: [approach('stream rows', true)] }), 'approaches'],
    ['a draft flag that is not a boolean', () => ({ ...DESIGN, draft: 'yes' }), 'draft'],
    ['a mark outside keep, change, drop', () => ({ ...DESIGN, observedBehaviour: [{ ...DESIGN.observedBehaviour[0], mark: 'maybe' }] }), 'mark'],
    ['an approval that covers no content', () => ({ ...DESIGN, approval: without(DESIGN.approval, 'contentHash') }), 'contentHash'],
    ['a private address as approver', () => ({ ...DESIGN, approval: { ...DESIGN.approval, by: 'someone@example.invalid' } }), 'by'],
    ['observed behaviour presented as intent', () => ({ ...DESIGN, observedBehaviour: [{ behaviour: 'x', evidence: 'a.js:1', status: 'intended' }] }), 'status'],
  ],
  'plan.v2': [
    ['a task with no steps', () => ({ ...PLAN, tasks: [{ ...TASK, steps: [] }] }), 'steps'],
    ['a status outside the list', () => ({ ...PLAN, tasks: [{ ...TASK, status: 'started' }] }), 'status'],
    ['a model name as tier', () => ({ ...PLAN, tasks: [{ ...TASK, modelTier: 'opus' }] }), 'modelTier'],
    ['an empty command', () => ({ ...PLAN, tasks: [{ ...TASK, steps: [{ kind: 'run', description: 'x', command: '', expected: 'y' }] }] }), 'command'],
    ['no reuse search', () => (without(PLAN, 'reuseSearch')), 'reuseSearch'],
    ['a task with no test file list', () => ({ ...PLAN, tasks: [{ ...TASK, files: { create: [], modify: [] } }] }), 'test'],
  ],
  'debug.v1': [
    ['no hypothesis', () => ({ ...DEBUG, hypotheses: [] }), 'hypotheses'],
    ['a result outside the list', () => ({ ...DEBUG, hypotheses: [{ ...DEBUG.hypotheses[0], result: 'likely' }] }), 'result'],
    ['an empty root cause', () => ({ ...DEBUG, rootCause: '' }), 'rootCause'],
    ['a status outside the list', () => ({ ...DEBUG, status: 'patched' }), 'status'],
    ['no reproduction', () => (without(DEBUG, 'reproduction')), 'reproduction'],
  ],
  'review.v2': [
    ['no author', () => (without(REVIEW, 'author')), 'author'],
    ['an author of an unknown kind', () => ({ ...REVIEW, author: { kind: 'bot', name: 'x' } }), 'kind'],
    ['a private address as author', () => ({ ...REVIEW, author: { kind: 'person', name: 'someone@example.invalid' } }), 'name'],
    ['an unjudged item without an id', () => ({ ...REVIEW, declinedToJudge: [{ what: 'load' }] }), 'id'],
    ['no mergeVerdict', () => (without(REVIEW, 'mergeVerdict')), 'mergeVerdict'],
    ['a decider that is neither human nor agent', () => ({ ...REVIEW, dispositions: { held: [{ findingId: 'u1', evidence: 'x', decidedBy: 'bot' }] } }), 'decidedBy'],
    ['held without evidence', () => ({ ...REVIEW, dispositions: { held: [{ findingId: 'u1' }] } }), 'evidence'],
    ['fixed without a test name', () => ({ ...REVIEW, dispositions: { fixed: [{ findingId: FINDING.id }] } }), 'testName'],
    ['rejected without evidence', () => ({ ...REVIEW, dispositions: { rejected: [{ findingId: FINDING.id }] } }), 'evidence'],
    ['a parked finding without a decider', () => ({ ...REVIEW, dispositions: { parked: [{ findingId: FINDING.id, ruling: 'x' }] } }), 'decidedBy'],
    ['a finding that is not finding.v1', () => ({ ...REVIEW, findings: [without(FINDING, 'failureScenario')] }), 'failureScenario'],
  ],
};
