/** The result of a task, condition by condition (slice R1): what may be said to be proven, and what may not. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createDeliveryProgram } from '../../src/computer/tasks/delivery-program.mjs';
import { resultOf } from '../../src/core/tasks/result.mjs';

const HEAD = 'b'.repeat(40);
const OLD = 'a'.repeat(40);
const condition = (id) => ({ id, text: `Words of ${id}`, code: 'a unit test', product: 'on the page' });
const run = (more = {}) => ({ kind: 'code', where: 'computer', status: 'pass', ran: 12, skipped: 0, commit: HEAD, ...more });
const facts = (more = {}) => ({ conditions: [condition('C1'), condition('C2')], proofs: {}, runs: [], head: HEAD, changed: [], listed: [], team: [], names: {}, ...more });
const first = (proof) => resultOf(facts({ proofs: { C1: proof } })).conditions[0].outcome;

describe('a condition', () => {
  test('every one is listed, and one that nothing proves is not proven, however green the runs are', () => {
    const { conditions } = resultOf(facts({ runs: [run(), run({ kind: 'functional' })] }));
    assert.deepEqual(conditions.map(({ id, outcome }) => [id, outcome]), [['C1', 'not-proven'], ['C2', 'not-proven']]);
  });
  test('it is done only by a run that passed, ran something, on the commit of the branch', () => {
    assert.equal(first(run()), 'done');
    assert.equal(first(run({ ran: 0 })), 'not-run');
    assert.equal(first(run({ status: 'could-not-measure' })), 'not-run');
    assert.equal(first(run({ status: 'fail' })), 'failed');
    assert.equal(first(run({ commit: OLD })), 'earlier');
    assert.equal(first(run({ commit: null })), 'not-proven');
    assert.equal(resultOf(facts({ head: null, proofs: { C1: run({ commit: null }) } })).conditions[0].outcome, 'not-proven');
  });
  test('what somebody only said is said, and never done', () => {
    assert.equal(first({ said: 'developer' }), 'said');
  });
});

describe('the three groups', () => {
  test('code, functional and checks stay apart: no total and no overall answer', () => {
    const result = resultOf(facts({ runs: [run(), run({ kind: 'functional', status: 'fail' })] }));
    assert.deepEqual(result.groups.map(({ kind, outcome }) => [kind, outcome]), [['code', 'passed'], ['functional', 'failed'], ['checks', 'not-done']]);
    assert.deepEqual(Object.keys(result).sort(), ['conditions', 'files', 'groups', 'stoodIn', 'unrecognised']);
  });
  test('zero tests is not a pass', () => {
    assert.equal(resultOf(facts({ runs: [run({ ran: 0 })] })).groups[0].outcome, 'not-proven');
    assert.equal(resultOf(facts({ runs: [run({ commit: OLD })] })).groups[0].outcome, 'earlier');
  });
  test('GitHub wins over this computer, and the difference is said', () => {
    const [code] = resultOf(facts({ runs: [run(), run({ where: 'github', status: 'fail' })] })).groups;
    assert.deepEqual([code.outcome, code.where, code.differs], ['failed', 'github', true]);
    assert.equal(resultOf(facts({ runs: [run(), run({ where: 'github' })] })).groups[0].differs, false);
  });
  test('a failed run is not hidden by another of the same place that passed', () => {
    assert.equal(resultOf(facts({ runs: [run({ status: 'fail' }), run()] })).groups[0].outcome, 'failed');
  });
  test('a kind of test that nobody knows is kept apart, and counted in no group', () => {
    const result = resultOf(facts({ runs: [run({ kind: 'smoke' })] }));
    assert.deepEqual([result.unrecognised, result.groups.map(({ outcome }) => outcome)], [['smoke'], ['not-done', 'not-done', 'not-done']]);
  });
});

describe('the files', () => {
  test('a file outside the analysis is named, and a planned one that did not change is said', () => {
    assert.deepEqual(resultOf(facts({ changed: ['a.js', 'b.js'], listed: ['a.js', 'c.js'] })).files, { state: 'compared', outside: ['b.js'], unchanged: ['c.js'] });
  });
  test('an analysis that lists no file cannot be compared, and changes that were not read are not none', () => {
    assert.equal(resultOf(facts({ changed: ['a.js'], listed: null })).files.state, 'no-list');
    assert.equal(resultOf(facts({ changed: null, listed: ['a.js'] })).files.state, 'not-read');
  });
});

describe('who stood in', () => {
  const change = { agent: 'python-engineer', change: 'stands-in', kind: 'code', by: { provider: 'github', accountId: '7' }, at: '2026-12-25T10:00:00Z' };
  test('it is said, with who chose; a name that is not known is not invented', () => {
    const team = [change, { ...change, agent: 'other', change: 'added' }];
    assert.deepEqual(resultOf(facts({ team, names: { 7: 'anna' } })).stoodIn, { state: 'read', entries: [{ agent: 'python-engineer', kind: 'code', by: 'anna' }] });
    assert.equal(resultOf(facts({ team })).stoodIn.entries[0].by, null);
  });
  test('a team that was not read is not "nobody stood in"', () => {
    assert.deepEqual(resultOf(facts({ team: null })).stoodIn, { state: 'not-read', entries: [] });
  });
});

describe('the program of the delivery record', () => {
  const report = (more) => JSON.stringify({ command: 'status', format: 1, verdict: 'shown', exitCode: 0, tasks: [{ id: 'T-1', state: 'mergeable' }], ...more });
  const asked = async (said, key = 'T-1') => {
    const calls = [];
    const program = createDeliveryProgram({ workbench: { delivery: async (project, args) => { calls.push([project, args]); return said; } } });
    return { answer: await program.status('/work', key), calls };
  };
  test('it asks for one task, as JSON', async () => {
    const { answer, calls } = await asked({ code: 0, stdout: report() });
    assert.deepEqual(calls, [['/work', ['status', 'T-1', '--json']]]);
    assert.deepEqual(answer, { state: 'shown', task: { id: 'T-1', state: 'mergeable' } });
  });
  test('exit 1 is what the record says: findings, or a task that it does not hold', async () => {
    assert.equal((await asked({ code: 1, stdout: report({ verdict: 'findings', exitCode: 1 }) })).answer.state, 'findings');
    assert.deepEqual((await asked({ code: 1, stdout: report({ verdict: 'unknown', exitCode: 1, tasks: [] }) })).answer, { state: 'unknown', task: null });
  });
  for (const [what, said] of [
    ['exit 2', { code: 2, stdout: report({ verdict: 'could-not-measure', exitCode: 2 }) }],
    ['no JSON, as an older program', { code: 2, stdout: '' }],
    ['a time that ran out', { refused: 'timeout' }],
    ['an exit that is not the one it wrote', { code: 1, stdout: report() }],
    ['a verdict that nobody knows', { code: 0, stdout: report({ verdict: 'fine' }) }],
  ]) {
    test(`${what} is "could not measure", never "no"`, async () => {
      assert.equal((await asked(said)).answer.state, 'could-not-measure');
    });
  }
  test('a key that could be read as an option is not asked', async () => {
    const { answer, calls } = await asked({ code: 0, stdout: report() }, '--fetch');
    assert.deepEqual([answer.state, calls], ['could-not-measure', []]);
  });
});
