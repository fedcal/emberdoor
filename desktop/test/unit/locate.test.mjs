import { test } from 'node:test';
import assert from 'node:assert/strict';
import { locateClaude, locateEmberdoor, locateNode } from '../../src/computer/locate.mjs';
import { FORMER, PRODUCT } from '../../src/core/identity.mjs';

const reply = (stdout, code = 0, reason = null) => ({ stdout, stderr: '', code, reason });
function machine({ present = [], platform = 'linux', searchPath = '/a:/b', answers = {}, json = {}, inside = (d, f) => f } = {}) {
  const started = [];
  return {
    platform, searchPath, home: '/h', env: {}, pluginsDirectory: '/h/.claude/plugins', started,
    files: { isFile: async (f) => present.includes(f), readJson: async (f) => json[f] ?? null, resolveInside: async (d, f) => inside(d, f), samePlace: async (a, b) => a === b },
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
  assert.deepEqual(await locateEmberdoor(m, { state: 'found', version: '2.1.0', program: null }, 'C:\\p'), { state: 'unknown', reason: 'cannot-ask' });
});

test('a Node.js older than the checks need is found and is not good', async () => {
  const node = async (version) => (await locateNode(machine({ present: ['/a/node'], answers: { '--version': reply(version) } }))).state;
  assert.deepEqual([await node('v16.20.2'), await node('v22.0.0')], ['old', 'found']);
});

const claude = { state: 'found', version: '2.1.358', program: '/a/claude' };
const list = (...plugins) => ({ 'plugin list --json': reply(JSON.stringify(plugins)) });
const idOf = ({ plugin }, { marketplace }) => `${plugin}@${marketplace}`;
const core = (over = {}, names = PRODUCT) => ({ id: idOf(names, names), version: '0.3.5-02e2', enabled: true, installPath: `/h/.claude/plugins/cache/${names.command}`, ...over });
const program = (folder, { command }) => `${folder}/bin/${command}.mjs`;
const found = async (...plugins) => locateEmberdoor(machine({ answers: list(...plugins) }), claude, '/project');

test('the plugin is found through the list Claude Code gives, asked in the project folder', async () => {
  const m = machine({ answers: list({ id: 'other@x', installPath: '/x' }, core()) });
  assert.deepEqual(await locateEmberdoor(m, claude, '/project'), {
    state: 'found', version: '0.3.5', enabled: true, elsewhere: false, plugin: PRODUCT.plugin, former: false, marketplace: PRODUCT.marketplace, ours: true, cli: program(`/h/.claude/plugins/cache/${PRODUCT.command}`, PRODUCT),
  });
  assert.deepEqual(m.started, [['/a/claude', 'plugin', 'list', '--json', '/project']]);
});

test('on Windows the program of the plugin is looked for with the paths of Windows', async () => {
  const files = { isFile: async (f) => f === 'C:\\bin\\claude.exe', readJson: async () => null, resolveInside: async (_, f) => f };
  const windows = { ...machine({ answers: {} }), platform: 'win32', files, run: async () => reply(JSON.stringify([core({ installPath: 'C:\\Users\\p\\.claude\\plugins\\cache\\core' })])) };
  assert.equal((await locateEmberdoor(windows, claude, 'C:\\project')).cli, `C:\\Users\\p\\.claude\\plugins\\cache\\core\\bin\\${PRODUCT.command}.mjs`);
});

test('the installation made for this project wins, and a disabled one is reported as disabled', async () => {
  const m = machine({ answers: list(core({ installPath: '/one' }), core({ installPath: '/two', enabled: false, projectPath: '/project' })) });
  const r = await locateEmberdoor(m, claude, '/project');
  assert.equal(r.cli, program('/two', PRODUCT));
  assert.equal(r.enabled, false);
});

test('a plugin that was not updated is found under its earlier name, with its own program', async () => {
  const { state, plugin, former, ours, cli } = await found(core({ installPath: '/old' }, FORMER));
  assert.deepEqual([state, plugin, former, ours, cli], ['found', FORMER.plugin, true, true, program('/old', FORMER)]);
});

test('plugin and marketplace are ours only in the pairs that exist', async () => {
  const pairs = [[PRODUCT, PRODUCT, true], [PRODUCT, FORMER, true], [FORMER, FORMER, true], [FORMER, PRODUCT, false], [PRODUCT, { marketplace: 'somebody-else' }, false], [FORMER, { marketplace: '' }, false], [PRODUCT, { marketplace: `${PRODUCT.marketplace}@x` }, false]];
  for (const [names, from, ours] of pairs) assert.equal((await found(core({ id: idOf(names, from) }, names))).ours, ours, idOf(names, from));
  for (const id of [`${PRODUCT.plugin}x@${PRODUCT.marketplace}`, `x${PRODUCT.plugin}@${PRODUCT.marketplace}`, PRODUCT.plugin, 7, null]) assert.deepEqual(await found(core({ id })), { state: 'absent' }, String(id));
});

test('of the two names the one that is on is used, and the present one only when both are on, or neither', async () => {
  const which = async (now, before) => (await found(core(before, FORMER), core(now))).plugin;
  assert.equal(await which({}, {}), PRODUCT.plugin);
  assert.equal(await which({ enabled: false }, {}), FORMER.plugin);
  assert.equal(await which({ enabled: false }, { enabled: false }), PRODUCT.plugin);
  assert.equal(await which({}, { enabled: false }), PRODUCT.plugin);
  assert.equal(await which({ enabled: false, projectEnabled: true }, {}), FORMER.plugin, 'what the file of the project asks for is not yet on');
  assert.equal(await which({ id: `${PRODUCT.plugin}@somebody-else` }, {}), FORMER.plugin, 'one that is not ours does not take the place of ours');
  assert.equal(await which({ enabled: false }, { id: `${FORMER.plugin}@somebody-else` }), PRODUCT.plugin, 'who has turned ours off hears that, and not of another');
});

test('the name of the program comes from this app, whatever the list says', async () => {
  const { cli } = await found(core({ installPath: '/one', command: '../../evil', bin: 'evil', name: 'evil' }));
  assert.equal(cli, program('/one', PRODUCT));
});

test('a plugin path outside Claude Code\'s plugin directory is refused', async () => {
  const m = machine({ answers: list(core({ installPath: '/project/evil' })), inside: () => null });
  assert.deepEqual(await locateEmberdoor(m, claude, '/project'), { state: 'unknown', reason: 'no-cli' });
});

test('without Claude Code, or with a list nobody can read, the answer is unknown; with none installed it is absent', async () => {
  assert.deepEqual(await locateEmberdoor(machine(), { state: 'absent' }, '/p'), { state: 'unknown', reason: 'no-claude' });
  assert.deepEqual(await locateEmberdoor(machine(), { state: 'unknown', reason: 'timeout' }, '/p'), { state: 'unknown', reason: 'timeout' });
  assert.deepEqual(await locateEmberdoor(machine({ answers: { 'plugin list --json': reply('oops') } }), claude, '/p'), { state: 'unknown', reason: 'no-list' });
  assert.deepEqual(await locateEmberdoor(machine({ answers: list() }), claude, '/p'), { state: 'absent' });
});

test('the version is what Claude Code writes, three numbers and perhaps a commit; a trial version or another text is not known', async () => {
  const version = async (text) => (await found(core({ version: text }))).version;
  for (const good of ['0.3.5', '0.3.5-02e239004902']) assert.equal(await version(good), '0.3.5', good);
  for (const odd of ['0.3.5-rc.1', 'x 0.3.9 y', '0.3.9 ', 'v0.3.9', '0.3.9-beta', '0.3.9-02e2\n', '', undefined, 7, null, ['0.3.9']]) assert.equal(await version(odd), '', String(odd));
});
