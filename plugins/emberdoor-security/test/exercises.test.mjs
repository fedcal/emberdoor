/** Hunts, tabletop exercises and the purple loop (ROADMAP M116). Every record is invented. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { loadSchema, validate } from '../../emberdoor-core/lib/emberdoor.mjs';
import { run } from '../scripts/check-exercises.mjs';
import { at, permission, sha256 } from '../../emberdoor-core/test/authorization-fixture.mjs';
import { answer, project, rulesOf } from './project.mjs';

const now = new Date('2026-12-31T12:00:00Z');
const ask = (root, what, opts = {}) => answer(run, ['--root', root, '--what', what], { now, ...opts });
const described = (id) => JSON.parse(fs.readFileSync(new URL(`../registers/${id}.json`, import.meta.url), 'utf8')).example[0];

const HUNT = described('hunts');
const source = (id, from, to, log = 'sign-ins') => ({ id, hunt: 'hunt-1', log, file: { path: 'log.txt', sha256: sha256('log') }, from, to });
const WHOLE = source('s1', '2026-12-01T00:00:00Z', '2026-12-12T00:00:00Z');
const hunted = (change, sources = [WHOLE]) => project({ 'log.txt': 'log' }, { hunts: [{ ...HUNT, ...change }], ...(sources ? { 'hunt-sources': sources } : {}) });

test('a hunt over logs that cover the time is whole; a gap in one log is found', async () => {
  assert.equal((await ask(hunted({}), 'hunt')).code, 0);
  const joined = [source('a', '2026-12-01T00:00:00Z', '2026-12-06T00:00:00Z'), source('b', '2026-12-06T00:00:00Z', '2026-12-12T00:00:00Z')];
  assert.equal((await ask(hunted({}, joined), 'hunt')).code, 0);
  for (const sources of [[source('a', '2026-12-04T00:00:00Z', '2026-12-12T00:00:00Z')], [source('a', '2026-12-01T00:00:00Z', '2026-12-09T00:00:00Z')], [joined[0], source('b', '2026-12-07T00:00:00Z', '2026-12-12T00:00:00Z')], [joined[0], { ...joined[1], log: 'firewall' }]]) {
    const r = await ask(hunted({}, sources), 'hunt');
    assert.equal(r.code, 1);
    assert.deepEqual(rulesOf(r), ['range-does-not-cover']);
  }
});

test('a find leads to an alert or a rule; a hunt with no logs is not an answer', async () => {
  assert.deepEqual(rulesOf(await ask(hunted({ result: 'found' }), 'hunt')), ['found-and-left']);
  assert.equal((await ask(hunted({ result: 'found', detection: 'A rule for sign-ins with a revoked key.' }), 'hunt')).code, 0);
  assert.equal((await ask(hunted({ result: 'could-not-search', resultLine: 'The logs were deleted.' }), 'hunt')).code, 2);
  assert.equal((await ask(hunted({}, null), 'hunt')).code, 2);
  assert.equal((await ask(hunted({}, [{ ...WHOLE, id: 'x', hunt: 'hunt-1', file: { path: 'log.txt', sha256: sha256('changed') } }]), 'hunt')).code, 1);
  assert.equal((await ask(project({ 'a.txt': 'x' }), 'hunt')).code, 2);
});

const RUNBOOK = '# Incident\n\n## 1. Block the account\n\nText.\n\n- Save the memory: first of all\n';
const DECISION = described('exercise-decisions');
const held = (change = {}, decisions = [DECISION], { max = 180, runbook = RUNBOOK } = {}) => project(
  { 'docs/exercises/stolen-laptop.md': 'A laptop is gone.', ...(runbook ? { 'docs/runbooks/incident.md': runbook } : {}), '.emberdoor/config.json': max ? { security: { exercise: { maxAgeDays: max } } } : {} },
  { exercises: [{ ...described('exercises'), ...change }], 'exercise-decisions': decisions },
);

test('an exercise holds the event, the decision, and the step used or an action for the missing one', async () => {
  assert.equal((await ask(held(), 'tabletop')).code, 0);
  const used = { ...DECISION, runbook: 'used', action: undefined, actionOwner: undefined, dueOn: undefined };
  for (const step of ['Block the account', 'Save the memory']) assert.equal((await ask(held({}, [{ ...used, step }]), 'tabletop')).code, 0, step);
  const cases = [[[{ ...used, step: 'Call the press' }], 'step-not-in-runbook'], [[used], 'used-without-step'], [[{ ...DECISION, action: undefined }], 'missing-without-action'], [[{ ...DECISION, dueOn: '2026-12-20' }], 'action-late'], [[{ ...DECISION, exercise: 'ex-0' }], 'no-decision']];
  for (const [decisions, rule] of cases) { const r = await ask(held({}, decisions), 'tabletop'); assert.ok(r.code > 0 && rulesOf(r).includes(rule), `${rule} ${r.text}`); }
  assert.equal((await ask(held({}, [{ ...DECISION, dueOn: '2026-12-20', doneOn: '2026-12-19' }]), 'tabletop')).code, 0);
  const empty = await ask(held({}, []), 'tabletop');
  assert.deepEqual([empty.code, rulesOf(empty)], [2, []], 'a register nobody filled in');
  assert.match(empty.report.unmeasured.join(), /no-decision/);
});

test('an old exercise is found with its age; no limit and no runbook are not measured', async () => {
  const old = await ask(held({ heldOn: '2026-01-10' }), 'tabletop');
  assert.equal(old.code, 1);
  assert.match(old.report.findings[0].message, /355 days ago, and you allow 180/);
  assert.match((await ask(held({}, [DECISION], { max: null }), 'tabletop')).text, /How many days old/);
  const none = await ask(held({}, [DECISION], { runbook: null }), 'tabletop');
  assert.equal(none.code, 2);
  assert.match(none.text, /no-runbook/);
});

test('an exercise is a review.v1 with each event, and a plan.v1 with one action for each missing step', async () => {
  const later = { ...DECISION, id: 'd-3', order: 3, event: `A reporter calls. ${'x'.repeat(900)}`, action: 'Add who answers a reporter.', doneOn: '2026-12-30' };
  const used = { ...DECISION, id: 'd-2', order: 2, event: 'The laptop is switched on.', runbook: 'used', step: 'Block the account', action: undefined, actionOwner: undefined, dueOn: undefined };
  const { report } = await ask(held({}, [later, DECISION, used]), 'tabletop');
  const [{ exercise, review, plan }] = report.artifacts;
  assert.equal(exercise, 'ex-1');
  for (const artifact of [review, plan]) {
    const { schema, dir } = loadSchema(artifact.schema);
    assert.deepEqual(validate(schema, artifact, { schemaDir: dir }), []);
  }
  assert.deepEqual(review.findings.map((f) => [f.id, f.severity]), [['d-1', 'medium'], ['d-2', 'info'], ['d-3', 'medium']]);
  assert.match(review.findings[0].summary, /Grace Example: Block the account/);
  assert.match(review.findings[1].failureScenario, /"Block the account" was used/);
  assert.deepEqual([review.verdict, review.metrics], ['pass-with-comments', { events: 3, stepsUsed: 1, stepsMissing: 2 }]);
  assert.deepEqual(plan.waves[0].tasks.map((t) => t.id), ['d-1', 'd-3']);
  assert.match(plan.waves[0].tasks[1].description, /reporter.*done on 2026-12-30/);
});

test('no missing step gives no plan; a wrong row gives no artifact, an old exercise or a late action still does', async () => {
  const used = { ...DECISION, runbook: 'used', step: 'Block the account', action: undefined, actionOwner: undefined, dueOn: undefined };
  const artifacts = async (...o) => (await ask(held(...o), 'tabletop')).report.artifacts;
  const [clean] = await artifacts({}, [used]);
  assert.deepEqual([clean.review.verdict, clean.plan], ['pass', undefined]);
  for (const decisions of [[], [{ ...used, step: 'Call the press' }], [{ ...DECISION, action: undefined }]]) assert.deepEqual(await artifacts({}, decisions), []);
  assert.equal((await artifacts({ heldOn: '2026-01-10' })).length, 1);
  assert.equal((await artifacts({}, [{ ...DECISION, dueOn: '2026-12-20' }])).length, 1);
});

const RUN_AT = at(-1);
const FIND = { id: 'find-1', rules: 'rules-1', title: 'x', severity: 'high', summary: 'x', failureScenario: 'x', remediation: 'x', confidence: 'high', foundBy: 'gate-record', runAt: RUN_AT };
const alertAt = (hours) => ({ id: 'a-1', source: 'host', rule: 'r', receivedAt: at(hours), disposition: 'true-positive', evidence: 'x' });
/** Signed rules with one run in the record, as the gate writes it, and what somebody said about its detection. */
function loop(results, { alert = alertAt(-0.95), tolerance = 15, authorizationId = 'auth-1', programme = null } = {}) {
  const rules = { ...described('test-rules'), id: 'rules-1', state: 'signed', authorisation: 'auth-1' };
  const line = { ts: RUN_AT, source: 'test-authorization-gate', authorizationId, program: 'nmap', category: 'network-scanning', action: 'nmap 192.0.2.5', target: '192.0.2.5' };
  return project({ 'docs/permission.txt': 'x', '.emberdoor/config.json': tolerance ? { security: { purpleLoop: { toleranceMinutes: tolerance } } } : {}, '.emberdoor/audit/actions.jsonl': `${JSON.stringify(line)}\n` },
    { 'test-rules': [rules], 'test-authorisations': [permission()], 'test-findings': [FIND], 'alert-queue': [alert], ...(results ? { 'purple-results': results } : {}), ...(programme ? { 'security-programme': programme } : {}) });
}
const SEEN = { id: 'pr-1', finding: 'find-1', result: 'detected', rule: 'port scan', alert: 'a-1' };
const live = (root) => ask(root, 'purple', { now: new Date() });

test('a finding is detected when its alert came within the minutes the owner allows', async () => {
  const good = await live(loop([SEEN]));
  assert.equal(good.code, 0, good.text);
  assert.deepEqual(good.report.counts, { detected: 1, 'logged-not-detected': 0, 'not-logged': 0 });
  for (const hours of [-0.5, -1.5]) assert.deepEqual(rulesOf(await live(loop([SEEN], { alert: alertAt(hours) }))), ['alert-does-not-match']);
  assert.ok(rulesOf(await live(loop([{ ...SEEN, alert: undefined }]))).includes('detected-by-nothing'));
});

test('what was not detected has a task or an accepted risk', async () => {
  for (const result of ['logged-not-detected', 'not-logged']) {
    const row = { id: 'pr-1', finding: 'find-1', result, logLine: 'x' };
    assert.deepEqual(rulesOf(await live(loop([row]))), ['unseen-and-left']);
    assert.equal((await live(loop([{ ...row, task: 'Write a rule.' }]))).code, 0);
    const accepted = { ...described('security-programme'), id: 'p-1', decision: 'accept', dueOn: undefined, acceptedBy: 'Ada Example', acceptedUntil: at(900).slice(0, 10), acceptedBecause: 'x' };
    assert.equal((await live(loop([{ ...row, acceptedRisk: 'p-1' }], { programme: [accepted] }))).code, 0);
    assert.deepEqual(rulesOf(await live(loop([{ ...row, acceptedRisk: 'p-1' }], { programme: [{ ...accepted, decision: 'fix', dueOn: at(900).slice(0, 10) }] }))), ['unseen-and-left']);
  }
});

test('a finding nobody compared, a run under no permission, no tolerance and no results', async () => {
  const other = { ...FIND, id: 'find-2' };
  const root = loop([SEEN]);
  fs.writeFileSync(path.join(root, '.emberdoor/registers/test-findings.json'), JSON.stringify({ register: 'test-findings', rows: [FIND, other] }));
  assert.deepEqual(rulesOf(await live(root)), ['not-replayed']);
  assert.deepEqual(rulesOf(await live(loop([SEEN], { authorizationId: null }))), ['no-trail']);
  assert.equal((await live(loop([SEEN], { tolerance: null }))).code, 2);
  assert.equal((await live(loop(null))).code, 2);
  assert.equal((await answer(run, ['--root', root])).code, 2);
});

test('a finding wins over what was not read, and what only follows from an unread register is no finding', async () => {
  const old = await ask(held({ heldOn: '2026-01-10' }, [DECISION], { runbook: null }), 'tabletop');
  assert.deepEqual([old.code, rulesOf(old).includes('exercise-too-old')], [1, true], old.text);
  assert.match(old.report.unmeasured.join(), /no-runbook/);
  const hunts = project({ 'log.txt': 'log' }, { hunts: [{ ...HUNT, result: 'found' }, { ...HUNT, id: 'hunt-2', result: 'could-not-search', resultLine: 'The logs were deleted.' }], 'hunt-sources': [WHOLE] });
  const left = await ask(hunts, 'hunt');
  assert.deepEqual([left.code, rulesOf(left)], [1, ['found-and-left']], left.text);
  assert.match(left.report.unmeasured.join(), /hunt-2 could not be searched/);

  const cut = held();
  fs.writeFileSync(path.join(cut, '.emberdoor/registers/exercise-decisions.json'), '{');
  const damaged = await ask(cut, 'tabletop');
  assert.deepEqual([damaged.code, rulesOf(damaged)], [2, []], damaged.text);
  const risk = loop([{ id: 'pr-1', finding: 'find-1', result: 'not-logged', logLine: 'x', acceptedRisk: 'p-1' }]);
  fs.writeFileSync(path.join(risk, '.emberdoor/registers/security-programme.json'), '{');
  const unknown = await live(risk);
  assert.deepEqual([unknown.code, rulesOf(unknown)], [2, []], unknown.text);
  assert.match(unknown.report.unmeasured.join(), /p-1/);
});
