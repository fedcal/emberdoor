/** The interface of the engine: what an event may hold, what the workspace knows from it, and the port in between. No model. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ABOUT, ENDINGS, KINDS, QUIET_AFTER_MS, readEvent, readNews, STATUSES } from '../../src/core/engine/events.mjs';
import { createEngine, ENGINE_PARTS, PHASES, readOrder, REASONS, switchedOff } from '../../src/core/engine/port.mjs';
import { emptyRoom, enter, seen } from '../../src/core/engine/room.mjs';
import { inKernel } from '../repository.mjs';
import { handClock, OPENING } from '../engine/clock.mjs';
import { ANALYSIS, ANALYST, ARCHITECT, CRASH, crowd, HANDOFF, NO_GATES, QUESTIONS, SILENCE } from '../engine/runs.mjs';
import { createStandIn, ORDER } from '../engine/stand-in.mjs';

const DOC = readFileSync(new URL('../../../docs/requirements/app-tasks-interfaces.md', import.meta.url), 'utf8');
const block = (label) => new RegExp(`\`\`\`json ${label}\\n([\\s\\S]*?)\\n\`\`\``).exec(DOC)[1];
const [EVENT_SCHEMA, ORDER_SCHEMA] = ['engine-event', 'phase-order'].map((name) => JSON.parse(block(`schema=${name}`)));
const EXAMPLE = JSON.parse(block('example=engine-event'));
const { validate } = await import(inKernel('lib/emberdoor.mjs').href);
const breaks = (schema, value) => JSON.stringify([validate(schema, value)].flat().map((e) => e?.errors ?? e).flat());
const NOTHING_WRONG = breaks({ type: 'string' }, 'x');

/** A started stand-in, with every event it told and the room made of them. */
async function started(given = {}, order = ORDER) {
  const it = createStandIn(given);
  const events = [];
  it.engine.subscribe((event) => events.push(event));
  const answer = await it.engine.start(order);
  const room = () => events.reduce(enter, emptyRoom());
  const now = () => seen(room(), it.clock.now());
  return { ...it, events, answer, room, now, kinds: () => events.map(({ kind }) => kind), person: (id) => now().workers.find((w) => w.id === id) };
}
const LONG = 10 * 60_000;
const base = { v: 1, runId: 'r-1', taskId: ORDER.taskId, at: '2026-12-25T10:00:00Z' };
const event = (seq, kind, more = {}) => ({ ...base, seq, kind, ...more });
const roomOf = (...events) => events.reduce(enter, emptyRoom());
/** One right event of each kind, with every field that its kind may have. */
const FULL = {
  ready: {}, 'worker-started': { worker: ANALYST }, 'worker-busy': { worker: ANALYST, tool: 'Read' }, 'worker-ended': { worker: ANALYST, status: 'completed' },
  question: { worker: ANALYST, tool: 'Bash', question: { id: 'q-1', about: 'permission' } }, 'question-closed': { worker: ANALYST, question: { id: 'q-1', about: 'choice' } },
  handoff: { worker: ANALYST, handoff: { file: HANDOFF, valid: true } }, 'waiting-for-service': { worker: ANALYST }, quiet: { worker: ANALYST },
  'phase-ended': { status: 'completed' }, 'run-ended': { ended: 'finished' },
};
const EVERY = Object.entries(FULL).map(([kind, more], i) => event(i + 1, kind, more));

test('the closed lists are those of the interface, and its example is an event', () => {
  const { kind, status, ended, question } = EVENT_SCHEMA.properties;
  assert.deepEqual([KINDS, STATUSES, ENDINGS, ABOUT], [kind.enum, status.enum, ended.enum, question.properties.about.enum]);
  assert.deepEqual(PHASES, ORDER_SCHEMA.properties.phase.enum);
  const reasons = /type EngineReason = ([^;]+);/.exec(DOC)[1].split('|').map((one) => one.trim().slice(1, -1));
  assert.deepEqual(REASONS, reasons);
  assert.deepEqual(readEvent(EXAMPLE), EXAMPLE);
  assert.deepEqual(readOrder(JSON.parse(block('example=phase-order'))), JSON.parse(block('example=phase-order')));
  assert.deepEqual(EVERY.map(readEvent), EVERY);
  assert.deepEqual(Object.keys(FULL), KINDS);
});

test('every event of every run is one that the interface accepts', async () => {
  assert.notEqual(breaks(EVENT_SCHEMA, { ...EXAMPLE, text: 'x' }), NOTHING_WRONG, 'the validator does find a mistake');
  for (const run of [ANALYSIS, QUESTIONS, CRASH, SILENCE, NO_GATES]) {
    const it = await started({ run });
    await it.clock.advance(LONG);
    for (const id of ['q-1', 'q-2']) { await it.engine.answer(id, id === 'q-1' ? { allow: true } : { choices: { 'Which one': 'the first' } }).catch(() => {}); await it.clock.advance(LONG); }
    assert.ok(it.events.length > 0);
    for (const one of it.events) { assert.equal(breaks(EVENT_SCHEMA, one), NOTHING_WRONG, JSON.stringify(one)); assert.deepEqual(readEvent(one), one); assert.ok(Object.isFrozen(one)); }
    assert.deepEqual(it.events.map(({ seq }) => seq), it.events.map((_, i) => i + 1));
  }
});

const PROSE = 'MARK of what the agent said';
const OUTSIDE = ['/Users/MARK/notes.md', '../MARK.md', 'docs/../../MARK.md', 'C:\\MARK\\a.md', 'C:/MARK/a.md', '\\\\host\\MARK', '~/MARK.md', 'file:///MARK', 'docs//MARK', './MARK', 'docs\\MARK.md', '-MARK'];
const SMUGGLED = ['text', 'input', 'tool_input', 'message', 'description', 'path', 'cwd', '__proto__x'];
/** Every way to put `wrong` in the place of a value of `whole`, or beside one, at any depth. */
function spoiled(whole, wrong) {
  const beside = SMUGGLED.map((key) => ({ ...whole, [key]: wrong }));
  const inside = Object.entries(whole).flatMap(([key, value]) => (value !== null && typeof value === 'object' ? spoiled(value, wrong).map((v) => ({ ...whole, [key]: v })) : [{ ...whole, [key]: wrong }]));
  return [...beside, ...inside];
}

test('no event has a text, a path outside the project or an input: neither one that is read, nor one that is told', async () => {
  let tried = 0;
  for (const wrong of [PROSE, `Bash(rm MARK)`, 'a\nMARK', `${'x'.repeat(400)}MARK`, { MARK: 'MARK' }, ['MARK'], ...OUTSIDE]) {
    for (const one of EVERY.flatMap((whole) => spoiled(whole, wrong))) { tried += 1; assert.equal(readEvent(one), null, JSON.stringify(one)); }
    const said = Object.entries(FULL).flatMap(([kind, more]) => spoiled({ kind, ...more }, wrong)).map((news) => ({ after: 1, news }));
    const it = await started({ run: said });
    await it.clock.advance(said.length + 1);
    assert.deepEqual(it.events, []);
    assert.ok(it.notes.length > 0 && it.notes.every((name) => name === 'news-refused'));
    assert.doesNotMatch(JSON.stringify([it.room(), it.notes]), /MARK/);
  }
  assert.ok(tried > 1_000, String(tried));
  for (const taskId of ['local:/Users/MARK/.ssh/id_rsa#1', 'local:Users/MARK#1', 'jira:../../MARK#1', 'github:/MARK#1', 'github:./MARK#1', 'github:a/b/../MARK#1', 'jira:a//MARK#1', 'github:MARK said this#1']) {
    assert.equal(readEvent({ ...EXAMPLE, taskId }), null, taskId);
    assert.deepEqual((await started({}, { ...ORDER, taskId })).answer, { state: 'no', reason: 'failed' }, taskId);
  }
  for (const taskId of ['local:#LOCAL-1', 'github:example/.github#70', ORDER.taskId]) assert.equal(readEvent({ ...EXAMPLE, taskId }).taskId, taskId);
  assert.equal(readNews({ kind: 'handoff', handoff: { file: 'docs/attività/PRE-70.json', valid: true } }).handoff.file, 'docs/attività/PRE-70.json');
});

test('an event that is cut short, unknown or malformed is refused', () => {
  /** `whole` without one of its values, or with one that is cut, at any depth. */
  const cuts = (whole) => Object.entries(whole).flatMap(([key, value]) => {
    const { [key]: _, ...rest } = whole;
    const shorter = value !== null && typeof value === 'object' ? cuts(value) : [];
    return [{ key, cut: rest }, ...shorter.map((one) => ({ key: `${key}.${one.key}`, cut: { ...whole, [key]: one.cut } }))];
  });
  const MAY_MISS = ['tool', 'worker.agent', 'worker.parent'];
  const mayMiss = (kind, key) => MAY_MISS.includes(key) || (key === 'worker' && !kind.startsWith('worker-'));
  const tried = EVERY.flatMap((whole) => cuts(whole).map(({ key, cut }) => {
    assert.equal(readEvent(cut) === null, !mayMiss(whole.kind, key), `${whole.kind} without ${key}`);
    return key;
  }));
  assert.ok(['question.about', 'handoff.valid', 'worker.id', 'status', 'ended', 'kind', 'seq'].every((key) => tried.includes(key)));
  for (const wrong of [JSON.stringify(EXAMPLE), JSON.stringify(EXAMPLE).slice(0, 90), { ...EXAMPLE, at: '2026-12-25T10:12' }, { ...EXAMPLE, at: '2026-12-25T10:12:03' }, { ...EXAMPLE, kind: 'quest' }, { ...EXAMPLE, taskId: 'jira:example.atlassian.net/PRE#' },
    event(1, 'phase-ended', { status: 'comp' }), event(1, 'run-ended', { ended: 'finish' }), event(1, 'handoff', { handoff: { file: HANDOFF, valid: 'tru' } }),null, undefined, 7, 'x', [], {}, { ...EXAMPLE, v: 2 }, { ...EXAMPLE, v: '1' }, { ...EXAMPLE, kind: 'dance' }, { ...EXAMPLE, kind: 'constructor' }, { ...EXAMPLE, seq: 0 }, { ...EXAMPLE, seq: 1.5 },
    { ...EXAMPLE, at: 'yesterday' }, { ...EXAMPLE, at: '2026-02-31T10:00:00Z' }, { ...EXAMPLE, at: '2026-12-25T10:00:00.000Z' }, { ...EXAMPLE, taskId: 'PRE-70' }, { ...EXAMPLE, tool: 'x'.repeat(101) },
    event(1, 'phase-ended', { status: 'success' }), event(1, 'run-ended', { ended: 'ok' }), event(1, 'ready', { status: 'completed' }), event(1, 'worker-busy', { worker: ANALYST, status: 'completed' })]) assert.equal(readEvent(wrong), null, JSON.stringify(wrong));
});

test('what is refused is never read as success: it leaves a gap, and who was at work is not known', async () => {
  const cut = [{ kind: 'phase-ended' }, { kind: 'phase-ended', status: 'success' }, { kind: 'phase-done', status: 'completed' }, { kind: 'run-ended' }, { kind: 'worker-ended', worker: { id: 't-1' } }, null, 'completed', { kind: 'quiet' }];
  for (const news of cut) {
    const it = await started({ run: [...SILENCE, { after: 10, news }, { after: 10, news: { kind: 'waiting-for-service' } }] });
    await it.clock.advance(5_000);
    assert.deepEqual([it.notes, it.events.at(-1).seq], [['news-refused'], 5], 'the number that is missing says that something was lost');
    const { phase, ended, lost, workers } = it.now();
    assert.deepEqual([phase, ended, lost, workers.map(({ state, status }) => [state, status])], [null, null, 1, [['not-known', null]]], JSON.stringify(news));
  }
  const unread = enter(roomOf(event(1, 'worker-started', { worker: ANALYST })), '{"v":1,"kind":"phase-en');
  assert.deepEqual([unread.phase, seen(unread, OPENING).workers[0].state], [null, 'not-known']);
});

test('a phase is completed only when its result was found: what the program says is not enough', async () => {
  for (const [delivered, status] of [[async () => true, 'completed'], [async () => false, 'failed'], [async () => 'yes', 'not-known'], [async () => { throw new Error('x'); }, 'not-known'], [() => new Promise(() => {}), 'not-known']]) {
    const it = await started({ run: ANALYSIS, delivered });
    await it.clock.advance(LONG);
    assert.deepEqual([it.now().phase, it.kinds().slice(-2), it.now().ended], [status, ['phase-ended', 'run-ended'], 'finished'], 'and what came meanwhile is told after it');
  }
  const bare = roomOf(event(1, 'ready'), event(2, 'run-ended', { ended: 'finished' }));
  assert.equal(bare.phase, 'not-known', 'a run that ends well and says nothing of its phase');
});

test('a phase that may not change the branch fails when the branch is another at its end', async () => {
  const rows = [...DOC.matchAll(/^\| (`[a-z-]+`(?:, `[a-z-]+`)*) \| .+ \| (.+) \|$/gm)].filter(([, names]) => names.split(', ').every((name) => PHASES.includes(name.slice(1, -1))));
  const fixed = rows.filter(([, , may]) => /^\**no\**$/.test(may)).flatMap(([, names]) => names.split(', ').map((name) => name.slice(1, -1)));
  assert.deepEqual(fixed, ['draft', 'checks', 'prepare-release'], 'as the table of the interface says');
  /** How a phase ends when the branch is `before` at its start and `after` at its end. */
  const ends = async (phase, before, after, run = ANALYSIS) => {
    const states = [before, after];
    const it = await started({ run, branchNow: async () => { const now = states.length > 1 ? states.shift() : states[0]; if (now === 'broken') throw new Error('x'); return now; } }, { ...ORDER, phase });
    await it.clock.advance(LONG);
    return it.answer.state === 'started' ? it.now().phase : it.answer.reason;
  };
  const stopped = [{ after: 1, news: { kind: 'phase-ended', status: 'stopped' } }];
  for (const phase of PHASES) {
    const isFixed = fixed.includes(phase);
    assert.equal(await ends(phase, 'a', 'a'), 'completed', phase);
    assert.equal(await ends(phase, 'a', 'b'), isFixed ? 'failed' : 'completed', phase);
    assert.equal(await ends(phase, 'a', 'b', stopped), isFixed ? 'failed' : 'stopped', `${phase}, stopped`);
    assert.equal(await ends(phase, 'a', 'broken'), isFixed ? 'not-known' : 'completed', `${phase}, and nobody can say how the branch is`);
    for (const unread of ['broken', '', undefined]) assert.equal(await ends(phase, unread, 'a'), isFixed ? 'failed' : 'completed', `${phase}, not started without knowing how the branch was`);
  }
});

test('sixty seconds without news are "not known", by the clock that is given', async () => {
  const it = await started({ run: SILENCE });
  await it.clock.advance(3_500);
  assert.deepEqual([it.now().state, it.person('t-1').state, it.person('t-1').tool], ['going', 'working', 'Bash']);
  await it.clock.advance(QUIET_AFTER_MS - 1);
  assert.equal(it.kinds().includes('quiet'), false);
  await it.clock.advance(1);
  assert.deepEqual(it.kinds(), ['ready', 'worker-started', 'worker-busy', 'quiet']);
  assert.deepEqual([it.now().state, it.person('t-1').state, it.person('t-1').tool, it.person('t-1').heardAt], ['not-known', 'not-known', null, '2026-12-25T10:00:03Z']);
  await it.clock.advance(LONG);
  assert.equal(it.kinds().filter((kind) => kind === 'quiet').length, 1, 'said once, not again and again');
  assert.equal(it.clock.counts().live, 0);
});

test('one who is silent is not known while another goes on, and is known again when heard', async () => {
  const busy = Array.from({ length: 5 }, () => ({ after: 20_000, news: { kind: 'worker-busy', worker: { id: 't-2' }, tool: 'Edit' } }));
  const run = [...SILENCE, { after: 0, news: { kind: 'worker-started', worker: ARCHITECT } }, ...busy, { after: 0, news: { kind: 'worker-busy', worker: { id: 't-1' }, tool: 'Read' } }];
  const it = await started({ run });
  await it.clock.advance(3_500 + 60_000);
  assert.deepEqual(it.events.filter(({ kind }) => kind === 'quiet').map(({ worker }) => worker), [{ id: 't-1' }]);
  assert.deepEqual([it.now().state, it.person('t-1').state, it.person('t-2').state], ['going', 'not-known', 'working']);
  await it.clock.advance(40_000);
  assert.deepEqual([it.person('t-1').state, it.person('t-1').tool], ['working', 'Read']);
});

test('the room says "not known" by itself when the news of the silence is late, or the clock was changed', () => {
  const room = roomOf(event(1, 'worker-started', { worker: ANALYST }), event(2, 'worker-started', { worker: ARCHITECT }), event(3, 'worker-ended', { worker: ANALYST, status: 'completed' }));
  const states = (now) => { const { state, workers } = seen(room, now); return [state, ...workers.map((w) => w.state)]; };
  assert.deepEqual(states(OPENING + 59_999), ['going', 'ended', 'working']);
  for (const now of [OPENING + 60_000, OPENING + 8 * 3_600_000, OPENING - 60_000]) assert.deepEqual(states(now), ['not-known', 'ended', 'not-known']);
});

test('a raised hand stays up as long as nobody answers, and one answer is taken', async () => {
  const it = await started({ run: QUESTIONS });
  await it.clock.advance(LONG);
  assert.deepEqual([it.person('t-1').state, it.now().state, it.now().questions.map(({ id, about, worker }) => [id, about, worker])], ['asking', 'asking', [['q-1', 'permission', 't-1']]]);
  for (const wrong of [{}, null, { allow: 'yes' }, { allow: true, always: true }, { choices: { a: 'b' } }]) await assert.rejects(it.engine.answer('q-1', wrong), TypeError);
  assert.deepEqual(await Promise.all([it.engine.answer('q-1', { allow: true }), it.engine.answer('q-1', { allow: false })]), ['taken', 'too-late']);
  assert.deepEqual([it.person('t-1').state, it.now().questions], ['working', []]);
  await it.clock.advance(4_000);
  await assert.rejects(it.engine.answer('q-2', { allow: true }), TypeError, 'a yes is not a choice');
  assert.equal(await it.engine.answer('q-2', { choices: { 'Which one': 'the first' } }), 'taken');
  await it.clock.advance(LONG);
  assert.deepEqual([it.now().phase, it.now().ended, await it.engine.answer('q-9', { allow: true })], ['completed', 'finished', 'too-late']);
  assert.deepEqual(it.calls.filter(([name]) => name === 'answer').map(([, id]) => id), ['q-1', 'q-2'], 'what is refused here never reaches the program');
});

test('a no takes the other way, and a question told twice is not another question', async () => {
  const no = await started({ run: QUESTIONS });
  await no.clock.advance(LONG);
  await no.engine.answer('q-1', { allow: false });
  await no.clock.advance(LONG);
  assert.deepEqual([no.now().phase, no.now().ended, no.person('t-1').status], ['failed', 'refused', 'stopped']);
  const again = { after: 1, news: { kind: 'question-closed', question: { id: 'q-7', about: 'choice' } } };
  const it = await started({ run: [again, ...QUESTIONS] });
  await it.clock.advance(LONG);
  assert.deepEqual([it.notes, it.events[0].kind], [['question-unknown'], 'ready'], 'closing what was never asked changes nothing');
});

test('when the program is gone nobody is at work and nobody has finished', async () => {
  const it = await started({ run: CRASH });
  await it.clock.advance(8_500);
  assert.equal(it.kinds().at(-1), 'run-ended', 'looked at in the same moment, before any silence');
  assert.deepEqual([it.now().ended, it.now().state, it.now().phase, it.now().workers.map(({ state, status }) => [state, status])], ['program-ended', 'ended', 'not-known', [['not-known', null], ['not-known', null]]]);
  assert.deepEqual([await it.engine.tell('r-1', 'Go on'), it.clock.counts().live], ['over', 0]);
});

test('a document has passed only when its file is valid, and the end of a worker passes nothing', async () => {
  const it = await started({ run: ANALYSIS });
  await it.clock.advance(29_600);
  assert.deepEqual([it.person('t-1').status, it.now().handoffs], ['completed', []]);
  await it.clock.advance(LONG);
  assert.deepEqual(it.now().handoffs.map(({ file, valid, worker }) => [file, valid, worker]), [[HANDOFF, true, 't-1']]);
  const rejected = roomOf(event(1, 'handoff', { handoff: { file: HANDOFF, valid: false } }));
  assert.equal(rejected.handoffs[0].valid, false);
});

test('events told twice, late, of another run or after the end change nothing', () => {
  const room = roomOf(event(1, 'worker-started', { worker: ANALYST }), event(2, 'worker-ended', { worker: ANALYST, status: 'failed' }));
  for (const other of [event(2, 'worker-started', { worker: ANALYST }), event(1, 'ready'), { ...event(3, 'worker-started', { worker: ARCHITECT }), runId: 'r-2' }]) assert.equal(enter(room, other), room);
  assert.equal(seen(enter(room, event(3, 'worker-busy', { worker: ANALYST })), OPENING).workers[0].state, 'ended', 'who has ended works again only when started again');
  assert.equal(seen(enter(room, event(3, 'worker-started', { worker: ANALYST })), OPENING).workers[0].state, 'working');
  const over = enter(room, event(3, 'run-ended', { ended: 'stopped' }));
  assert.equal(enter(over, event(4, 'ready')), over);
  assert.equal(enter(over, 'x'), over);
  const late = roomOf(event(9, 'worker-busy', { worker: { id: 'constructor' }, tool: 'Read' }));
  assert.deepEqual([late.lost, late.workers[0].id, late.workers[0].since, late.workers[0].agent], [8, 'constructor', null, null], 'one heard of late is given no beginning');
});

test('stop now ends the run, and stop after this phase lets the phase end', async () => {
  const now = await started({ run: ANALYSIS });
  await now.clock.advance(3_000);
  await now.engine.stop('r-1', 'now');
  assert.deepEqual([now.kinds().slice(-2), now.now().phase, now.now().ended, now.clock.counts().live], [['phase-ended', 'run-ended'], 'stopped', 'stopped', 0]);
  const later = await started({ run: ANALYSIS });
  await later.clock.advance(3_000);
  await later.engine.stop('r-1', 'after-this-phase');
  await later.clock.advance(LONG);
  assert.deepEqual([later.now().phase, later.now().ended], ['completed', 'stopped']);
  await assert.rejects(later.engine.stop('r-1', 'tomorrow'), TypeError);
  await later.engine.stop('r-1', 'now');
  assert.equal(later.calls.filter(([name]) => name === 'stop').length, 1, 'a run that is over is not stopped again');
});

test('a phase starts only with an approval that holds, once for a task, and each no has its reason', async () => {
  const no = (reason) => ({ state: 'no', reason });
  for (const approved of [async () => false, async () => 'true', async () => { throw new Error('x'); }]) {
    const it = await started({ approved });
    assert.deepEqual([it.answer, it.calls], [no('not-approved'), []]);
  }
  assert.deepEqual((await started({}, { ...ORDER, approval: null })).answer, no('not-approved'));
  assert.equal((await started({ approved: async () => false }, { ...ORDER, phase: 'analysis', approval: null })).answer.state, 'started');
  for (const reason of REASONS) assert.deepEqual((await started({ refuses: reason })).answer, no(reason));
  assert.deepEqual((await started({ refuses: 'because' })).answer, no('failed'));
  const it = createStandIn({ run: NO_GATES });
  assert.deepEqual(await Promise.all([it.engine.start(ORDER), it.engine.start(ORDER)]), [{ state: 'started', runId: 'r-1' }, no('running')]);
  await it.clock.advance(1_000);
  assert.deepEqual(await it.engine.start(ORDER), { state: 'started', runId: 'r-2' }, 'when it is over the next can start');
  for (const wrong of [null, {}, { ...ORDER, phase: 'deploy' }, { ...ORDER, folder: 'orders' }, { ...ORDER, team: ['--model x'] }, { ...ORDER, limitUsd: 0 }, { ...ORDER, extra: 1 }, { ...ORDER, resume: '--print' }, { ...ORDER, materials: [{ what: 'x' }] }, { ...ORDER, approval: '/etc/passwd' }]) assert.deepEqual(await createStandIn().engine.start(wrong), no('failed'), JSON.stringify(wrong));
});

test('a check says only what is on its list, and with the engine off nothing starts', async () => {
  assert.deepEqual(await createStandIn().engine.check('/p'), { program: 'ok', signedIn: 'ok', plugins: 'ok', version: '2.1.358' });
  assert.deepEqual(await createStandIn({ ready: { program: 'fine', signedIn: 'missing', version: 'me@example.com' } }).engine.check('/p'), { program: 'not-known', signedIn: 'missing', plugins: 'not-known', version: null });
  assert.deepEqual(await createStandIn({ ready: null }).engine.check('/p'), { program: 'not-known', signedIn: 'not-known', plugins: 'not-known', version: null });
  const off = switchedOff();
  assert.deepEqual([Object.keys(off), Object.keys(createStandIn().engine)], [ENGINE_PARTS, ENGINE_PARTS]);
  assert.deepEqual([await off.start(ORDER), await off.answer('q', { allow: true }), await off.tell('r', 'x'), await off.stop('r', 'now'), off.subscribe(() => {})()], [{ state: 'no', reason: 'switched-off' }, 'too-late', 'over', undefined, undefined]);
});

test('a listener that fails, or has gone, does not stop the others', async () => {
  const it = createStandIn({ run: SILENCE });
  const heard = [];
  it.engine.subscribe(() => { throw new Error('x'); });
  const leave = it.engine.subscribe(() => heard.push('one'));
  it.engine.subscribe(() => heard.push('two'));
  await it.engine.start(ORDER);
  await it.clock.advance(500);
  leave();
  await it.clock.advance(1_000);
  assert.deepEqual([heard, it.notes], [['one', 'two', 'two'], ['listener-failed', 'listener-failed']]);
});

test('an event that a listener causes is told after the one that caused it, to everybody', async () => {
  const it = createStandIn({ run: SILENCE });
  const heard = [];
  it.engine.subscribe(({ kind, runId }) => { if (kind === 'ready') it.engine.stop(runId, 'now'); });
  it.engine.subscribe(({ seq }) => heard.push(seq));
  await it.engine.start(ORDER);
  await it.clock.advance(1_000);
  assert.deepEqual(heard, [1, 2, 3]);
});

test('a hand goes down once it was answered, also when the program fails or does not say so', async () => {
  for (const [answer, said] of [[async () => 'taken', 'taken'], [async () => { throw new Error('x'); }, 'too-late'], [async () => 'maybe', 'too-late'], [() => 'taken', 'taken'], [() => { throw new Error('x'); }, 'too-late']]) {
    const events = [];
    const notes = [];
    let say;
    const program = { start: async (given) => { say = given.say; return { state: 'started' }; }, answer, tell: answer, stop: () => { throw new Error('still running'); } };
    const engine = createEngine({ program, clock: handClock(), newId: () => 'r-1', approved: async () => true, delivered: async () => true, note: (name) => notes.push(name) });
    engine.subscribe((one) => events.push(one));
    await engine.start(ORDER);
    say({ kind: 'worker-started', worker: ANALYST });
    for (let i = 0; i < 2; i += 1) say({ kind: 'question', worker: { id: 't-1' }, question: { id: 'q-1', about: 'permission' } });
    assert.deepEqual(notes, ['news-refused'], 'the id of a question is used once');
    assert.equal(await engine.answer('q-1', { allow: true }), said);
    const room = seen(events.reduce(enter, emptyRoom()), OPENING);
    assert.deepEqual([room.questions, room.workers[0].state], [[], 'working']);
    assert.equal(await engine.tell('r-1', 'Go on'), said === 'taken' ? 'taken' : 'over');
    await assert.rejects(engine.stop('r-1', 'now'), /still running/, 'who pressed Stop has to know that it did not work');
  }
});

/** A copy of `value` that counts every look into it, at any depth. */
function counted(value, count) {
  if (value === null || typeof value !== 'object') return value;
  return new Proxy(Array.isArray(value) ? [] : {}, {
    get: (_, key) => { count(); const found = value[key]; return typeof found === 'function' ? found : counted(found, count); },
    has: (_, key) => key in value,
    ownKeys: () => Reflect.ownKeys(value),
    getOwnPropertyDescriptor: (target, key) => (Array.isArray(target) && key === 'length' ? { ...Reflect.getOwnPropertyDescriptor(target, key), value: value.length } : { value: value[key], enumerable: true, configurable: true, writable: true }),
  });
}

test('forty workers and 5,000 events: the work for an event does not grow with those before it', async () => {
  const run = crowd({ workers: 40, events: 5_000 });
  const it = createStandIn({ run });
  let [room, told, remade] = [emptyRoom(), 0, 0];
  const [looks, sizes] = [new Map(), new Map()];
  it.engine.subscribe((one) => {
    told += 1;
    if ([500, 4_900].includes(told)) {
      let looked = 0;
      enter(counted(room, () => { looked += 1; }), one);
      looks.set(told, looked);
      sizes.set(told, JSON.stringify(room).length);
    }
    const before = room;
    room = enter(room, one);
    if (one.kind === 'worker-busy') remade += room.workers.filter((w, i) => w !== before.workers[i]).length;
  });
  await it.engine.start(ORDER);
  await it.clock.advance(LONG);
  assert.equal(remade, run.filter(({ news }) => news.kind === 'worker-busy').length, 'only the one it is about is made again');
  assert.deepEqual([told, room.seq, room.lost, room.leftOut, room.workers.length, it.notes], [5_000, 5_000, 0, 0, 40, []]);
  assert.deepEqual([room.phase, room.ended, room.workers.every(({ status }) => status === 'completed')], ['completed', 'finished', true]);
  assert.ok(looks.get(500) > 40 && looks.get(4_900) <= looks.get(500) * 1.1, `${looks.get(500)} looks into the room, then ${looks.get(4_900)}`);
  assert.ok(Math.abs(sizes.get(4_900) - sizes.get(500)) < 200, `${sizes.get(500)} characters, then ${sizes.get(4_900)}`);
  const { live, most, started: timers } = it.clock.counts();
  assert.ok(live === 0 && most <= 3 && timers < 5_000 + 200, `${timers} timers, ${most} together, ${live} left`);
});

test('a crowd larger than any run has makes room, and how many left is said', () => {
  const many = Array.from({ length: 300 }, (_, i) => event(i + 1, 'worker-started', { worker: { id: `w-${i}` } }));
  const room = roomOf(event(1, 'worker-started', { worker: ANALYST }), event(2, 'worker-ended', { worker: ANALYST, status: 'completed' }), ...many.map((one) => ({ ...one, seq: one.seq + 2 })));
  assert.deepEqual([room.workers.length, room.leftOut, room.workers.at(-1).id], [200, 101, 'w-299']);
  assert.ok(!room.workers.some(({ id }) => id === ANALYST.id), 'the one that had ended went first');
});
