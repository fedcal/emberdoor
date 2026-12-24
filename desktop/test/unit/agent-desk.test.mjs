import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { createClaudeProgram, later } from '../../src/computer/agents/open.mjs';
import { projectKey } from '../../src/computer/agents/machine.mjs';
import * as agentWords from '../../src/locales/agents.mjs';
import { assembleAgents } from '../../src/main/agents/index.mjs';
import { AGENT_COMMANDS, createAgentCommands, endBeforeQuit } from '../../src/main/agents/commands.mjs';
import { connect } from '../../src/main/wiring.mjs';
import { handClock, soon, spawnStandIn, temporaryFolder } from '../stand-in/start.mjs';

const YES = 1;
const [LATER, DENY, ALLOW] = [0, 1, 2];
const translate = () => (key, values = {}) => (agentWords.en[key] ?? key).replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all));

/** The real commands, desk, dialogs and session, reached as the window reaches them, with the stand-in for Claude Code. */
function setup(t, plays, { says = () => YES, version = '2.1.358', elsewhere = '[]', clock = { after: later } } = {}) {
  const folder = temporaryFolder(t);
  const place = { project: folder };
  const [dialogs, started, asked] = [[], [], []];
  const machine = async () => ({
    env: { PATH: process.env.PATH }, searchPath: '/programs', platform: 'linux', home: '/home', files: { isFile: async () => true },
    run: async (_program, args) => { asked.push(args); return { code: 0, stdout: args[0] === 'agents' ? elsewhere : `${version} (Claude Code)` }; },
  });
  const dialog = { showMessageBox: async (_window, options) => { dialogs.push(options); return { response: await says(options) }; } };
  const standIn = spawnStandIn(plays, path.join(folder, 'log'), (one) => started.push(one));
  const { desk, commands } = assembleAgents({ machine, project: () => place.project, dialog, window: () => null, translate, after: clock.after, program: createClaudeProgram({ machine, spawn: standIn }) });
  const [handlers, noted] = [new Map(), []];
  connect({ ipc: { handle: (name, handler) => handlers.set(name, handler) }, commands, isTrusted: () => true, log: () => {}, note: async (entry) => { noted.push(entry); } });
  t.after(() => desk.endAll());
  const ask = async (name, input) => { const reply = await handlers.get(name)({}, input); assert.equal(reply.ok, true, `${name}: ${reply.error}`); return reply.data; };
  /** Reads as the window does, from the last version it saw, until something fits. */
  const see = (fits, open = null) => soon(look(fits, open), String(fits));
  async function look(fits, open) {
    for (let seen = await ask('agents.read', { open }); ; seen = await ask('agents.read', { after: seen.version, open })) if (fits(seen)) return seen;
  }
  async function begin(options) {
    const { session } = await ask('agents.start', options);
    await see(({ sessions }) => sessions.find((s) => s.id === session)?.phase !== 'starting');
    return session;
  }
  return { ask, see, begin, place, dialogs, started, asked, noted, desk, handlers, folder };
}
const only = ({ sessions }) => sessions[0];
const waits = (seen) => only(seen).calls.length > 0;
const turned = (seen) => only(seen).outcome !== null;

test('the commands are the listed ones, and they are never given the function that answers', (t) => {
  const { handlers, desk } = setup(t, 'normal');
  assert.deepEqual([...handlers.keys()].sort(), [...AGENT_COMMANDS].sort());
  assert.equal('answer' in desk, false);
  assert.throws(() => createAgentCommands({ desk: { answer() {} }, project: () => '/p' }), /answers/);
});

test('a session starts after a yes in a dialog that says what will run, in the project, as asked', async (t) => {
  const { begin, dialogs, started, folder } = setup(t, 'normal');
  await begin({ limitUsd: 3 });
  assert.match(dialogs[0].detail, /runs the programs that the project sets up[\s\S]*already allow[\s\S]*3 US dollars/);
  assert.deepEqual([dialogs[0].defaultId, dialogs[0].cancelId, dialogs[0].noLink], [0, 0, true]);
  assert.deepEqual([started[0].program, started[0].options.cwd], ['/programs/claude', folder]);
  assert.deepEqual(Object.keys(started[0].options.env).sort(), ['CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS', 'PATH']);
  assert.notEqual(started[0].options.shell, true);
});

test('without that yes, with a wrong limit, an old program or no project, nothing starts', async (t) => {
  for (const [options, input, expected] of [
    [{ says: () => 0 }, {}, 'cancelled'], [{}, { limitUsd: -1 }, 'limit'], [{}, { limitUsd: '5' }, 'limit'], [{ version: '2.1.301' }, {}, 'old-claude'], [{}, { resume: '--help' }, 'unknown-session'],
  ]) {
    const { ask, started, see } = setup(t, 'normal', options);
    const reply = await ask('agents.start', input);
    assert.equal(reply.reason ?? reply.outcome, expected);
    assert.equal(started.length, 0);
    assert.deepEqual((await see(() => true)).sessions, []);
  }
  const { handlers, place } = setup(t, 'normal');
  place.project = null;
  for (const name of handlers.keys()) assert.deepEqual(await handlers.get(name)({}, {}), { ok: false, error: 'no-project' }, name);
});

test('the window gets the office without texts, and the texts of the conversation it opens', async (t) => {
  const { ask, see, begin, noted } = setup(t, 'normal');
  const session = await begin();
  assert.deepEqual(await ask('agents.send', { session, text: 'SECRET-QUESTION' }), { outcome: 'sent' });
  const closed = await see(turned);
  assert.deepEqual(closed.texts, []);
  assert.doesNotMatch(JSON.stringify(closed), /SECRET/);
  assert.deepEqual(closed.office.sessions[0].agents.map((a) => [a.id, a.type, a.shown, a.parent]), [['main', null, 'idle', null], ['a1', 'foundry-ops:pipeline-engineer', 'ended', 'main']]);
  assert.deepEqual([only(closed).signIn, only(closed).use.estimateUsd], ['subscription', 0.0123]);
  const opened = await see(turned, session);
  assert.deepEqual(opened.texts.map((x) => [x.who, x.from, x.text]), [
    ['main', 'person', 'SECRET-QUESTION'], ['main', 'main', 'Hello \u{1F44B}'], ['a1', 'about', 'SECRET-DESCRIPTION'], ['a1', 'a1', 'SECRET-REPORT'], ['main', 'main', 'Done.'],
  ]);
  assert.deepEqual((await ask('agents.read', { open: session, textsAfter: opened.version })).texts, [], 'a text already given is not given again');
  assert.doesNotMatch(JSON.stringify(noted), /SECRET/);
});

test('no command says yes: called with everything an answer needs, each one leaves the call waiting', async (t) => {
  const { ask, see, begin, handlers } = setup(t, 'permission', { says: ({ type }) => (type === 'question' ? YES : LATER) });
  const session = await begin();
  await ask('agents.send', { session, text: 'clean' });
  const { id: call } = only(await see(waits)).calls[0];
  for (const name of handlers.keys()) {
    if (['agents.end', 'agents.interrupt', 'agents.start'].includes(name)) continue;
    await handlers.get(name)({}, { session, call, id: call, text: 'yes, allow it', yes: true, answer: true, behavior: 'allow', response: ALLOW, decision: 'allow' });
    assert.equal(only(await see(() => true)).calls.length, 1, name);
  }
});

test('the dialog shows the call as it is, "not now" is first, and each button does what it says', async (t) => {
  const says = [LATER, DENY];
  const { ask, see, begin, dialogs } = setup(t, 'permission', { says: ({ type }) => (type === 'question' ? YES : says.shift()) });
  const session = await begin();
  await ask('agents.send', { session, text: 'clean' });
  const { id: call } = only(await see(waits)).calls[0];
  assert.deepEqual(await ask('agents.question', { session, call }), { outcome: 'waiting' });
  assert.deepEqual(await ask('agents.question', { session, call }), { outcome: 'denied' });
  assert.deepEqual(await ask('agents.question', { session, call }), { outcome: 'refused', reason: 'not-waiting' });
  assert.equal(dialogs.length, 3);
  const { message, detail, buttons, defaultId, cancelId, noLink } = dialogs[1];
  assert.deepEqual([message, buttons, defaultId, cancelId, noLink], ['Let it use Bash?', ['Not now', 'Refuse', 'Allow once'], LATER, LATER, true]);
  assert.match(detail, /command: rm -r build\ndescription: Clean\nWhy it asks: It deletes files/);
  await see(turned);
});

test('a long text for a file is not in the dialog, which says so, and is whole in the window', async (t) => {
  const { ask, see, begin, dialogs } = setup(t, 'write', { says: ({ type }) => (type === 'question' ? YES : LATER) });
  const session = await begin();
  await ask('agents.send', { session, text: 'write' });
  const [closed] = only(await see(waits)).calls;
  assert.deepEqual(Object.keys(closed).sort(), ['agent', 'id', 'tool']);
  const [opened] = only(await see(waits, session)).calls;
  assert.deepEqual([opened.long[0].name, opened.long[0].text.length], ['content', 5000]);
  await ask('agents.question', { session, call: closed.id });
  assert.match(dialogs[1].detail, /file_path: \/p\/a\.txt\ncontent: 5000 characters, to read in the window/);
});

test('a yes lets that call go', async (t) => {
  const { ask, see, begin } = setup(t, 'permission', { says: ({ type }) => (type === 'question' ? YES : ALLOW) });
  const session = await begin();
  await ask('agents.send', { session, text: 'clean' });
  assert.deepEqual(await ask('agents.question', { session, call: only(await see(waits)).calls[0].id }), { outcome: 'allowed' });
  assert.equal(only(await see(turned)).calls.length, 0);
});

test('a yes given while the session ends counts for nothing, and the dialog is closed', async (t) => {
  let closed = false;
  const says = ({ type, signal }) => (type === 'question' ? YES : new Promise((resolve) => { signal.addEventListener('abort', () => { closed = true; resolve(ALLOW); }); }));
  const { ask, see, begin } = setup(t, 'permission', { says });
  const session = await begin();
  await ask('agents.send', { session, text: 'clean' });
  const answer = ask('agents.question', { session, call: only(await see(waits)).calls[0].id });
  await ask('agents.end', { session });
  assert.deepEqual([await answer, closed], [{ outcome: 'refused', reason: 'gone' }, true]);
});

test('a message for one agent is refused, and is not given to somebody else', async (t) => {
  const { ask, begin, see } = setup(t, 'normal');
  const session = await begin();
  assert.deepEqual(await ask('agents.send', { session, agent: 'a1', text: 'you there' }), { outcome: 'refused', reason: 'one-agent' });
  assert.deepEqual(await ask('agents.send', { session, text: '  ' }), { outcome: 'refused', reason: 'message' });
  assert.deepEqual((await see(() => true, session)).texts, []);
});

test('projects stay apart: from another one a session is not seen or commanded, only counted', async (t) => {
  const { ask, see, begin, place, desk } = setup(t, 'permission');
  const session = await begin();
  await ask('agents.send', { session, text: 'clean' });
  const { id: call } = only(await see(waits)).calls[0];
  place.project = '/another';
  const seen = await ask('agents.read', { open: session });
  assert.deepEqual([seen.sessions, seen.office.sessions, seen.texts, seen.others], [[], [], [], { sessions: 1, waiting: 1 }]);
  for (const name of ['agents.send', 'agents.question', 'agents.interrupt', 'agents.stopAgent', 'agents.end']) assert.equal((await ask(name, { session, call, text: 'x', agent: 'main' })).reason, 'unknown-session', name);
  assert.equal(desk.aliveCount(), 1);
});

test('the sessions of other programs are read, not taken: one that is open there is not opened here', async (t) => {
  const id = '22222222-2222-4222-8222-222222222222';
  const list = (project) => JSON.stringify([
    { sessionId: id, cwd: project, kind: 'interactive', startedAt: 5, pid: 9, status: 'waiting', waitingFor: 'permission prompt', name: 'SECRET' },
    { sessionId: 'b', cwd: '/other', kind: 'interactive', pid: 10, status: 'busy' }, { id: 'c', cwd: project, kind: 'background', state: 'done' }, 'x',
  ]);
  const { ask, started, asked } = setup(t, 'normal');
  assert.deepEqual(await ask('agents.elsewhere'), []);
  assert.deepEqual(asked.at(-1), ['agents', '--json', '--all']);
  const there = setup(t, 'normal', { elsewhere: list('/p') });
  there.place.project = '/p';
  assert.deepEqual(await there.ask('agents.elsewhere'), [
    { id, kind: 'interactive', alive: true, shown: 'waiting', waitingFor: 'permission', since: 5 }, { id: 'c', kind: 'background', alive: false, shown: 'idle', waitingFor: null, since: null },
  ]);
  assert.deepEqual(await there.ask('agents.start', { resume: id }), { outcome: 'refused', reason: 'open-elsewhere' });
  const unknown = setup(t, 'normal', { elsewhere: 'not a list' });
  assert.equal(await unknown.ask('agents.elsewhere'), null);
  assert.deepEqual(await unknown.ask('agents.start', { resume: id }), { outcome: 'refused', reason: 'cannot-tell' });
  assert.equal(started.length + there.started.length + unknown.started.length, 0);
});

test('leaving the app ends what it started, and waits for it', async (t) => {
  const { begin, desk, ask, see } = setup(t, 'silence');
  const session = await begin();
  await ask('agents.send', { session, text: 'go' });
  await see((s) => s.office.sessions[0].agents[0].shown === 'tool');
  let beforeQuit;
  let quits = 0;
  const event = () => { const e = { stopped: false, preventDefault() { e.stopped = true; } }; return e; };
  const left = new Promise((resolve) => { endBeforeQuit({ desk, app: { on: (_name, action) => { beforeQuit = action; }, quit() { quits += 1; const again = event(); beforeQuit(again); resolve(again.stopped); } } }); });
  const [first, second] = [event(), event()];
  beforeQuit(first);
  beforeQuit(second);
  assert.deepEqual([first.stopped, second.stopped, await left, quits, desk.aliveCount()], [true, true, false, 1, 0]);
});

test('nothing is written: the project and the data of the app have no file more', async (t) => {
  const { begin, ask, see, folder } = setup(t, 'normal');
  const session = await begin();
  await ask('agents.send', { session, text: 'go' });
  await see(turned);
  assert.deepEqual(readdirSync(folder), ['log'], 'the log is the one of the stand-in');
});

test('the window waits for news, and is answered after a while when there is none', async (t) => {
  const clock = handClock();
  const { ask } = setup(t, 'normal', { clock });
  const { version } = await ask('agents.read', {});
  const quiet = ask('agents.read', { after: version });
  await new Promise((resolve) => { setImmediate(resolve); });
  assert.deepEqual(clock.pass(), [20_000]);
  assert.equal((await quiet).version, version);
});

test('a project has the same mark each time, and the mark does not say its name', () => {
  assert.equal(projectKey('/home/me/shop'), projectKey('/home/me/shop'));
  assert.match(projectKey('/home/me/shop'), /^[0-9a-f]{16}$/);
});
