// Instances for the contracts of the desktop app's tasks, in the format of contracts.test.mjs. The first example of
// approval.v1, task-rules.v1, task-team.v1 and task-proofs.v1 is the one of docs/requirements/app-tasks-interfaces.md (1.2, 1.4, 1.5); task-contracts.test.mjs compares them.

const without = (obj, key) => Object.fromEntries(Object.entries(obj).filter(([k]) => k !== key));
const sha = (letter) => `sha256:${letter.repeat(64)}`;

/** The form proposed for the key of a task that lives only on this computer. */
export const LOCAL_KEY = 'LOCAL-t7kq4m';

export const ANALYSIS = {
  schema: 'approval.v1',
  subject: {
    kind: 'analysis', id: 'PRE-70', version: 2,
    document: 'sha256:2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae',
    task: 'sha256:fcde2b2edba56bf408601fb721fe9b5c338d10ee429ea04fae5511b68fbf8fb9',
  },
  answer: 'yes', by: { provider: 'github', accountId: '583231' }, ownWork: false,
  at: '2026-12-25T09:30:00Z', enforcement: 'stated',
};
export const TRIAL = {
  ...ANALYSIS,
  subject: { kind: 'trial', id: '2026.12.1', version: 1, commit: 'a'.repeat(40) },
  answer: 'no', ownWork: true, reason: 'The file is empty for February',
  points: [{ condition: 'C1', answer: 'yes' }, { condition: 'C2', answer: 'no' }, { condition: 'C3', answer: 'not-tried' }],
};
export const RULES = {
  schema: 'task-rules.v1',
  members: [{ provider: 'github', accountId: '583231' }, { provider: 'github', accountId: '9919' }],
  approvers: { analysis: [{ provider: 'github', accountId: '9919' }] },
  automatic: { taking: 'alone-and-tell', done: 'ask' },
  limits: { openTasksEach: 2, splitAfterDays: 2 },
  analysisLanguage: 'it',
};
export const HANDOFF = {
  schema: 'handoff.v3', producedBy: 'test-agent', to: ['next-agent'], wave: 'development', status: 'awaiting-reply',
  artifacts: [{ path: 'docs/tasks/PRE-70/analysis.md' }], summary: 'The export is written and its tests pass.', task: 'PRE-70', round: 2,
};

const PERSON = { provider: 'github', accountId: '583231' };
export const CHOICE = {
  schema: 'task-team.v1', task: 'PRE-70', analysis: ANALYSIS.subject.document,
  changes: [
    { agent: 'emberdoor-dev:python-engineer', change: 'stands-in', kind: 'go', specialist: 'no', by: PERSON, at: '2026-12-25T09:40:00Z' },
    { agent: 'emberdoor-legal:privacy-engineer', change: 'added', by: PERSON, at: '2026-12-25T09:41:00Z' },
  ],
};
/** The choice with something else in its first change, the one that stands in. */
const standing = (more) => ({ ...CHOICE, changes: [{ ...CHOICE.changes[0], ...more }] });

const testOf = (name) => ({ of: 'code', kind: 'test', file: 'test/bookings/test_move.py', name, command: 'python -m pytest test/bookings/test_move.py' });
export const PROOFS = {
  schema: 'task-proofs.v1', producedBy: 'develop-task', task: 'PRE-70', analysis: { version: 2, document: ANALYSIS.subject.document },
  conditions: [
    { id: 'C1', proofs: [testOf('test_move_to_free_time'), { of: 'product', kind: 'by-hand', name: 'Move a booking to tomorrow' }] },
    { id: 'C2', proofs: [testOf('test_move_to_taken_time'), { of: 'product', kind: 'none', reason: 'Two people at once cannot be tried by hand' }] },
  ],
};
const [TEST, BY_HAND] = PROOFS.conditions[0].proofs;
const NONE = PROOFS.conditions[1].proofs[1];
/** The file with these proofs under its first condition, and no other condition. */
const proving = (...proofs) => ({ ...PROOFS, conditions: [{ id: 'C1', proofs }] });

export const TASK_VALID = { 'approval.v1': ANALYSIS, 'task-rules.v1': RULES, 'handoff.v3': HANDOFF, 'task-team.v1': CHOICE, 'task-proofs.v1': PROOFS };

/** Every other instance that has to pass, by what it shows. */
export const TASK_EXAMPLES = [
  ['approval.v1', 'the answer of a trial', TRIAL],
  ['approval.v1', 'a withdrawal, one more file', { ...ANALYSIS, answer: 'withdrawn', reason: 'The conditions changed' }],
  ['approval.v1', 'an analysis of a GitHub issue', { ...ANALYSIS, subject: { ...ANALYSIS.subject, id: '70' } }],
  ['approval.v1', 'an analysis of a local task', { ...ANALYSIS, subject: { ...ANALYSIS.subject, id: LOCAL_KEY } }],
  ['task-rules.v1', 'only what is required', { schema: 'task-rules.v1', members: [], approvers: { analysis: [] } }],
  ['approval.v1', 'a trial of a commit of 64 characters', { ...TRIAL, subject: { ...TRIAL.subject, commit: 'b'.repeat(64) } }],
  ['approval.v1', 'the last day of February in a leap year', { ...ANALYSIS, at: '2028-02-29T23:59:59Z' }],
  ['approval.v1', 'an account of a platform whose ids are not known here', { ...ANALYSIS, by: { provider: 'forge-x', accountId: 'ada' } }],
  ['task-rules.v1', 'an account of Jira', { ...RULES, members: [{ provider: 'jira', accountId: '712020:0a1b-2c3d' }] }],
  ['handoff.v3', 'no task and no round, as in v2', without(without(HANDOFF, 'task'), 'round')],
  ['handoff.v3', 'a local task', { ...HANDOFF, task: LOCAL_KEY }],
  ['task-team.v1', 'nothing changed', { ...CHOICE, changes: [] }],
  ['task-team.v1', 'somebody who writes code that the analysis does not name', standing({ kind: null, specialist: 'not-known' })],
  ['handoff.v3', 'the run it was written in', { ...HANDOFF, run: 'run-1' }],
  ['task-proofs.v1', 'two tests for one proof, and the steps of a proof by hand in a file', proving(TEST, { ...TEST, name: 'another' }, { ...BY_HAND, file: 'docs/try/move.md' })],
  ['task-proofs.v1', 'a test in the product, and a name with spaces and quotes', proving(TEST, { ...TEST, of: 'product', name: 'moves a "booking"' })],
  ['task-proofs.v1', 'names of files that only look unsafe', proving({ ...TEST, file: 'test/..a/.github/x...py' }, BY_HAND)],
];

const by = (person) => (d) => ({ ...d, by: person });
const subject = (more) => (d) => ({ ...d, subject: { ...d.subject, ...more } });
const approvers = (list) => (d) => ({ ...d, approvers: { analysis: list } });

/** Keys that cannot safely be a folder or a branch: refused by git, or reserved by git or by Windows. */
export const UNSAFE_KEYS = ['a..b', 'PRE-70.', 'PRE-70.lock', 'PRE-70.LOCK', 'HEAD', 'head', 'CON', 'nul', 'com1', 'LPT9.txt', 'aux.md', '.git', '-rf', 'a/b', 'a b', ''];
/** Keys that only look like them. */
export const SAFE_KEYS = ['PRE-70', '70', LOCAL_KEY, '2026.12.1', 'v1.2.0-rc.1', 'CONSOLE-1', 'CON-12', 'COM-1', 'HEAD-3', 'NULL-2', 'a.lock.b', 'a_b'];

export const TASK_INVALID = {
  'task-proofs.v1': [
    ['a proof that says it passed', () => proving({ ...TEST, result: 'passed' }, BY_HAND), 'unexpected property "result"'],
    ['a condition that says it passed', (d) => ({ ...d, conditions: [{ ...d.conditions[0], status: 'passed' }] }), 'unexpected property "status"'],
    ['a file that says it passed', (d) => ({ ...d, passed: true }), 'unexpected property "passed"'],
    ['a kind called passed', () => proving({ ...TEST, kind: 'passed' }, BY_HAND), '#/conditions/0/proofs/0/kind: must be one of'],
    ['no digest of the analysis', (d) => ({ ...d, analysis: { version: 2 } }), 'missing required property "document"'],
    ['no number of the version', (d) => ({ ...d, analysis: without(d.analysis, 'version') }), 'missing required property "version"'],
    ['an id that is no condition', (d) => ({ ...d, conditions: [{ ...d.conditions[0], id: 'C01' }] }), '#/conditions/0/id: does not match'],
    ['no condition', (d) => ({ ...d, conditions: [] }), '#/conditions: needs at least 1'],
  ],
  'task-team.v1': [
    ['a generic agent', () => standing({ agent: 'general-purpose' }), '#/changes/0/agent: does not match'],
    ['an agent without its plugin', () => standing({ agent: 'python-engineer' }), '#/changes/0/agent: does not match'],
    ['a stand-in that calls itself the specialist', () => standing({ specialist: 'yes' }), '#/changes/0/specialist: must be one of'],
    ['nobody who chose', (d) => ({ ...d, changes: [without(d.changes[0], 'by')] }), 'missing required property "by"'],
    ['a choice for no version', (d) => without(d, 'analysis'), 'missing required property "analysis"'],
    ['an unknown field', (d) => ({ ...d, note: 'x' }), 'unexpected property "note"'],
  ],
  'approval.v1': [
    ['an unknown field', (d) => ({ ...d, note: 'x' }), 'unexpected property "note"'],
    ['an unknown field of the subject', subject({ title: 'x' }), 'unexpected property "title"'],
    ['a name where the account is due', by('Ada Example'), '#/by: expected object'],
    ['a name as the account id', by({ provider: 'github', accountId: 'Ada Example' }), '#/by/accountId: does not match'],
    ['an e-mail as the account id', by({ provider: 'github', accountId: 'ada@example.com' }), '#/by/accountId: does not match'],
    ['a name beside the account', by({ provider: 'github', accountId: '583231', name: 'Ada Example' }), 'unexpected property "name"'],
    ['an account without its platform', by({ accountId: '583231' }), 'missing required property "provider"'],
    ['no version', (d) => ({ ...d, subject: without(d.subject, 'version') }), 'missing required property "version"'],
    ['version zero', subject({ version: 0 }), '#/subject/version: below minimum 1'],
    ['a version in words', subject({ version: 'latest' }), '#/subject/version: expected integer'],
    ['a shortened digest', subject({ document: 'sha256:2c26b46b' }), '#/subject/document: does not match'],
    ['a commit of 50 characters', subject({ commit: 'a'.repeat(50) }), '#/subject/commit: does not match'],
    ['a shortened commit', subject({ commit: 'abcdef1' }), '#/subject/commit: does not match'],
    ['the name of a branch as the commit', subject({ commit: 'main' }), '#/subject/commit: does not match'],
    ['production as a subject', subject({ kind: 'production' }), '#/subject/kind: must be one of'],
    ['an id that leaves its folder', subject({ id: '../PRE-70' }), '#/subject/id: does not match'],
    ['an approval that calls itself enforced', (d) => ({ ...d, enforcement: 'platform' }), '#/enforcement: must equal "stated"'],
    ['nothing about own work', (d) => without(d, 'ownWork'), 'missing required property "ownWork"'],
    ['a point left empty', (d) => ({ ...d, points: [{ condition: 'C1' }] }), 'missing required property "answer"'],
  ],
  'task-rules.v1': [
    ['an unknown field', (d) => ({ ...d, note: 'x' }), 'unexpected property "note"'],
    ['production made automatic', (d) => ({ ...d, automatic: { production: 'alone-and-tell' } }), 'unexpected property "production"'],
    ['production asked for by name', (d) => ({ ...d, automatic: { production: 'ask' } }), 'unexpected property "production"'],
    ['an approval made automatic', (d) => ({ ...d, automatic: { approval: 'alone-and-tell' } }), 'unexpected property "approval"'],
    ['a trial made automatic', (d) => ({ ...d, automatic: { trial: 'alone-and-tell' } }), 'unexpected property "trial"'],
    ['an automatic step that says nothing', (d) => ({ ...d, automatic: { done: 'alone' } }), '#/automatic/done: must be one of'],
    ['no approvers', (d) => without(d, 'approvers'), 'missing required property "approvers"'],
    ['approvers with no list for analyses', (d) => ({ ...d, approvers: {} }), 'missing required property "analysis"'],
    ['null for the list', approvers(null), '#/approvers/analysis: expected array'],
    ['a word for everybody', approvers('*'), '#/approvers/analysis: expected array'],
    ['a star in the list', approvers([{ provider: 'github', accountId: '*' }]), '#/approvers/analysis/0/accountId: does not match'],
    ['a list for production', (d) => ({ ...d, approvers: { ...d.approvers, production: [] } }), 'unexpected property "production"'],
    ['an approver by name', approvers(['Ada Example']), '#/approvers/analysis/0: expected object'],
    ['an approver by e-mail', approvers([{ provider: 'github', accountId: 'ada@example.com' }]), '#/approvers/analysis/0/accountId: does not match'],
    ['a member by name', (d) => ({ ...d, members: [{ provider: 'github', accountId: 'Ada Example' }] }), '#/members/0/accountId: does not match'],
    ['a member with an e-mail beside the account', (d) => ({ ...d, members: [{ ...d.members[0], email: 'ada@example.com' }] }), 'unexpected property "email"'],
    ['no open task allowed', (d) => ({ ...d, limits: { openTasksEach: 0 } }), '#/limits/openTasksEach: below minimum 1'],
  ],
  'handoff.v3': [
    ['an unknown field', (d) => ({ ...d, note: 'x' }), 'unexpected property "note"'],
    ['round zero', (d) => ({ ...d, round: 0 }), '#/round: below minimum 1'],
    ['a run that is not text', (d) => ({ ...d, run: 7 }), '#/run: expected string'],
    ['half a round', (d) => ({ ...d, round: 1.5 }), '#/round: expected integer'],
    ['a title instead of the key', (d) => ({ ...d, task: 'Export the bookings' }), '#/task: does not match'],
    ['a task that leaves its folder', (d) => ({ ...d, task: '../PRE-70' }), '#/task: does not match'],
    ['no addressee', (d) => without(d, 'to'), 'missing required property "to"'],
    ['the id of v2', (d) => ({ ...d, schema: 'handoff.v2' }), '#/schema: must equal "handoff.v3"'],
  ],
};

/** What the schema lets through and lib/contract-rules.mjs refuses: the exact version depends on what was approved. */
export const APPROVAL_RULES = [
  ['an analysis without the digest of its document', { ...ANALYSIS, subject: without(ANALYSIS.subject, 'document') }, '#/subject/document: '],
  ['an analysis without the digest of the task', { ...ANALYSIS, subject: without(ANALYSIS.subject, 'task') }, '#/subject/task: '],
  ['a trial without its commit', { ...TRIAL, subject: without(TRIAL.subject, 'commit') }, '#/subject/commit: '],
  ['an analysis that names a commit', { ...ANALYSIS, subject: { ...ANALYSIS.subject, commit: 'a'.repeat(40) } }, '#/subject/commit: '],
  ['a trial that names a document', { ...TRIAL, subject: { ...TRIAL.subject, document: sha('b') } }, '#/subject/document: '],
  ['an analysis with the points of a trial', { ...ANALYSIS, points: TRIAL.points }, '#/points: '],
  ...['2026-99-99T99:99:99Z', '2026-02-30T10:00:00Z', '2027-02-29T10:00:00Z', '2026-12-25T24:00:00Z', '2026-12-25T10:60:00Z']
    .map((at) => [`the impossible time ${at}`, { ...ANALYSIS, at }, '#/at: ']),
  ...[['github', 'ada'], ['github', 'Ada.Example'], ['github', '0583231'], ['gitlab', 'ada'], ['jira', 'unknown']]
    .map(([provider, accountId]) => [`the ${provider} account "${accountId}"`, { ...ANALYSIS, by: { provider, accountId } }, '#/by/accountId: ']),
];

/** The same for task-team.v1. */
export const CHOICE_RULES = [
  ['a key that leaves its folder', { ...CHOICE, task: '../PRE-70' }, '#/task: '],
  ['a stand-in that does not say for which code', { ...CHOICE, changes: [without(CHOICE.changes[0], 'kind')] }, '#/changes/0/kind: '],
  ['a stand-in for named code that is "not known" as a specialist', standing({ specialist: 'not-known' }), '#/changes/0/specialist: '],
  ['a stand-in that does not say it is no specialist', { ...CHOICE, changes: [without(CHOICE.changes[0], 'specialist')] }, '#/changes/0/specialist: '],
  ['a stand-in for code without a name', standing({ kind: '' }), '#/changes/0/kind: '],
  ['an agent that is only added, with a kind of code', { ...CHOICE, changes: [{ ...CHOICE.changes[1], kind: 'go' }] }, '#/changes/0/kind: '],
  ['a login as who chose', standing({ by: { provider: 'github', accountId: 'ada' } }), '#/changes/0/by/accountId: '],
  ['an impossible time', standing({ at: '2026-02-30T10:00:00Z' }), '#/changes/0/at: '],
];

/** The same for task-proofs.v1. */
const FIRST = '#/conditions/0/proofs/0';
export const PROOF_RULES = [
  ['a key that leaves its folder', { ...PROOFS, task: '../PRE-70' }, '#/task: '],
  ['a condition that is there twice', { ...PROOFS, conditions: [PROOFS.conditions[0], PROOFS.conditions[0]] }, '#/conditions/1/id: '],
  ['nothing about the proof in the product', proving(TEST, { ...TEST, name: 'another' }), '#/conditions/0/proofs: '],
  ['nothing about the proof of the code', proving(BY_HAND, { ...BY_HAND, name: 'Another' }), '#/conditions/0/proofs: '],
  ...['file', 'name', 'command'].map((field) => [`a test without its ${field}`, proving(without(TEST, field), BY_HAND), `${FIRST}/${field}: `]),
  ['a test with a reason', proving({ ...TEST, reason: 'It is slow' }, BY_HAND), `${FIRST}/reason: `],
  ['a proof by hand that does not say what a person does', proving(without(BY_HAND, 'name'), TEST), `${FIRST}/name: `],
  ['a proof by hand with a command', proving({ ...BY_HAND, command: 'make' }, TEST), `${FIRST}/command: `],
  ['no proof and no reason', proving(without(NONE, 'reason'), TEST), `${FIRST}/reason: `],
  ...['None', 'n/a', 'Nessuna.', 'TODO', '...'].map((reason) => [`the reason "${reason}"`, proving({ ...NONE, reason }, TEST), `${FIRST}/reason: `]),
  ['no proof, with the name of a test', proving({ ...NONE, name: 'test_a' }, TEST), `${FIRST}/name: `],
  ['no proof beside a proof of the same', proving(NONE, BY_HAND, TEST), FIRST],
  ...['../a.py', 'a/../../b.py', '/etc/passwd', 'C:/a.py', 'a\\b.py', './a.py', 'a//b.py', 'a/', '.git/config', 'a/.GIT/x', 'a\u202e.py', 'a\n.py']
    .map((file) => [`the path ${JSON.stringify(file)}`, proving({ ...TEST, file }, BY_HAND), `${FIRST}/file: `]),
  ['the path of a proof by hand that leaves the project', proving({ ...BY_HAND, file: '../a.md' }, TEST), `${FIRST}/file: `],
  ['a command with a character that nobody sees', proving({ ...TEST, command: 'make\u200b test' }, BY_HAND), `${FIRST}/command: `],
];

/** The same for task-rules.v1. */
export const LIST_RULES = [
  ['a login among the members', { ...RULES, members: [RULES.members[0], { provider: 'github', accountId: 'ada' }] }, '#/members/1/accountId: '],
  ['a login among the approvers', { ...RULES, approvers: { analysis: [{ provider: 'github', accountId: 'Ada.Example' }] } }, '#/approvers/analysis/0/accountId: '],
  ['a login of GitLab among the approvers', { ...RULES, approvers: { analysis: [{ provider: 'gitlab', accountId: 'ada' }] } }, '#/approvers/analysis/0/accountId: '],
];
