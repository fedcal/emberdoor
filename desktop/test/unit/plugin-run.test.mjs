/**
 * The commands that change a plugin: which ones there are, that none runs without a yes, and what is said when one fails.
 * The lists have the forms that Claude Code gives (2.1.358): `enabled: false` with another folder, one version beside an
 * older one, and plugins with the earlier name read from a folder. Nothing here starts a program.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlugins } from '../../src/computer/plugins.mjs';
import { whyNot } from '../../src/computer/workbench.mjs';
import { locateEmberdoor } from '../../src/computer/locate.mjs';
import { FORMER, PRODUCT } from '../../src/core/identity.mjs';
import { isOurSource, updateAllSteps } from '../../src/core/plugin-actions.mjs';
import { readPlugins } from '../../src/core/plugin-list.mjs';
import { commands as pluginCommands } from '../../src/parts/plugins/computer.mjs';

const HERE = '/work/rooms';
const CORE = `${PRODUCT.plugin}@${PRODUCT.marketplace}`;
const OPS = `${PRODUCT.command}-ops@${PRODUCT.marketplace}`;
const entry = (id, more = {}) => ({ id, version: '0.3.7', scope: 'user', enabled: true, installPath: '/h/.claude/plugins/cache/x', ...more });
const ELSEWHERE = entry(CORE, { scope: 'project', projectPath: '/work/other', enabled: false });
const FROM_FOLDER = entry(`${FORMER.plugin}@${FORMER.marketplace}`, { scope: 'user', enabled: false, readFromFolder: '/h/old', folderVersion: '0.3.4' });
const OURS = [{ name: PRODUCT.marketplace, source: 'github', repo: new URL(PRODUCT.source).pathname.slice(1) }];
const said = (stdout, code = 0, reason = null) => ({ stdout, stderr: '', code, reason });

function computer({ list = [entry(CORE), entry(OPS, { version: '0.3.10' })], marketplaces = OURS, yes = true, change = said('{"ok":true}'), folder = HERE } = {}) {
  const started = [];
  const asked = [];
  const machine = {
    platform: 'linux', searchPath: '/a', home: '/h', env: { PATH: '/a' },
    files: { isFile: async (file) => file === '/a/claude', readJson: async () => null, samePlace: async (a, b) => a === b },
    run: async (file, args, options) => {
      started.push({ file, args, ...options });
      if (args[0] === '--version') return said('2.1.358 (Claude Code)');
      if (args.join(' ') === 'plugin list --json') return said(JSON.stringify(list));
      if (args.join(' ') === 'plugin marketplace list --json') return said(JSON.stringify(marketplaces));
      return typeof change === 'function' ? change(args) : change;
    },
  };
  const plugins = createPlugins({ describe: async () => machine });
  const handlers = pluginCommands({ plugins, project: { folder: () => folder, left: () => new AbortController().signal }, askToConfirm: async (dialog) => { asked.push(dialog); return yes; } });
  const changed = () => started.filter(({ args }) => args[0] === 'plugin' && !args.includes('list'));
  return { asked, changed, run: (request) => handlers['plugins.run']({ project: folder, ...request }) };
}
const refused = (promise, code) => assert.rejects(promise, { message: code });

test('installed only for another folder is not "switched off", and the command installs it for this project', async () => {
  const machine = { platform: 'linux', home: '/h', env: {}, pluginsDirectory: '/h/.claude/plugins', files: { samePlace: async (a, b) => a === b, resolveInside: async (_, file) => file }, run: async () => said(JSON.stringify([ELSEWHERE])) };
  const found = await locateEmberdoor(machine, { state: 'found', program: '/a/claude' }, HERE);
  assert.deepEqual([found.elsewhere, found.enabled, whyNot(found, { state: 'found' })], [true, false, 'elsewhere']);
  assert.equal(whyNot({ ...found, ours: false }, { state: 'found' }), 'other-marketplace', 'no command is offered for a plugin that is not ours');
  assert.equal(whyNot({ ...found, elsewhere: false }, { state: 'found' }), 'disabled');
  const { run, asked, changed } = computer({ list: [ELSEWHERE] });
  assert.equal((await run({ act: 'install', id: CORE, scope: 'local' })).ran, true);
  assert.deepEqual(changed().map(({ args, cwd }) => [args.join(' '), cwd]), [[`plugin install ${CORE} --scope local --json`, HERE]]);
  assert.match(asked[0].lines[0][1].command, new RegExp(`^claude plugin install ${CORE} --scope local --json$`));
  assert.equal(asked[0].lines[0][0], 'confirm.plugins.local');
});

test('without a yes nothing runs; with one yes exactly the command that was shown runs, and it is never accepted for the person', async () => {
  const no = computer({ yes: false });
  assert.deepEqual(await no.run({ act: 'update', id: CORE, scope: 'user' }), { ran: false });
  assert.deepEqual([no.asked.length, no.changed().length], [1, 0]);
  const yes = computer();
  const done = await yes.run({ act: 'update', id: CORE, scope: 'user' });
  const [one] = yes.changed();
  assert.equal(yes.changed().length, 1);
  assert.deepEqual([one.file, one.args, one.toEnd, one.timeoutMs > 0 && one.timeoutMs <= 180_000], ['/a/claude', ['plugin', 'update', CORE, '--scope', 'user', '--json'], true, true]);
  assert.ok(!one.args.includes('-y') && !one.args.includes('--yes'));
  assert.deepEqual([done.results[0].command, done.results[0].code, done.found.state], [`claude ${one.args.join(' ')}`, 0, 'read']);
});

test('what the list of Claude Code does not have, or is not ours, is not run and not even asked', async () => {
  for (const request of [
    { act: 'update', id: `${PRODUCT.command}-dev@${PRODUCT.marketplace}`, scope: 'user' },
    { act: 'update', id: `${CORE}; rm -rf /`, scope: 'user' },
    { act: 'update', id: CORE, scope: 'project' },
    { act: 'disable', id: CORE, scope: 'user' },
    { act: 'purge', id: CORE, scope: 'user' },
    { act: 'remove', id: 'formatter@tools', scope: 'user' },
    {},
  ]) {
    const { run, asked, changed } = computer({ list: [entry(CORE), entry('formatter@tools')] });
    await refused(run(request), 'plugin-step');
    assert.deepEqual([asked.length, changed().length], [0, 0], JSON.stringify(request));
  }
});

test('a marketplace with our name and another address is not taken from, but what it left can be removed', async () => {
  for (const marketplaces of [[{ name: PRODUCT.marketplace, source: 'github', repo: 'somebody/else' }], [{ name: PRODUCT.marketplace, source: 'directory', path: '/tmp/x' }], []]) {
    const { run, changed } = computer({ marketplaces });
    await refused(run({ act: 'update', id: CORE, scope: 'user' }), 'plugin-source');
    assert.equal(changed().length, 0);
    assert.equal((await run({ act: 'remove', id: CORE, scope: 'user' })).ran, true);
  }
  assert.ok(isOurSource({ source: 'git', url: `${PRODUCT.source}.git` }));
  assert.ok(!isOurSource({ source: 'git', url: `${PRODUCT.source}-else.git` }));
});

test('a plugin read from a folder, with the earlier name, is only taken away', async () => {
  const { run, changed } = computer({ list: [FROM_FOLDER] });
  await refused(run({ act: 'enable', id: FROM_FOLDER.id, scope: 'user' }), 'plugin-step');
  await run({ act: 'remove', id: FROM_FOLDER.id, scope: 'user' });
  assert.deepEqual(changed().map(({ args }) => args.slice(0, 3)), [['plugin', 'uninstall', FROM_FOLDER.id]]);
});

test('"update all" is the single commands under one yes, and stops at the first that fails', async () => {
  const list = [entry(CORE), entry(OPS)];
  const steps = updateAllSteps(readPlugins(list, () => false).plugins, true);
  assert.deepEqual(steps.map(({ act, id }) => [act, id]), [['refresh', PRODUCT.marketplace], ['update', CORE], ['update', OPS]]);
  const { run, asked, changed } = computer({ list, change: (args) => (args.includes(CORE) ? said('{"error":"no network"}', 1) : said('{}')) });
  const { results } = await run({ act: 'update-all' });
  assert.equal(asked.length, 1);
  assert.equal(asked[0].lines.length, steps.length + 1, 'every command is in the dialog, and the restart');
  assert.deepEqual([changed().length, results.map(({ code }) => code), results[1].output], [2, [0, 1], '{"error":"no network"}']);
});

test('a command that takes too long is said to be late, and is never cut off', async () => {
  const { run } = computer({ change: said('', null, 'timeout') });
  const { results } = await run({ act: 'update', id: CORE, scope: 'user' });
  assert.deepEqual([results[0].code, results[0].reason], [null, 'timeout']);
});

test('one command at a time, and only for the project that the page shows', async () => {
  let free;
  const { run } = computer({ change: () => new Promise((resolve) => { free = () => resolve(said('{}')); }) });
  const first = run({ act: 'update', id: CORE, scope: 'user' });
  await refused(run({ act: 'remove', id: CORE, scope: 'user' }), 'busy');
  while (!free) await new Promise((resolve) => setImmediate(resolve));
  free();
  await first;
  await refused(run({ project: '/work/another', act: 'update', id: CORE, scope: 'user' }), 'other-project');
});
