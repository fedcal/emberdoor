// One conforming and several non-conforming instances for each published contract, plus the
// validator's own keyword audit. Fixtures are built from each schema's real fields and are
// synthetic on purpose. A fixture that needs a NUL writes the escape, never the raw byte.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { validate, loadSchema } from '../lib/emberdoor.mjs';
import { DISCIPLINE_VALID, DISCIPLINE_INVALID } from './discipline-fixtures.mjs';
import { TASK_VALID, TASK_INVALID } from './task-contract-fixtures.mjs';

const SCHEMA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'schemas');

const without = (obj, key) => Object.fromEntries(Object.entries(obj).filter(([k]) => k !== key));
const check = (id, doc) => {
  const loaded = loadSchema(id, SCHEMA_DIR);
  assert.ok(loaded, `${id} did not load`);
  return validate(loaded.schema, doc, { schemaDir: loaded.dir });
};

const evidence = { kind: 'file', ref: 'src/example.js:10', excerpt: 'const x = 1;' };

const VALID = {
  ...DISCIPLINE_VALID,
  ...TASK_VALID,
  'fact.v1': {
    schema: 'fact.v1', producedBy: 'test-agent', id: 'fact-0001', type: 'convention', scope: 'project',
    title: 'Use two-space indent', body: 'All source files use two-space indentation.',
    tags: ['style'], confidence: 'high', source: 'test', created: '2026-01-15',
    expires: null, supersedes: null, links: [],
  },
  'finding.v1': {
    schema: 'finding.v1', producedBy: 'test-agent', id: 'F-1', severity: 'high', category: 'security',
    title: 'Endpoint has no rate limit', summary: 'Credentials can be enumerated.',
    failureScenario: 'Ten thousand requests per minute to the login route are all accepted.',
    location: { file: 'src/login.js', line: 42, component: 'auth' },
    standard: 'OWASP ASVS V2.1.1', remediation: 'Add a lockout.', effortHours: 4,
    confidence: 'medium', verdict: 'plausible', evidence: [evidence],
  },
  'review.v1': {
    schema: 'review.v1', producedBy: 'test-agent', target: 'src/', dimension: 'security',
    verdict: 'pass-with-comments', findings: [], metrics: { filesRead: 3 }, summary: 'One minor comment.',
  },
  'adr.v1': {
    schema: 'adr.v1', producedBy: 'test-agent', number: 1, title: 'Use a queue', status: 'accepted',
    date: '2026-01-15', deciders: ['team'], context: 'Work arrives in bursts.', drivers: ['latency'],
    options: [
      { name: 'Queue', pros: ['smooths bursts'], cons: ['one more component'], cost: 'low' },
      { name: 'Direct call', pros: ['simple'], cons: ['drops bursts'] },
    ],
    decision: 'Adopt the queue.',
    consequences: { positive: ['stable latency'], negative: ['operational load'], risks: ['backlog growth'] },
    supersedes: null,
  },
  'requirement.v1': {
    schema: 'requirement.v1', producedBy: 'test-agent', id: 'REQ-1', kind: 'functional',
    title: 'Export a report', userStory: 'As a user I want to export a report.',
    acceptanceCriteria: [{ given: 'a finished report', when: 'the user clicks export', then: 'a file is downloaded' }],
    priority: 'must', tracesTo: ['ADR-1'], owner: 'team',
  },
  'plan.v1': {
    schema: 'plan.v1', producedBy: 'test-agent', goal: 'Ship the example feature',
    waves: [{
      id: 'wave-1',
      tasks: [
        { id: 't1', description: 'Write the code', agent: 'builder', estimateHours: 3, isolation: 'worktree' },
        { id: 't2', description: 'Review the code', agent: 'reviewer', dependsOn: ['t1'], isolation: 'none' },
      ],
      gate: { all_artifacts_valid: true },
    }],
    rollback: 'Revert the merge.', outOfScope: ['migration'],
  },
  'risk.v1': {
    schema: 'risk.v1', producedBy: 'test-agent', id: 'R-1', title: 'Vendor lock-in', category: 'vendor',
    probability: 0.25, impactEur: 40000, exposureEur: 10000, detection: 'Quarterly review',
    mitigation: 'Keep an export path.', contingency: 'Migrate.', owner: 'lead', reviewBy: '2026-06-01', status: 'open',
  },
  'estimate.v1': {
    schema: 'estimate.v1', producedBy: 'test-agent', scope: 'Example feature', currency: 'EUR',
    items: [{ label: 'Build', role: 'developer', optimistic: 2, likely: 4, pessimistic: 9, unit: 'days' }],
    expected: 4.5, confidenceInterval: { p50: 4, p80: 6, p95: 9 },
    assumptions: ['The API is stable.'], excluded: ['Hosting'],
  },
  'compliance-check.v1': {
    schema: 'compliance-check.v1', producedBy: 'test-agent', controlId: 'CTRL-1', jurisdiction: 'eu',
    instrument: 'GDPR Art. 30', requirement: 'Keep a record of processing.', status: 'partial',
    rationale: 'A record exists but is incomplete.', gap: 'No retention periods.', remediation: 'Add them.',
    evidence: [{ kind: 'standard', ref: 'GDPR Art. 30' }], assessedOn: '2026-01-15',
    disclaimer: 'Automated technical assessment. Not legal advice.',
  },
  'handoff.v1': {
    schema: 'handoff.v1', producedBy: 'test-agent', wave: 'analysis', status: 'partial',
    artifacts: [{ path: '.emberdoor/blackboard/analysis/a.json', schema: 'review.v1', sizeBytes: 1200 }],
    summary: 'Analysis finished for two of three modules.', openQuestions: ['Is module C in scope?'],
    blockedBy: ['module C access'], tokensSpent: 5000,
  },
  'handoff.v2': {
    schema: 'handoff.v2', producedBy: 'test-agent', to: ['next-agent'], cc: ['lead-agent'],
    wave: 'analysis', unit: 'platform', status: 'awaiting-reply', inReplyTo: null, reviewBy: '2026-02-01',
    requestedAction: 'Confirm the interface before the build starts.', expectedOutput: 'One correction per message, or nothing.',
    assumptions: ['The interface is frozen.'],
    artifacts: [{ path: '.emberdoor/blackboard/analysis/a.json', schema: 'review.v1', sizeBytes: 1200 }, { path: 'docs/example.md' }],
    summary: 'Analysis finished; waiting on the addressee.', openQuestions: ['Is module C in scope?'],
    blockedBy: [], tokensSpent: 5000,
  },
  'tracker-item.v1': {
    schema: 'tracker-item.v1', producedBy: 'test-agent', provider: 'jira', sourceId: 'PROJ-1',
    sourceUrl: 'https://tracker.example.test/PROJ-1', title: 'Fix the example', type: 'bug',
    nativeType: 'Bug', state: 'in-progress', nativeState: 'In Progress', assignees: ['someone'],
    labels: ['example'], estimate: { value: 3, unit: 'points' }, parent: 'PROJ-0',
    sprint: { id: 's1', name: 'Sprint 1', startedAt: '2026-01-05T09:00:00Z', endsAt: '2026-01-19T09:00:00Z', state: 'active' },
    createdAt: '2026-01-02T09:00:00Z', updatedAt: '2026-01-06T09:00:00Z', closedAt: '2026-01-07T09:00:00Z',
    flow: { enteredInProgress: '2026-01-05T10:00:00Z', enteredReview: '2026-01-06T10:00:00Z', enteredDone: '2026-01-07T09:00:00Z', blockedDays: 0, historyRead: true },
    blockedBy: ['PROJ-2'], tracesTo: ['REQ-1'],
  },
  // One fixture per state lives in fixtures/receipts/ (receipt.test.mjs); the verified one stands in here.
  'receipt.v1': JSON.parse(fs.readFileSync(path.join(SCHEMA_DIR, '..', 'test', 'fixtures', 'receipts', 'verified.json'), 'utf8')),
  'check-result.v1': {
    schema: 'check-result.v1', producedBy: 'emberdoor-core/lib/checks.mjs', checkId: 'fleet-lint',
    plugin: 'emberdoor-business', kind: 'script', target: 'scripts/fleet-lint.mjs', args: ['.claude/agents'],
    status: 'could-not-measure', exitCode: 2, signal: null, reason: 'exit-2',
    reasonDetail: 'The check exited 2: it could not measure its input.',
    evidence: [
      { kind: 'command', ref: 'node scripts/fleet-lint.mjs .claude/agents' },
      { kind: 'stderr', ref: 'stderr (last 600 characters)', excerpt: 'fleet-lint: .claude/agents does not exist' },
    ],
    startedAt: '2026-11-30T10:00:00.000Z', finishedAt: '2026-11-30T10:00:00.120Z', durationMs: 120,
    timeoutMs: 60000, tool: { name: 'emberdoor-core/lib/checks.mjs', version: '0.2.3' },
    runtime: { node: 'v22.0.0', platform: 'linux' },
  },
  'pack.v3': {
    schema: 'pack.v3',
    pack: { id: 'example', kind: 'stack', name: 'Example', scope: 'Projects with an example.json.', lastReviewed: null },
    boundary: { never: ['says that code is correct'], notCovered: [] },
    stack: {
      detect: { stacks: ['node'], evidence: [{ kind: 'glob', target: 'example.json' }] },
      variables: [{ name: 'runner', default: 'example', when: [{ value: 'other', needs: [{ kind: 'glob', target: 'other.lock' }] }] }],
      verify: [{ kind: 'test', command: '{runner} test', needs: [{ kind: 'json-path', target: 'example.json', path: '$.test' }] }],
      lifecycle: ['node'],
      checks: [{
        id: 'lock', title: 'No lockfile', severity: 'high', kind: 'glob', target: 'example.lock', failureMode: 'Two installs differ.', remedy: 'Commit the lockfile.',
        source: { title: 'Example', url: 'https://example.test/lock', checkedOn: '2026-01-15' },
      }],
      tools: [{
        id: 'lint', title: 'The linter reports a problem', from: 'npm-package', name: 'example-lint', args: ['.'], exit: { clean: [0], findings: [1] },
        output: { format: 'lines', pattern: '^(?<file>.+):(?<line>\\d+): (?<message>.+)$', looked: '^ok ', severities: [{ said: '*', severity: 'low' }] },
        failureMode: 'A rule of the project is broken.', source: { title: 'Example', url: 'https://example.test/lint', checkedOn: '2026-01-15' },
      }],
      reading: [{
        id: 'races', title: 'Two writers, one file', severity: 'medium', look: 'Writes without a lock.', failureMode: 'One write is lost.',
        source: { title: 'Example', url: 'https://example.test/races', checkedOn: '2026-01-15' },
      }],
    },
  },
  'pack.v6': {
    schema: 'pack.v6',
    pack: { id: 'example', kind: 'stack', name: 'Example', scope: 'Projects with an example.json.', lastReviewed: null },
    boundary: { never: ['says that code is correct'], notCovered: [] },
    stack: {
      detect: { stacks: ['node'], evidence: [{ kind: 'glob', target: 'example.json' }] },
      runsCode: 'The configuration of the linter is a program.',
      variables: [{ name: 'runner', default: 'example', when: [{ value: 'other', needs: [{ kind: 'glob', target: 'other.lock' }] }] }],
      verify: [{ kind: 'test', command: '{runner} test', needs: [{ kind: 'json-path', target: 'example.json', path: '$.test' }] }],
      lifecycle: ['node'],
      checks: [{
        id: 'lock', title: 'No lockfile', severity: 'high', kind: 'glob', target: 'example.lock', failureMode: 'Two installs differ.', remedy: 'Commit the lockfile.',
        source: { title: 'Example', url: 'https://example.test/lock', checkedOn: '2026-01-15' },
      }],
      tools: [{
        id: 'lint', title: 'The linter reports a problem', from: 'npm-package', name: 'example-lint', args: ['.'], after: ['lock'], exit: { clean: [0], findings: [1] },
        output: { format: 'lines', pattern: '^(?<file>.+):(?<line>\\d+): (?<message>.+)$', looked: '^ok ', totals: [{ pattern: '^(?<count>\\d+) problems$' }], severities: [{ said: '*', severity: 'low' }] },
        failureMode: 'A rule of the project is broken.', source: { title: 'Example', url: 'https://example.test/lint', checkedOn: '2026-01-15' },
      }],
      reading: [{
        id: 'races', title: 'Two writers, one file', severity: 'medium', look: 'Writes without a lock.', failureMode: 'One write is lost.',
        source: { title: 'Example', url: 'https://example.test/races', checkedOn: '2026-01-15' },
      }],
    },
  },
  'pack.v4': {
    schema: 'pack.v4',
    pack: {
      id: 'fx-law', kind: 'jurisdiction', name: 'Fixture law (fictitious)', scope: 'Test fixture only.', lastReviewed: null,
      sources: [{ instrument: 'Fixture act', url: 'https://example.test/act', checkedOn: '2026-12-31', note: 'Article 1 only.' }, { instrument: 'Closed page', url: 'https://example.test/no', checkedOn: null, note: 'The host refused.' }],
      verificationRequired: 'Fictitious fixture.',
    },
    controls: [{
      controlId: 'fx-art-1', theme: 'governance', instrument: 'Fixture act Art. 1', requirement: 'A fixture duty.', appliesWhen: { always: true },
      evidenceHints: ['doc: a policy', 'ask: who owns it'], severity: 'low', checkedOn: '2026-12-31', source: 'https://example.test/act', normative: 'requirement', repoObservable: 'partial',
    }],
  },
  'pack.v2': {
    schema: 'pack.v2',
    pack: {
      id: 'fx-std', kind: 'standard', name: 'Fixture standard (fictitious)', scope: 'Test fixture only.',
      lastReviewed: null, sources: [{ instrument: 'Fixture 0:2026', url: 'https://example.test/s', checkedOn: '2026-11-30' }],
      verificationRequired: 'Fictitious fixture.', parent: null, edition: '2026',
      watch: { stage: 'published', nextEdition: null, checkedOn: '2026-11-30' }, appliesWhen: { allOf: ['adopts.fx-std'] },
    },
    controls: [{
      controlId: 'std-fxstd-2026-c1-policy', theme: 'quality', instrument: 'Fixture 0:2026 C1', requirement: 'A policy names its owner.',
      appliesWhen: { allOf: ['adopts.fx-std'] }, evidenceHints: ['doc: docs/policy.md', 'ask: who approved it'], severity: 'high',
      normative: 'guidance', owner: 'quality', edition: '2026', repoObservable: 'partial', unverifiedCitation: true,
      mapsTo: [{ controlId: 'gbl-x', relation: 'related', source: 'https://example.test/map', sourceDate: '2026-11-30' }],
      checks: [{ id: 'doc', kind: 'glob', target: 'docs/*.md', expect: 'present' }, { id: 'v', kind: 'json-path', target: 'a.json', path: '$.v', equals: 1 }],
    }],
    subdivisions: [{ id: 'fx-s1', name: 'Fixture subdivision', appliesWhen: { anyOf: ['markets.us-ca'] }, controls: [] }],
    data: { invoice: { requiredFields: ['fixture-field-a'] } },
    changes: [{ date: '2027-01-01', description: 'Fixture change.', source: 'https://example.test/c', sourceDate: '2026-11-30' }],
    rateTableSource: { kind: 'authority', ref: 'https://example.test/rates', effectiveFrom: '2026-01-01', effectiveTo: null },
  },
  'strike.v1': {
    schema: 'strike.v1', producedBy: 'solution-architect.strike', agent: 'solution-architect', effort: 'high',
    mode: 'scan', class: 'complicated', why: 'highest reversibility, the criterion the driver set',
    reframe: 'Outcome: no lost events; constraint: one node; principle: delivery semantics',
    angles: [
      { variable: 'where state lives', kind: 'conventional', summary: 'database outbox' },
      { variable: 'sync or async', kind: 'minimal', summary: 'synchronous call with retry' },
      { variable: 'who owns ordering', kind: 'cross-domain', summary: 'post-office sorting', carriesOver: 'batching by destination', breaks: 'no physical locality' },
    ],
    chosen: 0, rejected: [{ angle: 1, reason: 'loses events on crash' }],
    invertChecks: [{ cause: 'outbox not drained', check: 'node --test test/outbox.test.mjs', result: 'pass' }],
    reScans: 0,
  },
  'delivery-step.v1': {
    schema: 'delivery-step.v1', tenant: 'orders', subject: { kind: 'task', id: 'ORD-142' }, seq: 2,
    previous: `sha256:${'a'.repeat(64)}`, from: 'planned', to: 'assigned', assignment: 1, at: '2026-12-01T08:05:00Z',
    cause: { kind: 'item', ref: 'item/ORD-142' }, actor: { kind: 'engine', run: 'run/77', tenantFileCommit: 'b'.repeat(40) },
    evidence: [{ kind: 'item', ref: 'item/ORD-142', account: { provider: 'jira', accountId: '557058:aa' } }],
  },
  'test-authorization.v1': {
    schema: 'test-authorization.v1', producedBy: 'a person', authorizationId: 'auth-1', client: 'Example Shop', authorizer: { name: 'Ada Example', role: 'managing director' },
    signedDocument: { path: 'docs/permission.pdf', sha256: 'a'.repeat(64) }, signedOn: '2026-12-20',
    window: { start: '2027-01-11T08:00:00Z', end: '2027-01-15T17:00:00Z', timeZone: 'Europe/Rome', allowedHours: '09:00-18:00', allowedDays: ['mon'] },
    inScope: ['192.0.2.0/28'], exclude: ['address:192.0.2.10'], allowedActivities: ['network-scanning'], haltingCriteria: 'A service stops answering.',
    contacts: ['owner', 'emergency', 'tester'].map((role) => ({ role, name: 'Ada Example', reach: 'ada@example.com' })),
    thirdPartyNotices: [{ party: 'Example Hosting', notice: 'https://example.com/testing-policy' }], dataHandling: 'Deleted after the report.', state: 'in-force',
  },
  'graph.v1': {
    schema: 'graph.v1', producedBy: 'emberdoor-graph', roots: [{ id: 'root', label: '.' }],
    build: { complete: true, digest: 'a'.repeat(64), extractors: [], skipped: [], extractorErrors: 0, errors: [], unresolved: [], redacted: 0 },
    nodes: [{ id: 'file:root/a.mjs', kind: 'file', name: 'a.mjs', path: 'a.mjs' }, { id: 'file:root/b.mjs', kind: 'file', name: 'b.mjs', path: 'b.mjs' }],
    edges: [{ from: 'file:root/b.mjs', to: 'file:root/a.mjs', kind: 'imports', basis: 'matched', evidence: { path: 'b.mjs', line: 1 }, extractor: 'js-imports' }],
    groups: [],
  },
  'environment.v1': {
    schema: 'environment.v1', id: 'production', role: 'production', order: 3, forgeEnvironment: 'production',
    commands: { deploy: ['node', 'deploy.mjs'], observe: ['node', 'observe.mjs'] }, approval: 'platform',
    credentials: ['PROD_DEPLOY_ROLE'], rollback: { strategy: 'previous-digest', rehearsalMaxAgeDays: 90 },
  },
  'tenant.v1': {
    schema: 'tenant.v1', tenant: 'orders',
    tracker: { provider: 'jira', site: 'https://example.atlassian.net', project: 'ORD', credentials: { user: 'JIRA_EMAIL', token: 'JIRA_TOKEN' }, stateMap: { 'To Do': 'ready' } },
    components: [{ id: 'api', path: 'backend', stack: 'maven' }],
    chat: [{ provider: 'slack', channel: '#orders' }], ci: { provider: 'jenkins' },
    environments: [{ schema: 'environment.v1', id: 'development', label: 'Sviluppo', role: 'development', order: 1, components: ['api'], approvers: [{ provider: 'github', accountId: '1002' }] }],
    notUsed: [{ role: 'acceptance', reason: 'one customer only' }], stateLabels: [{ kind: 'task', state: 'planned', label: 'Da fare' }], extra: { anything: [1] },
  },
  'tenant.v2': {
    schema: 'tenant.v2', tenant: 'orders',
    components: [{ id: 'api', path: 'backend', stack: 'maven' }],
    environments: [{ schema: 'environment.v1', id: 'development', role: 'development', order: 1 }],
    branches: { development: 'develop', mergeInto: ['develop'] }, oneEnvironment: true,
    reconciliations:[{ subject: { kind: 'task', id: 'ORD-142' }, late: [{ ref: 'run/77', at: '2026-12-24T09:00:00Z' }], upTo: `sha256:${'a'.repeat(64)}`, by: { provider: 'github', accountId: '1002' }, at: '2026-12-24T10:00:00Z', reason: 'the result was written an hour late' }],
    confirmations: [{ task: 'ORD-142', release: { id: 'r-8', commit: 'b'.repeat(40) }, laterCommits: ['c'.repeat(40)], meaning: 'replaced', replacedBy: 'ORD-150', by: { provider: 'github', accountId: '1002' }, at: '2026-12-24T10:00:00Z', reason: 'the new form does the same work' }],
  },
  'signal.v1': {
    schema: 'signal.v1', producedBy: 'spring-engineer.signals', id: 'SIG-1', domain: 'legal', suggestedOwner: 'emberdoor-legal',
    claim: 'The export now contains the date of birth of every customer.', basis: 'observed', evidence: [evidence],
    asksFor: 'Does the record of processing cover the date of birth?', urgency: 'before-release',
    trigger: 'Adding the column to the export query.',
    disposition: { outcome: 'dispatched', by: 'emberdoor-orchestrator', to: 'privacy-engineer' },
  },
  'change-impact.v1': {
    schema: 'change-impact.v1', producedBy: 'requirements-analyst', id: 'CHG-1',
    change: { event: 'pricing-change', summary: 'The team plan goes from three seats to five.', files: ['policies/pricing.md'] },
    departments: [
      { department: 'support', artefacts: [{ path: 'support/macros/refunds.md' }] },
      { department: 'legal', artefacts: [{ path: 'legal/terms.md', waiver: { owner: 'Test Owner', reason: 'The terms name no price.', until: '2026-06-30' } }] },
    ],
  },
};

// Each case: [label, mutate(valid) -> broken, substring every report must contain]
const INVALID = {
  ...DISCIPLINE_INVALID,
  ...TASK_INVALID,
  'fact.v1': [
    ['missing required body', (d) => without(d, 'body'), 'missing required property "body"'],
    ['id breaks its pattern', (d) => ({ ...d, id: 'fact-1' }), 'does not match'],
    ['type outside enum', (d) => ({ ...d, type: 'opinion' }), '#/type: must be one of'],
    ['title over maxLength', (d) => ({ ...d, title: 'x'.repeat(81) }), 'longer than 80'],
    ['body over maxLength', (d) => ({ ...d, body: 'x'.repeat(901) }), 'longer than 900'],
    ['created is not a date', (d) => ({ ...d, created: '15/01/2026' }), 'is not a valid date'],
  ],
  'finding.v1': [
    ['missing failureScenario', (d) => without(d, 'failureScenario'), 'missing required property "failureScenario"'],
    ['severity outside enum', (d) => ({ ...d, severity: 'urgent' }), '#/severity: must be one of'],
    ['line is not an integer type', (d) => ({ ...d, location: { line: 'ten' } }), 'expected integer'],
    ['title over maxLength', (d) => ({ ...d, title: 'x'.repeat(121) }), 'longer than 120'],
    ['summary over maxLength', (d) => ({ ...d, summary: 'x'.repeat(601) }), 'longer than 600'],
    ['negative effort', (d) => ({ ...d, effortHours: -1 }), 'below minimum 0'],
    ['evidence excerpt over maxLength', (d) => ({ ...d, evidence: [{ ...evidence, excerpt: 'x'.repeat(601) }] }), 'longer than 600'],
    ['unexpected property', (d) => ({ ...d, extra: 1 }), 'unexpected property "extra"'],
  ],
  'review.v1': [
    ['missing summary', (d) => without(d, 'summary'), 'missing required property "summary"'],
    ['verdict outside enum', (d) => ({ ...d, verdict: 'approve' }), '#/verdict: must be one of'],
    ['findings is not an array', (d) => ({ ...d, findings: 'none' }), 'expected array'],
    ['summary over maxLength', (d) => ({ ...d, summary: 'x'.repeat(901) }), 'longer than 900'],
  ],
  'adr.v1': [
    ['missing decision', (d) => without(d, 'decision'), 'missing required property "decision"'],
    ['status outside enum', (d) => ({ ...d, status: 'maybe' }), '#/status: must be one of'],
    ['number is not an integer', (d) => ({ ...d, number: 'one' }), 'expected integer'],
    ['number below minimum', (d) => ({ ...d, number: 0 }), 'below minimum 1'],
    ['a single option', (d) => ({ ...d, options: d.options.slice(0, 1) }), 'needs at least 2 items'],
    ['option without cons', (d) => ({ ...d, options: [without(d.options[0], 'cons'), d.options[1]] }), 'missing required property "cons"'],
    ['title over maxLength', (d) => ({ ...d, title: 'x'.repeat(121) }), 'longer than 120'],
  ],
  'requirement.v1': [
    ['missing priority', (d) => without(d, 'priority'), 'missing required property "priority"'],
    ['kind outside enum', (d) => ({ ...d, kind: 'wish' }), '#/kind: must be one of'],
    ['no acceptance criteria', (d) => ({ ...d, acceptanceCriteria: [] }), 'needs at least 1 items'],
    ['criterion without then', (d) => ({ ...d, acceptanceCriteria: [{ given: 'a', when: 'b' }] }), 'missing required property "then"'],
    ['title over maxLength', (d) => ({ ...d, title: 'x'.repeat(121) }), 'longer than 120'],
    ['tracesTo is not an array', (d) => ({ ...d, tracesTo: 'ADR-1' }), 'expected array'],
  ],
  'plan.v1': [
    ['missing goal', (d) => without(d, 'goal'), 'missing required property "goal"'],
    ['no waves', (d) => ({ ...d, waves: [] }), 'needs at least 1 items'],
    ['wave without gate', (d) => ({ ...d, waves: [without(d.waves[0], 'gate')] }), 'missing required property "gate"'],
    ['wave without tasks', (d) => ({ ...d, waves: [{ ...d.waves[0], tasks: [] }] }), 'needs at least 1 items'],
    ['isolation outside enum', (d) => ({ ...d, waves: [{ ...d.waves[0], tasks: [{ ...d.waves[0].tasks[0], isolation: 'vm' }] }] }), 'must be one of'],
    ['estimateHours is a string', (d) => ({ ...d, waves: [{ ...d.waves[0], tasks: [{ ...d.waves[0].tasks[0], estimateHours: 'three' }] }] }), 'expected number'],
    ['gate is not an object', (d) => ({ ...d, waves: [{ ...d.waves[0], gate: 'ok' }] }), 'expected object'],
  ],
  'risk.v1': [
    ['missing owner', (d) => without(d, 'owner'), 'missing required property "owner"'],
    ['category outside enum', (d) => ({ ...d, category: 'weather' }), '#/category: must be one of'],
    ['probability above 1', (d) => ({ ...d, probability: 1.5 }), 'above maximum 1'],
    ['probability below 0', (d) => ({ ...d, probability: -0.1 }), 'below minimum 0'],
    ['impact is a string', (d) => ({ ...d, impactEur: 'lots' }), 'expected number'],
    ['status outside enum', (d) => ({ ...d, status: 'forgotten' }), '#/status: must be one of'],
    ['title over maxLength', (d) => ({ ...d, title: 'x'.repeat(121) }), 'longer than 120'],
  ],
  'estimate.v1': [
    ['missing assumptions', (d) => without(d, 'assumptions'), 'missing required property "assumptions"'],
    ['empty assumptions', (d) => ({ ...d, assumptions: [] }), 'needs at least 1 items'],
    ['no items', (d) => ({ ...d, items: [] }), 'needs at least 1 items'],
    ['item without pessimistic', (d) => ({ ...d, items: [without(d.items[0], 'pessimistic')] }), 'missing required property "pessimistic"'],
    ['unit outside enum', (d) => ({ ...d, items: [{ ...d.items[0], unit: 'weeks' }] }), 'must be one of'],
    ['likely is a string', (d) => ({ ...d, items: [{ ...d.items[0], likely: 'four' }] }), 'expected number'],
  ],
  'compliance-check.v1': [
    ['missing rationale', (d) => without(d, 'rationale'), 'missing required property "rationale"'],
    ['status outside enum', (d) => ({ ...d, status: 'mostly' }), '#/status: must be one of'],
    ['altered disclaimer', (d) => ({ ...d, disclaimer: 'This is legal advice.' }), '#/disclaimer: must equal'],
    ['evidence kind outside enum', (d) => ({ ...d, evidence: [{ kind: 'rumour', ref: 'x' }] }), 'must be one of'],
    ['evidence excerpt over maxLength', (d) => ({ ...d, evidence: [{ kind: 'file', ref: 'x', excerpt: 'x'.repeat(601) }] }), 'longer than 600'],
    ['assessedOn is not a date', (d) => ({ ...d, assessedOn: 'yesterday' }), 'is not a valid date'],
  ],
  'handoff.v1': [
    ['missing summary', (d) => without(d, 'summary'), 'missing required property "summary"'],
    ['status outside enum', (d) => ({ ...d, status: 'awaiting-reply' }), '#/status: must be one of'],
    ['no artifacts', (d) => ({ ...d, artifacts: [] }), 'needs at least 1 items'],
    ['artifact without schema', (d) => ({ ...d, artifacts: [{ path: 'a.json' }] }), 'missing required property "schema"'],
    ['sizeBytes is not an integer', (d) => ({ ...d, artifacts: [{ path: 'a.json', schema: 'review.v1', sizeBytes: 'big' }] }), 'expected integer'],
    ['summary over maxLength', (d) => ({ ...d, summary: 'x'.repeat(1201) }), 'longer than 1200'],
    ['tokensSpent is a string', (d) => ({ ...d, tokensSpent: 'many' }), 'expected integer'],
    ['schema id of another contract', (d) => ({ ...d, schema: 'review.v1' }), '#/schema: must equal "handoff.v1"'],
  ],
  'handoff.v2': [
    ['missing to', (d) => without(d, 'to'), 'missing required property "to"'],
    ['empty to', (d) => ({ ...d, to: [] }), 'needs at least 1 items'],
    ['to is a bare string', (d) => ({ ...d, to: 'next-agent' }), 'expected array'],
    ['missing summary', (d) => without(d, 'summary'), 'missing required property "summary"'],
    ['missing wave', (d) => without(d, 'wave'), 'missing required property "wave"'],
    ['status outside enum', (d) => ({ ...d, status: 'pending' }), '#/status: must be one of'],
    ['no artifacts', (d) => ({ ...d, artifacts: [] }), 'needs at least 1 items'],
    ['artifact without path', (d) => ({ ...d, artifacts: [{ schema: 'review.v1' }] }), 'missing required property "path"'],
    ['reviewBy is not a date', (d) => ({ ...d, reviewBy: 'next week' }), 'is not a valid date'],
    ['inReplyTo is a number', (d) => ({ ...d, inReplyTo: 7 }), 'expected string|null'],
    ['cc is a bare string', (d) => ({ ...d, cc: 'lead-agent' }), 'expected array'],
    ['assumptions is a bare string', (d) => ({ ...d, assumptions: 'none' }), 'expected array'],
    ['summary over maxLength', (d) => ({ ...d, summary: 'x'.repeat(1201) }), 'longer than 1200'],
    ['schema id of v1', (d) => ({ ...d, schema: 'handoff.v1' }), '#/schema: must equal "handoff.v2"'],
    ['unexpected property', (d) => ({ ...d, priority: 'high' }), 'unexpected property "priority"'],
  ],
  'tracker-item.v1': [
    ['missing nativeState', (d) => without(d, 'nativeState'), 'missing required property "nativeState"'],
    ['provider outside enum', (d) => ({ ...d, provider: 'trello' }), '#/provider: must be one of'],
    ['type outside enum', (d) => ({ ...d, type: 'feature' }), '#/type: must be one of'],
    ['state outside enum', (d) => ({ ...d, state: 'finished' }), '#/state: must be one of'],
    ['title over maxLength', (d) => ({ ...d, title: 'x'.repeat(201) }), 'longer than 200'],
    ['estimate without unit', (d) => ({ ...d, estimate: { value: 3 } }), 'missing required property "unit"'],
    ['negative estimate', (d) => ({ ...d, estimate: { value: -1, unit: 'points' } }), 'below minimum 0'],
    ['createdAt is not a date-time', (d) => ({ ...d, createdAt: 'last week' }), 'is not a valid date-time'],
    ['historyRead is a string', (d) => ({ ...d, flow: { historyRead: 'yes' } }), 'expected boolean'],
    ['sprint without name', (d) => ({ ...d, sprint: { id: 's1' } }), 'missing required property "name"'],
  ],
  'receipt.v1': [
    ['state outside enum', (d) => ({ ...d, state: 'done' }), '#/state: must be one of'],
    ['missing limitations', (d) => without(d, 'limitations'), 'missing required property "limitations"'],
    ['command kind outside enum', (d) => ({ ...d, commands: [{ ...d.commands[0], kind: 'smoke' }] }), 'must be one of'],
    ['command without startedAfterLastEdit', (d) => ({ ...d, commands: [without(d.commands[0], 'startedAfterLastEdit')] }), 'missing required property "startedAfterLastEdit"'],
    ['claim source outside enum', (d) => ({ ...d, claim: { ...d.claim, source: 'agent' } }), 'must be one of'],
    ['fail-first proof outside enum', (d) => ({ ...d, failFirst: { ...d.failFirst, proof: 'probably' } }), 'must be one of'],
    ['an empty limitation', (d) => ({ ...d, limitations: [''] }), 'shorter than 1'],
    ['unexpected property', (d) => ({ ...d, verifiedBy: 'the agent itself' }), 'unexpected property "verifiedBy"'],
  ],
  'check-result.v1': [
    ['missing exitCode', (d) => without(d, 'exitCode'), 'missing required property "exitCode"'],
    ['missing reason', (d) => without(d, 'reason'), 'missing required property "reason"'],
    ['status outside enum', (d) => ({ ...d, status: 'maybe' }), '#/status: must be one of'],
    ['heuristic is a string', (d) => ({ ...d, heuristic: 'yes' }), 'expected boolean'],
    ['status warn is not a status', (d) => ({ ...d, status: 'warn' }), '#/status: must be one of'],
    ['reason outside enum', (d) => ({ ...d, reason: 'flaky' }), '#/reason: must be one of'],
    ['kind outside enum', (d) => ({ ...d, kind: 'shell' }), '#/kind: must be one of'],
    ['exitCode is a string', (d) => ({ ...d, exitCode: '2' }), 'expected integer|null'],
    ['exitCode is fractional', (d) => ({ ...d, exitCode: 1.5 }), 'expected integer|null'],
    ['checkId is not kebab-case', (d) => ({ ...d, checkId: 'Fleet Lint' }), 'does not match'],
    ['plugin is a path', (d) => ({ ...d, plugin: '../emberdoor-core' }), 'does not match'],
    ['evidence kind outside enum', (d) => ({ ...d, evidence: [{ kind: 'rumour', ref: 'x' }] }), 'must be one of'],
    ['evidence excerpt over maxLength', (d) => ({ ...d, evidence: [{ kind: 'stdout', ref: 'x', excerpt: 'x'.repeat(601) }] }), 'longer than 600'],
    ['negative duration', (d) => ({ ...d, durationMs: -1 }), 'below minimum 0'],
    ['startedAt is not a date-time', (d) => ({ ...d, startedAt: 'this morning' }), 'is not a valid date-time'],
    ['tool without version', (d) => ({ ...d, tool: { name: 'runner' } }), 'missing required property "version"'],
    ['args is a bare string', (d) => ({ ...d, args: '--json' }), 'expected array'],
    ['unexpected property', (d) => ({ ...d, verdict: 'ok' }), 'unexpected property "verdict"'],
  ],
  'pack.v3': [
    ['schema is pack.v2', (d) => ({ ...d, schema: 'pack.v2' }), 'must equal "pack.v3"'],
    ['kind outside enum', (d) => ({ ...d, pack: { ...d.pack, kind: 'tax' } }), '#/pack/kind: must be one of'],
    ['no boundary', (d) => without(d, 'boundary'), 'missing required property "boundary"'],
    ['controls of an older format', (d) => ({ ...d, controls: [] }), 'unexpected property "controls"'],
    ['no way to recognise the stack', (d) => ({ ...d, stack: { ...d.stack, detect: { stacks: [] } } }), 'detect'],
    ['a marker file in the pack', (d) => ({ ...d, stack: { ...d.stack, detect: { ...d.stack.detect, markers: ['package.json'] } } }), 'unexpected property "markers"'],
    ['a date of support in the pack', (d) => ({ ...d, stack: { ...d.stack, lifecycle: [{ product: 'node', end: '2027-04-30' }] } }), 'expected string'],
    ['check without a source', (d) => ({ ...d, stack: { ...d.stack, checks: [without(d.stack.checks[0], 'source')] } }), 'missing required property "source"'],
    ['source without the day it was read', (d) => ({ ...d, stack: { ...d.stack, checks: [{ ...d.stack.checks[0], source: { title: 'x', url: 'https://example.test' } }] } }), 'missing required property "checkedOn"'],
    ['tool that would be downloaded', (d) => ({ ...d, stack: { ...d.stack, tools: [{ ...d.stack.tools[0], from: 'npx' }] } }), 'from: must be one of'],
    ['tool named by a path', (d) => ({ ...d, stack: { ...d.stack, tools: [{ ...d.stack.tools[0], name: '../bin/x' }] } }), 'does not match'],
    ['reading item with a check in it', (d) => ({ ...d, stack: { ...d.stack, reading: [{ ...d.stack.reading[0], pattern: 'x' }] } }), 'unexpected property "pattern"'],
  ],
  'pack.v6': [
    ['schema is pack.v3', (d) => ({ ...d, schema: 'pack.v3' }), 'must equal "pack.v6"'],
    ['an industry pack stays in pack.v3', (d) => ({ ...d, pack: { ...d.pack, kind: 'industry' } }), '#/pack/kind: must be one of'],
    ['it does not say what code of the project runs', (d) => ({ ...d, stack: without(d.stack, 'runsCode') }), 'missing required property "runsCode"'],
    ['a total without a pattern', (d) => ({ ...d, stack: { ...d.stack, tools: [{ ...d.stack.tools[0], output: { ...d.stack.tools[0].output, totals: [{}] } }] } }), 'missing required property "pattern"'],
  ],
  'pack.v4': [
    ['schema is pack.v2', (d) => ({ ...d, schema: 'pack.v2' }), 'must equal "pack.v4"'],
    ['the day of the re-read is not a day', (d) => ({ ...d, controls: [{ ...d.controls[0], checkedOn: 'in December' }] }), 'checkedOn'],
    ['the text it was read against is not an address', (d) => ({ ...d, controls: [{ ...d.controls[0], source: 'the law' }] }), 'source'],
    ['a source with no word on when it was read', (d) => ({ ...d, pack: { ...d.pack, sources: [{ instrument: 'X', url: 'https://example.test' }] } }), 'missing required property "checkedOn"'],
    ['control without normative', (d) => ({ ...d, controls: [without(d.controls[0], 'normative')] }), 'missing required property "normative"'],
  ],
  'pack.v2': [
    ['schema is pack.v1', (d) => ({ ...d, schema: 'pack.v1' }), 'must equal "pack.v2"'],
    ['missing controls', (d) => without(d, 'controls'), 'missing required property "controls"'],
    ['kind outside enum', (d) => ({ ...d, pack: { ...d.pack, kind: 'law' } }), '#/pack/kind: must be one of'],
    ['header missing lastReviewed', (d) => ({ ...d, pack: without(d.pack, 'lastReviewed') }), 'missing required property "lastReviewed"'],
    ['normative outside enum', (d) => ({ ...d, controls: [{ ...d.controls[0], normative: 'advice' }] }), 'normative: must be one of'],
    ['control without normative', (d) => ({ ...d, controls: [without(d.controls[0], 'normative')] }), 'missing required property "normative"'],
    ['theme outside enum', (d) => ({ ...d, controls: [{ ...d.controls[0], theme: 'astrology' }] }), 'theme: must be one of'],
    ['repoObservable outside enum', (d) => ({ ...d, controls: [{ ...d.controls[0], repoObservable: 'some' }] }), 'repoObservable: must be one of'],
    ['check kind outside enum', (d) => ({ ...d, controls: [{ ...d.controls[0], checks: [{ id: 'a', kind: 'shell', target: 'x' }] }] }), 'kind: must be one of'],
    ['check flags with g', (d) => ({ ...d, controls: [{ ...d.controls[0], checks: [{ id: 'a', kind: 'regex', target: 'x', pattern: 'y', flags: 'g' }] }] }), 'does not match'],
    ['evidence hint without prefix', (d) => ({ ...d, controls: [{ ...d.controls[0], evidenceHints: ['look around', 'ask: x'] }] }), 'does not match'],
    ['mapsTo sourceDate not a date', (d) => ({ ...d, controls: [{ ...d.controls[0], mapsTo: [{ controlId: 'gbl-x', source: 'https://example.test', sourceDate: 'last year' }] }] }), 'does not match'],
    ['predicate with unknown key', (d) => ({ ...d, pack: { ...d.pack, appliesWhen: { someOf: ['markets.eu'] } } }), 'unexpected property "someOf"'],
    ['predicate always false', (d) => ({ ...d, pack: { ...d.pack, appliesWhen: { always: false } } }), 'must equal true'],
    ['rate value in rateTableSource', (d) => ({ ...d, rateTableSource: { ...d.rateTableSource, value: 22 } }), 'unexpected property "value"'],
    ['change without source', (d) => ({ ...d, changes: [without(d.changes[0], 'source')] }), 'missing required property "source"'],
    ['watch without checkedOn', (d) => ({ ...d, pack: { ...d.pack, watch: { stage: 'x' } } }), 'missing required property "checkedOn"'],
    ['unexpected top-level property', (d) => ({ ...d, rates: [] }), 'unexpected property "rates"'],
  ],
  'strike.v1': [
    ['missing mode', (d) => without(d, 'mode'), 'missing required property "mode"'],
    ['missing why', (d) => without(d, 'why'), 'missing required property "why"'],
    ['mode outside enum', (d) => ({ ...d, mode: 'ponder' }), '#/mode: must be one of'],
    ['class outside enum', (d) => ({ ...d, class: 'obvious' }), '#/class: must be one of'],
    ['angle kind outside enum', (d) => ({ ...d, angles: [{ variable: 'x', kind: 'persona', summary: 'y' }] }), 'must be one of'],
    ['angle without variable', (d) => ({ ...d, angles: [{ kind: 'minimal', summary: 'y' }] }), 'missing required property "variable"'],
    ['invert check without check', (d) => ({ ...d, invertChecks: [{ cause: 'x', result: 'pass' }] }), 'missing required property "check"'],
    ['two re-scans', (d) => ({ ...d, reScans: 2 }), 'above maximum 1'],
    ['why over maxLength', (d) => ({ ...d, why: 'x'.repeat(301) }), 'longer than 300'],
    ['unexpected property', (d) => ({ ...d, persona: 'world-class architect' }), 'unexpected property "persona"'],
  ],
  'delivery-step.v1': [
    ['missing previous', (d) => without(d, 'previous'), 'missing required property "previous"'],
    ['previous is not a hash', (d) => ({ ...d, previous: 'abc' }), '#/previous'],
    ['a step that names no delivery file', (d) => ({ ...d, actor: { kind: 'engine' } }), 'missing required property "tenantFileCommit"'],
    ['a time that is not UTC to the second', (d) => ({ ...d, at: '2026-12-01T08:05:00+01:00' }), '#/at'],
    ['a key that is a path', (d) => ({ ...d, subject: { kind: 'task', id: '../x' } }), '#/subject/id'],
    ['an address in place of a reference', (d) => ({ ...d, cause: { kind: 'item', ref: 'https://example.org/x' } }), '#/cause/ref'],
    ['a name beside an account', (d) => ({ ...d, evidence: [{ ...d.evidence[0], account: { provider: 'jira', accountId: '1', name: 'x' } }] }), 'unexpected property "name"'],
    ['a kind of subject nobody defined', (d) => ({ ...d, subject: { kind: 'environment', id: 'x' } }), '#/subject/kind: must be one of'],
    ['a title', (d) => ({ ...d, title: 'x' }), 'unexpected property "title"'],
  ],
  'test-authorization.v1': [
    ...['authorizer', 'signedDocument', 'window', 'inScope', 'exclude', 'allowedActivities', 'haltingCriteria', 'contacts', 'thirdPartyNotices', 'dataHandling'].map((k) => (
      [`missing ${k}`, (d) => without(d, k), `missing required property "${k}"`])),
    ['nothing in scope', (d) => ({ ...d, inScope: [] }), 'needs at least 1 items'],
    ['a window with no end', (d) => ({ ...d, window: without(d.window, 'end') }), 'missing required property "end"'],
    ['a document with no fingerprint', (d) => ({ ...d, signedDocument: { path: 'a.pdf' } }), 'missing required property "sha256"'],
    ['an activity nobody listed', (d) => ({ ...d, allowedActivities: ['anything'] }), '#/allowedActivities/0: must be one of'],
    ['two contacts', (d) => ({ ...d, contacts: d.contacts.slice(1) }), 'needs at least 3 items'],
    ['unexpected property', (d) => ({ ...d, override: true }), 'unexpected property "override"'],
  ],
  'graph.v1': [
    ['edge without evidence', (d) => ({ ...d, edges: [without(d.edges[0], 'evidence')] }), '#/edges/0: missing required property "evidence"'],
    ['edge with a score', (d) => ({ ...d, edges: [{ ...d.edges[0], confidence: 0.9 }] }), '#/edges/0/confidence'],
    ['basis outside enum', (d) => ({ ...d, edges: [{ ...d.edges[0], basis: 'guessed' }] }), 'must be one of'],
    ['node kind outside enum', (d) => ({ ...d, nodes: [{ ...d.nodes[0], kind: 'thing' }] }), 'must be one of'],
    ['node id with no kind', (d) => ({ ...d, nodes: [{ ...d.nodes[0], id: '/abs/a.mjs' }] }), 'does not match'],
    ['digest is not a hash', (d) => ({ ...d, build: { ...d.build, digest: 'x' } }), 'does not match'],
    ['unexpected property', (d) => ({ ...d, builtAt: '2026-12-24' }), 'unexpected property "builtAt"'],
    ['absolute path', (d) => ({ ...d, nodes: [{ ...d.nodes[0], path: '/etc/passwd' }] }), '#/nodes/0/path: does not match'],
    ['path that climbs out', (d) => ({ ...d, nodes: [{ ...d.nodes[0], path: '../../x' }] }), '#/nodes/0/path: does not match'],
    ['evidence out of the project', (d) => ({ ...d, edges: [{ ...d.edges[0], evidence: { path: '../../x', line: 1 } }] }), 'does not match'],
    ['absolute id', (d) => ({ ...d, nodes: [{ ...d.nodes[0], id: 'file:root//etc/passwd' }] }), '#/nodes/0/id: does not match'],
    ['absolute root label', (d) => ({ ...d, roots: [{ id: 'root', label: '/home/x' }] }), '#/roots/0/label: does not match'],
    ['edge end that is any text', (d) => ({ ...d, edges: [{ ...d.edges[0], from: 'somewhere' }] }), '#/edges/0/from: does not match'],
    ['no redaction count', (d) => ({ ...d, build: without(d.build, 'redacted') }), 'missing required property "redacted"'],
    ['no list of what could not be read', (d) => ({ ...d, build: without(d.build, 'errors') }), 'missing required property "errors"'],
  ],
  'environment.v1': [
    ['missing role', (d) => without(d, 'role'), 'missing required property "role"'],
    ['role outside enum', (d) => ({ ...d, role: 'staging' }), '#/role: must be one of'],
    ['a command as one line for a shell', (d) => ({ ...d, commands: { deploy: 'node deploy.mjs' } }), '#/commands/deploy'],
    ['an approval that is not a name', (d) => ({ ...d, approval: 'By mail' }), '#/approval: does not match'],
    ['a credential name in lower case', (d) => ({ ...d, credentials: ['prod role'] }), '#/credentials/0'],
    ['unexpected property', (d) => ({ ...d, password: 'x' }), 'unexpected property "password"'],
  ],
  'tenant.v2': [
    ['a request that names nobody', (d) => ({ ...d, reconciliations: [without(d.reconciliations[0], 'by')] }), 'missing required property "by"'],
    ['a request that names no step', (d) => ({ ...d, reconciliations: [{ ...d.reconciliations[0], upTo: 'all' }] }), '#/reconciliations/0/upTo'],
    ['a request with no late fact', (d) => ({ ...d, reconciliations: [{ ...d.reconciliations[0], late: [] }] }), '#/reconciliations/0/late'],
    ['a request that says which state it wants', (d) => ({ ...d, reconciliations: [{ ...d.reconciliations[0], to: 'live' }] }), 'unexpected property "to"'],
    ['a confirmation that names nobody', (d) => ({ ...d, confirmations: [without(d.confirmations[0], 'by')] }), 'missing required property "by"'],
    ['a confirmation of a release without its commit', (d) => ({ ...d, confirmations: [{ ...d.confirmations[0], release: { id: 'r-8' } }] }), 'missing required property "commit"'],
    ['a confirmation that names no later commit', (d) => ({ ...d, confirmations: [{ ...d.confirmations[0], laterCommits: [] }] }), '#/confirmations/0/laterCommits'],
    ['a confirmation with a short commit id', (d) => ({ ...d, confirmations: [{ ...d.confirmations[0], laterCommits: ['abc1234'] }] }), '#/confirmations/0/laterCommits/0'],
    ['a confirmation without a reason', (d) => ({ ...d, confirmations: [without(d.confirmations[0], 'reason')] }), 'missing required property "reason"'],
    ['a confirmation that means something else', (d) => ({ ...d, confirmations: [{ ...d.confirmations[0], meaning: 'delivered' }] }), '#/confirmations/0/meaning: must be one of'],
    ['a word for a run that the platform deleted', (d) => ({ ...d, statements: [] }), 'unexpected property "statements"'],
    ['a development branch that git refuses', (d) => ({ ...d, branches: { development: 'a..b' } }), '#/branches/development'],
    ['a list of branches that is not one', (d) => ({ ...d, branches: { mergeInto: 'develop' } }), '#/branches/mergeInto'],
    ['a branch with a use nobody defined', (d) => ({ ...d, branches: { release: 'next' } }), 'unexpected property "release"'],
    ['one environment said with a no', (d) => ({ ...d, oneEnvironment: false }), '#/oneEnvironment'],
    ['schema id of v1', (d) => ({ ...d, schema: 'tenant.v1' }), '#/schema: must equal "tenant.v2"'],
  ],
  'tenant.v1': [
    ['a label with no text', (d) => ({ ...d, stateLabels: [{ kind: 'task', state: 'planned', label: '' }] }), '#/stateLabels/0/label'],
    ['a role left out with no reason', (d) => ({ ...d, notUsed: [{ role: 'acceptance' }] }), 'missing required property "reason"'],
    ['a site with a password in it', (d) => ({ ...d, tracker: { ...d.tracker, site: 'https://a:b@example.com' } }), '#/tracker/site'],
    ['a site with a path that goes up', (d) => ({ ...d, tracker: { ...d.tracker, site: 'https://example.com/../x' } }), '#/tracker/site'],
    ['one chat that is not in a list', (d) => ({ ...d, chat: d.chat[0] }), '#/chat'],
    ['one list of approvers for the whole file', (d) => ({ ...d, approvers: { production: [{ provider: 'github', accountId: '1002' }] } }), 'unexpected property "approvers"'],
    ['a request, which only v2 has', (d) => ({ ...d, reconciliations: [] }), 'unexpected property "reconciliations"'],
    ['a confirmation, which only v2 has', (d) => ({ ...d, confirmations: [] }), 'unexpected property "confirmations"'],
    ['a development branch, which only v2 has', (d) => ({ ...d, branches: { development: 'develop' } }), 'unexpected property "branches"'],
    ['one environment, which only v2 has', (d) => ({ ...d, oneEnvironment: true }), 'unexpected property "oneEnvironment"'],
    ['missing environments', (d) => without(d, 'environments'), 'missing required property "environments"'],
    ['a value in place of a credential name', (d) => ({ ...d, tracker: { ...d.tracker, credentials: { token: 'a value, not a name' } } }), '#/tracker/credentials/token'],
    ['an address with user info', (d) => ({ ...d, tracker: { ...d.tracker, site: 'https://user:pass@example.com' } }), '#/tracker/site'],
    ['a path that leaves the repository', (d) => ({ ...d, components: [{ ...d.components[0], path: '../other' }] }), '#/components/0/path'],
    ['a broken environment inside', (d) => ({ ...d, environments: [{ ...d.environments[0], order: 'first' }] }), '#/environments/0/order'],
    ['unexpected property', (d) => ({ ...d, webhook: 'x' }), 'unexpected property "webhook"'],
  ],
  'signal.v1': [
    ['missing trigger', (d) => without(d, 'trigger'), 'missing required property "trigger"'],
    ['missing evidence', (d) => without(d, 'evidence'), 'missing required property "evidence"'],
    ['claim over 300 characters', (d) => ({ ...d, claim: 'x'.repeat(301) }), 'longer than 300'],
    ['basis outside enum', (d) => ({ ...d, basis: 'guess' }), '#/basis: must be one of'],
    ['urgency outside enum', (d) => ({ ...d, urgency: 'high' }), '#/urgency: must be one of'],
    ['a verdict in place of a question', (d) => ({ ...d, asksFor: 'This breaks the law.' }), '#/asksFor: does not match'],
    ['an owner that is a sentence', (d) => ({ ...d, suggestedOwner: 'someone in legal' }), '#/suggestedOwner: does not match'],
    ['a disposition with no author', (d) => ({ ...d, disposition: { outcome: 'discarded', reason: 'x' } }), 'missing required property "by"'],
    ['outcome outside enum', (d) => ({ ...d, disposition: { ...d.disposition, outcome: 'ignored' } }), '#/disposition/outcome: must be one of'],
    ['a severity, which a signal does not give', (d) => ({ ...d, severity: 'high' }), 'unexpected property "severity"'],
  ],
  'change-impact.v1': [
    ['no departments', (d) => ({ ...d, departments: [] }), 'needs at least 1 items'],
    ['a department with no artefact', (d) => ({ ...d, departments: [{ department: 'support', artefacts: [] }] }), 'needs at least 1 items'],
    ['missing change', (d) => without(d, 'change'), 'missing required property "change"'],
    ['a waiver with no owner', (d) => ({ ...d, departments: [{ department: 'legal', artefacts: [{ path: 'a.md', waiver: { reason: 'x', until: '2026-06-30' } }] }] }), 'missing required property "owner"'],
    ['a waiver with no date', (d) => ({ ...d, departments: [{ department: 'legal', artefacts: [{ path: 'a.md', waiver: { owner: 'x', reason: 'x' } }] }] }), 'missing required property "until"'],
    ...['../other/a.md', '/etc/a.md', 'a/../../b.md', 'support\\a.md', 'C:/a.md', 'support/', './a.md', 'a//b.md'].map((bad) => (
      [`the path ${bad}`, (d) => ({ ...d, departments: [{ department: 'support', artefacts: [{ path: bad }] }] }), '#/departments/0/artefacts/0/path: does not match'])),
    ['unexpected property', (d) => ({ ...d, approved: true }), 'unexpected property "approved"'],
  ],
};

describe('published contracts', () => {
  const shipped = fs.readdirSync(SCHEMA_DIR).filter((f) => f.endsWith('.schema.json')).map((f) => f.replace('.schema.json', '')).sort();

  test('every shipped contract has a fixture here, and no fixture is orphaned', () => {
    assert.deepEqual(Object.keys(VALID).sort(), shipped);
    assert.deepEqual(Object.keys(INVALID).sort(), shipped);
  });

  for (const id of shipped) {
    describe(id, () => {
      test('passes the validator keyword audit', () => {
        const { schema } = loadSchema(id, SCHEMA_DIR);
        // An unusable schema is reported on its own, ahead of any data error.
        const report = validate(schema, {}, { schemaDir: SCHEMA_DIR });
        assert.ok(!report.some((e) => /unsupported schema keyword|implements only|only "additionalProperties"|tuple form/.test(e)), report.join('; '));
      });

      test('accepts a conforming instance', () => {
        assert.deepEqual(check(id, VALID[id]), []);
      });

      for (const [label, mutate, expected] of INVALID[id]) {
        test(`rejects: ${label}`, () => {
          const errors = check(id, mutate(VALID[id]));
          assert.ok(errors.length > 0, 'a broken instance was accepted');
          assert.ok(errors.some((e) => e.includes(expected)), `expected "${expected}" in: ${errors.join('; ')}`);
        });
      }
    });
  }
});

describe('contract boundaries', () => {
  const finding = (n) => ({ ...VALID['finding.v1'], id: `F-${n}` });

  test('review.v1 embeds a conforming finding.v1', () => {
    assert.deepEqual(check('review.v1', { ...VALID['review.v1'], findings: [finding(1)] }), []);
  });

  test('review.v1 reports a broken embedded finding at its own pointer', () => {
    const broken = without(finding(1), 'failureScenario');
    const errors = check('review.v1', { ...VALID['review.v1'], findings: [finding(0), broken] });
    assert.ok(errors.some((e) => e.startsWith('#/findings/1') && e.includes('failureScenario')), errors.join('; '));
    assert.ok(!errors.some((e) => e.startsWith('#/findings/0')), errors.join('; '));
  });

  test('review.v1 enforces the embedded finding enum and maxLength', () => {
    const errors = check('review.v1', {
      ...VALID['review.v1'],
      findings: [{ ...finding(1), severity: 'urgent' }, { ...finding(2), title: 'x'.repeat(121) }],
    });
    assert.ok(errors.some((e) => e.startsWith('#/findings/0/severity') && e.includes('must be one of')), errors.join('; '));
    assert.ok(errors.some((e) => e.startsWith('#/findings/1/title') && e.includes('longer than 120')), errors.join('; '));
  });

  test('review.v1 holds the boundary with two hundred embedded findings', () => {
    const findings = Array.from({ length: 200 }, (_, i) => (i === 137 ? without(finding(i), 'summary') : finding(i)));
    const errors = check('review.v1', { ...VALID['review.v1'], findings });
    assert.equal(errors.length, 1, errors.join('; '));
    assert.ok(errors[0].startsWith('#/findings/137') && errors[0].includes('summary'), errors[0]);
  });

  test('a control character in a string field does not crash the validator', () => {
    const errors = check('fact.v1', { ...VALID['fact.v1'], body: 'before\x00after' });
    assert.ok(Array.isArray(errors));
  });
});

describe('handoff.v2 against handoff.v1', () => {
  const v2 = VALID['handoff.v2'];
  const v1 = VALID['handoff.v1'];
  const STATUSES = ['complete', 'partial', 'awaiting-reply', 'blocked', 'in-progress'];

  for (const status of STATUSES) {
    test(`handoff.v2 accepts status ${status}`, () => {
      assert.deepEqual(check('handoff.v2', { ...v2, status }), []);
    });
  }

  test('awaiting-reply and in-progress are legal in v2 and illegal in v1', () => {
    for (const status of ['awaiting-reply', 'in-progress']) {
      assert.deepEqual(check('handoff.v2', { ...v2, status }), [], `v2 must accept ${status}`);
      const errors = check('handoff.v1', { ...v1, status });
      assert.ok(errors.some((e) => e.includes('#/status: must be one of')), `v1 must reject ${status}: ${errors.join('; ')}`);
    }
  });

  test('the three statuses v1 already had are legal in both', () => {
    for (const status of ['complete', 'partial', 'blocked']) {
      assert.deepEqual(check('handoff.v1', { ...v1, status }), []);
      assert.deepEqual(check('handoff.v2', { ...v2, status }), []);
    }
  });

  test('an artifact without a schema id is legal in v2 and illegal in v1', () => {
    const artifacts = [{ path: 'src/example.js' }];
    assert.deepEqual(check('handoff.v2', { ...v2, artifacts }), []);
    const errors = check('handoff.v1', { ...v1, artifacts });
    assert.ok(errors.some((e) => e.includes('missing required property "schema"')), errors.join('; '));
  });

  test('a v1 document is not a v2 document, and the reverse', () => {
    assert.ok(check('handoff.v2', v1).some((e) => e.includes('#/schema: must equal "handoff.v2"')));
    assert.ok(check('handoff.v2', { ...v1, schema: 'handoff.v2' }).some((e) => e.includes('missing required property "to"')));
    assert.ok(check('handoff.v1', v2).some((e) => e.includes('#/schema: must equal "handoff.v1"')));
  });

  test('reviewBy is optional in v2', () => {
    assert.deepEqual(check('handoff.v2', without(v2, 'reviewBy')), []);
    assert.equal(loadSchema('handoff.v2', SCHEMA_DIR).schema.required.includes('reviewBy'), false);
  });

  test('only to is newly required relative to v1', () => {
    const required = (id) => loadSchema(id, SCHEMA_DIR).schema.required;
    assert.deepEqual(required('handoff.v2').filter((r) => !required('handoff.v1').includes(r)), ['to']);
  });
});

test('a closed contract refuses an unknown key called like something every object has', () => {
  const schema = { type: 'object', required: ['toString'], properties: { name: { type: 'string' } }, additionalProperties: false };
  const errors = validate(schema, JSON.parse('{"name":"x","constructor":"a","valueOf":"b","__proto__":"c"}'));
  for (const key of ['constructor', 'valueOf', '__proto__']) assert.ok(errors.some((e) => e.includes(`unexpected property "${key}"`)), `${key}: ${errors}`);
  assert.ok(errors.some((e) => e.includes('missing required property "toString"')), String(errors));
});

test('tenant.v1 and environment.v1 are, byte for byte, what 0.3.6 released', () => {
  const released = { 'tenant.v1': '2fcf2b5496e032bb4b9d9750a5fc899ced02d213', 'environment.v1': 'fee25d142462e959653e7ca805c403fa7e4503e5' };
  for (const [id, blob] of Object.entries(released)) {
    // The name git gives to a file. A checkout on Windows may end its lines with CR LF.
    const text = fs.readFileSync(path.join(SCHEMA_DIR, `${id}.schema.json`), 'utf8').replaceAll('\r\n', '\n');
    assert.equal(createHash('sha1').update(`blob ${Buffer.byteLength(text)}\0${text}`).digest('hex'), blob, `${id}: a change to a published format is a new version`);
  }
});

test('tenant.v2 is tenant.v1 with two lists and the order of the project, so a v1 file needs only the other id', () => {
  const [v1, v2] = ['tenant.v1', 'tenant.v2'].map((id) => loadSchema(id, SCHEMA_DIR).schema);
  const { schema: ignored, reconciliations, confirmations, branches, oneEnvironment, ...rest } = v2.properties;
  const { schema: alsoIgnored, ...before } = v1.properties;
  assert.ok(reconciliations && confirmations && branches && oneEnvironment);
  assert.deepEqual([rest, v2.required], [before, v1.required]);
  assert.deepEqual(check('tenant.v2', { ...VALID['tenant.v1'], schema: 'tenant.v2' }), []);
});
