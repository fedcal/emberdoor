/** A project that nobody set up yet: what the checks of every plugin version say of it, and the one step that the window gives. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectionOf } from '../../src/core/connection.mjs';
import { doctorSummary, parseDoctor } from '../../src/core/doctor-output.mjs';
import { readDelivery } from '../../src/core/delivery-file.mjs';
import { PRODUCT, SET_UP } from '../../src/core/identity.mjs';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession } from '../../src/core/session.mjs';
import { TEXTS } from '../../src/locales/index.mjs';
import { PARTS } from '../../src/parts/index.mjs';
import { bundleScreens } from '../native/bundle.mjs';
import { HERE, inKernel } from '../repository.mjs';

const NODE = '  ok   node runtime v24.0.0 on PATH (Node 22 is the tested floor)\n         /usr/bin/node — the gate hooks run this binary';
const REST = '  ok   enforcement level is valid ("gate")\n note  inventory: none; `emberdoor inventory build` records what is in this repository\n';
/** What 0.3.5 to 0.4.1 print in a folder with nothing but Git in it. */
const before042 = (more = '', count = 3) => `${NODE}; if \`node\` cannot start, every gated call is blocked: disable the plugin with /plugin to recover
 FAIL  project state directory exists
         /work/new/.emberdoor
 FAIL  config.json missing — running on built-in defaults; run \`emberdoor init\`
         /work/new/.emberdoor/config.json
${REST}${more} FAIL  index not built — run \`emberdoor init\` first

${count} check(s) failed.
`;
/** What the versions after that print. */
const since042 = (more = '', end = 'Nothing failed, but 1 check(s) could not measure (could-not-measure): exit 2.') => `${NODE}
 CNM   this project is not set up for Emberdoor yet
         /work/new/.emberdoor
         not a fault: to set it up, type /emberdoor-core:emberdoor-init in Claude Code, opened in this project
         or run in a terminal, from this project: node "/h/emberdoor.mjs" init
${REST}${more}
${end}
`;
const BROKEN = ' FAIL  MCP server "emberdoor" does not answer\n';
const VERSIONS = [['until 0.4.1', { stdout: before042(), code: 1 }], ['after 0.4.1', { stdout: since042(), code: 2 }]];

for (const [name, printed] of VERSIONS) {
  test(`a project that was never set up is its own result, not a failure: ${name}`, () => {
    const r = parseDoctor(printed);
    assert.deepEqual([r.verdict, r.setUp, r.stateFolder], ['not-set-up', 'new', '/work/new/.emberdoor']);
    assert.deepEqual(r.checks.map(({ status }) => status), ['ok', 'ok', 'note'], 'what the sentence and the step say is not said again under them');
    assert.doesNotMatch(JSON.stringify(r.checks), /emberdoor init|to recover/);
  });
}

test('when something else failed too it is a failure, and the step is there all the same', () => {
  for (const printed of [{ stdout: before042(BROKEN, 4), code: 1 }, { stdout: since042(BROKEN, '1 check(s) failed.'), code: 1 }]) {
    const r = parseDoctor(printed);
    assert.deepEqual([r.verdict, r.setUp], ['failed', 'new']);
    assert.deepEqual(r.checks.filter(({ status }) => status === 'fail').map(({ label }) => label), ['MCP server "emberdoor" does not answer']);
  }
});

test('a project that lost its configuration failed, and its line names no command that does not exist', () => {
  const r = parseDoctor({ stdout: '  ok   project state directory exists\n         /work/old/.emberdoor\n FAIL  config.json missing — running on built-in defaults; run `emberdoor init`\n         /work/old/.emberdoor/config.json\n\n1 check(s) failed.\n', code: 1 });
  assert.deepEqual([r.verdict, r.setUp, r.checks.at(-1).label], ['failed', 'again', 'config.json missing — running on built-in defaults']);
});

test('a file in the place of the folder: the folder that was examined is still named, and it is not a new project', () => {
  const r = parseDoctor({ stdout: ' FAIL  project state directory cannot be used: it is a link to nowhere or not a folder\n         /work/odd/.emberdoor\n\n1 check(s) failed.\n', code: 1 });
  assert.deepEqual([r.verdict, r.setUp, r.stateFolder, r.checks.length], ['failed', null, '/work/odd/.emberdoor', 1]);
});

test('a result that cannot be read hides none of its lines and gives no step', () => {
  const r = parseDoctor({ stdout: before042(), code: 0 });
  assert.deepEqual([r.verdict, r.setUp, r.checks.filter(({ status }) => status === 'fail').length], ['unreadable', null, 3]);
  assert.equal(parseDoctor({ stdout: '  ok   one\n\nAll checks passed.\n', code: 0 }).setUp, null);
});

test('a way out of a trouble is left where there is one', () => {
  const tail = 'if `node` cannot start, every gated call is blocked: disable the plugin with /plugin to recover';
  const r = parseDoctor({ stdout: ` FAIL  \`node\` on PATH could not be started\n         ENOENT; ${tail}\n\n1 check(s) failed.\n`, code: 1 });
  assert.equal(r.checks[0].detail, `ENOENT; ${tail}`);
});

test('the sentence names the folder to set up when it is not the one that is open', () => {
  const sum = (here) => doctorSummary({ verdict: 'not-set-up', examined: { folder: '/work', here } });
  assert.deepEqual([sum(true)[0], sum(false)[0], sum(false)[1].folder], ['doctor.not-set-up', 'doctor.not-set-up.elsewhere', '/work']);
});

test('the plugin of this repository says it in words that the app knows, and its command is a skill that a person can start', (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'emberdoor-new-project-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const [project, home] = ['project', 'home'].map((name) => path.join(root, name));
  for (const directory of [path.join(project, '.git'), home]) mkdirSync(directory, { recursive: true });
  // Nothing on PATH, so nothing of this computer is started: that `node` is not found is the one failure.
  const env = { PATH: home, HOME: home, USERPROFILE: home, SystemRoot: process.env.SystemRoot };
  const said = spawnSync(process.execPath, [fileURLToPath(inKernel(`bin/${HERE.command}.mjs`)), 'doctor'], { cwd: project, env, encoding: 'utf8', timeout: 60_000 });
  const r = parseDoctor({ stdout: said.stdout, code: said.status });
  assert.deepEqual([r.verdict, r.setUp], ['failed', 'new'], said.stdout);
  assert.deepEqual(r.checks.filter(({ status }) => status === 'fail').length, 1, said.stdout);
  assert.deepEqual(readdirSync(project), ['.git']);

  const [, plugin, skill] = /^\/([a-z-]+):([a-z-]+)$/.exec(SET_UP);
  assert.equal(plugin, PRODUCT.plugin);
  const text = readFileSync(inKernel(`skills/${skill}/SKILL.md`), 'utf8');
  assert.match(text, new RegExp(`^name: ${skill}$`, 'm'));
  assert.doesNotMatch(text, /^user-invocable: false$/m);
});

test('the plugin is not connected, and the page says why', () => {
  const doctor = { verdict: 'not-set-up', at: '2027-01-01T10:00:00.000Z' };
  const { state, why } = connectionOf('emberdoor', { project: {}, programs: { emberdoor: { state: 'found', enabled: true } }, doctor });
  assert.deepEqual([state, why], ['not-connected', 'checks-not-set-up']);
  for (const language of ['en', 'it']) assert.ok(TEXTS[language][`connect.why.${why}`]);
});

let bundled;
before(async () => { bundled = await bundleScreens(); });
after(() => bundled?.remove());

async function home(doctor, { language = 'en', claude = 'found', delivery } = {}) {
  const found = { state: 'found', version: '1.0', enabled: true };
  const answers = {
    'app.state': { settings: defaultPreferences(language), person: 'maria', version: '0.0.0', project: null }, 'display.read': { zoom: 100, zooms: [100], fullScreen: false },
    'project.choose': { name: 'new', path: '/work/new' }, 'project.inspect': { claude: { ...found, state: claude }, emberdoor: found, node: found }, 'project.doctor': doctor, 'delivery.read': delivery,
  };
  const asked = [];
  // A part that a switch brings in asks for more than this page needs: to it the answer is that nobody could tell.
  const ask = async (command) => { asked.push(command); return Object.hasOwn(answers, command) ? { ok: true, data: answers[command] } : { ok: false }; };
  const session = createSession({ ask, parts: PARTS });
  await session.start();
  await session.chooseProject();
  await session.runDoctor();
  await session.show('project');
  return { page: bundled.drawing.draw(session, ask), asked, status: session.get?.().status };
}
const resultOf = (printed, here = true) => { const { stateFolder, ...parsed } = parseDoctor(printed); return { ...parsed, examined: { folder: '/work/new', here }, at: '2027-01-01T10:00:00.000Z' }; };
const section = (page) => page.slice(page.indexOf('id="doctor-result"'), page.indexOf('id="installed"'));

test('the window gives the command and the button that opens Claude Code, in both languages and with every version', async () => {
  for (const [, printed] of VERSIONS) for (const language of ['en', 'it']) {
    const { page, asked } = await home(resultOf(printed), { language });
    const seen = section(page);
    assert.ok(seen.includes(SET_UP) && seen.includes('id="set-up-claude"'), seen);
    assert.match(seen, language === 'en' ? /not set up for Emberdoor yet/ : /non è ancora preparato per Emberdoor/);
    assert.doesNotMatch(seen, /Some checks failed|Alcuni controlli sono falliti|emberdoor init|to recover/);
    assert.ok(!asked.includes('project.startClaude') && !asked.includes('config.write'), 'nothing is started and nothing is written by looking');
  }
});

test('without Claude Code to open there is the command and no button', async () => {
  const { page } = await home(resultOf(VERSIONS[0][1]), { claude: 'unknown' });
  assert.ok(page.includes(SET_UP) && !page.includes('id="set-up-claude"'));
});

test('a project that is set up sees no step', async () => {
  const { page } = await home(resultOf({ stdout: '  ok   one\n\nAll checks passed.\n', code: 0 }));
  assert.ok(!page.includes(SET_UP));
});

/** The checks and the delivery file are two things: with every check passed, the line at the bottom must not sound like a doubt about them. */
test('the line at the bottom names the file that is not there, and keeps the question mark for one that cannot be read', async () => {
  const passed = resultOf({ stdout: '  ok   one\n\nAll checks passed.\n', code: 0 });
  const foot = async (state, language) => {
    const { page } = await home(passed, { language, delivery: { ...readDelivery(null), state, folder: PRODUCT.folder, other: null } });
    // The name of the project, the sign, and what is said.
    return [...page.slice(page.indexOf('id="foot"')).matchAll(/>([^<]+)</g)].slice(1, 3).map((m) => m[1].replace(/\d.*$/, ''));
  };
  const seen = {};
  for (const language of ['en', 'it']) for (const state of ['absent', 'unreadable']) seen[`${language} ${state}`] = await foot(state, language);
  assert.deepEqual(seen, {
    'en absent': ['i', 'No delivery.json yet, looked at '], 'en unreadable': ['?', 'delivery.json could not be read, looked at '],
    'it absent': ['i', 'Nessun delivery.json per ora, controllato alle '], 'it unreadable': ['?', 'delivery.json non si è potuto leggere, controllato alle '],
  });
});
