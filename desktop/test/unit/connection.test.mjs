/** "Connected" is said only after a check that was made on this computer, and that passed. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createConnections } from '../../src/computer/connections.mjs';
import { CHECKS, checkOf, connectionOf, isConnected, whyShown } from '../../src/core/connection.mjs';
import { readGuides } from '../../src/core/guides.mjs';
import { createSession } from '../../src/core/session.mjs';
import { answer, createCommands } from '../../src/main/commands.mjs';
import { PARTS } from '../../src/parts/index.mjs';
import { TEXTS } from '../../src/locales/index.mjs';
import { testHost } from '../host.mjs';

const SHARED = readGuides(JSON.parse(readFileSync(new URL('../../../plugins/emberdoor-core/data/integrations.json', import.meta.url), 'utf8')));
const guideOf = (id) => SHARED.guides.find((guide) => guide.id === id);
const NOW = '2026-12-24T17:30:00.000Z';
const ended = (code, reason = null) => ({ code, reason, stdout: 'Token: gho_planted', stderr: 'gho_planted' });

/** A computer whose PATH has `programs`, and where each one ends as `ends` says. */
function computer({ programs = ['gh', 'glab'], ends = ended(0), platform = 'linux', env = {} } = {}) {
  const started = [];
  const describe = async () => ({
    env: { HOME: '/h', PATH: '/a' }, searchPath: '/a', platform, home: '/h',
    files: { isFile: async (file) => programs.map((name) => (platform === 'win32' ? `\\a\\${name}` : `/a/${name}`)).includes(file) },
    run: async (file, args, options) => { started.push({ file, args, ...options }); return ends; },
  });
  return { started, connections: createConnections({ describe, env, now: () => NOW }) };
}

test('a check that passes connects; every way of not passing does not, and says why', async () => {
  for (const id of Object.keys(CHECKS)) {
    const [program] = [CHECKS[id].program];
    assert.deepEqual(await computer().connections.check(guideOf(id)), { state: 'connected', why: 'check-passed', checkedAt: NOW });
    for (const [state, why, given] of [
      ['not-connected', 'check-failed', { ends: ended(1) }],
      ['unchecked', 'check-unfinished', { ends: ended(4) }],
      ['unchecked', 'check-unfinished', { ends: ended(null, 'timeout') }],
      ['unchecked', 'check-unfinished', { ends: ended(null, 'EACCES') }],
      ['unchecked', 'check-program', { programs: [] }],
    ]) assert.deepEqual(await computer(given).connections.check(guideOf(id)), { state, why, checkedAt: NOW }, `${program} ${why}`);
  }
});

test('a platform that needs a token in a variable is never checked, and nothing is started', async () => {
  for (const guide of SHARED.guides.filter(({ id }) => !Object.hasOwn(CHECKS, id))) {
    const { started, connections } = computer();
    assert.equal(checkOf(guide), null, guide.id);
    assert.equal(await connections.check(guide), null, guide.id);
    assert.deepEqual(started, []);
  }
});

test('a guide whose command has changed is not checked with the old one', async () => {
  const guide = structuredClone(guideOf('github'));
  guide.sections.find(({ part }) => part === 'check').items[0].commands[0].run = 'gh auth status --hostname git.example';
  const { started, connections } = computer();
  assert.deepEqual([checkOf(guide), await connections.check(guide), started], [null, null, []]);
});

test('the program starts by its full path, away from the project, with fixed words and no token', async () => {
  const { started, connections } = computer({ env: { GH_TOKEN: 'planted', GITLAB_TOKEN: 'planted', DBUS_SESSION_BUS_ADDRESS: 'unix:path=/run/bus', XDG_RUNTIME_DIR: '/run/user/1' } });
  const result = await connections.check(guideOf('github'));
  const [{ file, args, cwd, env, timeoutMs }] = started;
  assert.deepEqual([file, args, cwd], ['/a/gh', ['auth', 'status'], '/h']);
  assert.ok(timeoutMs > 0 && timeoutMs <= 60_000);
  assert.ok(!JSON.stringify(env).includes('planted'));
  assert.deepEqual([env.DBUS_SESSION_BUS_ADDRESS, env.XDG_RUNTIME_DIR], ['unix:path=/run/bus', '/run/user/1'], 'on Linux the program finds its own sign-in through these');
  assert.equal(env.GH_TELEMETRY, 'false', 'the program does not tell its maker that this app used it');
  assert.ok(!JSON.stringify(result).includes('gho_'), 'what the program printed goes nowhere');
  const windows = computer({ programs: ['gh.exe'], platform: 'win32' });
  assert.equal((await windows.connections.check(guideOf('github'))).state, 'connected');
  assert.equal((await computer({ programs: ['gh.cmd'], platform: 'win32' }).connections.check(guideOf('github'))).why, 'check-program');
});

test('until it is checked a platform is not checked, and what was typed changes nothing', () => {
  const draft = { tools: { repository: { url: 'https://github.com/a/b' } } };
  const before = { project: {}, programs: null, doctor: null, connections: null, guides: SHARED, draft };
  const say = (id, more) => { const { state, why } = connectionOf(id, { ...before, ...more }); return [state, why]; };
  assert.deepEqual(['github', 'gitlab', 'jira', 'slack', 'linear'].map((id) => say(id)), [['unchecked', 'check-not-made'], ['unchecked', 'check-not-made'], ['unchecked', 'no-check'], ['unchecked', 'no-check'], ['unchecked', 'no-check']]);
  const made = { connections: { github: { state: 'connected', why: 'check-passed', checkedAt: NOW } } };
  assert.deepEqual([say('github', made), say('gitlab', made)], [['connected', 'check-passed'], ['unchecked', 'check-not-made']]);
  // With no project open the card says nothing about "this project", which is not there.
  assert.deepEqual([whyShown('github', 'check-not-made', [], null), whyShown('github', 'check-not-made', [], { name: 'p' }), whyShown('jira', 'no-check', [], null)], ['check-needs-project', 'check-not-made', 'no-check']);
  assert.equal(isConnected({ state: 'connected', why: 'check-passed' }), false, 'without the time of a check it was not made');
});

test('an answer that the app does not know is never shown as connected', () => {
  for (const odd of [{ state: 'connected' }, { state: 'connected', why: 'because', checkedAt: NOW }, { state: 'yes', why: 'check-passed', checkedAt: NOW }, {}, 'connected', null, { state: 'connected', why: 'check-failed', checkedAt: NOW }]) {
    assert.notEqual(connectionOf('github', { connections: { github: odd }, guides: SHARED }).state, 'connected', JSON.stringify(odd));
  }
});

test('the product: checks that did not run are not an unclear answer, and the time is that of the checks', () => {
  const at = (doctor) => connectionOf('emberdoor', { project: {}, programs: { emberdoor: { state: 'found', enabled: true } }, doctor });
  assert.deepEqual(at({ verdict: 'passed', at: NOW }), { state: 'connected', why: 'checks-passed', checkedAt: NOW });
  assert.deepEqual(at({ verdict: 'not-run', reason: 'too-old', at: null }), { state: 'unchecked', why: 'checks-not-run', checkedAt: null });
  assert.deepEqual(at(null), { state: 'unchecked', why: 'checks-not-run', checkedAt: null });
  for (const verdict of ['not-measured', 'unreadable', 'constructor']) assert.deepEqual(at({ verdict, at: NOW }), { state: 'unchecked', why: 'checks-unclear', checkedAt: NOW }, verdict);
});

test('the window names a guide of the list, and nothing else can be started', async () => {
  const asked = [];
  const host = testHost({ cycle: { read() {} }, approvals: {}, guides: SHARED, connections: { check: async (guide) => { asked.push(guide.id); return checkOf(guide) && { state: 'connected', why: 'check-passed', checkedAt: NOW }; } } });
  const commands = await createCommands(PARTS, host);
  assert.deepEqual(await commands['connections.check']({ id: 'github' }), { id: 'github', state: 'connected', why: 'check-passed', checkedAt: NOW });
  for (const bad of [{ id: 'jira' }, { id: 'nowhere' }, { id: 'constructor' }, { program: 'rm' }, undefined]) assert.equal((await answer(commands['connections.check'], bad, () => {})).ok, false, JSON.stringify(bad));
  assert.deepEqual(asked.filter((id) => id !== 'jira'), ['github']);
});

test('the result goes away with the project, and is asked for only when a person asks', async () => {
  const asked = [];
  let folder = 0;
  const ANSWERS = { 'app.state': { settings: { language: 'en' }, person: '', version: '', project: null }, 'guides.read': SHARED, 'connections.check': { id: 'github', state: 'connected', why: 'check-passed', checkedAt: NOW } };
  const ask = async (command) => { asked.push(command); if (command === 'project.choose') { folder += 1; return { ok: true, data: { name: 'p', path: `/p${folder}` } }; } return command in ANSWERS ? { ok: true, data: ANSWERS[command] } : { ok: false, error: 'unexpected' }; };
  const session = createSession({ ask, parts: PARTS });
  await session.start();
  await session.chooseProject();
  assert.ok(!asked.includes('connections.check'));
  await session.checkConnection('github');
  assert.deepEqual([connectionOf('github', session.getState()).state, session.getState().status.key], ['connected', 'connect.checked.connected']);
  await session.chooseProject();
  assert.equal(connectionOf('github', session.getState()).why, 'check-not-made');
});

test('every reason and every state has its words, in both languages', () => {
  const source = readFileSync(new URL('../../src/core/connection.mjs', import.meta.url), 'utf8');
  const reasons = new Set([...source.matchAll(/'((?:no|plugin|checks?)-[a-z-]+)'/g)].map((m) => m[1]));
  assert.ok(reasons.size >= 13);
  for (const texts of Object.values(TEXTS)) {
    for (const reason of reasons) assert.ok(`connect.why.${reason}` in texts, reason);
    for (const state of ['connected', 'not-connected', 'unchecked']) assert.ok(`connect.state.${state}` in texts, state);
  }
});

test('a Claude Code that did not answer in time is not the same as one that did not say', () => {
  const why = (reason) => connectionOf('emberdoor', { project: {}, programs: { emberdoor: { state: 'unknown', reason } }, doctor: null }).why;
  assert.deepEqual(['timeout', 'no-claude', 'no-list'].map(why), ['claude-late', 'no-claude', 'no-claude']);
});
