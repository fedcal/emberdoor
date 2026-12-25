/** How the list of plugins is asked for, and which project it is for. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlugins } from '../../src/computer/plugins.mjs';
import { createWorkbench } from '../../src/computer/workbench.mjs';
import { outcomeOf } from '../../src/core/outcome.mjs';
import { createSession } from '../../src/core/session.mjs';
import { answer, createCommands } from '../../src/main/commands.mjs';
import { PARTS } from '../../src/parts/index.mjs';
import { testHost } from '../host.mjs';

const said = (stdout, code = 0, reason = null) => ({ stdout, stderr: 'planted', code, reason });
const LIST = [{ id: 'formatter@tools', version: '1.2.3', scope: 'user', enabled: true, installPath: '/x' }];

function computer({ list = said(JSON.stringify(LIST)), version = said('2.1.358 (Claude Code)'), present = true, platform = 'linux' } = {}) {
  const started = [];
  const looked = [];
  const machine = {
    platform, searchPath: platform === 'win32' ? 'C:\\npm' : '/a', home: '/h', env: { PATH: '/a' },
    files: { isFile: async (file) => present && ['/a/claude', 'C:\\npm\\claude.cmd'].includes(file), readJson: async () => ({ version: '2.1.358' }), samePlace: async (a, b) => a === b },
    run: async (file, args, options) => { started.push({ file, args, ...options }); return args[0] === '--version' ? version : list; },
  };
  const plugins = createPlugins({ describe: async (how) => { looked.push(how); return machine; }, now: () => '2026-12-24T20:00:00.000Z' });
  return { started, looked, plugins };
}

test('one question, the official one, in the folder of the project or at home when none is open', async () => {
  for (const [folder, cwd] of [['/work/rooms', '/work/rooms'], [null, '/h']]) {
    const { started, plugins } = computer();
    const { signal } = new AbortController();
    const found = await plugins.read({ folder, signal });
    assert.deepEqual(started.map(({ file, args }) => [file, ...args]), [['/a/claude', '--version'], ['/a/claude', 'plugin', 'list', '--json']]);
    const [, asked] = started;
    assert.deepEqual([asked.cwd, asked.env, asked.signal === signal, asked.timeoutMs > 0 && asked.timeoutMs <= 20_000], [cwd, { PATH: '/a' }, true, true]);
    assert.deepEqual([found.state, found.claude, found.at, found.inProject, found.plugins.length, found.unreadable], ['read', '2.1.358', '2026-12-24T20:00:00.000Z', folder !== null, 1, 0]);
  }
});

test('Claude Code is never cut off: each short command of it may come to its end', async () => {
  const { started, plugins } = computer();
  await plugins.read({ folder: null });
  assert.deepEqual(started.map(({ args, toEnd }) => [args[0], toEnd]), [['--version', true], ['plugin', true]]);
});

test('a program that was installed meanwhile is looked for again', async () => {
  const { looked, plugins } = computer();
  await plugins.read({ folder: null });
  assert.deepEqual(looked.map(({ again }) => again), [true]);
});

test('all that is started ends when nobody waits for it, from the first program on', async () => {
  const { started, looked, plugins } = computer();
  const { signal } = new AbortController();
  await plugins.read({ folder: '/work/rooms', signal });
  assert.deepEqual([looked[0].signal === signal, ...started.map((one) => one.signal === signal)], [true, true, true]);
});

test('a login shell that was stopped is stopped at once, nothing follows it, and it is asked again the next time', async () => {
  const left = new AbortController();
  const started = [];
  const run = (file, args, { signal }) => {
    if (signal?.aborted) return Promise.resolve(said('', null, 'stopped')); // as run.mjs does
    started.push(file);
    if (file !== '/bin/zsh') return Promise.resolve(said(args[0] === '--version' ? '2.1.358' : '[]'));
    if (!signal || signal !== left.signal) return Promise.resolve(said('__emberdoor_path__\n/a\n__emberdoor_path__\n\n__emberdoor_path__\n'));
    return new Promise((resolve) => { signal.addEventListener('abort', () => resolve(said('', null, 'stopped'))); left.abort(); });
  };
  const files = { isFile: async (file) => ['/a/claude', '/own/claude'].includes(file), readJson: async () => null, isWithin: async () => false, samePlace: async (a, b) => a === b };
  const { describe } = createWorkbench({ env: { SHELL: '/bin/zsh', HOME: '/h', PATH: '/own' }, platform: 'linux', home: '/h', files, run });
  const plugins = createPlugins({ describe });
  assert.equal((await plugins.read({ folder: '/work/rooms', signal: left.signal })).state, 'unknown');
  assert.deepEqual(started, ['/bin/zsh']);
  assert.equal((await describe()).searchPath, '/a', 'what a stopped shell did not say is not remembered');
});

test('a page that asks for the list or for the programs again and again is stopped', async () => {
  let count = 0;
  const looked = { state: 'read', plugins: [] };
  const commands = await createCommands(PARTS, testHost({ cycle: { read() {} }, approvals: {}, chooseFolder: async () => '/work/rooms', plugins: { read: async () => { count += 1; return looked; } }, workbench: { inspect: async () => { count += 1; return {}; } } }));
  const ask = async (name, request) => { const reply = await answer(commands[name], request, () => {}); return reply.ok ? 'ok' : reply.error; };
  await ask('project.choose');
  for (const [name, most] of [['plugins.look', 5], ['project.inspect', 10]]) {
    count = 0;
    const replies = [];
    for (let i = 0; i < 100; i += 1) replies.push(await ask(name, { project: '/work/rooms' }));
    assert.deepEqual([count, replies.filter((reply) => reply === 'ok').length, replies.at(-1)], [most, most, 'too-often'], name);
  }
});

test('when the list did not come the page hears why, with the version that was found, and nothing that was printed', async () => {
  const why = async (options) => { const found = await computer(options).plugins.read({ folder: null }); assert.ok(!JSON.stringify(found).includes('planted')); return [found.state, found.reason, found.claude]; };
  assert.deepEqual(await why({ present: false }), ['unknown', 'no-claude', null]);
  assert.deepEqual(await why({ version: said('', null, 'timeout') }), ['unknown', 'timeout', null]);
  assert.deepEqual(await why({ version: said('', 1) }), ['unknown', 'silent', null]);
  assert.deepEqual(await why({ platform: 'win32' }), ['unknown', 'cannot-ask', '2.1.358']);
  assert.deepEqual(await why({ list: said('', 1) }), ['unknown', 'refused', '2.1.358'], 'an older one may not have the command');
  assert.deepEqual(await why({ list: said(JSON.stringify(LIST), 1) }), ['unknown', 'refused', '2.1.358']);
  assert.deepEqual(await why({ list: said('', null, 'timeout') }), ['unknown', 'timeout', '2.1.358']);
  assert.deepEqual(await why({ list: said('', null, 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') }), ['unknown', 'too-much', '2.1.358']);
  assert.deepEqual(await why({ list: said('', null, 'EACCES') }), ['unknown', 'failed', '2.1.358']);
  for (const odd of ['', 'Installed plugins:', '{}', 'null', '{"installed":[]}', '[{"name":"formatter"}]']) assert.deepEqual(await why({ list: said(odd) }), ['unknown', 'odd', '2.1.358'], odd);
});

test('the log says that the list did not come, and why', () => {
  assert.deepEqual(outcomeOf({ ok: true, data: { state: 'unknown', reason: 'refused' } }), { outcome: 'refused', reason: 'refused' });
  assert.deepEqual(outcomeOf({ ok: true, data: { state: 'read', reason: null, plugins: [] } }), { outcome: 'done', reason: null });
});

async function app({ read, folders = ['/work/rooms', '/work/other'] }) {
  const commands = await createCommands(PARTS, testHost({ cycle: { read() {} }, approvals: {}, plugins: { read }, chooseFolder: async () => folders.shift() }));
  return (name, request) => answer(commands[name], request, () => {});
}

test('the answer is for the project that the page shows, and texts are plain before the window has them', async () => {
  const asked = [];
  const ask = await app({ read: async (request) => { asked.push(request.folder); return { state: 'read', plugins: [{ name: 'a\u202Eb' }] }; } });
  assert.equal((await ask('plugins.look', { project: null })).data.plugins[0].name, 'a\uFFFDb');
  assert.deepEqual(await ask('plugins.look', { project: '/etc' }), { ok: false, error: 'other-project' });
  await ask('project.choose');
  assert.deepEqual(await ask('plugins.look', { project: null }), { ok: false, error: 'other-project' });
  assert.equal((await ask('plugins.look', { project: '/work/rooms' })).ok, true);
  assert.deepEqual(asked, [null, '/work/rooms']);
});

test('the program is stopped when another project is opened, and its answer is for nobody', async () => {
  let stopped;
  let begun;
  const started = new Promise((resolve) => { begun = resolve; });
  const ask = await app({ read: ({ signal }) => new Promise((resolve) => { signal.addEventListener('abort', () => { stopped = true; resolve({ state: 'read', plugins: [] }); }); begun(); }) });
  await ask('project.choose');
  const looking = ask('plugins.look', { project: '/work/rooms' });
  await started;
  await ask('project.choose');
  assert.deepEqual([await looking, stopped], [{ ok: false, error: 'other-project' }, true]);
});

test('the page asks when it is first shown, once for each project, and again when the person asks', async () => {
  const asked = [];
  const projects = [{ name: 'rooms', path: '/work/rooms' }];
  const session = createSession({
    parts: PARTS,
    ask: async (name, request) => {
      if (name === 'plugins.look') { asked.push(request.project); return { ok: true, data: { state: 'read', plugins: [], unreadable: 0 } }; }
      if (name === 'project.choose') return { ok: true, data: projects.shift() };
      return { ok: false, error: 'unexpected' };
    },
  });
  await session.start();
  assert.deepEqual([asked, session.getState().plugins], [[], null], 'nothing starts with the app');
  await session.show('plugins');
  await session.show('project');
  await session.show('plugins');
  assert.deepEqual(asked, [null]);
  await session.lookForPlugins();
  assert.deepEqual([asked, session.getState().status.key], [[null, null], 'plugins.looked']);
  await session.chooseProject();
  assert.equal(session.getState().plugins, null, 'what is on can be another thing there');
  await session.show('plugins');
  assert.deepEqual(asked, [null, null, '/work/rooms']);
});
