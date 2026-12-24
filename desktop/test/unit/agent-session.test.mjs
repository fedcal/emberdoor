import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { argumentsFor, signInOf } from '../../src/computer/agents/claude-session.mjs';
import { createLines } from '../../src/computer/agents/lines.mjs';
import { ENDINGS, SESSION_PARTS } from '../../src/core/agents/port.mjs';
import { play, SESSION, soon, untilTrue } from '../stand-in/start.mjs';

const conversation = (news) => news.filter((n) => n.say === 'text').map((n) => [n.who, n.from, n.text]);

test('a session has the parts of the port, and nothing reaches the program before the person writes', async (t) => {
  const { session, said, given } = play(t, 'normal');
  assert.deepEqual(Object.keys(session).sort(), [...SESSION_PARTS].sort());
  assert.equal(session.send('too early'), false);
  const ready = await said('ready');
  assert.deepEqual([ready.signIn, ready.agents], ['subscription', ['Explore', 'foundry-core:context-broker']]);
  assert.deepEqual(given().filter((g) => g.given).map((g) => g.given.request?.subtype), ['initialize']);
});

test('a message gets its answer while it is written, then whole, and the use that the program counted', async (t) => {
  const { session, news, said, given } = play(t, 'normal');
  await said('ready');
  assert.equal(session.send('Hello, /not a command'), true);
  const turn = await said('turn');
  assert.equal(news.filter((n) => n.say === 'part').map((n) => n.text).join(''), 'Hello \u{1F44B}');
  assert.deepEqual(conversation(news), [['main', 'main', 'Hello \u{1F44B}'], ['a1', 'a1', 'SECRET-REPORT'], ['main', 'main', 'Done.']]);
  assert.deepEqual([turn.outcome, turn.use], ['completed', { estimateUsd: 0.0123, tokens: { input: 100, output: 20, cacheRead: 5, cacheWrite: 1 } }]);
  assert.equal(given().at(-1).given.message.content, 'Hello, /not a command');
});

test('the events tell who works for whom, with which tool and how it ended, and no text of the conversation', async (t) => {
  const { session, said, events } = play(t, 'normal');
  await said('ready');
  session.send('go');
  await said('turn');
  const clean = events().map((e) => JSON.parse(JSON.stringify(e)));
  const agent = { agent_id: 'a1', agent_type: 'foundry-ops:pipeline-engineer' };
  assert.deepEqual(clean, [
    { event: 'SessionStart' }, { event: 'UserPromptSubmit' },
    { event: 'PreToolUse', tool_name: 'Agent', tool_use_id: 'call-1' },
    { event: 'SubagentStart', ...agent, parent_agent_id: 'main' },
    { event: 'PreToolUse', agent_id: 'a1', tool_name: 'Read', tool_use_id: 'call-2' },
    { event: 'PostToolUse', agent_id: 'a1', tool_use_id: 'call-2' },
    { event: 'PostToolUse', tool_use_id: 'call-1' },
    { event: 'SubagentStop', ...agent, outcome: 'completed' },
    { event: 'Stop', outcome: 'completed' },
  ]);
  assert.doesNotMatch(JSON.stringify(clean), /SECRET/);
});

test('an agent in the background ends when it says so, or goes on: the end of the turn does not end it', async (t) => {
  const { session, said, events, until } = play(t, 'background');
  await said('ready');
  session.send('go');
  await said('turn');
  assert.deepEqual(events('SubagentStart').map((e) => [e.agent_id, e.parent_agent_id]), [['a1', 'main'], ['a2', 'a1']]);
  assert.deepEqual(events('SubagentStop').map((e) => [e.agent_id, e.outcome]), [['a2', 'failed']]);
  assert.equal(session.stopAgent('a2'), false);
  assert.equal(session.stopAgent('a1'), true);
  await until((n) => n.event?.event === 'SubagentStop' && n.event.agent_id === 'a1');
  assert.deepEqual(events('SubagentStop').map((e) => e.outcome), ['failed', 'stopped']);
});

test('a call that needs a yes waits, and goes ahead once, as it was shown, with no rule kept', async (t) => {
  const { session, said, answers } = play(t, 'permission');
  await said('ready');
  session.send('clean');
  const { request } = await said('ask');
  assert.deepEqual([request.tool, request.agent, request.input.command, request.reason], ['Bash', 'main', 'rm -r build', 'It deletes files']);
  assert.deepEqual(answers(), []);
  assert.equal(session.answer('ask-other', true), false);
  assert.equal(session.answer(request.id, true), true);
  assert.equal(session.answer(request.id, true), false);
  await said('turn');
  assert.deepEqual(answers(), [{ subtype: 'success', request_id: 'ask-call-1', response: { behavior: 'allow', updatedInput: { command: 'rm -r build', description: 'Clean' }, decisionClassification: 'user_temporary' } }]);
});

test('anything that is not a yes is a no', async (t) => {
  for (const answer of [false, undefined, 'yes', 1]) {
    const { session, said, answers, events } = play(t, 'permission');
    await said('ready');
    session.send('clean');
    session.answer((await said('ask')).request.id, answer);
    await said('turn');
    assert.equal(answers()[0].response.behavior, 'deny');
    assert.deepEqual(events('PostToolUseFailure').length, 1);
  }
});

test('a call that is withdrawn can no longer be answered, and nobody is shown as waiting for it', async (t) => {
  const { session, said, answers, events } = play(t, 'withdrawn');
  await said('ready');
  session.send('go');
  await said('withdrawn');
  assert.equal(session.answer('ask-call-1', true), false);
  assert.equal(events('PermissionWithdrawn').length, 1);
  await said('turn');
  assert.deepEqual(answers(), []);
});

test('what a gate refuses is not asked again here: there is nothing to say yes to', async (t) => {
  const { session, said, news, events } = play(t, 'gate');
  await said('ready');
  session.send('push');
  await said('turn');
  assert.equal(news.some((n) => n.say === 'ask'), false);
  assert.equal(events('PostToolUseFailure').length, 1);
});

test('without questions, what would be asked is refused by the program itself', async (t) => {
  const { session, said, news, events } = play(t, 'permission', { asksHere: false });
  await said('ready');
  session.send('clean');
  await said('turn');
  assert.equal(news.some((n) => n.say === 'ask'), false);
  assert.equal(events('PermissionDenied').length, 1);
});

test('a request this app does not know gets an answer, so the program is not left waiting', async (t) => {
  const { session, said, answers } = play(t, 'other');
  await said('ready');
  session.send('go');
  await untilTrue(() => answers().length > 0);
  assert.deepEqual([answers()[0].subtype, answers()[0].request_id], ['error', 'other-1']);
});

for (const [plays, outcome, more] of [['error', 'sign-in', null], ['limit', 'limit', 1798102800000]]) {
  test(`trouble is told by its kind: ${plays}`, async (t) => {
    const { session, said, news } = play(t, plays);
    await said('ready');
    session.send('go');
    const turn = await said('turn');
    assert.equal(turn.outcome, outcome);
    if (plays === 'error') assert.equal(turn.use, null, 'no count is not a count of zero');
    if (more) assert.equal(news.find((n) => n.say === 'limit').until, more);
  });
}

test('the limit set by the person is given to the program, and ends the session', async (t) => {
  const { session, said, given } = play(t, 'budget', { limitUsd: 2.5 });
  await said('ready');
  session.send('go');
  assert.deepEqual([(await said('turn')).outcome, (await said('over')).reason], ['budget', 'limit']);
  assert.ok(given()[0].args.includes('--max-budget-usd=2.5'));
});

for (const [plays, reason] of [['no-plugin', 'no-gates'], ['no-gates', 'no-gates'], ['broken-gates', 'no-gates'], ['never-asks', 'mode']]) {
  test(`a session without Foundry's gates, or that does not ask, is stopped: ${plays}`, async (t) => {
    const { session, said, news } = play(t, plays);
    if (plays !== 'no-plugin') { await said('ready'); session.send('go'); }
    assert.equal((await said('over')).reason, reason);
    assert.equal(session.send('more'), false);
    if (plays === 'no-plugin') assert.equal(news.some((n) => n.say === 'ready'), false);
  });
}

test('a crash is a crash: half a line is not read, and what was going on is not finished', async (t) => {
  const { session, said, events, news } = play(t, 'crash');
  await said('ready');
  session.send('go');
  const over = await said('over');
  assert.deepEqual([over.reason, over.unread], ['crashed', 1]);
  assert.equal(events('SessionEnd')[0].outcome, 'crashed');
  assert.doesNotMatch(JSON.stringify(news), /SECRET/);
});

test('a very long answer arrives whole, and lines that mean nothing are counted', async (t) => {
  const long = play(t, 'long');
  await long.said('ready');
  long.session.send('go');
  await long.said('turn');
  assert.equal(long.news.find((n) => n.say === 'text').text.length, 3_000_000);
  const noise = play(t, 'noise');
  await noise.said('ready');
  noise.session.send('go');
  assert.equal((await noise.said('turn')).outcome, 'completed');
  noise.session.end();
  assert.equal((await noise.said('over')).unread, 1);
});

test('a program that does not answer is stopped; one that cannot start says so', async (t) => {
  const { clock, said } = play(t, 'mute');
  assert.deepEqual(clock.pass(), [30_000]);
  assert.equal((await said('over')).reason, 'no-answer');
  const absent = play(t, 'normal', { program: '/no/such/claude', spawn });
  assert.equal((await absent.said('over')).reason, 'not-started');
});

test('silence is not an end, and the person can stop the turn or the session', async (t) => {
  const { session, said, until, events } = play(t, 'silence');
  await said('ready');
  session.send('go');
  await until((n) => n.event?.event === 'PreToolUse');
  assert.equal(events('Stop').length, 0);
  assert.equal(session.interrupt(), true);
  assert.equal((await said('turn')).outcome, 'stopped');
  await session.end();
  assert.equal((await said('over')).reason, 'ended');
});

test('one that does not leave is made to: asked, then told, then stopped, and only the one started here', { skip: process.platform === 'win32' && 'a program cannot refuse to be stopped there' }, async (t) => {
  const { session, said, until, clock, given } = play(t, 'stubborn');
  await said('ready');
  session.send('go');
  await until((n) => n.event?.event === 'PreToolUse');
  const over = session.end();
  assert.deepEqual(clock.pass(), [5000]);
  await untilTrue(() => given().some((g) => g.signal === 'SIGTERM'));
  assert.deepEqual(clock.pass(), [5000]);
  await soon(over, 'the end');
  assert.equal((await said('over')).reason, 'ended');
});

test('it is never started with less asking, whatever it is told', () => {
  const FORBIDDEN = /skip-permissions|bypass|--bare|--allowed|acceptEdits|dontAsk|=auto\b|--settings|--safe-mode|--mcp-config|progress|suggestion/i;
  for (const asksHere of [true, false]) for (const resume of [true, false]) for (const limitUsd of [null, 3]) {
    const given = argumentsFor({ id: SESSION, resume, limitUsd, asksHere });
    assert.doesNotMatch(given.join(' '), FORBIDDEN);
    assert.ok(given.includes('--permission-mode=default'));
    assert.ok(given.every((a) => a.startsWith('--')), 'one option, one word: nothing can be taken for a prompt');
    assert.equal(given.includes(`--session-id=${SESSION}`), !resume);
  }
});

test('who pays is one word; the address and the organisation are not passed on', async (t) => {
  assert.deepEqual([{ apiKeySource: 'ANTHROPIC_API_KEY' }, { apiKeySource: 'none', subscriptionType: 'max' }, { apiProvider: 'bedrock' }, {}, undefined].map(signInOf), ['key', 'subscription', 'cloud', 'unknown', 'unknown']);
  const { said, news } = play(t, 'normal');
  await said('ready');
  assert.doesNotMatch(JSON.stringify(news), /SECRET/);
});

test('every way a session ends has a name in the port', () => {
  const text = readFileSync(new URL('../../src/computer/agents/claude-session.mjs', import.meta.url), 'utf8');
  const used = [...text.matchAll(/(?:finish|leave|refuse)\('([a-z-]+)'\)|\? '(finished)' : '(crashed)'/g)].flatMap((m) => m.slice(1).filter(Boolean));
  assert.deepEqual([...new Set(used)].sort(), [...ENDINGS].sort());
});

test('lines: cut anywhere, also inside a letter, and one that is too long is passed over', () => {
  const heard = [];
  let skipped = 0;
  const lines = createLines({ onLine: (l) => heard.push(l), onSkipped: () => { skipped += 1; }, longest: 10 });
  for (const byte of Buffer.from('a\u{1F44B}b\n\nccc\n')) lines.write(Buffer.from([byte]));
  assert.deepEqual(heard, ['a\u{1F44B}b', 'ccc']);
  lines.write(Buffer.from('x'.repeat(8)));
  lines.write(Buffer.from('y'.repeat(8)));
  lines.write(Buffer.from('z\nok\nhalf'));
  assert.deepEqual([heard.at(-1), skipped, lines.end()], ['ok', 1, true]);
});
