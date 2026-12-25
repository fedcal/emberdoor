// The two states of an analysis: development starts only from one that was approved (docs/adr/0013, sections 2 and 4).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { advance, replay } from '../lib/advance.mjs';
import { problemIn, viewAt } from '../lib/facts.mjs';
import { settle } from '../lib/settle.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { files, tenant } from './fixtures/project.mjs';
import { PASSING, at, person, taskFacts } from './fixtures/history.mjs';
import { APPROVER, AUTHOR, RULES, analysed, analysisBranch, answer, digest, text, version, withRules } from './fixtures/analysis.mjs';

const T = withRules(tenant());
const actor = { kind: 'engine', tenantFileCommit: '1'.repeat(40) };
const steps = (facts, file = T) => replay({ kind: 'task', id: 'ORD-142', tenant: file, facts, seams: PASSING, actor });
const path = (facts, file) => steps(facts, file).map((s) => s.to);
const TO_WORK = ['planned', 'in_analysis', 'analysis_ready', 'assigned', 'in_development'];

describe('a task of a group that keeps rules for its tasks', () => {
  test('goes through its analysis, and develops only after the yes', () => {
    const all = steps(analysed());
    assert.deepEqual(all.map((s) => s.to).slice(0, 5), TO_WORK);
    assert.equal(all.at(-1).to, 'merged');
    const taken = all.find((s) => s.to === 'assigned');
    assert.deepEqual([taken.at, taken.cause, taken.assignment], [at(7), { kind: 'approval', ref: 'approval/ORD-142/1' }, 1]);
    assert.deepEqual(taken.evidence.find((e) => e.kind === 'approval'), { kind: 'approval', ref: 'approval/ORD-142/1', status: 'yes', enforcement: 'stated', account: APPROVER });
    assert.ok(taken.evidence.some((e) => e.ref === 'analysis/ORD-142/2'), 'the step names the version that was approved');
  });

  test('its facts have the agreed shape, and its steps satisfy the contract', () => {
    assert.equal(problemIn('task', analysed()), null);
    const { schema, dir } = kernel.loadSchema('delivery-step.v1');
    for (const s of steps(analysed())) assert.deepEqual(kernel.validate(schema, s, { schemaDir: dir }), []);
  });

  test('looking after every fact gives the same steps as looking once at the end', () => {
    const facts = analysed((f) => { f.analyses.push(version(3, 8)); f.approvals.push(answer(2, 9, { version: 3, document: digest('v3') })); });
    let seen = [];
    for (let m = 0; m <= 90; m += 1) seen = [...seen, ...advance({ kind: 'task', id: 'ORD-142', tenant: T, facts: viewAt(facts, at(m)), steps: seen, seams: PASSING, actor })];
    assert.deepEqual(seen, steps(facts));
  });

  const stays = (name, state, edit, file) => test(name, () => assert.equal(path(analysed(edit), file).at(-1), state));
  stays('with an assignee and nothing written it is only planned', 'planned', (f) => { f.branches = []; f.analyses = []; f.approvals = []; });
  stays('a branch of work before any analysis does not start development', 'planned', (f) => { f.branches.shift(); f.analyses = []; f.approvals = []; });
  stays('the branch of an analysis alone is an analysis', 'in_analysis', (f) => { f.analyses = []; f.approvals = []; });
  stays('a version with something open is not ready', 'in_analysis', (f) => { f.analyses[1].ready = false; });
  stays('without an answer it waits for one', 'analysis_ready', (f) => { f.approvals = []; });
  stays('an approved analysis without an assignee waits for a person', 'analysis_ready', (f) => { f.items[1].assignee = null; });
  stays('a no is not a yes', 'analysis_ready', (f) => { f.approvals[0].answer = 'no'; });
  stays('a yes to another version does not count', 'analysis_ready', (f) => { f.approvals[0].version = 1; });
  stays('a yes to other bytes does not count', 'analysis_ready', (f) => { f.approvals[0].document = digest('else'); });
  stays('a yes to another text of the task does not count', 'analysis_ready', (f) => { f.approvals[0].task = digest('else'); });
  stays('a text of the task that nobody read does not count', 'analysis_ready', (f) => { f.texts = []; });
  stays('an account that is not on the list does not count', 'analysis_ready', (f) => { f.approvals[0].by = person('2003'); });
  stays('the same number on another platform is another account', 'analysis_ready', (f) => { f.approvals[0].by = person('2002', 'gitlab'); });
  stays('an account of a platform that does not hold the code does not count, also when it is listed', 'analysis_ready',
    (f) => { f.approvals[0].by = person('557058:aa', 'jira'); }, withRules(tenant(), { ...RULES, approvers: [person('557058:aa', 'jira')] }));
  stays('a yes taken back does not count', 'analysis_ready', (f) => { f.approvals.push(answer(2, 7, { answer: 'withdrawn' })); });
  stays('the last answer is the one with the highest number, whatever its time says', 'analysis_ready', (f) => { f.approvals = [answer(9, 7), answer(10, 6, { answer: 'no' })]; });

  test('a list that is empty, or that cannot be read, means nobody', () => {
    for (const rules of [{ state: 'read', members: [], approvers: [] }, { state: 'unreadable', members: [], approvers: [] }]) assert.equal(path(analysed(), withRules(tenant(), rules)).at(-1), 'analysis_ready');
  });
});

describe('own work', () => {
  const by = (more) => (f) => { f.approvals[0] = answer(1, 7, { by: AUTHOR, ...more }); };
  const both = withRules(tenant(), { state: 'read', members: [], approvers: [AUTHOR, APPROVER] });
  test('is not approved by its author in a group, whatever the answer says of itself', () => {
    assert.equal(path(analysed(by({ ownWork: true })), both).at(-1), 'analysis_ready');
    assert.equal(path(analysed(by({ ownWork: false })), both).at(-1), 'analysis_ready');
  });
  const alone = (t) => { for (const e of t.environments) if (e.approvers) e.approvers = [AUTHOR]; };
  test('is approved by who works alone, and an account on the tracker does not make two people', () => {
    assert.equal(path(analysed(by({ ownWork: true })), withRules(tenant(alone), { state: 'read', members: [], approvers: [AUTHOR] })).at(-1), 'merged');
  });
  test('one more person who worked on the task makes a group', () => {
    const facts = analysed((f) => { by({ ownWork: true })(f); f.analyses[0].authors = [person('2009')]; });
    assert.equal(path(facts, withRules(tenant(alone), { state: 'read', members: [], approvers: [AUTHOR] })).at(-1), 'analysis_ready');
  });
});

describe('what changes after the yes', () => {
  const later = (edit) => (f) => { f.branches[1].at = at(30); edit(f); };
  const goes = (name, tail, edit) => test(name, () => {
    const found = path(analysed(later(edit)));
    assert.deepEqual(found.slice(3, 3 + tail.length), tail, found.join());
  });
  goes('another version that is ready asks for another yes', ['assigned', 'analysis_ready'], (f) => { f.analyses.push(version(3, 12)); });
  goes('another draft opens the analysis again', ['assigned', 'in_analysis'], (f) => { f.analyses.push(version(3, 12, { ready: false })); });
  goes('another text of the task asks for another yes', ['assigned', 'analysis_ready'], (f) => { f.texts.push(text('new', 12)); });
  goes('a yes taken back stops the start', ['assigned', 'analysis_ready'], (f) => { f.approvals.push(answer(2, 12, { answer: 'withdrawn' })); });
  goes('once development began, it goes on', ['assigned', 'in_development', 'in_verification'], (f) => { f.branches[1].at = at(10); f.analyses.push(version(3, 12)); });
});

describe('a project without such rules', () => {
  test('takes the same steps as before, and an analysis changes nothing', () => {
    const plain = tenant();
    assert.deepEqual(steps(analysed(), plain), steps(taskFacts(), plain));
  });
  test('the branch of an analysis does not start development there either', () => {
    assert.equal(path(taskFacts((f) => { f.branches = [{ ...analysisBranch, at: at(10) }]; }), tenant()).at(-1), 'assigned');
  });
  test('when the rules come, what is recorded stays, and a task that only waited goes back', () => {
    const early = viewAt(taskFacts(), at(6));
    const first = settle({ kind: 'task', id: 'ORD-142', ...files(tenant()), facts: early, steps: [], seams: PASSING });
    assert.deepEqual(first.steps.map((s) => s.to), ['planned', 'assigned']);
    const next = settle({ kind: 'task', id: 'ORD-142', ...files(tenant(), T), facts: taskFacts(), steps: first.steps, seams: PASSING });
    assert.deepEqual([next.outcome, next.steps.map((s) => s.to)], ['ok', ['planned', 'assigned', 'planned']], next.reason);
  });
  test('when they go, a task in its analysis is planned again and takes the old way', () => {
    const early = settle({ kind: 'task', id: 'ORD-142', ...files(T), facts: viewAt(analysed(), at(6)), steps: [], seams: PASSING });
    assert.equal(early.steps.at(-1).to, 'analysis_ready');
    const next = settle({ kind: 'task', id: 'ORD-142', ...files(T, tenant()), facts: analysed(), steps: early.steps, seams: PASSING });
    assert.deepEqual([next.outcome, next.added.slice(0, 3).map((s) => s.to)], ['ok', ['planned', 'assigned', 'in_development']], next.reason);
  });
  test('a list that changes later does not touch the steps that were taken with the old one', () => {
    const first = settle({ kind: 'task', id: 'ORD-142', ...files(T), facts: analysed(), steps: [], seams: PASSING });
    const next = settle({ kind: 'task', id: 'ORD-142', ...files(T, withRules(tenant(), { ...RULES, approvers: [person('2005')] })), facts: analysed(), steps: first.steps, seams: PASSING });
    assert.deepEqual([next.outcome, next.added], ['ok', []], next.reason);
  });
});
