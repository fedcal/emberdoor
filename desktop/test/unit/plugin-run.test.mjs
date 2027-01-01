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
import { outcomeOf } from '../../src/core/outcome.mjs';
import { createWorkbench } from '../../src/computer/workbench.mjs';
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

function computer({ list = [entry(CORE), entry(OPS, { version: '0.3.10' })], marketplaces = OURS, yes = true, change = said('{"ok":true}'), folder = HERE, help = '  --keep-data  Preserve', listing = null, at = null } = {}) {
  const started = [];
  const asked = [];
  const machine = {
    platform: 'linux', searchPath: '/a', home: '/h', env: { PATH: '/a' },
    files: { isFile: async (file) => file === '/a/claude', readJson: async () => null, samePlace: async (a, b) => a === b },
    run: async (file, args, options) => {
      started.push({ file, args, ...options });
      if (args[0] === '--version') return said('2.1.358 (Claude Code)');
      if (args.includes('--help')) return said(help);
      // A list or an address can be a function, for what changes while a dialog is open.
      if (args.join(' ') === 'plugin list --json') return listing ? listing() : said(JSON.stringify(typeof list === 'function' ? list() : list));
      if (args.join(' ') === 'plugin marketplace list --json') return said(JSON.stringify(typeof marketplaces === 'function' ? marketplaces() : marketplaces));
      return typeof change === 'function' ? change(args) : change;
    },
  };
  const plugins = createPlugins({ describe: async () => machine });
  const handlers = pluginCommands({ plugins, project: { folder: at ?? (() => folder), left: () => new AbortController().signal }, askToConfirm: async (dialog) => { asked.push(dialog); return typeof yes === 'function' ? yes(asked.length) : yes; } });
  const changed = () => started.filter(({ args }) => args[0] === 'plugin' && !args.includes('list') && !args.includes('--help'));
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
  assert.deepEqual(await no.run({ act: 'update', id: CORE, scope: 'user' }), { ran: false, outcome: 'cancelled' });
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

// The seven findings of the security review of c7284c284, and the low ones that were repaired.

const MINE = { here: HERE, other: '/work/other' };
const forOther = (more) => entry(CORE, { scope: 'project', projectPath: MINE.other, ...more });

test('review 1: the installation of another folder is never the one that a command is for', async () => {
  const both = computer({ list: [forOther(), entry(CORE)] });
  await refused(both.run({ act: 'remove', id: CORE, scope: 'project' }), 'plugin-step');
  assert.equal((await both.run({ act: 'remove', id: CORE, scope: 'user' })).ran, true, 'the one for the whole computer is the one of this folder');
  // Installed only for another folder, and switched on here by the shared settings: on, and still not of this folder.
  const shared = computer({ list: [forOther({ enabled: true })] });
  for (const act of ['remove', 'update', 'enable']) await refused(shared.run({ act, id: CORE, scope: 'project' }), 'plugin-step');
  assert.equal(shared.changed().length, 0);
});

test('review 2: "update all" asks in groups of at most 18 commands, each listed in full, each with its own yes', async () => {
  const names = Array.from({ length: 35 }, (_, i) => `${PRODUCT.command}-${String.fromCharCode(97 + (i % 26))}${'x'.repeat(Math.floor(i / 26))}@${PRODUCT.marketplace}`);
  const all = computer({ list: names.map((id) => entry(id)) });
  const done = await all.run({ act: 'update-all' });
  assert.deepEqual(all.asked.map(({ lines }) => lines.length - 1), [18, 18]);
  assert.deepEqual([all.changed().length, done.results.length, done.notRun], [36, 36, []]);
  const second = computer({ list: names.map((id) => entry(id)), yes: (n) => n === 1 });
  const half = await second.run({ act: 'update-all' });
  assert.deepEqual([second.changed().length, half.results.length, half.notRun.length], [18, 18, 18], 'what was not run is named');
});

test('review 3 and 5: a time limit, a failure and a "no" are each told apart from done, on the page and in the log', async () => {
  const of = async (options) => { const data = await computer(options).run({ act: 'update', id: CORE, scope: 'user' }); return [data.outcome ?? null, outcomeOf({ ok: true, data })]; };
  assert.deepEqual(await of({}), [null, { outcome: 'done', reason: null }]);
  assert.deepEqual(await of({ yes: false }), ['cancelled', { outcome: 'refused', reason: 'cancelled' }]);
  assert.deepEqual(await of({ change: said('{}', 1) }), ['failed', { outcome: 'refused', reason: 'failed' }]);
  assert.deepEqual(await of({ change: said('', null, 'timeout') }), ['timeout', { outcome: 'refused', reason: 'timeout' }]);
});

test('review 4: after the yes the list and the address are read again, and anything different is refused', async () => {
  let moved = false;
  const address = computer({ marketplaces: () => (moved ? [{ name: PRODUCT.marketplace, source: 'github', repo: 'somebody/else' }] : OURS), yes: () => { moved = true; return true; } });
  await refused(address.run({ act: 'update', id: CORE, scope: 'user' }), 'plugin-source');
  let gone = false;
  const list = computer({ list: () => [entry(CORE, { scope: gone ? 'project' : 'user' })], yes: () => { gone = true; return true; } });
  await refused(list.run({ act: 'update', id: CORE, scope: 'user' }), 'plugin-step');
  assert.deepEqual([address.changed().length, list.changed().length], [0, 0]);
});

test('review 7: removing keeps the saved data of the plugin, and where Claude Code cannot keep them the dialog says so', async () => {
  const keeps = computer();
  await keeps.run({ act: 'remove', id: CORE, scope: 'user' });
  assert.deepEqual(keeps.changed()[0].args, ['plugin', 'uninstall', CORE, '--scope', 'user', '--keep-data', '--json']);
  assert.ok(!keeps.asked[0].lines.some(([key]) => key === 'confirm.plugins.data'));
  const older = computer({ help: 'Options:\n  -s, --scope <scope>' });
  await older.run({ act: 'remove', id: CORE, scope: 'user' });
  assert.deepEqual(older.changed()[0].args, ['plugin', 'uninstall', CORE, '--scope', 'user', '--json']);
  assert.ok(older.asked[0].lines.some(([key]) => key === 'confirm.plugins.data'));
});

test('review, low: no reference of our repository, no second entry of a name, and no secret in what is shown', async () => {
  assert.ok(!isOurSource({ ...OURS[0], ref: 'refs/pull/9/head' }));
  const twice = computer({ marketplaces: [...OURS, { name: PRODUCT.marketplace, source: 'github', repo: 'somebody/else' }] });
  await refused(twice.run({ act: 'update', id: CORE, scope: 'user' }), 'plugin-source');
  const token = `ghp_${'a1B2'.repeat(9)}`;
  const shown = computer({ change: said(`{"message":"${'x'.repeat(300)} https://maria:secretword@github.com/x ${token}"}`, 1) });
  const { results: [{ output }] } = await shown.run({ act: 'update', id: CORE, scope: 'user' });
  assert.ok(output.length > 300, 'the answer is not cut at the length of a name');
  assert.ok(!output.includes(token) && !output.includes('secretword'), output);
});

test('review, low: a list of marketplaces that does not come is not "not ours", and the dialog names the project', async () => {
  const late = computer({ marketplaces: { not: 'a list' } });
  await refused(late.run({ act: 'update', id: CORE, scope: 'user' }), 'plugin-unchecked');
  const named = computer({ list: [entry(CORE, { scope: 'project', projectPath: HERE })] });
  await named.run({ act: 'remove', id: CORE, scope: 'project' });
  assert.deepEqual(named.asked[0].title, ['confirm.plugins.title.project', { name: 'rooms' }]);
});

test('review, low: under the old name, installed only elsewhere, no command installs it', async () => {
  const id = `${FORMER.plugin}@${FORMER.marketplace}`;
  const files = { isFile: async (f) => ['/a/claude', '/a/node'].includes(f), readJson: async () => null, resolveInside: async (_, f) => f, samePlace: async (a, b) => a === b, isWithin: async () => false };
  const run = async (file, args) => (args[0] === '--version' ? said(file.endsWith('node') ? 'v24.0.0' : '2.1.358') : said(JSON.stringify([entry(id, { scope: 'project', projectPath: '/work/other', enabled: false })])));
  const { doctor } = createWorkbench({ env: { PATH: '/a' }, platform: 'linux', home: '/h', files, run });
  const result = await doctor(HERE);
  assert.deepEqual([result.reason, result.install], ['elsewhere-former', undefined]);
});

const NAMES = Array.from({ length: 19 }, (_, i) => `${PRODUCT.command}-${String.fromCharCode(97 + i)}@${PRODUCT.marketplace}`);

test('review 4: the steps of after the yes are compared with those that were shown', async () => {
  let more = false;
  const one = computer({ list: () => (more ? [entry(CORE), entry(OPS)] : [entry(CORE)]), yes: () => { more = true; return true; } });
  await refused(one.run({ act: 'update-all' }), 'plugin-step');
  assert.equal(one.changed().length, 0);
});

test('review 4: another project opened under the dialog refuses everything, and later keeps what already ran', async () => {
  let open = HERE;
  const at = () => open;
  const first = computer({ at, yes: () => { open = '/work/other'; return true; } });
  await refused(first.run({ act: 'update', id: CORE, scope: 'user' }), 'other-project');
  assert.equal(first.changed().length, 0);
  open = HERE;
  const later = computer({ list: NAMES.map((id) => entry(id)), at, yes: (n) => { if (n === 2) open = '/work/other'; return true; } });
  const done = await later.run({ act: 'update-all' });
  assert.deepEqual([done.results.length, done.notRun.length, done.outcome, done.found], [18, 2, 'other-project', undefined]);
  assert.deepEqual(outcomeOf({ ok: true, data: done }), { outcome: 'refused', reason: 'other-project' });
});

test('review A: a first group that brings in one more plugin leaves the rest "part done", not failed', async () => {
  let asks = 0;
  const grown = computer({ list: () => (asks > 1 ? [...NAMES, CORE] : NAMES).map((id) => entry(id)), yes: () => { asks += 1; return true; } });
  const done = await grown.run({ act: 'update-all' });
  assert.deepEqual([done.results.length, done.results.every(({ code }) => code === 0), done.outcome], [18, true, 'part-done']);
});

test('review 13: the reading before a dialog is limited, and nothing more is started once it is', async () => {
  let readings = 0;
  const page = computer({ listing: () => { readings += 1; return said(JSON.stringify([entry(CORE)])); }, yes: false });
  for (let i = 0; i < 5; i += 1) await page.run({ act: 'update', id: CORE, scope: 'user' });
  await refused(page.run({ act: 'update', id: CORE, scope: 'user' }), 'too-often');
  assert.equal(readings, 5);
});
