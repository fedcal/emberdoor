/** The result of a task, condition by condition (slice R1): what may be said to be proven, and what may not. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createDeliveryProgram } from '../../src/computer/tasks/delivery-program.mjs';
import { readProofs } from '../../src/core/tasks/proofs.mjs';
import { resultOf } from '../../src/core/tasks/result.mjs';

const HEAD = 'b'.repeat(40);
const condition = (id) => ({ id, text: `Words of ${id}`, code: 'a unit test', product: 'on the page' });
const unit = { of: 'code', kind: 'test', file: 'test/a.test.mjs', name: 'adds', command: 'node --test' };
const byHand = { of: 'product', kind: 'by-hand', name: 'look at the page' };
const none = { of: 'product', kind: 'none', reason: 'cannot be tried' };
const facts = (more = {}) => ({ conditions: [condition('C1'), condition('C2')], claims: {}, has: () => true, passes: () => null, checks: 'green', changed: [], listed: [], team: [], names: {}, ...more });
const first = (claim, more = {}) => resultOf(facts({ claims: { C1: claim }, ...more })).conditions[0];

describe('a condition', () => {
  test('every one is listed, and one that nothing proves is not proven, however green the checks are', () => {
    assert.deepEqual(resultOf(facts()).conditions.map(({ id, outcome }) => [id, outcome]), [['C1', 'not-proven'], ['C2', 'not-proven']]);
    assert.equal(first([none]).outcome, 'not-proven');
    assert.equal(first([unit, none]).outcome, 'not-proven');
  });
  test('it is proven only when a check gives the result of that very test', () => {
    assert.equal(first([unit], { passes: () => true }).outcome, 'proven');
    assert.equal(first([unit, { ...unit, name: 'other' }], { passes: ({ name }) => name === 'adds' }).outcome, 'there');
    assert.equal(first([unit, byHand], { passes: () => true }).outcome, 'by-hand');
  });
  test('green checks of the commit and the test in it are said as that, and are not "proven"', () => {
    assert.equal(first([unit]).outcome, 'there');
    assert.equal(first([unit], { checks: 'none' }).outcome, 'said');
    assert.equal(first([unit], { has: () => false }).outcome, 'test-missing');
    assert.equal(first([unit], { has: () => null }).outcome, 'not-proven');
    assert.equal(first([unit, { ...unit, name: 'other' }], { has: ({ name }) => name === 'adds' }).outcome, 'test-missing');
  });
  test('red wins over all', () => {
    assert.equal(first([unit], { checks: 'red', has: () => false }).outcome, 'failed');
    assert.equal(first([byHand], { checks: 'red' }).outcome, 'failed');
  });
  test('what is looked at by hand says so, also with green checks', () => {
    assert.equal(first([byHand]).outcome, 'by-hand');
    assert.equal(first([unit, byHand]).outcome, 'by-hand');
  });
  test('there is no total and no overall answer', () => {
    assert.deepEqual(Object.keys(resultOf(facts())).sort(), ['conditions', 'files', 'stoodIn']);
  });
});

describe('the files', () => {
  test('a file outside the analysis is named, and a planned one that did not change is said', () => {
    assert.deepEqual(resultOf(facts({ changed: ['a.js', 'b.js'], listed: ['a.js', 'c.js'] })).files, { state: 'compared', changed: ['a.js', 'b.js'], outside: ['b.js'], unchanged: ['c.js'] });
  });
  test('an analysis that lists no file cannot be compared, and changes that were not read are not none', () => {
    assert.deepEqual([resultOf(facts({ changed: ['a.js'], listed: null })).files.state, resultOf(facts({ changed: ['a.js'], listed: null })).files.changed], ['no-list', ['a.js']]);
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

describe('the file of the proofs', () => {
  const analysis = { version: 1, document: 'sha256:x' };
  const file = { schema: 'task-proofs.v1', producedBy: 'develop-task', task: '70', analysis, conditions: [{ id: 'C1', proofs: [unit, byHand] }] };
  const read = (value) => readProofs(typeof value === 'string' ? value : JSON.stringify(value), '70');
  test('it is read by condition', () => {
    assert.deepEqual(read(file), { state: 'read', document: 'sha256:x', claims: { C1: [unit, byHand] } });
    assert.equal(readProofs(null, '70').state, 'absent');
  });
  test('one that is not of this task, or not of this shape, proves nothing', () => {
    const with_ = (proofs) => ({ ...file, conditions: [{ id: 'C1', proofs }] });
    for (const bad of ['{', { ...file, task: '71' }, { ...file, schema: 'task-proofs.v2' }, { ...file, conditions: [] }, { ...file, conditions: [file.conditions[0], file.conditions[0]] },
      with_([unit]), with_([{ ...unit, file: '../x' }, byHand]), with_([{ ...unit, name: '' }, byHand])]) {
      assert.deepEqual(read(bad), { state: 'damaged', document: null, claims: {} }, JSON.stringify(bad));
    }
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

test('files of the analysis that nobody read are not said to be none', () => {
  const found = resultOf(facts({ changed: ['a.js'], listed: undefined })).files;
  assert.deepEqual([found.state, found.changed, found.outside], ['not-compared', ['a.js'], []]);
});
