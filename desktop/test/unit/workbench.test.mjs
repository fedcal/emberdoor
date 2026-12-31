import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorkbench } from '../../src/computer/workbench.mjs';
import { FORMER, PRODUCT } from '../../src/core/identity.mjs';
import { FIRST_GOOD, isNewEnough } from '../../src/core/emberdoor-version.mjs';

const done = (stdout, code = 0) => ({ stdout, stderr: '', code, reason: null });
/** A computer where everything is found; `started` keeps the program, its arguments and what it was given. */
function setup({ version = '99.0.0', node = 'v24.0.0', doctor = done('  ok   one\nAll checks passed.\n'), env = {}, plugin = {}, names = PRODUCT } = {}) {
  const started = [];
  const run = async (file, args, options) => {
    started.push({ file, args, ...options });
    if (file === '/bin/zsh') return done('__emberdoor_path__\n.:/a:bin\n__emberdoor_path__\n\n__emberdoor_path__\n');
    if (args[0] === '--version') return done(file.endsWith('node') ? node : '2.1.358');
    if (args[0] === 'plugin') return done(JSON.stringify([{ id: `${names.plugin}@${names.marketplace}`, version, enabled: true, installPath: '/h/.claude/plugins/core', ...plugin }]));
    return doctor;
  };
  const files = { isFile: async (f) => ['/a/node', '/a/claude'].includes(f), readJson: async () => null, resolveInside: async (_, f) => f, samePlace: async (a, b) => a === b, isWithin: async () => false };
  return { started, workbench: createWorkbench({ env: { SHELL: '/bin/zsh', HOME: '/h', ...env }, platform: 'linux', home: '/h', files, run }) };
}

test('every program gets a full path, no token of the app, and a PATH of absolute folders', async () => {
  const { started, workbench } = setup({ env: { GITHUB_TOKEN: 'planted', ANTHROPIC_API_KEY: 'planted', NODE_OPTIONS: '--inspect' } });
  await workbench.inspect('/project');
  assert.equal((await workbench.doctor('/project')).verdict, 'passed');
  assert.equal(started.length, 8, 'the shell is asked once');
  for (const { file, env } of started) {
    assert.match(file, /^\//);
    assert.ok(!Object.values(env).includes('planted') && !('NODE_OPTIONS' in env), file);
    assert.deepEqual([env.NoDefaultCurrentDirectoryInExePath, env.PATH.split(':').every((d) => d.startsWith('/') || d === '')], ['1', true]);
  }
  assert.deepEqual([started.at(-1).file, started.at(-1).args, started.at(-1).env.PATH], ['/a/node', [`/h/.claude/plugins/core/bin/${PRODUCT.command}.mjs`, 'doctor'], '/a']);
});

test('on Windows the folder of the plugins is a path of Windows', async () => {
  const asked = [];
  const run = async (file, args) => (args[0] === '--version' ? done(file.endsWith('node.exe') ? 'v24.0.0' : '2.1.358') : done(JSON.stringify([{ id: `${PRODUCT.plugin}@${PRODUCT.marketplace}`, version: '99.0.0', enabled: true, installPath: 'C:\\p' }])));
  const files = { isFile: async (f) => f.endsWith('.exe'), readJson: async () => null, isWithin: async () => false, resolveInside: async (inside, f) => { asked.push(inside); return f; } };
  await createWorkbench({ env: { Path: 'C:\\bin' }, platform: 'win32', home: 'C:\\Users\\p', files, run }).inspect('C:\\project');
  assert.deepEqual(asked, ['C:\\Users\\p\\.claude\\plugins']);
});

test('the checks of a plugin that is too old, or of an unknown version, are never started', async () => {
  for (const names of [PRODUCT, FORMER]) for (const version of ['0.3.4', '0.3.4-02e2', '0.2.10', '', 'latest']) {
    const { started, workbench } = setup({ version, names });
    assert.deepEqual([(await workbench.doctor('/project')).reason, started.some(({ args }) => args.includes('doctor'))], ['too-old', false], version);
  }
  assert.deepEqual(['0.3.5', '0.4.0', '1.0.0', '0.3.4', '0.2.99', undefined].map(isNewEnough), [true, true, true, false, false, false]);
});

test('each way of not running has its own reason', async () => {
  const reason = async (options) => (await setup(options).workbench.doctor('/project')).reason;
  assert.equal(await reason({ node: 'v16.0.0' }), 'node-old');
  for (const [said, shown] of [['timeout', 'timeout'], ['ERR_CHILD_PROCESS_STDIO_MAXBUFFER', 'too-much'], ['stopped', 'stopped'], ['EACCES', 'failed']]) {
    assert.equal(await reason({ doctor: { stdout: '', stderr: '', code: null, reason: said } }), shown);
  }
});

test('a plugin that is off, or from another marketplace, is never started', async () => {
  for (const [plugin, reason] of [[{ enabled: false }, 'disabled'], [{ id: `${PRODUCT.plugin}@somebody-else` }, 'other-marketplace'], [{ id: `${FORMER.plugin}@${PRODUCT.marketplace}` }, 'other-marketplace']]) {
    const { started, workbench } = setup({ plugin });
    assert.deepEqual([(await workbench.doctor('/project')).reason, started.some(({ args }) => args.includes('doctor'))], [reason, false]);
  }
});

test('the window hears which name was found, and an earlier one that is new enough runs its own program', async () => {
  const { started, workbench } = setup({ names: FORMER });
  const { emberdoor } = await workbench.inspect('/project');
  assert.deepEqual([emberdoor.plugin, emberdoor.former, emberdoor.marketplace, 'cli' in emberdoor], [FORMER.plugin, true, FORMER.marketplace, false]);
  assert.equal((await workbench.doctor('/project')).verdict, 'passed');
  assert.deepEqual(started.at(-1).args, [`/h/.claude/plugins/core/bin/${FORMER.command}.mjs`, 'doctor']);
});

test('the result says when the checks were run, and one that did not run says no time', async () => {
  assert.match((await setup().workbench.doctor('/project')).at, /^\d{4}-\d\d-\d\dT.*Z$/);
  assert.equal((await setup({ node: 'v16.0.0' }).workbench.doctor('/project')).at, null);
});

test('the result says which folder was examined, and whether it is the one that is open', async () => {
  const examined = async (folder) => (await setup({ doctor: done(`  ok   ${PRODUCT.folder} state directory exists\n         ${folder}\n\nAll checks passed.\n`) }).workbench.doctor('/work/inside')).examined;
  assert.deepEqual(await examined(`/work/${PRODUCT.folder}`), { folder: '/work', here: false });
  assert.deepEqual(await examined(`/work/inside/${FORMER.folder}`), { folder: '/work/inside', here: true });
  assert.equal(await examined('not a path'), null);
});

test('a command of the delivery engine can run in another folder, while the plugin is still looked for from the project', async () => {
  const { started, workbench } = setup();
  const asked = [];
  const start = async (file, args, options) => { asked.push({ file, args, ...options }); return done('{}'); };
  assert.equal((await workbench.delivery('/project', ['status'], { cwd: '/copy', env: { SSH_AUTH_SOCK: '/s' }, timeoutMs: 7, start })).stdout, '{}');
  const [{ file, args, cwd, env, timeoutMs }] = asked;
  assert.deepEqual([file, args, cwd, env.SSH_AUTH_SOCK, env.HOME, timeoutMs], ['/a/node', [`/h/.claude/plugins/core/bin/${PRODUCT.command}.mjs`, 'delivery', 'status'], '/copy', '/s', '/h', 7]);
  assert.ok(!started.some(({ cwd: folder }) => folder === '/copy'));
  await workbench.delivery('/project', ['status']);
  assert.deepEqual([started.at(-1).cwd, 'SSH_AUTH_SOCK' in started.at(-1).env], ['/project', false], 'without a word it is the project, with no sign-in');
  assert.deepEqual(await workbench.delivery('/project', ['status'], { start: async () => ({ code: null, stdout: '', reason: 'too-much' }) }), { refused: 'too-much' });
  assert.deepEqual(await setup({ plugin: { enabled: false } }).workbench.delivery('/project', ['status'], { cwd: '/copy', start }), { refused: 'disabled' });
});
