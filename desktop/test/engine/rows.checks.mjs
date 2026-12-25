/** The eleven rows of the end of a phase (interface 3), one by one and against each other. Run by test/unit/engine-events.test.mjs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PHASES } from '../../src/core/engine/events.mjs';
import { ANALYST } from './runs.mjs';
import { ORDER } from './stand-in.mjs';
import { LONG, started } from './started.mjs';

const DOC = readFileSync(new URL('../../../docs/requirements/app-tasks-interfaces.md', import.meta.url), 'utf8');
const TABLE = [...DOC.matchAll(/^\| (\d+) \| .+ \| `([a-z-]+)` \| (?:`([a-z-]+)`|—) \|$/gm)].map(([, , status, cause]) => [status, cause ?? null]);

const step = (kind, more = {}) => ({ after: 10, news: { kind, ...more } });
const says = (status) => step('phase-ended', { status });
const ends = (ended) => step('run-ended', { ended });
const SAT = step('worker-started', { worker: ANALYST });
const broken = async () => { throw new Error('x'); };

/** The order for a phase: an analysis has no approval yet. */
const orderOf = (phase) => ({ ...ORDER, phase, approval: ['draft', 'analysis', 'analysis-changes'].includes(phase) ? null : ORDER.approval });
/** How the phase ended, when the branch is `a` at the start and `after` when the run is over. */
async function endOf(run, { result = 'passed', after = 'a', phase = 'checks' } = {}) {
  let looks = 0;
  let asked = 0;
  const branchNow = async () => { looks += 1; if (looks === 1) return 'a'; return after === 'broken' ? broken() : after; };
  const delivered = async () => { asked += 1; return result === 'broken' ? broken() : result; };
  const it = await started({ run, branchNow, delivered }, orderOf(phase));
  await it.clock.advance(LONG);
  const { phase: status, cause, ended } = it.now();
  assert.deepEqual([it.kinds().filter((kind) => kind === 'phase-ended').length, it.kinds().slice(-2), ended !== null], [1, ['phase-ended', 'run-ended'], true]);
  return { end: [status, cause], looks, asked };
}

/** For each row, what the program says, and how the result and the branch are. */
const CASES = [
  [[says('completed'), ends('finished')], { after: 'b' }],
  [[says('failed'), ends('finished')]],
  [[says('stopped'), ends('stopped')]],
  [[says('completed'), ends('limit')]],
  [[ends('finished')]],
  [[SAT, says('completed'), ends('finished')]],
  [[says('completed'), ends('finished')], { result: 'missing' }],
  [[says('completed'), ends('finished')], { result: 'invalid' }],
  [[says('completed'), ends('finished')], { result: 'blocked' }],
  [[says('completed'), ends('finished')], { result: 'broken' }],
  [[says('completed'), ends('finished')]],
];

test('each row of the end of a phase has its status and its cause', async () => {
  assert.equal(TABLE.length, 11, 'the table of the interface is found');
  for (const [i, [run, given]] of CASES.entries()) assert.deepEqual((await endOf(run, given)).end, TABLE[i], `row ${i + 1}`);
});

test('the first row that is true decides, and the branch is the first', async () => {
  for (const [i, [run, given]] of CASES.entries()) assert.deepEqual((await endOf(run, { ...given, after: 'b' })).end, TABLE[0], `row ${i + 1}, and the branch is another`);
  const worst = { result: 'missing', after: 'broken' };
  for (const [row, run] of [[2, [SAT, says('failed'), ends('limit')]], [3, [SAT, says('stopped'), ends('limit')]], [4, [SAT, ends('limit')]], [5, [SAT, ends('finished')]], [5, [says('not-known'), ends('finished')]], [6, CASES[5][0]], [7, CASES[6][0]]]) {
    assert.deepEqual((await endOf(run, worst)).end, TABLE[row - 1], `row ${row}`);
  }
  for (const result of ['broken', null, true, false, 'fine', 'constructor']) assert.deepEqual((await endOf(CASES[10][0], { result })).end, TABLE[9], String(result));
  assert.deepEqual((await endOf(CASES[10][0], { after: 'broken' })).end, TABLE[9], 'nobody can say how the branch is');
});

test('the app is asked only for what decides', async () => {
  for (const row of [0, 1, 2, 3, 4, 5]) assert.equal((await endOf(...CASES[row])).asked, 0, `row ${row + 1} does not need the result`);
  assert.equal((await endOf(CASES[10][0], { phase: 'code' })).looks, 0, 'this one may change the branch');
});

test('the phases that may not change the branch, and the analysis outside of its own folder, are compared', async () => {
  const rows = [...DOC.matchAll(/^\| (`[a-z-]+`(?:, `[a-z-]+`)*) \| .+ \| (.+) \|$/gm)].filter(([, names]) => names.split(', ').every((name) => PHASES.includes(name.slice(1, -1))));
  const compared = rows.filter(([, , may]) => ['**no**', 'the analysis only'].includes(may)).flatMap(([, names]) => names.split(', ').map((name) => name.slice(1, -1)));
  assert.deepEqual(compared, ['draft', 'analysis', 'analysis-changes', 'checks', 'prepare-release'], 'as the table of the interface says');
  for (const phase of PHASES) {
    const isCompared = compared.includes(phase);
    assert.deepEqual((await endOf(CASES[10][0], { phase })).end, ['completed', null], phase);
    assert.deepEqual((await endOf(CASES[10][0], { phase, after: 'b' })).end, isCompared ? ['failed', 'branch-changed'] : ['completed', null], phase);
    for (const unread of [broken, async () => '', async () => undefined]) {
      const { answer, calls } = await started({ branchNow: unread }, orderOf(phase));
      assert.deepEqual([answer.reason ?? null, calls.length], isCompared ? ['failed', 0] : [null, 1], `${phase}, when nobody can say how the branch was`);
    }
  }
});
