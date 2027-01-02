/**
 * How the work of the readers grows with the text, counted and not timed: V8 counts how often each part of a function runs, which
 * is the same on a busy machine. What a pattern does inside is not counted there: the last test takes the time of those, with a
 * bound that only a square can miss. The same shapes by time alone: authorization-long.test.mjs.
 */
import assert from 'node:assert/strict';
import { Session } from 'node:inspector/promises';
import { after, before, test } from 'node:test';

import { HEREDOC_SHAPES, ONE_LINE, SHAPES } from './long-shapes.mjs';

const session = new Session();
let readers;
before(async () => {
  // Before the readers are loaded: a function that V8 has made fast already is not counted.
  session.connect();
  await session.post('Profiler.enable');
  await session.post('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
  const load = (name) => import(`../lib/${name}.mjs`);
  const [{ findRuns, mayStart }, { gateTools }, { loadPrograms }, { spelledOut }, { placedCommands }, { heredocCode }] = await Promise.all(['test-authorization/command-runs', 'test-authorization', 'test-authorization/programs', 'spelled-words', 'placed-commands', 'program-calls'].map(load));
  const programs = loadPrograms();
  readers = { runs: (text) => { if (mayStart(text, programs)) findRuns(text, {}, programs, gateTools); }, spelled: (text) => spelledOut(text), placed: (text) => placedCommands(text, '/p'), code: (text) => heredocCode(text) };
});
after(() => session.disconnect());

async function countOf(read, text) {
  await session.post('Profiler.takePreciseCoverage');
  read(text);
  const { result } = await session.post('Profiler.takePreciseCoverage');
  return result.filter(({ url }) => url.includes('/lib/')).flatMap(({ functions }) => functions.flatMap(({ ranges }) => ranges)).reduce((sum, { count }) => sum + count, 0);
}
const SMALL = 8_000;
/** Four is a straight line, sixteen a square. Past a thousand heredocs the gate of active tests reads each body as commands too: a step up, once, to 5.0. */
const MOST = 5.5;
async function growing(read, shapes) {
  const found = [];
  for (const [name, of] of Object.entries(shapes)) {
    const [small, large] = [await countOf(read, of(SMALL)), await countOf(read, of(4 * SMALL))];
    assert.ok(small > 0, name);
    if (large > MOST * small) found.push(`${name}: ${(large / small).toFixed(1)} (${small}, then ${large})`);
  }
  return found;
}

test('four times the text is not much more than four times the work: the gate of active tests', async () => {
  assert.deepEqual(await growing(readers.runs, { ...SHAPES, ...HEREDOC_SHAPES }), []);
});

test('the same for the words as a program receives them, and for the commands with their folders', async () => {
  for (const read of [readers.spelled, readers.placed]) assert.deepEqual(await growing(read, HEREDOC_SHAPES), []);
});

test('a heredoc may open in every line: no reader comes to the end of the stack', () => {
  for (const [name, of] of Object.entries(HEREDOC_SHAPES)) assert.doesNotThrow(() => readers.spelled(of(200_000)), name);
});

test('a pattern does not read the rest of a line again at each sign', () => {
  const slow = [];
  for (const [name, of] of Object.entries(ONE_LINE)) for (const read of ['code', 'placed']) {
    const text = of(95_000);
    const once = () => { const from = process.cpuUsage(); readers[read](text); const { user, system } = process.cpuUsage(from); return (user + system) / 1000; };
    const took = Math.min(once(), once());
    // By the square this was 1,600 to 4,900 ms; now it is below 120, counting included.
    if (took > 1_000) slow.push(`${read}, ${name}: ${took.toFixed(0)} ms`);
  }
  assert.deepEqual(slow, []);
});
