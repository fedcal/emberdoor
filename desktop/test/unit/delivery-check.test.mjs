/** What the command line says of the file. A plugin that has no such check yet is "not checked", never good and never bad. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorkbench } from '../../src/computer/workbench.mjs';
import { checkSummary, parseCheck } from '../../src/core/delivery-check.mjs';
import { createDemoCycle } from '../../src/core/demo-cycle.mjs';
import { PRODUCT } from '../../src/core/identity.mjs';
import { createSession } from '../../src/core/session.mjs';
import { TEXTS } from '../../src/locales/index.mjs';
import { answer, createCommands } from '../../src/main/commands.mjs';
import { PARTS } from '../../src/parts/index.mjs';
import { testHost } from '../host.mjs';

const report = (more) => JSON.stringify({ command: 'check', format: 1, file: 'x', mode: 'offline', tenant: 'pay', verdict: 'ready', exitCode: 0, problems: [], capabilities: [], costs: [], notCheckable: [], ...more });
const FINDINGS = { verdict: 'findings', exitCode: 1, problems: [{ path: 'forge', message: 'x' }], capabilities: [{ id: 'chat', finding: true }, { id: 'ci', finding: false }] };

test('a report in the documented form is read', () => {
  assert.deepEqual(parseCheck({ stdout: report(), code: 0 }), { verdict: 'ready', reason: null, count: 0 });
  assert.deepEqual(parseCheck({ stdout: report(FINDINGS), code: 1 }), { verdict: 'findings', reason: null, count: 2 });
  assert.deepEqual(parseCheck({ stdout: report({ verdict: 'could-not-measure', exitCode: 2 }), code: 2 }), { verdict: 'not-checked', reason: 'could-not-measure', count: 0 });
});

test('a plugin without the check gives no result, whatever its exit code: an older one ends with 1, as findings do', () => {
  for (const code of [0, 1, 2]) assert.deepEqual(parseCheck({ stdout: '', code }), { verdict: 'not-checked', reason: 'no-check', count: 0 });
  for (const [stdout, code] of [['All good', 0], ['null', 0], ['[]', 0], [report(), 1], [report(FINDINGS), 0], [report({ verdict: 'findings' }), 0], [report({ format: 2 }), 0], [report({ command: 'status' }), 0], [report({ verdict: 'shown' }), 0], [report({ ...FINDINGS, problems: 'x', capabilities: null }), 1]]) {
    assert.equal(parseCheck({ stdout, code }).reason, 'no-check', `${stdout.slice(0, 90)} ${code}`);
  }
});

const done = (stdout, code = 0) => ({ stdout, stderr: '', code, reason: null });
function setup(check, plugin = {}) {
  const started = [];
  const run = async (file, args, options) => {
    if (args[0] === '--version') return done(file.endsWith('node') ? 'v24.0.0' : '2.1.358');
    if (args[0] === 'plugin') return done(JSON.stringify([{ id: 'emberdoor-core@emberdoor', version: '99.0.0', enabled: true, installPath: '/h/.claude/plugins/core', ...plugin }]));
    if (args.includes('delivery')) { started.push({ args, cwd: options.cwd }); return check; }
    return done('__emberdoor_path__\n/a\n__emberdoor_path__\n\n__emberdoor_path__\n');
  };
  const files = { isFile: async (f) => ['/a/node', '/a/claude'].includes(f), readJson: async () => null, resolveInside: async (_, f) => f, samePlace: async () => true, isWithin: async () => false };
  return { started, workbench: createWorkbench({ env: { SHELL: '/bin/zsh', HOME: '/h' }, platform: 'linux', home: '/h', files, run }) };
}

test('the check of the installed plugin runs in the project, offline, under the rules of the other checks', async () => {
  const good = setup(done(report()));
  assert.equal((await good.workbench.checkDelivery('/project')).verdict, 'ready');
  assert.deepEqual(good.started, [{ args: ['/h/.claude/plugins/core/bin/emberdoor.mjs', 'delivery', 'check', '--json'], cwd: '/project' }]);
  for (const [plugin, reason] of [[{ enabled: false }, 'disabled'], [{ id: 'emberdoor-core@somebody-else' }, 'other-marketplace'], [{ version: '0.3.4' }, 'too-old']]) {
    const { started, workbench } = setup(done(report()), plugin);
    assert.deepEqual([await workbench.checkDelivery('/project'), started], [{ verdict: 'not-checked', reason, count: 0 }, []]);
  }
  assert.equal((await setup({ stdout: '', code: null, reason: 'timeout' }).workbench.checkDelivery('/project')).reason, 'timeout');
});

test('every answer has its sentence in both languages', () => {
  const reasons = ['no-check', 'no-file','could-not-measure', 'emberdoor', 'claude-late', 'cannot-ask', 'disabled', 'state-unknown', 'other-marketplace', 'too-old', 'node', 'node-old', 'timeout', 'too-much', 'stopped', 'failed'];
  for (const check of [{ verdict: 'ready', count: 0 }, { verdict: 'findings', count: 2 }, ...reasons.map((reason) => ({ verdict: 'not-checked', reason, count: 0 }))]) {
    const [key] = checkSummary(check);
    for (const language of ['en', 'it']) assert.ok(TEXTS[language][key], `${language} ${key}`);
  }
});

/** The page on a project whose file can be written; `check` answers for the plugin. */
async function page(check, text = '{"schema":"tenant.v1","tenant":"pay","components":[{"id":"a","path":".","stack":"node"}],"environments":[{"schema":"environment.v1","id":"live","role":"production","order":1}]}') {
  let now = text;
  const writer = { read: async () => ({ text: now, problem: null, folder: PRODUCT.folder, other: null }), write: async (_project, { next }) => { now = next; return 'written'; } };
  const commands = await createCommands(PARTS, testHost({ cycle: { read: createDemoCycle().read }, writer, askToWrite: async () => true, workbench: { inspect: async () => ({}), doctor: async () => ({}), checkDelivery: check }, chooseFolder: async () => '/work/pay' }));
  const session = createSession({ ask: (name, input) => answer(commands[name], input, () => {}), parts: PARTS });
  await session.start();
  await session.chooseProject();
  return { session, ask: (...given) => answer(commands[given[0]], given[1], () => {}), form: () => session.getState().form, said: () => session.getState().status?.key, saved: () => now };
}

test('without the check in the plugin the file is written all the same, and the page says it was not checked and why', async () => {
  for (const check of [async () => ({ verdict: 'not-checked', reason: 'no-check', count: 0 }), async () => { throw new Error('broken'); }]) {
    const { session, form, said, saved } = await page(check);
    assert.equal(form().check, null, 'nothing is said before anything was asked');
    session.setFormField('tenant', 'cards');
    await session.reviewForm();
    await session.writeForm();
    assert.equal(JSON.parse(saved()).tenant, 'cards');
    assert.deepEqual([said(), form().state, form().unsaved, form().check.verdict], ['form.written', 'found', false, 'not-checked']);
  }
});

test('a person can ask for the check, for the project on the page only, and typing does not make it a claim about the draft', async () => {
  const asked = [];
  const { session, ask, form, said } = await page(async (project) => { asked.push(project); return { verdict: 'findings', reason: null, count: 2 }; });
  await session.checkForm();
  assert.deepEqual([asked, form().check, said()], [['/work/pay'], { verdict: 'findings', reason: null, count: 2 }, 'form.check.findings']);
  session.setFormField('tenant', 'cards');
  assert.equal(form().check, null);
  assert.equal((await ask('config.check', { project: '/work/other' })).error, 'other-project');
  assert.equal(asked.length, 1);
});

test('without a file of its own nothing is checked: the command line would look in the folders above', async () => {
  const asked = [];
  const { session, form } = await page(async () => { asked.push(1); return { verdict: 'ready', reason: null, count: 0 }; }, null);
  await session.checkForm();
  assert.deepEqual([form().check, asked], [{ verdict: 'not-checked', reason: 'no-file', count: 0 }, []]);
});

test('typing while the check runs leaves its answer out', async () => {
  const { session, form } = await page(async () => ({ verdict: 'ready', reason: null, count: 0 }));
  const asked = session.checkForm();
  session.setFormField('tenant', 'cards');
  await asked;
  assert.equal(form().check, null);
});
