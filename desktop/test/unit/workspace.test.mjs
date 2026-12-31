/** Who sits at which desk (src/core/engine/places.mjs): only news changes a desk. The runs are those of the stand-in; no model. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { poseAfter, STATES, tradeOf, walkAfter } from '../../../brand/source/figures/index.mjs';
import { alreadySeated, countsOf, emptyPlaces, enter, nameOf, poseOf, ROOMS, roomsOf, seen, shownOf } from '../../src/core/engine/places.mjs';
import { createStandIn, ORDER } from '../engine/stand-in.mjs';
import { ANALYSIS, ANALYST, crowd, HANDOFF, UNTIDY } from '../engine/runs.mjs';

const TASK = 'jira:example.atlassian.net/PRE#PRE-70';
const WRITER = 'emberdoor-research:technical-writer';
const DEVELOPER = 'emberdoor-dev:spring-engineer';
const START = Date.parse('2026-12-25T10:00:00Z');
const at = (seconds) => new Date(START + seconds * 1000).toISOString().replace('.000Z', 'Z');
const ms = (seconds) => START + seconds * 1000;
const DOCUMENT = 'docs/tasks/PRE-70/guide.md';
const VALID = { handoff: { file: DOCUMENT, valid: true } };

/** Tells the news of a run, one second after the other; `run('r-2', 60)` is another run that starts a minute later. */
function run(runId, from = 0, taskId = TASK) {
  let seq = 0;
  return (kind, more = {}) => { seq += 1; return { v: 1, runId, taskId, seq, at: at(from + seq), kind, ...more }; };
}
const who = (id = 't-1', number = 1) => ({ worker: { id, run: number } });
const starts = (id, agent, number = 1) => ({ worker: { id, run: number, agent, parent: null } });
const seat = (kind, agent, second = 0, more = {}) => ({ v: 1, kind, taskId: TASK, agent, at: at(second), ...more });
const freed = (agent, second, because = 'taken-off') => seat('seat-freed', agent, second, { because });
const after = (news, places = emptyPlaces()) => news.reduce(enter, places);
const desksAt = (places, second = 5) => seen(shownOf(places).desks, ms(second));
const one = (places, second) => { const desks = desksAt(places, second); assert.equal(desks.length, 1); return desks[0]; };

test('no event, no desk; and what is no news of a worker changes nothing', () => {
  assert.deepEqual(shownOf(emptyPlaces()), { desks: [], last: null, programs: [], asks: [] });
  const tell = run('r-1');
  const places = after([tell('ready')]);
  assert.deepEqual(shownOf(places).desks, []);
  assert.equal(enter(places, { v: 1, kind: 'holds-changed', at: at(3) }), places);
  for (const wrong of [null, 'x', { kind: 'seat-taken' }, seat('seat-taken', 'a b'), seat('seat-taken', WRITER, 0, { more: 1 }), { ...seat('seat-taken', WRITER), taskId: 'x' }, freed(WRITER, 0, 'tired')]) assert.equal(enter(places, wrong), places);
});

test('an empty seat takes only a seat that is taken and a worker that starts', () => {
  const tell = run('r-1');
  for (const kind of ['worker-busy', 'worker-ended', 'question', 'question-closed', 'handoff', 'waiting-for-service', 'quiet']) {
    const more = { 'worker-ended': { status: 'completed' }, question: { question: { id: 'q', about: 'choice' } }, 'question-closed': { question: { id: 'q', about: 'choice' } }, handoff: VALID }[kind] ?? {};
    assert.deepEqual(desksAt(after([tell(kind, { ...who(), ...more })])), [], kind);
  }
  assert.equal(one(after([seat('seat-taken', WRITER)])).walk, 'sit');
  assert.equal(one(after([run('r-1')('worker-started', starts('t-1', WRITER))])).walk, 'sit');
});

test('an agent added to the team sits at rest before any run, and its start does not make it arrive again', () => {
  const taken = after([seat('seat-taken', WRITER)]);
  assert.deepEqual([one(taken).state, one(taken).fresh, poseOf(one(taken))], ['seated', false, 'resting']);
  assert.equal(enter(taken, seat('seat-taken', WRITER, 1)), taken, 'who sits does not sit down again');
  const working = one(after([run('r-1', 1)('worker-started', starts('t-1', WRITER))], taken));
  assert.deepEqual([working.id, working.state, working.walk, working.fresh], [one(taken).id, 'working', null, true]);
});

test('who has ended stays seated after the phase, after the run and in the next one, and leaves only with seat-freed', () => {
  const tell = run('r-1');
  const ended = after([tell('worker-started', starts('t-1', DEVELOPER)), tell('worker-ended', { ...who(), status: 'completed' }), tell('phase-ended', { status: 'completed' }), tell('run-ended', { ended: 'finished' })]);
  assert.deepEqual([one(ended).state, one(ended).walk], ['ended', null]);
  const next = run('r-2', 20);
  const other = after([next('ready'), next('worker-started', starts('t-1', WRITER))], ended);
  assert.deepEqual(desksAt(other, 22).map(({ agent, state }) => [agent, state]), [[DEVELOPER, 'ended'], [WRITER, 'working']], 'the same id in another run is another worker');
  const gone = enter(other, freed(DEVELOPER, 30));
  assert.deepEqual(desksAt(gone, 30).map(({ agent, left, walk }) => [agent, left, walk]), [[DEVELOPER, true, 'leave'], [WRITER, false, 'sit']]);
  assert.deepEqual(desksAt(gone, 95).map(({ agent }) => agent), [WRITER], 'a while later the chair is empty');
  assert.deepEqual(desksAt(enter(gone, freed(null, 31, 'task-ended')), 32).filter(({ left }) => !left), []);
  assert.equal(one(enter(enter(ended, freed(DEVELOPER, 30)), seat('seat-taken', DEVELOPER, 31)), 31).walk, 'sit', 'a person took the removal back');
});

test('in a later run an agent has the same desk, and the key of its figure is another', () => {
  const first = run('r-1');
  const ended = after([first('worker-started', starts('t-1', DEVELOPER)), first('worker-ended', { ...who(), status: 'completed' }), first('run-ended', { ended: 'finished' })]);
  const again = after([run('r-2', 20)('worker-started', starts('t-1', DEVELOPER))], ended);
  const [before, now] = [one(ended), one(again, 21)];
  assert.equal(before.id, now.id);
  assert.notEqual(before.key, now.key);
  assert.deepEqual([now.walk, now.document], [null, null]);
  const resumed = run('r-3', 40);
  const [r1, r2] = [after([resumed('worker-started', starts('t-1', DEVELOPER))]), after([run('r-3', 40)('worker-started', starts('t-1', DEVELOPER)), { ...resumed('worker-ended', { ...who(), status: 'completed' }) }, resumed('worker-started', starts('t-1', DEVELOPER, 2))])].map((places) => one(places, 43));
  assert.deepEqual([r1.id === r2.id, r1.key === r2.key], [true, false], 'the same worker, started again under the same id');
});

test('after its end a worker takes no more news of that run, but for the document that it had written', () => {
  const tell = run('r-1');
  const ended = after([tell('worker-started', starts('t-1', DEVELOPER)), tell('worker-ended', { ...who(), status: 'completed' })]);
  const desk = one(ended);
  for (const [kind, more] of [['worker-busy', {}], ['question', { question: { id: 'q', about: 'permission' } }], ['question-closed', { question: { id: 'q', about: 'permission' } }], ['waiting-for-service', {}], ['quiet', {}], ['worker-ended', { status: 'failed' }], ['worker-started', { worker: starts('t-1', DEVELOPER).worker }]]) {
    const late = { v: 1, runId: 'r-1', taskId: TASK, seq: 3, at: at(4), kind, ...who(), ...more };
    assert.deepEqual(one(enter(ended, late)), desk, kind);
  }
  assert.deepEqual([one(after([tell('handoff', { ...who(), ...VALID })], ended)).state], ['delivered']);
  const over = after([tell('run-ended', { ended: 'finished' })], ended);
  assert.equal(enter(over, tell('handoff', { ...who(), ...VALID })), over, 'after the end of the whole run not even that');
  const old = after([run('r-2', 20)('ready')], over);
  assert.equal(enter(old, { ...tell('worker-started', starts('t-1', DEVELOPER)), at: at(30) }), old, 'and nothing of an earlier run once another one is there');
});

test('that late document is taken once for each run of a worker, and one that is not valid does not use it up', () => {
  const tell = run('r-1');
  const other = { handoff: { file: 'docs/tasks/PRE-70/second.md', valid: true } };
  const ended = after([tell('worker-started', starts('t-1', DEVELOPER)), tell('worker-ended', { ...who(), status: 'completed' })]);
  const refused = after([tell('handoff', { ...who(), handoff: { file: DOCUMENT, valid: false } })], ended);
  assert.deepEqual([one(refused), shownOf(refused).last], [one(ended), shownOf(ended).last]);
  const given = after([tell('handoff', { ...who(), ...VALID })], refused);
  assert.equal(one(given).document, DOCUMENT);
  const second = after([tell('handoff', { ...who(), ...other })], given);
  assert.deepEqual([one(second), shownOf(second).last], [one(given), shownOf(given).last], 'nor is it said that it has just happened');
  const again = after([tell('worker-started', starts('t-1', DEVELOPER, 2)), tell('worker-ended', { ...who('t-1', 2), status: 'completed' })], second);
  assert.equal(enter(again, tell('handoff', { ...who(), ...other })).tasks[TASK].desks[0].document, null, 'a document of the first run is not of the second');
  assert.equal(one(after([tell('handoff', { ...who('t-1', 2), ...other })], again), 12).document, other.handoff.file);
});

test('a document is delivered only when it is valid, and it stays with the desk until the next start', () => {
  const tell = run('r-1');
  const works = after([tell('worker-started', starts('t-1', DEVELOPER))]);
  const invalid = after([tell('handoff', { ...who(), handoff: { file: DOCUMENT, valid: false } })], works);
  assert.deepEqual([one(invalid).state, one(invalid).document, shownOf(invalid).last.valid], ['working', null, false]);
  const given = after([tell('handoff', { ...who(), ...VALID })], invalid);
  assert.deepEqual([one(given).state, one(given).document, one(given).fresh], ['delivered', DOCUMENT, true]);
  const busy = after([tell('worker-busy', who())], given);
  assert.deepEqual([one(busy).state, one(busy).document], ['working', DOCUMENT]);
  assert.equal(one(after([tell('worker-ended', { ...who(), status: 'completed' })], busy), 6).state, 'delivered', 'it ended, and it had delivered');
});

test('a hand stays up while a question is open, and one that is answered goes down', () => {
  const tell = run('r-1');
  const question = (id) => ({ ...who(), question: { id, about: 'permission' } });
  const up = after([tell('worker-started', starts('t-1', DEVELOPER)), tell('question', question('q-1')), tell('question', question('q-2')), tell('question-closed', question('q-1'))]);
  assert.equal(one(up).state, 'asking');
  assert.deepEqual([one(up, 300).state, one(up, 300).live], ['asking', false], 'it waits as long as the person does, and does not move');
  assert.equal(one(after([tell('question-closed', question('q-2'))], up)).state, 'working');
});

test('"works" ends after 60 seconds without news, and lost news or the end of the program make it not known', () => {
  const tell = run('r-1');
  const works = after([tell('worker-started', starts('t-1', DEVELOPER))]);
  assert.deepEqual([one(works, 60).state, one(works, 60).live], ['working', true]);
  assert.deepEqual([one(works, 61).state, one(works, 61).live, one(works, 61).fresh], ['not-known', false, false]);
  for (const news of [{ kind: 'quiet' }, { kind: 'run-ended', ended: 'program-ended' }]) assert.equal(one(enter(works, { ...tell('ready'), seq: 2, ...news })).state, 'not-known', news.kind);
  const gone = one(enter(works, tell('run-ended', { ended: 'program-ended' })));
  assert.deepEqual([gone.state, gone.status], ['not-known', 'not-known'], 'the program is gone: it is no long piece of work');
  const lost = enter(works, { v: 1, runId: 'r-1', taskId: TASK, seq: 9, at: at(9), kind: 'ready' });
  assert.equal(one(lost, 9).state, 'not-known');
  const left = after([run('r-2', 10)('ready')], works);
  assert.deepEqual([one(left, 11).state, one(left, 11).status], ['not-known', 'not-known'], 'another run began, and nobody said how this one ended');
});

test('a worker that starts again without a word about its first end goes on at the same desk', () => {
  const tell = run('r-1');
  const first = after([tell('worker-started', starts('t-1', DEVELOPER))]);
  const again = one(after([tell('worker-started', starts('t-1', DEVELOPER, 2))], first));
  assert.deepEqual([again.id, again.state, again.walk], [one(first).id, 'working', null]);
  assert.notEqual(again.key, one(first).key);
});

test('a movement belongs to the news that brought it: later news of the same desk has none', () => {
  const tell = run('r-1');
  const started = after([tell('worker-started', starts('t-1', DEVELOPER))]);
  const busy = one(after([tell('worker-busy', { ...who(), tool: 'Edit' })], started));
  assert.deepEqual([busy.walk, busy.fresh, busy.at], [null, false, at(2)]);
  const other = after([tell('worker-started', starts('t-2', WRITER))], started);
  assert.deepEqual(desksAt(other).map(({ at: time }) => time), [at(1), at(3)], 'news of one desk is not news of another');
});

test('a desk says which tool its worker used last, while that is true, and who called it, when an event says it', () => {
  const tell = run('r-1');
  const works = after([tell('worker-started', starts('t-1', WRITER)), tell('worker-started', { worker: { id: 't-2', run: 1, agent: DEVELOPER, parent: 't-1' } }), tell('worker-busy', { ...who('t-2'), tool: 'Edit' })]);
  const of = (places, second) => desksAt(places, second).map(({ tool, caller }) => [tool, caller]);
  assert.deepEqual(of(works), [[null, null], ['Edit', WRITER]]);
  assert.deepEqual(of(works, 70)[1], [null, WRITER], 'after a minute without news it does nothing that is known');
  const waits = after([tell('waiting-for-service', who('t-2'))], works);
  assert.deepEqual(of(waits)[1], [null, WRITER]);
});

test('opened again, the app has the same desks without a movement', () => {
  const places = alreadySeated(emptyPlaces(), [{ taskId: TASK, agent: WRITER, document: DOCUMENT }, { taskId: TASK, agent: DEVELOPER, document: null }]);
  assert.deepEqual(desksAt(places).map(({ agent, state, walk, fresh, live, at: time }) => [agent, state, walk, fresh, live, time]), [[WRITER, 'delivered', null, false, false, null], [DEVELOPER, 'seated', null, false, false, null]]);
  assert.equal(alreadySeated(places, [{ taskId: TASK, agent: WRITER, document: null }]), places);
  assert.equal(shownOf(places).last, null, 'nothing has just happened');
});

test('two workers of one agent at the same time have a desk each, and a helper out of the team has one too', () => {
  const tell = run('r-1');
  const three = after([tell('worker-started', starts('t-1', DEVELOPER)), tell('worker-started', starts('t-2', DEVELOPER)), tell('worker-started', starts('t-3', null))]);
  assert.equal(new Set(desksAt(three).map(({ id }) => id)).size, 3);
  assert.deepEqual(desksAt(enter(three, freed(DEVELOPER, 4))).map(({ left }) => left), [true, true, false]);
  const next = run('r-2', 20);
  assert.equal(desksAt(after([next('worker-started', starts('t-8', DEVELOPER)), next('worker-started', starts('t-9', DEVELOPER))], three), 22).length, 3);
});

test('the poses and the walks are those of the figures, news by news', () => {
  const steps = [['worker-started', starts('t-1', DEVELOPER)], ['worker-busy', {}], ['waiting-for-service', {}], ['question', { question: { id: 'q', about: 'choice' } }], ['question-closed', { question: { id: 'q', about: 'choice' } }],
    ['handoff', VALID], ['quiet', {}], ['worker-busy', {}], ['quiet', {}], ['worker-busy', {}]];
  for (const status of ['completed', 'failed', 'stopped', 'not-known']) {
    const tell = run('r-1');
    let [places, pose] = [emptyPlaces(), 'empty'];
    for (const [kind, more] of [...steps.slice(0, status === 'completed' ? 6 : 10), ['worker-ended', { status }]]) {
      const news = tell(kind, { ...who(), ...more });
      const [walk, next] = [walkAfter(news, pose), poseAfter(news, pose)];
      places = enter(places, news);
      const desk = one(places, 1 + (Date.parse(news.at) - START) / 1000);
      assert.deepEqual([poseOf(desk), desk.walk], [next, walk], `${kind} ${status}`);
      pose = next;
    }
  }
  for (const [news, before] of [[seat('seat-taken', WRITER), 'empty'], [freed(WRITER, 1), 'resting']]) assert.equal(walkAfter(news, before), before === 'empty' ? 'sit' : 'leave');
  assert.ok(['seated', 'working', 'waiting', 'asking', 'delivered', 'ended', 'stopped', 'not-known'].every((state) => Object.hasOwn(STATES, poseOf({ state }))));
});

/** Replays a whole run of the stand-in, and looks at the desks after every event. */
async function replay(given) {
  const { engine, clock } = createStandIn({ run: given });
  let places = emptyPlaces();
  const states = [];
  engine.subscribe((news) => { places = enter(places, news); states.push(shownOf(places)); });
  await engine.start(ORDER);
  for (let i = 0; i < 100; i += 1) await clock.advance(10_000);
  return { places, states };
}

test('whole runs of the stand-in: the analyst is drawn with its document, though it is told after its end', async () => {
  const { places, states } = await replay(ANALYSIS);
  const analyst = states.at(-1).desks.find(({ agent }) => agent === ANALYST.agent);
  assert.deepEqual([analyst.state, analyst.document, analyst.left], ['delivered', HANDOFF, false]);
  assert.equal(shownOf(places).desks.length, 2);
  const untidy = await replay(UNTIDY);
  assert.ok(untidy.states.some(({ desks }) => desks.filter(({ state }) => state === 'asking').length === 2), 'two hands at once');
});

test('forty workers have forty desks, and the counts and the rooms are of all of them', async () => {
  const { states } = await replay(crowd({ workers: 40, events: 200 }));
  assert.equal(Math.max(...states.map(({ desks }) => desks.length)), 40);
  assert.equal(new Set(states.at(-1).desks.map(({ id }) => id)).size, 40);
});

test('the rooms: security has one of its own, an agent that nobody knows is not given a trade', () => {
  const desks = desksAt(after([DEVELOPER, 'emberdoor-dev:appsec-reviewer', WRITER, 'other:thing'].map((agent) => seat('seat-taken', agent))));
  const rooms = roomsOf(desks, (agent) => tradeOf(agent)?.department ?? null);
  assert.deepEqual(rooms.filter((room) => room.desks.length > 0).map(({ id, desks: [desk] }) => [id, desk.agent]), [['dev', DEVELOPER], ['security', 'emberdoor-dev:appsec-reviewer'], ['research', WRITER], ['others', 'other:thing']]);
  assert.equal(rooms.length, ROOMS.usual.length + 1, 'the usual rooms are there also when they are empty');
  assert.deepEqual(countsOf(desks), { working: 0, asking: 0, unknown: 0 });
  assert.equal(nameOf('emberdoor-dev:appsec-reviewer'), 'Appsec reviewer');
  assert.equal(nameOf(null), null);
});

const hold = (more = {}) => ({ folder: '/work/orders', taskId: TASK, phase: 'analysis', runId: 'r-1', since: at(0), state: 'running', ...more });

test('a document that nobody is named for is told, and no desk of that run says any more that there is none', () => {
  const unnamed = { handoff: { file: DOCUMENT, valid: true } };
  for (const isLate of [true, false]) for (const status of ['completed', 'failed']) {
    const tell = run('r-1');
    const end = () => tell('worker-ended', { ...who(), status });
    const places = after([tell('worker-started', starts('t-1', DEVELOPER)), ...(isLate ? [end(), tell('handoff', unnamed)] : [tell('handoff', unnamed), end()])]);
    const desk = one(places);
    assert.deepEqual([desk.unsure, desk.document, desk.state], [true, null, status === 'completed' ? 'ended' : 'stopped'], `${isLate} ${status}`);
    if (isLate) assert.deepEqual(shownOf(places).last, { kind: 'handoff', taskId: TASK, agent: null, unnamed: true, at: at(3), document: DOCUMENT, valid: true });
    const next = run('r-2', 20);
    const later = after([tell('run-ended', { ended: 'finished' }), next('ready'), next('worker-started', starts('t-1', WRITER))], places);
    assert.deepEqual(desksAt(later, 22).map(({ agent, unsure }) => [agent, unsure]), [[DEVELOPER, true], [WRITER, false]], 'and it stays so for that run only');
  }
  const tell = run('r-1');
  const refused = after([tell('worker-started', starts('t-1', DEVELOPER)), tell('worker-ended', { ...who(), status: 'completed' }), tell('handoff', { handoff: { file: DOCUMENT, valid: false } })]);
  assert.deepEqual([one(refused).unsure, shownOf(refused).last.valid], [false, false], 'one that is not valid is delivered by nobody');
});

test('when the app could not read what a run has kept, no desk of that run is said to have no document', () => {
  for (const status of ['completed', 'failed']) {
    const tell = run('r-1');
    const ended = after([tell('worker-started', starts('t-1', DEVELOPER)), tell('worker-ended', { ...who(), status })]);
    const over = (more) => one(after([tell('run-ended', { ended: 'finished', ...more })], ended));
    assert.deepEqual([one(ended).unread, over({ unread: true }).unread, over({}).unread], [false, true, false], status);
    const next = run('r-2', 20);
    const again = after([tell('run-ended', { ended: 'finished', unread: true }), next('ready'), next('worker-started', starts('t-1', DEVELOPER))], ended);
    assert.equal(one(again).unread, false, 'a new work begins without the doubt');
  }
});

test('a program that is held is there with its phase, and with whether an agent of its run is at work', () => {
  const tell = run('r-1');
  const agents = (places, more) => shownOf(places, [hold(more)]).programs.map((one) => one.agents);
  assert.deepEqual(shownOf(emptyPlaces(), [hold()]).programs, [{ taskId: TASK, phase: 'analysis', since: at(0), state: 'running', agents: 'none-yet' }], 'and neither its folder nor its run');
  const ready = after([tell('ready')]);
  const works = after([tell('worker-started', starts('t-1', DEVELOPER))], ready);
  const ended = after([tell('worker-ended', { ...who(), status: 'completed' })], works);
  assert.deepEqual([ready, works, ended].map((places) => agents(places)[0]), ['none-yet', 'some', 'none-now']);
  assert.deepEqual(agents(works, { runId: 'r-2' }), ['none-now'], 'who works in another run is not of this one, and has a desk all the same');
  assert.deepEqual(agents(after([seat('seat-taken', WRITER)])), ['none-now'], 'and so has who was brought into the team');
  assert.deepEqual(agents(after([seat('seat-taken', WRITER), freed(WRITER, 1)])), ['none-yet']);
  assert.deepEqual(shownOf(works, [hold({ taskId: null, phase: null, since: null, folder: null, state: 'may-still-run' })]).programs, [{ taskId: null, phase: null, since: null, state: 'may-still-run', agents: 'none-yet' }]);
});

test('a question that no desk shows is there on its own, until it is answered', () => {
  const tell = run('r-1');
  const asks = (id, more = {}) => ({ question: { id, about: 'permission' }, ...more });
  const up = after([tell('worker-started', starts('t-1', DEVELOPER)), tell('question', asks('q-1')), tell('question', asks('q-2', who())), tell('question', asks('q-3', who('t-9')))]);
  assert.deepEqual(shownOf(up).asks, [{ taskId: TASK }, { taskId: TASK }], 'without a worker, and of one that nobody heard begin');
  assert.deepEqual(shownOf(after([tell('question-closed', asks('q-1')), tell('question-closed', asks('q-3'))], up)).asks, []);
});
