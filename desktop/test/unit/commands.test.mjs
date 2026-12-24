import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createApprovals } from '../../src/core/approvals.mjs';
import { createDemoCycle } from '../../src/core/demo-cycle.mjs';
import { answer, CommandError, createCommands } from '../../src/main/commands.mjs';
import { NewerFormat } from '../../src/services/records.mjs';

function setup({ says = false, folder = '/work/payments' } = {}) {
  const opened = [];
  const saved = [];
  const cycle = createDemoCycle();
  const commands = createCommands({
    about: { version: '0.0.0', person: 'maria' },
    settings: { get: () => ({ language: 'it', theme: 'system' }), change: async (c) => c },
    onSettings: () => {},
    store: { load: async (p) => ({ from: p }), save: async (p, c) => { saved.push([p, c]); return { errors: [] }; } },
    cycle: { read: cycle.read },
    approvals: createApprovals({ ...cycle, person: 'maria', askPerson: async () => says }),
    workbench: { inspect: async (p) => p, doctor: async (p) => p },
    guides: { fixture: true, guides: [{ id: 'foundry', links: [{ id: 'page', url: 'https://example.com/' }] }] },
    contributors: { people: [{ id: 'ada', pages: [{ id: 'ada/profile', url: 'https://github.com/ada' }] }], automations: [] },
    log: { read: async () => [], clear: async () => {} },
    appWindow: { read: () => ({ zoom: 100 }), change: (request) => (request?.zoom === 125 ? { zoom: 125 } : null) },
    notices: 'licences',
    openClaude: async () => ({ outcome: 'opened' }),
    openPage: async (page) => { opened.push(page); },
    chooseFolder: async () => folder,
  });
  return { commands, cycle, opened, saved };
}
const quiet = () => {};

test('the bridge offers exactly the commands the app has', () => {
  const preload = readFileSync(new URL('../../src/preload/preload.cjs', import.meta.url), 'utf8');
  const offered = [.../new Set\(\[([^\]]+)\]\)/.exec(preload)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(offered.sort(), Object.keys(setup().commands).sort());
});

test('the commands cannot be made with a cycle that can decide', () => {
  assert.throws(() => createCommands({ cycle: createDemoCycle() }), /function that decides/);
  assert.doesNotThrow(() => createCommands({ cycle: { read() {} } }));
});

test('commands about a project need one, and take it from the dialog, not from the window', async () => {
  const { commands } = setup();
  assert.deepEqual(await answer(commands['project.doctor'], '/etc', quiet), { ok: false, error: 'no-project' });
  assert.deepEqual(await commands['project.choose']('/etc'), { name: 'payments', path: '/work/payments' });
  assert.equal(await commands['project.doctor']('/etc'), '/work/payments');
});

test('no command decides a promotion: without the answer of the person all of them leave it waiting', async () => {
  const { commands, cycle } = setup({ says: false });
  for (const command of Object.values(commands)) {
    await answer(command, { id: 'promo-3', decision: 'approve', enforced: true, answer: true, response: 1 }, quiet);
  }
  assert.deepEqual(cycle.read().promotions.map((p) => p.status), ['waiting', 'waiting', 'waiting']);
});

test('a page is opened by its id; an address from the window is refused', async () => {
  const { commands, opened } = setup();
  await commands['limits.open']({ id: 'gitlab-approvals' });
  assert.deepEqual(opened, ['https://docs.gitlab.com/ci/environments/deployment_approvals/']);
  for (const bad of [{ id: 'https://evil.example' }, { page: 'https://evil.example' }, undefined]) {
    assert.deepEqual(await answer(commands['limits.open'], bad, quiet), { ok: false, error: 'unexpected' });
  }
  assert.equal(opened.length, 1);
  await commands['guides.open']({ id: 'page' });
  assert.equal(opened[1], 'https://example.com/');
  assert.equal((await answer(commands['guides.open'], { id: 'https://evil.example' }, quiet)).ok, false);
});

test('the author, the source and a contributor are opened by id, from the list only', async () => {
  const { commands, opened } = setup();
  for (const id of ['author', 'source', 'documentation', 'ada/profile']) await commands['about.open']({ id });
  assert.deepEqual(opened, ['https://federicocalo.dev/', 'https://github.com/fedcal/foundry', 'https://fedcal.github.io/foundry/it/', 'https://github.com/ada']);
  for (const id of ['ada', 'nobody', 'constructor', '__proto__', 'https://evil.example', undefined]) assert.equal((await answer(commands['about.open'], { id }, quiet)).ok, false, String(id));
});

test('the window is changed only to what its control accepts', async () => {
  const { commands } = setup();
  assert.deepEqual(await answer(commands['display.change'], { zoom: 125 }, quiet), { ok: true, data: { zoom: 125 } });
  assert.deepEqual(await answer(commands['display.change'], { zoom: 1000 }, quiet), { ok: false, error: 'unexpected' });
});

test('a promotion that a platform holds is decided there: the app opens its page and decides nothing', async () => {
  const { commands, cycle, opened } = setup({ says: true });
  for (const decision of ['approve', 'reject']) assert.deepEqual(await commands['cycle.ask']({ id: 'promo-5', decision }), { outcome: 'refused', reason: 'on-platform' });
  await commands['cycle.openPlatform']({ id: 'promo-5', page: 'https://evil.example' });
  assert.deepEqual(opened, ['https://example.com/invented-release']);
  assert.equal(cycle.read().promotions.find((p) => p.id === 'promo-5').status, 'waiting');
  assert.equal((await answer(commands['cycle.openPlatform'], { id: 'promo-3' }, quiet)).ok, false, 'no platform holds this one');
});

test('too much text is refused before the command runs', async () => {
  let ran = false;
  const reply = await answer(async () => { ran = true; }, 'x'.repeat(65 * 1024), quiet);
  assert.deepEqual([reply, ran], [{ ok: false, error: 'too-large' }, false]);
});

test('an unexpected error reaches the log, not the window', async () => {
  const logged = [];
  const reply = await answer(async () => { throw new Error('/secret/path'); }, undefined, (e) => logged.push(e.message));
  assert.deepEqual([reply, logged], [{ ok: false, error: 'unexpected' }, ['/secret/path']]);
  assert.deepEqual(await answer(async () => { throw new CommandError('no-project'); }, undefined, quiet), { ok: false, error: 'no-project' });
  assert.deepEqual(await answer(async () => { throw new NewerFormat('projects'); }, undefined, quiet), { ok: false, error: 'newer' });
});
