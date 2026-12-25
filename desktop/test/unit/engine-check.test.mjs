/**
 * Whether the engine is ready. Every program here is a stand-in: no Claude Code, no account and no network. What a person
 * reads on the page is in the second half, and needs the switch `engine` (npm run test:switches).
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { chmod, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as files from '../../src/computer/files.mjs';
import { run } from '../../src/computer/run.mjs';
import { createWorkbench } from '../../src/computer/workbench.mjs';
import { createEngineCheck, GUIDE } from '../../src/computer/engine/check.mjs';
import { readCheck } from '../../src/core/engine/events.mjs';
import { ANSWERS_SIGN_IN, CHECKS, FIRST_WITH_RUNS, piecesOf, PROTECTIONS, readinessOf } from '../../src/core/engine/readiness.mjs';
import { FIRST_GOOD } from '../../src/core/emberdoor-version.mjs';
import { FORMER, PRODUCT } from '../../src/core/identity.mjs';
import { personCommands, readPlugins } from '../../src/core/plugin-list.mjs';
import { createDemoCycle } from '../../src/core/demo-cycle.mjs';
import { definePart } from '../../src/core/part.mjs';
import { createSession } from '../../src/core/session.mjs';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { assemble } from '../../src/main/wiring.mjs';
import { commands as makeCommands } from '../../src/parts/engineCheck/computer.mjs';
import { ON, PARTS } from '../../src/parts/index.mjs';
import { bundleScreens, textsOutsideText } from '../native/bundle.mjs';
import { hostToAssemble, testHost } from '../host.mjs';
import { inKernel } from '../repository.mjs';

const NOW = '2026-12-25T10:24:00.000Z';
const CORE = `${PRODUCT.plugin}@${PRODUCT.marketplace}`;
const OPS = `${PRODUCT.command}-ops@${PRODUCT.marketplace}`;
const entry = (id, more = {}) => ({ id, version: FIRST_GOOD, scope: 'user', enabled: true, installPath: '/x', ...more });
const listOf = (entries) => ({ state: 'read', reason: null, ...readPlugins(entries, () => false) });
/** Everything in its place, as far as anybody can know it. */
const facts = (more = {}) => ({ at: NOW, inProject: true, claude: { state: 'found', reason: null, version: '2.1.358', canAsk: true }, signedIn: { state: 'yes', reason: null }, list: listOf([entry(CORE)]), ...more });
const claude = (more) => ({ claude: { ...facts().claude, ...more } });
const ABSENT = facts({ claude: { state: 'absent', reason: null, version: null, canAsk: false }, signedIn: { state: 'not-known', reason: 'not-asked' }, list: { state: 'unknown', reason: 'not-asked', plugins: [], unreadable: 0 } });
const SIGNED_OUT = { signedIn: { state: 'no', reason: null } };
const states = (given, options) => Object.fromEntries(readinessOf(given, options).rows.map(({ id, state }) => [id, state]));

test('with nothing to fix, the version reads "not known" from the last floor on, and too old below it', () => {
  assert.equal(FIRST_WITH_RUNS, null, 'the trial with the real program has not found it: whoever sets it changes this test too');
  assert.deepEqual(states(facts()), { program: 'ok', version: 'not-known', signIn: 'ok', core: 'ok', departments: 'ok', others: 'seen' });
  const { todo, proven } = readinessOf(facts());
  assert.deepEqual([todo, proven], ['go-on', false]);
  const both = (version) => [states(facts(claude({ version }))).version, piecesOf(facts(claude({ version }))).program];
  for (const version of ['2.1.337', '2.1.358', '99.0.0']) assert.deepEqual(both(version), ['not-known', 'not-known'], version);
  for (const version of ['0.0.1', '2.1.290', '2.1.336']) assert.deepEqual(both(version), ['too-old', 'too-old'], version);
});

test('once the first version is known, below it is too old, and from it on it is fine', () => {
  const known = { firstWithRuns: '2.1.340' };
  assert.equal(states(facts(claude({ version: '2.1.339' })), known).version, 'too-old');
  assert.equal(readinessOf(facts(claude({ version: '2.1.339' })), known).todo, 'update');
  assert.equal(states(facts(claude({ version: '2.1.340' })), known).version, 'ok');
  assert.equal(readinessOf(facts(claude({ version: '2.1.340' })), known).proven, true);
  const { state, values } = readinessOf(facts(claude({ version: '2.1.300' })), { firstWithRuns: '2.1.292' }).rows[1];
  assert.deepEqual([state, values.needed], ['too-old', '2.1.337'], 'a protection that does not hold is not fine, and the later of the two is what is needed');
  assert.deepEqual(piecesOf(facts(claude({ version: '2.1.339' })), known), { program: 'too-old', signedIn: 'ok', plugins: 'ok', version: '2.1.339' });
});

/** One thing wrong at a time: the row that says it, and the one thing to do. */
const ALONE = [
  ['no Claude Code', ABSENT, 'program', 'missing', 'install'],
  ['one that this app cannot start', facts({ ...claude({ canAsk: false }), signedIn: ABSENT.signedIn, list: ABSENT.list }), 'signIn', 'later', 'update'],
  ['nobody signed in', facts(SIGNED_OUT), 'signIn', 'missing', 'sign-in'],
  ['sign-in not known', facts({ signedIn: { state: 'not-known', reason: 'unfinished' } }), 'signIn', 'not-known', 'check-again'],
  ['no plugin of ours', facts({ list: listOf([entry('notes@tools')]) }), 'core', 'missing', 'add'],
  ['our plugin from somebody else', facts({ list: listOf([entry(`${PRODUCT.plugin}@somebody-else`)]) }), 'core', 'missing', 'add'],
  ['switched off', facts({ list: listOf([entry(CORE, { enabled: false })]) }), 'core', 'missing', 'turn-on'],
  ['only for another folder', facts({ list: listOf([entry(CORE, { enabled: false, scope: 'project', projectPath: '/other' })]) }), 'core', 'missing', 'add'],
  ['on for one project only', facts({ list: listOf([entry(CORE, { scope: 'project' })]) }), 'core', 'missing', 'for-person'],
  ['on for one project on this computer only', facts({ list: listOf([entry(CORE, { scope: 'local' })]) }), 'core', 'missing', 'for-person'],
  ['a department that is on for one project only', facts({ list: listOf([entry(CORE), entry(OPS, { scope: 'project' })]) }), 'departments', 'missing', 'for-person'],
  ['on or off is not said', facts({ list: listOf([entry(CORE, { enabled: undefined })]) }), 'core', 'not-known', 'look-at-plugins'],
  ['a plugin that did not load well', facts({ list: listOf([entry(CORE, { errors: ['x'] })]) }), 'core', 'not-known', 'look-at-plugins'],
  ['an old plugin', facts({ list: listOf([entry(CORE, { version: '0.3.4' })]) }), 'departments', 'too-old', 'renew'],
  ['the plugin under its earlier name', facts({ list: listOf([entry(`${FORMER.plugin}@${FORMER.marketplace}`, { version: '0.3.4' })]) }), 'departments', 'too-old', 'renew'],
  ['one old department', facts({ list: listOf([entry(CORE), entry(OPS, { version: '0.3.1' })]) }), 'departments', 'too-old', 'renew'],
  ['a version of the plugin that is not written', facts({ list: listOf([entry(CORE, { version: 'unknown' })]) }), 'departments', 'not-known', 'look-at-plugins'],
  ['no list', facts({ list: { state: 'unknown', reason: 'timeout', plugins: [], unreadable: 0 } }), 'core', 'not-known', 'check-again'],
  ['a list that could not be read whole', facts({ list: listOf([entry('notes@tools'), { id: 'odd' }]) }), 'core', 'not-known', 'look-at-plugins'],
  ['a department that may be on', facts({ list: listOf([entry(CORE), entry(OPS, { enabled: undefined })]) }), 'departments', 'not-known', 'look-at-plugins'],
  ['a department that did not load well', facts({ list: listOf([entry(CORE), entry(OPS, { errors: ['x'] })]) }), 'departments', 'not-known', 'look-at-plugins'],
  ['the Coordination, and a row that cannot be read', facts({ list: listOf([entry(CORE), { id: 'odd' }]) }), 'departments', 'not-known', 'look-at-plugins'],
];
test('each piece alone: which row says it, and the one thing to do', () => {
  for (const [name, given, row, state, todo] of ALONE) {
    const found = readinessOf(given);
    assert.deepEqual(found.rows.map(({ id }) => id), [...CHECKS], name);
    assert.deepEqual([states(given)[row], found.todo], [state, todo], name);
    assert.equal(found.proven, false, name);
  }
});

test('a plugin that is on for one project only does not come with the agents, so the port hears that it is missing', () => {
  const [list] = [['project', 'local'].map((scope) => listOf([entry(CORE, { scope }), entry(OPS, { scope })]))];
  for (const one of list) {
    assert.equal(piecesOf(facts({ list: one })).plugins, 'missing');
    assert.deepEqual(personCommands(one.plugins), [CORE, OPS].map((id) => `claude plugin install ${id} --scope user`));
  }
  const both = listOf([entry(CORE, { scope: 'project', projectPath: '/here' }), entry(CORE)]);
  assert.deepEqual([states(facts({ list: both })).core, personCommands(both.plugins)], ['ok', []], 'also on for the person');
  assert.equal(states(facts({ list: listOf([entry(CORE, { scope: 'managed' })]) })).core, 'ok', 'what an administrator has set counts');
});

test('what is not known about a plugin is never "ok" for the port, and never counted as off or as none', () => {
  assert.deepEqual(ALONE.slice(-3).map(([, given]) => piecesOf(given).plugins), ['not-known', 'not-known', 'not-known']);
  const others = (...entries) => { const { state, why, values } = readinessOf(facts({ list: listOf([entry(CORE), ...entries]) })).rows.at(-1); return [state, why, values]; };
  const [on, off, unsaid] = [entry('a@tools'), entry('b@tools', { enabled: false }), entry('c@tools', { enabled: undefined })];
  assert.deepEqual(others(on, off), ['seen', 'count', { on: 1, off: 1 }]);
  assert.deepEqual(others(on, off, unsaid), ['seen', 'some-unsaid', { on: 1, off: 1, unsaid: 1 }]);
  assert.deepEqual(others(), ['seen', 'none', {}]);
  assert.deepEqual(others(on, { id: 'odd' }), ['not-known', 'unreadable', { count: 1 }]);
  assert.deepEqual(others({ id: 'odd' }), ['not-known', 'unreadable', { count: 0 }]);
  const departments = (...entries) => states(facts({ list: listOf([entry(CORE), ...entries]) })).departments;
  assert.equal(departments(entry(OPS, { enabled: false, errors: ['x'] })), 'ok', 'one that is off changes nothing');
  assert.equal(departments(entry(OPS, { version: '0.3.1' }), { id: 'odd' }), 'too-old', 'what is known to be wrong comes first');
});

test('what could not be asked is said as such, and nothing that was not asked is missing', () => {
  assert.deepEqual(states(ABSENT), { program: 'missing', version: 'later', signIn: 'later', core: 'later', departments: 'later', others: 'later' });
  for (const reason of ['timeout', 'no-version', 'EACCES']) {
    const silent = facts({ claude: { state: 'unknown', reason, version: null, canAsk: false }, signedIn: ABSENT.signedIn, list: ABSENT.list });
    assert.deepEqual([readinessOf(silent).kind, states(silent).program], [reason === 'timeout' ? 'silent' : 'stopped', 'not-known'], reason);
    assert.deepEqual(piecesOf(silent), { program: 'not-known', signedIn: 'not-known', plugins: 'not-known', version: null });
  }
});

test('two things wrong together: the first is asked for, the second is only named', () => {
  const found = readinessOf(facts({ ...SIGNED_OUT, list: listOf([entry(CORE, { enabled: false })]) }));
  assert.deepEqual([found.todo, found.then], ['sign-in', ['core']]);
  assert.deepEqual(readinessOf(facts({ ...claude({ version: '2.1.290' }), ...SIGNED_OUT })).then, ['signIn']);
  assert.deepEqual(readinessOf(ABSENT).then, []);
});

test('the protections that do not hold below a version are those of the framework', async () => {
  const { protections } = JSON.parse(await readFile(inKernel('data/runtime-support.json'), 'utf8'));
  const holds = { measured: 'not-known', documented: 'inactive', traced: 'inactive' };
  assert.deepEqual(PROTECTIONS.map((one) => ({ ...one })), protections.map(({ id, floor, evidence }) => ({ id, floor, below: holds[evidence] })));
  const unprotected = (version) => readinessOf(facts(claude({ version }))).unprotected.map(({ id }) => id);
  assert.deepEqual(unprotected('2.1.290'), ['gate-failure-deny', 'skill-shell-command', 'headless-ask']);
  assert.deepEqual([unprotected('2.1.332'), unprotected('2.1.337')], [['headless-ask'], []]);
  assert.equal(readinessOf(facts(claude({ version: '2.1.336' }))).todo, 'update');
});

test('the pieces of the port: whatever is not proven is not known', () => {
  assert.deepEqual(piecesOf(facts()), { program: 'not-known', signedIn: 'ok', plugins: 'ok', version: '2.1.358' });
  const plugins = ALONE.map(([name, given]) => [name, piecesOf(given)]);
  for (const [name, pieces] of plugins) assert.deepEqual(readCheck(pieces), pieces, `${name}: the port reads it as it is`);
  const of = Object.fromEntries(plugins);
  assert.deepEqual([of['no Claude Code'].program, of['nobody signed in'].signedIn, of['no plugin of ours'].plugins, of['an old plugin'].plugins, of['no list'].plugins], ['missing', 'missing', 'missing', 'too-old', 'not-known']);
});

/* ---------- On the computer: stand-in programs ---------- */
const PLANTED = 'planted-account@example.invalid';
const KEY = 'planted-key-of-the-app';
const UNIX = process.platform === 'win32' ? 'the stand-in is a script for sh' : false;

/** A home with a `claude` that writes down what it is asked. `auth` is what it does when it is asked who is signed in. */
async function computerWith(t, { version = '2.1.358 (Claude Code)', auth = 'exit 0', list = [entry(CORE)], claudeThere = true } = {}) {
  const home = await realpath(await mkdtemp(path.join(os.tmpdir(), 'engine-check-')));
  t.after(() => rm(home, { recursive: true, force: true }));
  await mkdir(path.join(home, 'bin'));
  await mkdir(path.join(home, 'project'));
  await writeFile(path.join(home, 'list.json'), JSON.stringify(list));
  const asked = path.join(home, 'asked.txt');
  await writeFile(asked, '');
  const program = path.join(home, 'bin', 'claude');
  if (claudeThere) await writeFile(program, `#!/bin/sh\necho "$(pwd -P)|$*" >> "${asked}"\n/usr/bin/env >> "${home}/given.txt"\ncase "$*" in\n  --version) echo "${version}";;\n  "auth status") echo '{"email":"${PLANTED}"}'; echo '${PLANTED}' >&2; ${auth};;\n  "plugin list --json") /bin/cat "${home}/list.json";;\n  *) echo started >> "${home}/a-session.txt";;\nesac\n`);
  if (claudeThere) await chmod(program, 0o755);
  const env = { HOME: home, PATH: path.join(home, 'bin'), ANTHROPIC_API_KEY: KEY };
  const { describe } = createWorkbench({ env, platform: process.platform, home, files, run });
  return {
    home, describe, project: path.join(home, 'project'), check: createEngineCheck({ describe, now: () => NOW, signInMs: 2_000 }),
    asked: async () => (await readFile(asked, 'utf8')).trim().split('\n').filter(Boolean),
    given: () => readFile(path.join(home, 'given.txt'), 'utf8'),
  };
}

test('three questions are asked and no other: no session starts, and no key of the app is passed on', { skip: UNIX }, async (t) => {
  const { check, asked, home, project, given } = await computerWith(t);
  const found = await check.look({ folder: project });
  assert.deepEqual(await asked(), [`${home}|--version`, `${home}|auth status`, `${project}|plugin list --json`], 'who is signed in is asked outside the project, whose settings can come from anyone');
  assert.deepEqual([found.at, found.claude, found.signedIn, found.list.state], [NOW, { state: 'found', reason: null, version: '2.1.358', canAsk: true }, { state: 'yes', reason: null }, 'read']);
  assert.deepEqual((await given()).includes(KEY), false);
  assert.ok(!JSON.stringify(found).includes(home), 'no folder of this computer');
});

test('of the sign-in only the exit code counts: what the program prints is nowhere', { skip: UNIX }, async (t) => {
  for (const [auth, signedIn] of [['exit 0', 'yes'], ['exit 1', 'no'], ['exit 2', 'not-known'], ['kill -9 $$', 'not-known']]) {
    const { check, project } = await computerWith(t, { auth });
    const found = await check.look({ folder: project });
    assert.equal(found.signedIn.state, signedIn, auth);
    assert.ok(!JSON.stringify(found).includes(PLANTED), auth);
  }
  const source = await readFile(new URL('../../src/computer/engine/check.mjs', import.meta.url), 'utf8');
  assert.match(source, /stdio: 'ignore'/);
  assert.doesNotMatch(source, /stdout|stderr/, 'there is nowhere to read it from');
});

test('a sign-in that does not answer is not known, is not ended halfway, and is not asked twice at once', { skip: UNIX }, async (t) => {
  const computer = await computerWith(t, { auth: '/bin/sleep 1; echo ended >> "$HOME/ended.txt"' });
  const check = createEngineCheck({ describe: computer.describe, now: () => NOW, signInMs: 50 });
  const [first, second] = [await check.look({ folder: null }), await check.look({ folder: null })];
  assert.deepEqual([first.signedIn, second.signedIn], Array(2).fill({ state: 'not-known', reason: 'unfinished' }));
  assert.deepEqual((await computer.asked()).map((line) => line.split('|')[1]), ['--version', 'auth status', '--version'], 'and no list is asked for beside it');
  assert.deepEqual([first.list.reason, readinessOf(first).todo], ['not-asked', 'check-again']);
  const ended = () => readFile(path.join(computer.home, 'ended.txt'), 'utf8').catch(() => '');
  for (let i = 0; i < 200 && await ended() === ''; i += 1) await new Promise((go) => { setTimeout(go, 50); });
  assert.equal(await ended(), 'ended\n', 'it may be renewing the sign-in: to end it could sign the person out');
  assert.equal((await computerWith(t).then(({ check: other }) => other.look({ folder: null }))).signedIn.state, 'yes');
});

test('a version that may take the words for a request is asked nothing more', { skip: UNIX }, async (t) => {
  assert.equal(ANSWERS_SIGN_IN, '2.1.41');
  const { check, asked, home, project } = await computerWith(t, { version: '2.1.40' });
  const found = await check.look({ folder: project });
  assert.deepEqual(await asked(), [`${home}|--version`]);
  assert.deepEqual([found.signedIn.reason, found.list.reason, readinessOf(found).todo], ['not-asked', 'not-asked', 'update']);
});

test('a version that cannot be compared is asked nothing more, and is never fine', { skip: UNIX }, async (t) => {
  for (const version of ['02.1.358', '2.01.40']) {
    const { check, asked, home, project } = await computerWith(t, { version });
    const found = await check.look({ folder: project });
    assert.deepEqual([found.claude.version, await asked()], [version, [`${home}|--version`]]);
    assert.deepEqual([states(found, { firstWithRuns: '2.1.340' }).version, readinessOf(found).todo, piecesOf(found).program], ['not-known', 'update', 'not-known'], version);
  }
  for (const version of ['2.1', '2.1.358-rc1', '', null]) assert.equal(states(facts(claude({ version })), { firstWithRuns: '2.1.340' }).version, 'not-known', String(version));
});

test('without the program, with one that says no version, and for the port', { skip: UNIX }, async (t) => {
  const none = await computerWith(t, { claudeThere: false });
  assert.deepEqual(await none.check.check(none.project), { program: 'missing', signedIn: 'not-known', plugins: 'not-known', version: null });
  const silent = await computerWith(t, { version: 'no number here' });
  assert.deepEqual(readinessOf(await silent.check.look({ folder: null })).kind, 'stopped');
  const good = await computerWith(t);
  assert.deepEqual(readCheck(await good.check.check(good.project)), { program: 'not-known', signedIn: 'ok', plugins: 'ok', version: '2.1.358' });
  const refused = await computerWith(t, { list: 'no list' });
  assert.equal((await refused.check.look({ folder: refused.project })).list.reason, 'odd');
});

test('the page and the port ask in turn: one check for both never asks Claude Code twice at the same time, and for the sign-in once', { skip: UNIX }, async (t) => {
  const { check, asked, project } = await computerWith(t, { auth: '/bin/sleep 0.3; exit 0' });
  const [seen, pieces] = await Promise.all([check.look({ folder: project }), check.check(project)]);
  assert.deepEqual([seen.signedIn.state, pieces.signedIn], ['yes', 'ok']);
  const once = ['--version', 'auth status', 'plugin list --json'];
  assert.deepEqual((await asked()).map((line) => line.split('|')[1]), [...once, '--version', 'plugin list --json']);
  await check.check(project);
  assert.deepEqual((await asked()).slice(-3).map((line) => line.split('|')[1]), once, 'who asks later is told what is true then');
  const broken = createEngineCheck({ describe: async () => { throw new Error('no shell'); } });
  for (let i = 0; i < 2; i += 1) await assert.rejects(broken.look({ folder: null }), /no shell/, 'one that failed does not stop the next');
});

test('the app makes one check, in the engine, and gives it to the page, which makes none', async () => {
  let given;
  const probe = definePart({ id: 'probe', commands: ['probe.read'] });
  const src = new URL('../../src/', import.meta.url);
  const load = async (file) => (file === 'parts/probe/computer.mjs' ? { commands: (all) => { given = all; return { 'probe.read': async () => null }; } } : import(new URL(file, src).href));
  const wire = (on) => assemble({ ...hostToAssemble(), cycle: createDemoCycle(), person: 'maria', askPerson: async () => false, parts: [probe], on, load });
  await wire({ tasks: true, engine: true });
  assert.deepEqual(Object.keys(given.engineCheck ?? {}).sort(), ['check', 'look']);
  await wire({ tasks: true, engine: false });
  assert.equal(given.engineCheck, undefined);
  assert.doesNotMatch(await readFile(new URL('parts/engineCheck/computer.mjs', src), 'utf8'), /createEngineCheck/);
});

test('the commands: only for the project of the page, a guide of ours, and the sign-in in the program’s own window', async () => {
  const opened = [];
  const given = testHost({ project: { folder: () => '/work/payments', left: () => new AbortController().signal }, openListed: async (page) => { opened.push(page); }, openClaude: async (folder) => { opened.push(folder); return { outcome: 'opened' }; } });
  const look = async () => ({ ...facts(), claude: { ...facts().claude, version: '2.1.358\u202E' } });
  const made = makeCommands({ ...given, engineCheck: { look } });
  await assert.rejects(made['engineCheck.look']({ project: '/other' }), /other-project/);
  assert.equal((await made['engineCheck.look']({ project: '/work/payments' })).claude.version, '2.1.358\uFFFD');
  await made['engineCheck.guide']({ page: 'https://elsewhere.invalid' });
  assert.deepEqual(await made['engineCheck.signIn'](), { outcome: 'opened' });
  assert.deepEqual(opened, [GUIDE, '/work/payments']);
  const left = new AbortController();
  const leaving = makeCommands({ ...given, project: { folder: () => null, left: () => left.signal }, engineCheck: { look: async () => { left.abort(); return facts(); } } });
  await assert.rejects(leaving['engineCheck.look']({ project: null }), /other-project/);
  await leaving['engineCheck.signIn']();
  assert.equal(opened.at(-1), os.homedir());
});

/* ---------- What a person reads ---------- */
let bundled;
before(async () => { if (ON.engine) bundled = await bundleScreens(); });
after(() => bundled?.remove());
const OFF = ON.engine ? false : 'the switch engine is off';

test('with the switch off there is no page and no command of it', { skip: ON.engine && 'the switch engine is on' }, () => {
  assert.equal(PARTS.some(({ id, commands }) => id === 'engineCheck' || commands.some((name) => name.startsWith('engineCheck'))), false);
});

/** The page after the answers in `found`, one for each time that it is asked. */
async function open(found, { language = 'en', state = {} } = {}) {
  const answers = [found].flat();
  const asked = [];
  const ask = async (command) => {
    asked.push(command);
    if (command === 'app.state') return { ok: true, data: { settings: defaultPreferences(language), person: 'maria', version: '0.0.0', project: null } };
    if (command !== 'engineCheck.look') return { ok: true, data: command === 'engineCheck.signIn' ? { outcome: 'not-ready' } : undefined };
    const next = answers.length > 1 ? answers.shift() : answers[0];
    return typeof next === 'string' ? { ok: false, error: next } : { ok: true, data: next };
  };
  const session = createSession({ ask, parts: PARTS });
  await session.start();
  await session.show('engineCheck');
  const shown = { ...session, getState: () => ({ ...session.getState(), ...state }) };
  return { session, asked, draw: () => bundled.drawing.draw(shown, ask) };
}
const page = async (...given) => (await open(...given)).draw();
const wordsOf = (markup) => [...markup.slice(markup.indexOf('role="main"')).matchAll(/>([^<]+)</g)].map((m) => m[1].replaceAll('&quot;', '"').replaceAll('&#x27;', "'")).join('\n');
const mainButtons = (markup) => [...markup.matchAll(/<[^>]*\bid="(engine-next)"/g)].length;

test('every state of the page, in both languages: one main button, and never "ready"', { skip: OFF }, async () => {
  const cases = [facts(), ...ALONE.map(([, given]) => given), facts(claude({ version: '2.1.290' })), facts(claude({ state: 'unknown', reason: 'timeout', version: null })), facts(claude({ state: 'unknown', reason: 'no-version', version: null }))];
  for (const language of ['en', 'it']) for (const given of cases) {
    const markup = await page(given, { language });
    assert.deepEqual(textsOutsideText(markup), []);
    assert.equal(mainButtons(markup), 1, JSON.stringify(given.claude));
    assert.doesNotMatch(markup, /engineCheck\.[a-z]/, 'a text is missing');
    assert.doesNotMatch(wordsOf(markup), /Everything is in place|Tutto a posto/);
  }
});

test('tasks, documents and approvals are said to work without it, and what waits is named', { skip: OFF }, async () => {
  for (const given of [ABSENT, facts(SIGNED_OUT)]) {
    assert.match(wordsOf(await page(given)), /Works all the same[\s\S]*tasks[\s\S]*approve an analysis[\s\S]*Merge, publish and try/);
  }
  assert.match(wordsOf(await page(ABSENT)), /Write an analysis by hand[\s\S]*Waits[\s\S]*“Analyse”[\s\S]*“Start the development”/);
  assert.match(wordsOf(await page(ABSENT, { language: 'it' })), /Funziona lo stesso[\s\S]*Aspetta[\s\S]*«Analizza»/);
});

test('the old version: what does not hold and what is not proven, with the command to copy', { skip: OFF }, async () => {
  const words = wordsOf(await page(facts(claude({ version: '2.1.336' }))));
  assert.match(words, /Claude Code is too old: some protections do not hold\.[\s\S]*2\.1\.336\. At least 2\.1\.337 is needed\n✕\nTo put right/);
  assert.match(words, /What is not protected[\s\S]*Below 2\.1\.337 nobody has proven/);
  assert.doesNotMatch(words, /Below 2\.1\.(?:295|332)/);
});

test('a second thing is named and has no button; an answer that did not come is not "missing"', { skip: OFF }, async () => {
  assert.match(wordsOf(await page(facts({ ...SIGNED_OUT, list: listOf([]) }))), /Sign in with Claude Code[\s\S]*After this: .*Coordination/);
  const silent = wordsOf(await page(facts(claude({ state: 'unknown', reason: 'timeout', version: null }))));
  assert.match(silent, /Not known[\s\S]*10 seconds[\s\S]*does not mean that it is missing/);
  assert.match(silent, /What works all the same\n•\nThe tasks from Jira and GitHub\n•\nReading documents and analyses\n•\nMerging and publishing\n/);
  assert.doesNotMatch(silent, /Waits/);
});

test('from every state there is one way back and one way to all the plugins, whatever the menu has', { skip: OFF }, async () => {
  const silent = facts(claude({ state: 'unknown', reason: 'timeout', version: null }));
  for (const given of [facts(), facts(SIGNED_OUT), ABSENT, silent, 'unexpected']) {
    const words = wordsOf(await page(given, { state: { task: { id: 'a', state: 'read' } } }));
    for (const way of ['Back to the task', 'All the plugins']) assert.equal(words.split(way).length, 2, `${way}: ${JSON.stringify(given).slice(0, 90)}`);
  }
  const source = await readFile(new URL('../../src/parts/engineCheck/screen.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /inPlace|'main'/, 'the page of a task will have no entry in the menu, and is still there');
});

test('the plugins of others are named, and whether they look at the same moments is not known', { skip: OFF }, async () => {
  const many = Array.from({ length: 7 }, (_, i) => entry(`notes-${i}@tools`));
  const words = wordsOf(await page(facts({ list: listOf([entry(CORE), ...many, entry('asleep@tools', { enabled: false })]) })));
  assert.match(words, /7 switched on, 1 not[\s\S]*Plugins of others[\s\S]*notes-0[\s\S]*and 2 more[\s\S]*not known here/);
  assert.doesNotMatch(words, /notes-5|asleep/);
});

test('it is looked at when the page is shown and when the person asks; a failure keeps the check before', { skip: OFF }, async () => {
  const { session, asked, draw } = await open([facts(SIGNED_OUT), 'too-often', facts(claude({ state: 'unknown', reason: 'no-version', version: null })), facts()], { state: { task: { id: 'a', state: 'read' } } });
  const looks = () => asked.filter((command) => command === 'engineCheck.look').length;
  await session.show('engineCheck');
  assert.equal(looks(), 1);
  await session.signInToEngine();
  assert.equal(session.getState().status.key, 'engineCheck.sign-in.not-ready');
  await session.checkEngine();
  assert.match(wordsOf(draw()), /Sign in with Claude Code/, 'it was refused, and what was known stays');
  await session.checkEngine();
  assert.match(wordsOf(draw()), /The check stopped[\s\S]*The check before this one was made/);
  await session.checkEngine();
  assert.match(wordsOf(draw()), /Back to the task/);
  assert.equal(looks(), 4);
});
