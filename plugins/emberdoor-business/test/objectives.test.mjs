/** Objectives, key results, assumptions, deliberations and locks: each check with its 0, 1 and 2. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { project } from './helpers.mjs';

const DUE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'review-due.mjs');
const rules = (r) => [...new Set(r.findings.map((f) => f.rule))].sort();
const due = (root, ...argv) => { const r = spawnSync(process.execPath, [DUE, '--root', root, '--json', ...argv], { encoding: 'utf8' }); return { ...JSON.parse(r.stdout), code: r.status }; };

const RANGE = { business: { okrRange: { objectives: [1, 3], keyResults: [1, 2] } } };
const TOP = { id: 'o1', objective: 'Customers get an answer the same day', period: '2027-Q1', top: true, owner: 'Ada Rossi', state: 'active', reviewOn: '2027-03-31' };
const LOW = { ...TOP, id: 'o2', objective: 'Nobody waits at night', top: false, parent: 'o1' };
const KR = { id: 'k1', objective: 'o1', keyResult: 'Median first reply falls to 24 hours', unit: 'hours', baseline: 71, target: 24, dueOn: '2027-03-31', owner: 'Ada Rossi', measuredBy: 'exports/tickets.csv' };
const okr = ({ objectives = [TOP], results = [KR], config = RANGE, ...more } = {}, ...argv) => project({ rows: { ...(objectives && { objectives }), 'key-results': results, ...more }, config }).script('okr-lint.mjs', '--on', '2026-12-31', ...argv);

test('M32: a key result that is an activity with no number exits 1, and one with a figure does not', () => {
  assert.equal(okr().code, 0);
  assert.deepEqual(rules(okr({ results: [{ ...KR, keyResult: 'Assess customer satisfaction' }] })), ['activity']);
  for (const keyResult of ['Valutare la soddisfazione dei clienti', 'Assess customer satisfaction in Q1', 'Assess B2B customers', 'Assessing customer satisfaction', 'Assess customers by 2027-03-31', 'Assess customers in 2027',
    'Valutiamo la soddisfazione nel 2027', 'Valutazione dei clienti B2B']) assert.deepEqual(rules(okr({ results: [{ ...KR, keyResult }] })), ['activity'], keyResult);
  assert.deepEqual(rules(okr({ results: [{ ...KR, keyResult: 'Aiutare 40 scuole ad aprire nel Q1' }] })), []);
  assert.equal(okr({ results: [{ ...KR, keyResult: 'Help 40 schools open' }] }).code, 0);
  const { baseline, target, ...bare } = KR;
  assert.equal(okr({ results: [{ ...bare, keyResult: 'Assess customer satisfaction' }] }).code, 1, 'no number anywhere');
});

test('M32: a key result without a source exits 1, a missing file or a range nobody chose exits 2', () => {
  const { measuredBy, ...noSource } = KR;
  const r = okr({ results: [noSource] });
  assert.equal(r.code, 1);
  assert.match(r.findings[0].message, /k1 measuredBy/);
  assert.equal(okr({ objectives: null }).code, 2);
  assert.equal(project({ config: RANGE }).script('okr-lint.mjs').code, 2);
  assert.match(okr({ config: {} }).unmeasured.join(), /okrRange.*re:Work/);
  assert.equal(okr({}, '--period', '2030-Q4').code, 2, 'a period with no objective');
});

test('M32: how many, unknown metrics, and grades that are computed', () => {
  assert.deepEqual(rules(okr({ results: [KR, { ...KR, id: 'k2' }, { ...KR, id: 'k3' }] })), ['key-result-count']);
  assert.deepEqual(rules(okr({ results: [] , objectives: [TOP] })).filter((x) => x === 'key-result-count'), ['key-result-count']);
  assert.deepEqual(rules(okr({ results: [{ ...KR, metric: 'first-reply' }] })), ['unknown-metric']);
  const measured = okr({ results: [{ ...KR, actual: 47.5, measuredOn: '2026-12-30' }] });
  assert.ok(measured.facts.some((f) => f.startsWith('grade k1  0.50')), measured.facts.join('\n'));
  assert.ok(measured.facts.includes('grade o1  0.50  (plain mean of 1)'));
  assert.equal(okr({ results: [{ ...KR, grade: 0.9 }] }).code, 1, 'a typed grade is refused');
});

test('REQ-K410B-007: the cascade, and the review day swept by review-due', () => {
  const both = [KR, { ...KR, id: 'k2', objective: 'o2' }];
  assert.equal(okr({ objectives: [TOP, LOW], results: both }).code, 0);
  const lost = okr({ objectives: [TOP, { ...LOW, parent: 'o9' }], results: both });
  assert.equal(lost.code, 1);
  assert.ok(lost.findings.some((f) => /o2 parent/.test(f.message) && /o9/.test(f.message)));
  const alone = { objectives: [TOP, { ...TOP, id: 'o3' }, LOW], results: [...both, { ...KR, id: 'k3', objective: 'o3' }] };
  assert.deepEqual(rules(okr(alone)), ['nobody-serves-it']);
  assert.equal(okr({ ...alone, config: { business: { ...RANGE.business, okrOrphans: 'review' } } }).code, 0);
  assert.deepEqual(rules(okr({ objectives: [TOP, LOW], results: both, config: { business: { ...RANGE.business, okrDepth: 1 } } })), ['too-deep']);
  assert.ok(rules(okr({ objectives: [TOP, { ...LOW, parent: 'o3' }, { ...LOW, id: 'o3', parent: 'o2' }], results: [...both, { ...KR, id: 'k3', objective: 'o3' }] })).includes('circle'));

  const p = project({ rows: { objectives: [TOP, { ...TOP, id: 'old', state: 'closed' }] } });
  const late = due(p.root, '--on', '2027-04-01');
  assert.equal(late.code, 1);
  assert.deepEqual(late.overdue.map((i) => [i.source, i.what, i.daysOverdue]), [['register', 'o1: Customers get an answer the same day', 1]]);
  assert.equal(due(p.root, '--on', '2027-03-31').code, 0);
  assert.equal(due(project({ files: { '.emberdoor/registers/objectives.json': '{' } }).root).code, 2, 'a register that cannot be read');
  assert.equal(due(project({ files: { '.emberdoor/registers/objectives.csv': 'id;objective;owner;state;reviewOn\no1;x;Ada Rossi;active;2027-03-31\n' } }).root, '--on', '2027-04-02').overdue.length, 1);
});

const A = { id: 'a1', plan: 'ADR-0042', statement: 'Trials connect a calendar', grade: 'C', falsifiedBy: 'Less than 30 of 100 do', measuredBy: 'exports/trials.csv', checkOn: '2027-02-01', owner: 'Ada Rossi' };
const RISK = { schema: 'risk.v1', producedBy: 'decision-steward', id: 'R-1', title: 'Trials do not connect a calendar', category: 'operational', probability: 0.4, impactEur: 5000, mitigation: 'Ask at sign-up', owner: 'Ada Rossi', status: 'open' };
const assume = (rows, files = {}, ...argv) => project({ rows: { assumptions: rows }, files }).script('assumption-lint.mjs', '--on', '2026-12-31', ...argv);

test('REQ-K410B-004: an assumption nothing can prove false, a weak one with no risk, and the sweep', () => {
  assert.equal(assume([A]).code, 0);
  const { falsifiedBy, ...blind } = A;
  const r = assume([blind]);
  assert.equal(r.code, 1);
  assert.match(r.findings[0].message, /^a1 falsifiedBy/);
  const weak = { ...A, grade: 'E' };
  assert.deepEqual(rules(assume([weak])), ['no-risk']);
  const withRisk = [{ ...weak, risk: 'risks/r1.json' }];
  assert.equal(assume(withRisk, { 'risks/r1.json': JSON.stringify(RISK) }).code, 0);
  assert.deepEqual(rules(assume(withRisk, { 'risks/r1.json': JSON.stringify({ ...RISK, probability: 4 }) })), ['risk-not-valid']);
  assert.equal(assume(withRisk, { 'risks/r1.json': 'x' }).code, 2);
  assert.equal(assume([A], {}, '--plan', 'ADR-1').code, 2);
  assert.equal(project({}).script('assumption-lint.mjs').code, 2);
  assert.deepEqual(due(project({ rows: { assumptions: [A] } }).root, '--on', '2027-02-02').overdue.map((i) => i.what), ['a1: Trials connect a calendar']);
  assert.equal(due(project({ rows: { assumptions: [{ ...A, measured: '55 of 100', measuredOn: '2027-01-30' }] } }).root, '--on', '2027-02-02').code, 0);
});

const claim = { text: 'Half of the refunds come in week one', grade: 'A', source: 'exports/refunds.csv' };
const RECORD = {
  type: 'pricing',
  brief: { question: 'Do we raise the price?', options: ['Raise it', 'Carry on as today'], reversible: true, successMeasure: 'Paying customers in June' },
  views: [
    { agent: 'business-case-analyst', text: 'The margin covers support only above the new price.', claims: [claim], dissent: [] },
    { agent: 'positioning-strategist', text: 'People compare us with doing it by hand, which costs nothing.', claims: [claim], dissent: [{ point: 'Not before the summer' }] },
  ],
  critique: { agent: 'evidence-verifier', text: 'Neither view measured who leaves.' },
  synthesis: { text: 'Both see a price that is too low.', dissents: [{ agent: 'positioning-strategist', point: 'Not before the summer', reason: 'Schools buy in June' }] },
  decision: { by: 'Ada Rossi', chosen: 'Raise it', decidedOn: '2026-12-31', expectedResult: '40 paying customers', reviewOn: '2027-06-30' },
};
const NAME = '.emberdoor/deliberations/price.json';
const lint = (record, business = { deliberationMinViews: 2 }) => project({ files: { [NAME]: typeof record === 'string' ? record : JSON.stringify(record) }, config: { business } }).script('deliberation-lint.mjs', NAME);
const withView = (i, change) => ({ ...RECORD, views: RECORD.views.map((v, n) => (n === i ? { ...v, ...change } : v)) });

test('REQ-K410B-003: separate views, dissent kept, a person decides', () => {
  assert.deepEqual(lint(RECORD).findings, []);
  assert.equal(lint(RECORD).code, 0);
  const quoted = withView(1, { text: `As was said, ${RECORD.views[0].text} That is wrong because buyers do not see it.` });
  assert.equal(lint(quoted).code, 0, 'nine words in common are below the run of ten');
  const longer = 'The margin covers the cost of support only above the new price of the plan.';
  assert.deepEqual(rules(lint({ ...RECORD, views: [{ ...RECORD.views[0], text: longer }, { ...RECORD.views[1], text: `I read this: ${longer}` }] })), ['view-quotes-view']);
  assert.deepEqual(rules(lint({ ...RECORD, synthesis: { ...RECORD.synthesis, dissents: [] } })), ['dissent-lost']);
  assert.deepEqual(rules(lint({ ...RECORD, decision: undefined })), ['nobody-decided']);
  assert.deepEqual(rules(lint({ ...RECORD, decision: { ...RECORD.decision, by: 'business-case-analyst' } })), ['not-a-person']);
  assert.deepEqual(rules(lint(withView(0, { claims: [{ text: 'x' }] }))), ['claim-not-graded']);
  assert.deepEqual(rules(lint(withView(0, { claims: [{ ...claim, kind: 'synthetic' }] }))), ['synthetic-with-grade']);
  assert.deepEqual(rules(lint({ ...RECORD, critique: null })), ['no-critique']);
  assert.equal(lint({ ...RECORD, critique: null }, { deliberationMinViews: 2, critiqueOptionalWhenReversible: true }).code, 0);
  assert.deepEqual(rules(lint(RECORD, { deliberationMinViews: 3, deliberationRoles: { pricing: ['privacy-engineer'] } })), ['role-missing', 'too-few-views']);
});

test('REQ-K410B-003: what cannot be read is 2, and review-due lists the decision after its day', () => {
  assert.equal(lint(RECORD, {}).code, 2);
  assert.equal(lint('{}').code, 2);
  assert.equal(lint('nope').code, 2);
  assert.equal(project({}).script('deliberation-lint.mjs', 'none.json').code, 2);
  const at = (record) => due(project({ files: { [NAME]: JSON.stringify(record) } }).root, '--on', '2027-07-01');
  assert.deepEqual(at(RECORD).overdue.map((i) => [i.source, i.by]), [['deliberation', 'Ada Rossi']]);
  assert.equal(at({ ...RECORD, decision: { ...RECORD.decision, actualOutcome: '51' } }).code, 0);
});

const OLD = '# 0003. Price\n\n- **Date:** 2026-12-01\nlockedUntil: 2027-03-01\nreleaseTriggers: churn above 8%; supplier leaves\n';
const locks = (next, old = OLD) => due(project({ files: { 'docs/adr/0003-price.md': old, 'docs/adr/0004-again.md': `# 0004. Price again\n\n- **Date:** 2027-01-10\n- **Supersedes:** 0003\n${next}` } }).root, '--check-locks');

test('REQ-K410B-005: a locked decision is reopened early only with a reason on record', () => {
  assert.equal(locks('').code, 1);
  assert.equal(locks('').found[0].supersedes, 'docs/adr/0003-price.md');
  const written = (old, next) => due(project({ files: { 'docs/adr/0003-price.md': old, 'docs/adr/0004-again.md': `# 0004. Price again\n\n- **Date:** 2027-01-10\n${next}` } }).root, '--check-locks').code;
  assert.equal(written(OLD, '- **Supersedes:** 0009, 0003\n'), 1, 'the second number too');
  assert.equal(written(`${OLD}- **Status:** superseded by 0004\n`, ''), 1, 'written in the old one only');
  assert.equal(written(`${OLD}- **Status:** accepted\n`, ''), 0);
  assert.equal(locks('releaseReason: the law changed\n').code, 0);
  assert.equal(locks('triggerFired: churn above 8%, 9.1% on 2027-01-09\n').code, 0);
  assert.equal(locks('triggerFired: we changed our mind\n').code, 1);
  assert.equal(locks('triggerFired: churn above 8%\n').code, 1, 'it does not say what was seen');
  assert.equal(locks('', OLD.replace('2027-03-01', '2027-01-10')).code, 0, 'on the day itself the lock is over');
  assert.equal(locks('', OLD.replace('2027-03-01', '1 marzo')).code, 2);
  const both = due(project({ files: { 'docs/adr/0003-price.md': OLD, 'docs/adr/0004-again.md': '# 0004. Price again\n\n- **Date:** 2027-01-10\n- **Supersedes:** 0003\n', 'docs/adr/0005-other.md': OLD.replace('2027-03-01', '1 marzo') } }).root, '--check-locks');
  assert.equal(both.code, 1, 'a finding counts beside something not measured');
  assert.equal(both.unmeasured.length, 1);
  assert.equal(due(project({}).root, '--check-locks').code, 2, 'no decisions to read');
});
