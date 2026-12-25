import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDemoCycle } from '../../src/core/demo-cycle.mjs';
import { definePart } from '../../src/core/part.mjs';
import { assemble, connect, createNews } from '../../src/main/wiring.mjs';
import { hostToAssemble, testHost } from '../host.mjs';

test('the stand-in of the tests has every name that the app gives to its parts', () => {
  const main = readFileSync(new URL('../../src/main/main.mjs', import.meta.url), 'utf8');
  const given = /assemble\(\{([\s\S]*?)\n {2}\}\);/.exec(main)[1];
  const host = testHost();
  for (const name of ['dataStore', 'tell', 'onQuit', 'isWorking', 'openPage', 'chooseFolder', 'contributors']) assert.match(given, new RegExp(`\\b${name}\\b`), name);
  for (const [, name] of given.matchAll(/^ {4}(?:async )?([a-zA-Z]+)(?=[:,(])/gm)) if (!['cycle', 'person', 'askPerson'].includes(name)) assert.ok(name in host, name);
});

/** The real commands over the real cycle, reached as the window reaches them. */
async function setup({ says = false, isTrusted = () => true, inspect = async () => ({}), note, doctor = async () => ({ verdict: 'passed' }) } = {}) {
  const noted = [];
  const cycle = createDemoCycle();
  const handlers = new Map();
  const commands = await assemble(hostToAssemble({
    cycle, person: 'maria', askPerson: async () => says, workbench: { inspect, doctor }, chooseFolder: async () => '/p',
  }));
  connect({ ipc: { handle: (name, handler) => handlers.set(name, handler) }, commands, isTrusted, log: () => {}, note: note ?? (async (entry) => { noted.push(entry); }) });
  return { handlers, noted, ask: (name, input) => handlers.get(name)({}, input), standing: () => cycle.read().promotions.map((p) => p.status) };
}

test('no command decides: called with everything a decision needs, each one leaves all of them waiting', async () => {
  const { handlers, ask, standing } = await setup();
  assert.ok(handlers.size > 10);
  for (const name of handlers.keys()) for (const id of ['promo-3', 'promo-4', 'promo-5']) for (const decision of ['approve', 'reject']) {
    await ask(name, { id, revision: 1, decision, person: 'maria', answer: true, response: 1 });
    assert.deepEqual(standing(), ['waiting', 'waiting', 'waiting'], name);
  }
});

test('with the yes of the person the same path does decide, so the test above can fail', async () => {
  const { ask, standing } = await setup({ says: true });
  await ask('cycle.ask', { id: 'promo-3', decision: 'approve' });
  assert.deepEqual(standing(), ['approved', 'waiting', 'waiting']);
});

test('a message from anywhere else is refused before any command runs', async () => {
  let ran = 0;
  const { handlers, ask, standing } = await setup({ says: true, isTrusted: () => false, inspect: async () => { ran += 1; } });
  for (const name of handlers.keys()) assert.deepEqual(await ask(name, { id: 'promo-3', decision: 'approve' }), { ok: false, error: 'unexpected' }, name);
  assert.deepEqual([ran, standing()], [0, ['waiting', 'waiting', 'waiting']]);
});

test('a command that is still running is not started again', async () => {
  let finish;
  const { ask } = await setup({ inspect: () => new Promise((resolve) => { finish = resolve; }) });
  await ask('project.choose');
  const first = ask('project.inspect');
  assert.deepEqual(await ask('project.inspect'), { ok: false, error: 'busy' });
  finish({});
  assert.equal((await first).ok, true);
});

test('every operation is noted with how it ended, and nothing of what was typed or found', async () => {
  const { ask, noted } = await setup({ inspect: async () => { throw new Error('/home/maria/secret'); }, doctor: async () => ({ verdict: 'not-run', reason: 'too-old', checks: [] }) });
  await ask('project.doctor');
  await ask('project.choose');
  await ask('config.open', { project: '/p' });
  await ask('config.review', { project: '/p', draft: { tenant: 'a-private-customer' } });
  await ask('config.write', { project: '/p', id: 1, draft: { tenant: 'a-private-customer' } });
  await ask('config.check', { project: '/p' });
  await ask('project.inspect');
  await ask('project.doctor');
  await ask('cycle.ask', { id: 'promo-3', decision: 'approve' });
  await ask('cycle.read');
  await ask('log.clear');
  assert.deepEqual(noted, [
    { operation: 'project.doctor', outcome: 'refused', reason: 'no-project' }, { operation: 'project.choose', outcome: 'done', reason: null },
    { operation: 'config.review', outcome: 'refused', reason: 'to-correct' }, { operation: 'config.write', outcome: 'refused', reason: 'not-reviewed' }, { operation: 'config.check', outcome: 'refused', reason: 'no-file' }, { operation: 'project.inspect', outcome: 'unknown', reason: null },
    { operation: 'project.doctor', outcome: 'refused', reason: 'too-old' }, { operation: 'cycle.ask', outcome: 'refused', reason: 'cancelled' },
  ]);
});

test('a note that cannot be written does not take the answer away', async () => {
  const { ask } = await setup({ note: async () => { throw new Error('the disk is full'); } });
  assert.deepEqual(await ask('project.choose'), { ok: true, data: { name: 'p', path: '/p' } });
});

test('news is a name of a part and a number, and a name nobody listens to is a mistake', () => {
  const sent = [];
  const tell = createNews((...news) => sent.push(news), [definePart({ id: 'invented', onNews: { invented: () => {} } })]);
  tell('invented');
  tell('invented');
  assert.deepEqual(sent, [['invented', 1], ['invented', 2]]);
  assert.throws(() => tell('other'), /no part listens/);
});

test('a quiet command is noted only when it fails', async () => {
  const noted = [];
  const handlers = new Map();
  const commands = { 'invented.move': async (x) => { if (!x) throw new Error('no'); return x; } };
  connect({ ipc: { handle: (name, handler) => handlers.set(name, handler) }, commands, isTrusted: () => true, log: () => {}, note: async (entry) => { noted.push(entry.outcome); }, parts: [definePart({ id: 'invented', commands: ['invented.move'], quiet: ['invented.move'] })] });
  await handlers.get('invented.move')({}, 1);
  await handlers.get('invented.move')({}, 0);
  assert.deepEqual(noted, ['unknown']);
});
