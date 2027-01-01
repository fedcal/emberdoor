/** Whether our plugin is on: Home and the page of the plugins read it from the same list, and may never disagree. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { locateEmberdoor } from '../../src/computer/locate.mjs';
import { createPlugins } from '../../src/computer/plugins.mjs';
import { createWorkbench } from '../../src/computer/workbench.mjs';
import { connectionOf } from '../../src/core/connection.mjs';
import { FORMER, PRODUCT } from '../../src/core/identity.mjs';
import { commandOf, stepsOf } from '../../src/core/plugin-actions.mjs';

const entry = (more = {}) => ({ id: `${PRODUCT.plugin}@${PRODUCT.marketplace}`, version: '99.0.0', scope: 'user', enabled: true, installPath: '/h/.claude/plugins/core', ...more });
const forFolder = (projectPath, more) => entry({ scope: 'project', projectPath, ...more });
const missing = { enabled: undefined };

/** What Claude Code lists, what the page of the plugins says of it, and what Home hears: true, false, or null for "not known". */
const CASES = [
  ['on', [entry()], 'on', true],
  ['off', [entry({ enabled: false })], 'off', false],
  ['off, while the file of the project asks for it', [entry({ enabled: false, projectEnabled: true })], 'off', false],
  ['on, while the file of the project does not ask for it', [entry({ projectEnabled: false })], 'on', true],
  ['no word about it', [entry(missing)], 'unknown', null],
  ['no word about it, while the file of the project asks for it', [entry({ ...missing, projectEnabled: true })], 'unknown', null],
  ['a word that is not yes or no', [entry({ enabled: 'false' })], 'unknown', null],
  ['a number', [entry({ enabled: 1 })], 'unknown', null],
  ['installed only for another folder', [forFolder('/other', { enabled: false })], 'elsewhere', false],
  ['off here, and on in the installation for every folder', [entry(), forFolder('/project', { enabled: false })], 'off', false],
  ['off here, with this folder written in another way', [entry(), forFolder('/link-to-project', { enabled: false })], 'off', false],
  ['for another folder and for every folder', [forFolder('/other', { enabled: false }), entry({ enabled: false })], 'off', false],
];

const done = (stdout) => ({ stdout, stderr: '', code: 0, reason: null });
const same = (folder) => folder.replace('/link-to-', '/');
/** A computer where everything is found, and Claude Code gives this list. */
function computer(list) {
  const started = [];
  const run = async (file, args) => {
    if (args[0] === '--version') return done(file.endsWith('node') ? 'v24.0.0' : '2.1.358');
    if (args[0] === 'plugin') return done(JSON.stringify(list));
    if (file === '/a/node') { started.push(args[1]); return done('  ok   one\nAll checks passed.\n'); }
    return done('__emberdoor_path__\n/a\n__emberdoor_path__\n\n__emberdoor_path__\n');
  };
  const files = { isFile: async (f) => ['/a/node', '/a/claude'].includes(f), readJson: async () => null, resolveInside: async (_, f) => f, samePlace: async (a, b) => same(a) === same(b), isWithin: async () => false };
  const workbench = createWorkbench({ env: { SHELL: '/bin/zsh', HOME: '/h' }, platform: 'linux', home: '/h', files, run });
  return { started, workbench, plugins: createPlugins({ describe: workbench.describe }) };
}

for (const [name, list, state, enabled] of CASES) {
  test(`Home and the page of the plugins say the same: ${name}`, async () => {
    const { workbench, plugins } = computer(list);
    const { plugins: [seen], unreadable } = await plugins.read({ folder: '/project' });
    assert.deepEqual([seen?.state, unreadable], [state, 0]);
    assert.equal((await workbench.inspect('/project')).emberdoor.enabled, enabled);
  });

  test(`the program of the plugin starts only when it is known to be on: ${name}`, async () => {
    const { started, workbench } = computer(list);
    const { verdict, reason } = await workbench.doctor('/project');
    const expected = { true: ['passed', undefined, 1], false: ['not-run', state === 'elsewhere' ? 'elsewhere' : 'disabled', 0], null: ['not-run', 'state-unknown', 0] }[enabled];
    assert.deepEqual([verdict, reason, started.length], expected);
  });
}

test('of the two names one that is known to be on goes before one that is not known', async () => {
  const machine = { pluginsDirectory: '/h/.claude/plugins', env: {}, files: { resolveInside: async (_, f) => f, samePlace: async (a, b) => a === b }, run: async () => done(JSON.stringify([entry(missing), entry({ id: `${FORMER.plugin}@${FORMER.marketplace}` })])) };
  const { plugin, enabled } = await locateEmberdoor(machine, { state: 'found', program: '/a/claude' }, '/project');
  assert.deepEqual([plugin, enabled], [FORMER.plugin, true]);
});

test('a plugin of which it is not known is never connected, whatever its checks said before', () => {
  const at = (enabled) => { const { state, why } = connectionOf('emberdoor', { project: {}, programs: { emberdoor: { state: 'found', enabled } }, doctor: { verdict: 'passed', at: null } }); return [state, why]; };
  assert.deepEqual([at(true), at(false), at(null), at(undefined)], [['connected', 'checks-passed'], ['not-connected', 'plugin-off'], ['unchecked', 'plugin-unknown'], ['unchecked', 'plugin-unknown']]);
});

test('no command to switch is offered when it is not known which way', async () => {
  const [seen] = (await computer([entry(missing)]).plugins.read({ folder: '/project' })).plugins;
  const { turn, remove } = stepsOf(seen);
  assert.deepEqual([turn, commandOf(remove)], [undefined, `claude plugin uninstall ${PRODUCT.plugin}@${PRODUCT.marketplace} --scope user --keep-data`]);
});
