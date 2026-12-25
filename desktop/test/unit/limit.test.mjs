import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDemoCycle } from '../../src/core/demo-cycle.mjs';
import { limited } from '../../src/core/limit.mjs';
import { answer, createCommands } from '../../src/main/commands.mjs';
import { assemble } from '../../src/main/wiring.mjs';
import { PARTS } from '../../src/parts/index.mjs';
import { hostToAssemble } from '../host.mjs';
import { processorMs } from '../processor.mjs';

test('five in ten seconds, and one more when the first is ten seconds old', async () => {
  let at = 0;
  const done = [];
  const act = limited(async (n) => { done.push(n); }, { now: () => at });
  for (let n = 0; n < 5; n++) { at = n * 100; await act(n); }
  at = 9_999;
  await assert.rejects(act('too soon'), { message: 'too-often' });
  at = 10_000;
  await act(5);
  await assert.rejects(act('again too soon'), { message: 'too-often' });
  assert.deepEqual(done, [0, 1, 2, 3, 4, 5]);
});

test('a page that asks a hundred times opens five pages, five folders and five questions', async () => {
  const count = { page: 0, claude: 0, folder: 0, question: 0 };
  const services = hostToAssemble({
    openPage: async () => { count.page += 1; }, openClaude: async () => { count.claude += 1; return { outcome: 'opened' }; },
    chooseFolder: async () => { count.folder += 1; return '/work'; }, notices: 'licences',
    contributors: { people: [{ id: 'ada', pages: [{ id: 'ada/profile', url: 'https://github.com/ada' }] }], automations: [] },
    guides: { guides: [{ id: 'emberdoor', links: [{ id: 'page', url: 'https://example.com/' }] }] },
  });
  const commands = await assemble({ ...services, cycle: createDemoCycle(), person: 'maria', askPerson: async () => { count.question += 1; return false; }, parts: PARTS });
  const waiting = (await commands['cycle.read']()).promotions?.[0]?.id;
  const replies = [];
  for (let n = 0; n < 100; n++) {
    const ask = async (name, input) => replies.push(await answer(commands[name], input, () => {}));
    await ask('project.choose');
    await ask('project.startClaude');
    await ask(n % 2 ? 'guides.open' : 'about.open', { id: n % 2 ? 'page' : 'ada/profile' });
    await ask('cycle.ask', { id: waiting, decision: 'approve' });
  }
  assert.deepEqual(count, { page: 5, claude: 5, folder: 5, question: 5 }, 'the pages of all parts are counted together');
  assert.equal(replies.at(-1).error, 'too-often');
});

test('a request is small and made of plain things, however it is written', async () => {
  const say = async (request) => (await answer(async () => 'done', request, () => {})).ok;
  const twice = Array.from({ length: 40 }).reduce((inside) => [inside, inside], 'x');
  const ring = {}; ring.ring = ring;
  for (const good of [undefined, null, 'a', 1, true, {}, { a: [{ b: 'c' }] }, 'x'.repeat(60_000)]) assert.equal(await say(good), true);
  const started = process.cpuUsage();
  for (const bad of ['x'.repeat(70_000), new Map([['a', 'x'.repeat(5e6)]]), new ArrayBuffer(5e6), { a: new Uint8Array(1) }, new Array(1e8), twice, ring, new Date()]) assert.equal(await say(bad), false);
  assert.ok(processorMs(started) < 200);
});

test('the commands need no service that a test does not look at', async () => {
  await assert.doesNotReject(createCommands([], { cycle: { read() {} } }));
});
