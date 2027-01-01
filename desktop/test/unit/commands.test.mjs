import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createApprovals } from '../../src/core/approvals.mjs';
import { createDemoCycle } from '../../src/core/demo-cycle.mjs';
import { commandsOf, definePart } from '../../src/core/part.mjs';
import { windowPreferences } from '../../src/main/hardening.mjs';
import { CommandError } from '../../src/core/command-error.mjs';
import { PARTS } from '../../src/parts/index.mjs';
import { answer, createCommands } from '../../src/main/commands.mjs';
import { NewerFormat } from '../../src/services/records.mjs';
import { testHost } from '../host.mjs';

async function setup({ says = false, folder = '/work/payments' } = {}) {
  const opened = [];
  const cycle = createDemoCycle();
  const commands = await createCommands(PARTS, testHost({
    cycle: { read: cycle.read },
    approvals: createApprovals({ ...cycle, person: 'maria', askPerson: async () => says }),
    guides: { fixture: true, guides: [{ id: 'emberdoor', links: [{ id: 'page', url: 'https://example.com/' }] }] },
    contributors: { people: [{ id: 'ada', pages: [{ id: 'ada/profile', url: 'https://github.com/ada' }] }], automations: [] },
    notices: 'licences',
    openPage: async (page) => { opened.push(page); },
    chooseFolder: async () => folder,
  }));
  return { commands, cycle, opened };
}
const quiet = () => {};

/** The real preload script, with a stand-in for Electron. */
function openBridge(given) {
  const seen = { invoked: [] };
  const electron = { contextBridge: { exposeInMainWorld: (_name, bridge) => { seen.bridge = bridge; } }, ipcRenderer: { invoke: async (name) => { seen.invoked.push(name); }, on: (_channel, hear) => { (seen.hear ??= []).push(hear); } } };
  runInNewContext(readFileSync(new URL('../../src/preload/preload.cjs', import.meta.url), 'utf8'), { require: () => electron, process: { argv: ['electron', ...given] } });
  return { ...seen, say: (...news) => { for (const hear of seen.hear) hear({ sender: 'private' }, ...news); } };
}

test('the bridge offers exactly the commands the app has', async () => {
  const { bridge, invoked } = openBridge(windowPreferences('/p.cjs', { developerTools: false, commands: commandsOf(PARTS), news: ['updates'] }).additionalArguments);
  for (const name of Object.keys((await setup()).commands)) await bridge.ask(name, 1);
  assert.deepEqual(invoked.toSorted(), commandsOf(PARTS).toSorted());
  for (const name of ['nothing.known', 'constructor', '', 'app.state,settings.change']) assert.equal(JSON.stringify(await bridge.ask(name)), '{"ok":false,"error":"unexpected"}');
  assert.equal(invoked.length, commandsOf(PARTS).length);
});

test('the bridge hears only the names on the list, and passes on a number and nothing else', () => {
  const { bridge, say } = openBridge(['--emberdoor-commands=', '--emberdoor-news=updates,agents']);
  const heard = [];
  assert.equal(bridge.listen('updates', (...given) => heard.push(given)), true);
  for (const name of ['other', '', 'constructor']) assert.equal(bridge.listen(name, () => heard.push(name)), false);
  say('updates', 1);
  say('agents', 2);
  assert.deepEqual(heard, [[1]]);
  assert.deepEqual(Object.keys(bridge), ['ask', 'listen'], 'this is the whole bridge');
});

test('a part that does not do what it declares stops the app', async () => {
  const part = definePart({ id: 'extra', commands: ['extra.read'] });
  const host = { cycle: { read() {} } };
  const load = (commands) => ({ load: async () => ({ commands: () => commands }) });
  await assert.rejects(createCommands([part], host, load({})), /part extra/);
  await assert.rejects(createCommands([part], host, load({ 'extra.read': 1, 'extra.more': 1 })), /part extra/);
  await assert.rejects(createCommands([part, definePart({ id: 'other', commands: ['extra.read'] })], host, load({ 'extra.read': 1 })), /same command: extra\.read/);
});

test('the commands cannot be made with a cycle that can decide', async () => {
  await assert.rejects(createCommands([], { cycle: createDemoCycle() }), /function that decides/);
  await assert.doesNotReject(createCommands([], { cycle: { read() {} } }));
});

test('commands about a project need one, and take it from the dialog, not from the window', async () => {
  const { commands } = await setup();
  assert.deepEqual(await answer(commands['project.doctor'], '/etc', quiet), { ok: false, error: 'no-project' });
  assert.deepEqual(await commands['project.choose']('/etc'), { name: 'payments', path: '/work/payments' });
  assert.equal(await commands['project.doctor']('/etc'), '/work/payments');
});

test('no command decides a promotion: without the answer of the person all of them leave it waiting', async () => {
  const { commands, cycle } = await setup({ says: false });
  for (const command of Object.values(commands)) {
    await answer(command, { id: 'promo-3', decision: 'approve', enforced: true, answer: true, response: 1 }, quiet);
  }
  assert.deepEqual(cycle.read().promotions.map((p) => p.status), ['waiting', 'waiting', 'waiting']);
});

test('a page is opened by its id; an address from the window is refused', async () => {
  const { commands, opened } = await setup();
  await commands['guides.open']({ id: 'page' });
  assert.deepEqual(opened, ['https://example.com/']);
  for (const bad of [{ id: 'https://evil.example' }, { page: 'https://evil.example' }, undefined]) {
    assert.deepEqual(await answer(commands['guides.open'], bad, quiet), { ok: false, error: 'unexpected' });
  }
  assert.equal(opened.length, 1);
});

test('the author, the source and a contributor are opened by id, from the list only', async () => {
  const { commands, opened } = await setup();
  for (const id of ['author', 'source', 'documentation', 'problem', 'ada/profile']) await commands['about.open']({ id });
  assert.deepEqual(opened, ['https://federicocalo.dev/it/', 'https://github.com/fedcal/emberdoor', 'https://emberdoor.federicocalo.dev/it/', 'https://github.com/fedcal/emberdoor/issues/new/choose', 'https://github.com/ada']);
  for (const id of ['ada', 'nobody', 'constructor', '__proto__', 'https://evil.example', undefined]) assert.equal((await answer(commands['about.open'], { id }, quiet)).ok, false, String(id));
});

test('a promotion that a platform holds is decided there: the app opens its page and decides nothing', async () => {
  const { commands, cycle, opened } = await setup({ says: true });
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

test('what the cycle says reaches the window cleaned', async () => {
  const part = PARTS.find(({ id }) => id === 'cycle');
  const commands = await createCommands([part], testHost({ cycle: { read: async () => ({ source: 'forge', tasks: [], promotions: [{ to: 'live\u202Eeu' }] }) }, approvals: {} }));
  assert.equal((await commands['cycle.read']()).promotions[0].to, 'live\uFFFDeu');
});

test('the window is changed only to what its control accepts', async () => {
  const commands = await createCommands(PARTS, testHost({ cycle: { read() {} }, approvals: {} }));
  assert.deepEqual(await answer(commands['display.change'], { zoom: 125 }, () => {}), { ok: true, data: { zoom: 125 } });
  assert.deepEqual(await answer(commands['display.change'], { zoom: 1000 }, () => {}), { ok: false, error: 'unexpected' });
});

test('under the example no command of Claude Code changes a plugin, even one that was confirmed', async () => {
  const changed = [];
  const plugins = { read: async () => ({}), keepsData: async () => true, ourMarketplaces: async () => [], change: async (given) => { changed.push(given); return { code: 0 }; } };
  let given;
  const part = definePart({ id: 'probe', commands: ['probe.open', 'probe.change'] });
  await createCommands([part], testHost({ cycle: { read() {} }, approvals: {}, plugins }), { load: async () => ({ commands: (all) => { given = all; return { 'probe.open': 1, 'probe.change': 1 }; } }) });
  await given.plugins.change({ step: 1 });
  await given.project.showExample(async () => ({}));
  await assert.rejects(given.plugins.change({ step: 2 }), { message: 'example-open' });
  assert.equal(changed.length, 1);
});
