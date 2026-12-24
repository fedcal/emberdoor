import { test } from 'node:test';
import assert from 'node:assert/strict';
import { locateClaude, locateFoundry, locateNode } from '../../src/computer/locate.mjs';

const reply = (stdout, code = 0, reason = null) => ({ stdout, stderr: '', code, reason });
function machine({ present = [], platform = 'linux', searchPath = '/a:/b', answers = {}, json = {}, inside = (d, f) => f } = {}) {
  const started = [];
  return {
    platform, searchPath, home: '/h', env: {}, pluginsDirectory: '/h/.claude/plugins', started,
    files: { isFile: async (f) => present.includes(f), readJson: async (f) => json[f] ?? null, resolveInside: async (d, f) => inside(d, f) },
    run: async (file, args, options) => { started.push([file, ...args, options.cwd]); return answers[args.join(' ')] ?? reply('', 1); },
  };
}

test('a program that is not on PATH is absent, and nothing is started', async () => {
  const m = machine();
  assert.deepEqual(await locateClaude(m), { state: 'absent' });
  assert.deepEqual(await locateNode(m), { state: 'absent' });
  assert.deepEqual(m.started, []);
});

test('Claude Code is asked for its version and for nothing else', async () => {
  const m = machine({ present: ['/b/claude'], answers: { '--version': reply('2.1.358 (Claude Code)\n') } });
  assert.deepEqual(await locateClaude(m), { state: 'found', version: '2.1.358', program: '/b/claude' });
  assert.deepEqual(m.started, [['/b/claude', '--version', '/h']]);
});

test('a program that hangs or prints no version is unknown, never found', async () => {
  const hang = machine({ present: ['/a/claude'], answers: { '--version': reply('', null, 'timeout') } });
  assert.deepEqual(await locateClaude(hang), { state: 'unknown', reason: 'timeout' });
  const odd = machine({ present: ['/a/claude'], answers: { '--version': reply('hello') } });
  assert.deepEqual(await locateClaude(odd), { state: 'unknown', reason: 'no-version' });
});

test('on Windows an npm shim is never started: its version is read from the package beside it', async () => {
  const m = machine({
    platform: 'win32', searchPath: 'C:\\npm', present: ['C:\\npm\\claude.cmd'],
    json: { 'C:\\npm\\node_modules\\@anthropic-ai\\claude-code\\package.json': { version: '2.1.358' } },
  });
  assert.deepEqual(await locateClaude(m), { state: 'found', version: '2.1.358', program: null });
  assert.deepEqual(m.started, []);
});

test('on Windows the real program of the npm package is started, by its full path', async () => {
  const program = 'C:\\npm\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe';
  const m = machine({ platform: 'win32', searchPath: 'C:\\npm', present: ['C:\\npm\\claude.cmd', program], answers: { '--version': reply('2.1.358') } });
  assert.equal((await locateClaude(m)).program, program);
  assert.deepEqual(m.started, [[program, '--version', '/h']]);
  assert.deepEqual(await locateFoundry(m, { state: 'found', version: '2.1.0', program: null }, 'C:\\p'), { state: 'unknown', reason: 'cannot-ask' });
});

test('a Node.js older than the checks need is found and is not good', async () => {
  const node = async (version) => (await locateNode(machine({ present: ['/a/node'], answers: { '--version': reply(version) } }))).state;
  assert.deepEqual([await node('v16.20.2'), await node('v22.0.0')], ['old', 'found']);
});

const claude = { state: 'found', version: '2.1.358', program: '/a/claude' };
const list = (...plugins) => ({ 'plugin list --json': reply(JSON.stringify(plugins)) });
const core = (over = {}) => ({ id: 'foundry-core@foundry', version: '0.3.4-02e2', enabled: true, installPath: '/h/.claude/plugins/cache/foundry', ...over });

test('Foundry is found through the list Claude Code gives, asked in the project folder', async () => {
  const m = machine({ answers: list({ id: 'other@x', installPath: '/x' }, core()) });
  assert.deepEqual(await locateFoundry(m, claude, '/project'), {
    state: 'found', version: '0.3.4', enabled: true, marketplace: 'foundry', cli: '/h/.claude/plugins/cache/foundry/bin/foundry.mjs',
  });
  assert.deepEqual(m.started, [['/a/claude', 'plugin', 'list', '--json', '/project']]);
});

test('the installation made for this project wins, and a disabled one is reported as disabled', async () => {
  const m = machine({ answers: list(core({ installPath: '/one' }), core({ installPath: '/two', enabled: false, projectPath: '/project' })) });
  const r = await locateFoundry(m, claude, '/project');
  assert.equal(r.cli, '/two/bin/foundry.mjs');
  assert.equal(r.enabled, false);
});

test('a plugin path outside Claude Code\'s plugin directory is refused', async () => {
  const m = machine({ answers: list(core({ installPath: '/project/evil' })), inside: () => null });
  assert.deepEqual(await locateFoundry(m, claude, '/project'), { state: 'unknown', reason: 'no-cli' });
});

test('without Claude Code, or with a list nobody can read, the answer is unknown; with none installed it is absent', async () => {
  assert.deepEqual(await locateFoundry(machine(), { state: 'absent' }, '/p'), { state: 'unknown', reason: 'no-claude' });
  assert.deepEqual(await locateFoundry(machine({ answers: { 'plugin list --json': reply('oops') } }), claude, '/p'), { state: 'unknown', reason: 'no-list' });
  assert.deepEqual(await locateFoundry(machine({ answers: list() }), claude, '/p'), { state: 'absent' });
});
