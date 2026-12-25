/** The twelve rows of the end of a phase (interface 3), one by one and against each other. Run by test/unit/engine-events.test.mjs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PHASES } from '../../src/core/engine/events.mjs';
import { LONGEST_CHECK_MS } from '../../src/core/engine/port.mjs';
import { byNow, never, withProgram } from './by-hand.mjs';
import { ANALYST } from './runs.mjs';
import { ORDER } from './stand-in.mjs';
import { LONG, started } from './started.mjs';

const DOC = readFileSync(new URL('../../../docs/requirements/app-tasks-interfaces.md', import.meta.url), 'utf8');
const TABLE = [...DOC.matchAll(/^\| (\d+) \| .+ \| `([a-z-]+)` \| (?:`([a-z-]+)`|—) \|$/gm)].map(([, , status, cause]) => [status, cause ?? null]);

const step = (kind, more = {}) => ({ after: 10, news: { kind, ...more } });
const says = (status) => step('phase-ended', { status });
const ends = (ended) => step('run-ended', { ended });
const SAT = step('worker-started', { worker: ANALYST });
const REFUSED = step('dance');
const WELL = [says('completed'), ends('finished')];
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
  [WELL, { after: 'b' }],
  [[says('failed'), ends('finished')]],
  [[says('stopped'), ends('stopped')]],
  [[says('completed'), ends('limit')]],
  [[ends('finished')]],
  [[REFUSED, ...WELL]],
  [[SAT, ...WELL]],
  [WELL, { result: 'missing' }],
  [WELL, { result: 'invalid' }],
  [WELL, { result: 'blocked' }],
  [WELL, { result: 'broken' }],
  [WELL],
];
const [COULD_NOT, NOT_OVER] = [10, 6];

test('each row of the end of a phase has its status and its cause', async () => {
  assert.equal(TABLE.length, 12, 'the table of the interface is found');
  for (const [i, [run, given]] of CASES.entries()) assert.deepEqual((await endOf(run, given)).end, TABLE[i], `row ${i + 1}`);
});

test('the first row that is true decides, and the branch is the first', async () => {
  for (const [i, [run, given]] of CASES.entries()) assert.deepEqual((await endOf(run, { ...given, after: 'b' })).end, TABLE[0], `row ${i + 1}, and the branch is another`);
  const worst = { result: 'missing', after: 'broken' };
  const rows = [
    [2, [REFUSED, SAT, says('failed'), ends('limit')]], [3, [REFUSED, SAT, says('stopped'), ends('limit')]], [4, [REFUSED, SAT, ends('limit')]], [5, [REFUSED, SAT, ends('finished')]], [5, [REFUSED, says('not-known'), ends('finished')]],
    [6, [REFUSED, SAT, ...WELL]], [6, [SAT, says('completed'), REFUSED, ends('finished')]], [7, CASES[NOT_OVER][0]], [8, WELL],
  ];
  for (const [row, run] of rows) assert.deepEqual((await endOf(run, worst)).end, TABLE[row - 1], `row ${row}`);
  for (const result of ['broken', null, true, false, 'fine', 'constructor']) assert.deepEqual((await endOf(WELL, { result })).end, TABLE[COULD_NOT], String(result));
  assert.deepEqual((await endOf(WELL, { after: 'broken' })).end, TABLE[COULD_NOT], 'nobody can say how the branch is');
});

test('the app is asked only for what decides', async () => {
  for (let row = 0; row <= NOT_OVER; row += 1) assert.equal((await endOf(...CASES[row])).asked, 0, `row ${row + 1} does not need the result`);
  assert.equal((await endOf(WELL, { phase: 'code' })).looks, 0, 'this one may change the branch');
});

test('a worker that failed decides nothing by itself', async () => {
  const failed = step('worker-ended', { worker: ANALYST, status: 'failed' });
  assert.deepEqual((await endOf([SAT, failed, ...WELL])).end, ['completed', null]);
});

test('a program cannot say that nobody was heard, or that it was given up: those are words of the port', async () => {
  for (const one of [ends('given-up'), step('quiet')]) {
    const it = withProgram();
    await it.engine.start(ORDER);
    it.say(one.news);
    assert.deepEqual([it.events, it.notes, it.engine.holds().length], [[], ['news-refused'], 1], JSON.stringify(one));
    for (const { news } of WELL) it.say(news);
    await byNow(never());
    assert.deepEqual([it.room().phase, it.room().cause, it.room().ended], ['not-known', 'news-lost', 'finished']);
  }
});

test('the results are asked for just before the start, after the approval, and given back at the end', async () => {
  const calls = [];
  const noted = (name, answer) => async (...given) => { calls.push([name, ...given]); return answer; };
  const given = { approved: noted('approved', true), resultsNow: noted('resultsNow', 'commit-7'), delivered: noted('delivered', 'missing') };
  const it = withProgram({ start: noted('start', { state: 'started' }) }, given);
  await it.engine.start(ORDER);
  for (const { news } of WELL) it.say(news);
  await byNow(never());
  assert.deepEqual(calls.map(([name]) => name), ['approved', 'resultsNow', 'start', 'delivered']);
  assert.deepEqual([calls[1][1].phase, calls[3][1].phase, calls[3][2], calls[3][3]], ['code', 'code', 'commit-7', 'r-1']);
  assert.deepEqual([it.room().phase, it.room().cause], ['failed', 'no-result'], 'what was there before is no result of this run');
  const empty = withProgram({}, { resultsNow: async () => '' });
  assert.equal((await empty.engine.start(ORDER)).state, 'started', 'nothing yet is something that can be said');
});

test('a result that another run wrote is not the result of this one', async () => {
  let writtenBy = 'r-1';
  const it = withProgram({}, { delivered: async (_order, _before, runId) => (writtenBy === runId ? 'passed' : 'missing') });
  const ends = [];
  for (const runId of ['r-1', 'r-2', 'r-3']) {
    await it.engine.start(ORDER);
    if (runId === 'r-3') writtenBy = 'r-3';
    for (const { news } of WELL) it.say(news);
    await byNow(never());
    ends.push([it.room(runId).phase, it.room(runId).cause]);
  }
  assert.deepEqual(ends, [['completed', null], ['failed', 'no-result'], ['completed', null]]);
});

test('when nobody can say which results there are, nothing starts',async () => {
  for (const resultsNow of [broken, never, async () => undefined, async () => null, async () => ['commit-7']]) {
    let launched = 0;
    const it = withProgram({ start: async () => { launched += 1; return { state: 'started' }; } }, { resultsNow });
    const answer = it.engine.start(ORDER);
    await it.clock.advance(LONGEST_CHECK_MS);
    assert.deepEqual([await byNow(answer), launched, it.engine.holds(), it.clock.counts().live], [{ state: 'no', reason: 'failed' }, 0, [], 0], String(resultsNow));
  }
});

test('the phases that may not change the branch, and the analysis outside of its own folder, are compared', async () => {
  const rows = [...DOC.matchAll(/^\| (`[a-z-]+`(?:, `[a-z-]+`)*) \| .+ \| (.+) \|$/gm)].filter(([, names]) => names.split(', ').every((name) => PHASES.includes(name.slice(1, -1))));
  const compared = rows.filter(([, , may]) => ['**no**', 'the analysis only'].includes(may)).flatMap(([, names]) => names.split(', ').map((name) => name.slice(1, -1)));
  assert.deepEqual(compared, ['draft', 'analysis', 'analysis-changes', 'checks', 'prepare-release'], 'as the table of the interface says');
  for (const phase of PHASES) {
    const isCompared = compared.includes(phase);
    assert.deepEqual((await endOf(WELL, { phase })).end, ['completed', null], phase);
    assert.deepEqual((await endOf(WELL, { phase, after: 'b' })).end, isCompared ? ['failed', 'branch-changed'] : ['completed', null], phase);
    for (const unread of [broken, async () => '', async () => undefined]) {
      const { answer, calls } = await started({ branchNow: unread }, orderOf(phase));
      assert.deepEqual([answer.reason ?? null, calls.length], isCompared ? ['failed', 0] : [null, 1], `${phase}, when nobody can say how the branch was`);
    }
  }
});
