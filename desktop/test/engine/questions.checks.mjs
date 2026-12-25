/** What a question is about, which answers it takes, and what an answer changes. Run by test/unit/engine-events.test.mjs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LONGEST_QUESTION } from '../../src/core/engine/events.mjs';
import { LONGEST_STOP_MS } from '../../src/core/engine/port.mjs';
import { byNow, never, withProgram } from './by-hand.mjs';
import { ANALYST, ARCHITECT, CHOICE, PERMISSION, YES } from './runs.mjs';
import { ORDER } from './stand-in.mjs';

const asks = (id, about, worker = ANALYST) => ({ kind: 'question', worker, tool: 'Bash', question: { id, about } });
const LONGER = 10 * 60_000;
const taken = { answer: async () => 'taken', tell: async () => 'taken' };
const permission = (more) => ({ ...PERMISSION, ...more });
const line = (text, name = 'command') => ({ name, text });

/** A run where `about` was asked as `q-1`. */
async function asked(about, kind = about?.about ?? 'permission', program = taken) {
  const it = withProgram(program);
  await it.engine.start(ORDER);
  it.say(asks('q-1', kind), about);
  return it;
}
const refuses = (it, reply) => assert.rejects(it.engine.answer('q-1', reply), TypeError, JSON.stringify(reply));

test('what a question is about is told to who asks for it, as long as it is open, and never in an event', async () => {
  for (const about of [PERMISSION, CHOICE]) {
    const it = await asked(about);
    assert.deepEqual([await it.engine.question('q-1'), await it.engine.question('q-9'), await it.engine.question('__proto__')], [about, null, null]);
    assert.ok(Object.isFrozen(await it.engine.question('q-1')));
    assert.doesNotMatch(JSON.stringify([it.events, it.notes, it.room()]), /npm test|Which export/);
    const answer = it.engine.answer('q-1', YES[about.about]);
    assert.equal(await it.engine.question('q-1'), null, 'answered');
    assert.equal(await answer, 'taken');
  }
  const ways = [{ kind: 'question-closed', question: { id: 'q-1', about: 'permission' } }, { kind: 'worker-ended', worker: ANALYST, status: 'stopped' }, { kind: 'worker-started', worker: { ...ANALYST, run: 2 } }, { kind: 'run-ended', ended: 'finished' }];
  for (const news of ways) {
    const it = await asked(PERMISSION);
    it.say(news);
    assert.deepEqual([await it.engine.question('q-1'), await it.engine.answer('q-1', { allow: true })], [null, 'too-late'], news.kind);
  }
});

test('a listener can ask what a question is about while it hears of it, and each hand has its own answer', async () => {
  const it = withProgram(taken);
  const found = [];
  it.engine.subscribe(({ kind, question }) => { if (kind === 'question') found.push(it.engine.question(question.id)); });
  await it.engine.start(ORDER);
  it.say(asks('q-1', 'permission'), PERMISSION);
  it.say(asks('q-2', 'choice', ARCHITECT), CHOICE);
  assert.deepEqual(await Promise.all(found), [PERMISSION, CHOICE]);
  assert.equal(await it.engine.answer('q-2', YES.choice), 'taken');
  assert.deepEqual([await it.engine.question('q-1'), it.room().questions.map(({ id }) => id)], [PERMISSION, ['q-1']]);
});

test('hidden characters are shown as codes', async () => {
  const hidden = { '\u0000': '[U+0000]', '\n': '[U+000A]', '\u001b': '[U+001B]', '\u007f': '[U+007F]', '\u0085': '[U+0085]', '\u200b': '[U+200B]', '\u200d': '[U+200D]', '\u202e': '[U+202E]', '\u2066': '[U+2066]', '\u200f': '[U+200F]', '\u2028': '[U+2028]', '\u00ad': '[U+00AD]', '\ufeff': '[U+FEFF]', '\u3164': '[U+3164]', '\ufe0f': '[U+FE0F]', '\ud800': '[U+D800]', '\u{e0041}': '[U+E0041]' };
  for (const [one, code] of Object.entries(hidden)) {
    const shown = await (await asked(permission({ lines: [line(`rm${one} x`, `na${one}me`)] }))).engine.question('q-1');
    assert.deepEqual(shown, permission({ lines: [line(`rm${code} x`, `na${code}me`)] }));
    const [ask] = CHOICE.asks;
    const choice = { about: 'choice', asks: [{ ...ask, text: `a${one}`, options: [{ key: 'csv', label: `b${one}`, more: `c${one}` }] }] };
    const { asks: [read] } = await (await asked(choice)).engine.question('q-1');
    assert.deepEqual([read.text, read.options[0].label, read.options[0].more], [`a${code}`, `b${code}`, `c${code}`]);
  }
  const plain = permission({ lines: [line('città è 日本 "x" \\u{200b} 🙂 [a|b]')] });
  assert.deepEqual(await (await asked(plain)).engine.question('q-1'), plain, 'what can be seen stays as it is');
});

test('a question that was cut, or could not be read, takes only a no', async () => {
  const name = 'command'.length;
  const fits = permission({ lines: [line('x'.repeat(LONGEST_QUESTION - name))] });
  assert.equal(LONGEST_QUESTION, 20_000);
  assert.deepEqual(await (await asked(fits)).engine.question('q-1'), fits, 'all of it fits');
  const cut = [
    permission({ lines: [line('x'.repeat(LONGEST_QUESTION - name + 1))] }), permission({ lines: [line('x'.repeat(LONGEST_QUESTION * 50)), line('last')] }),
    permission({ lines: Array.from({ length: LONGEST_QUESTION * 2 }, () => line('', 'n')) }), permission({ lines: [line('\n'.repeat(LONGEST_QUESTION / 2))] }), permission({ whole: false }),
  ];
  for (const about of cut) {
    const it = await asked(about);
    const { whole, lines } = await it.engine.question('q-1');
    assert.equal(whole, false);
    assert.ok(lines.length > 0 && lines.map((one) => one.name + one.text).join('').length <= LONGEST_QUESTION);
    await refuses(it, { allow: true });
    assert.equal(await it.engine.answer('q-1', { allow: false }), 'taken');
  }
  for (const blank of ['', ' ', '\u00a0\u2003', '\u2800', ' \u2800 ']) {
    for (const lines of [[line(blank)], [line(blank), line(blank, 'folder')], [line('npm test'), line(blank, 'folder')]]) {
      const it = await asked(permission({ lines }));
      assert.deepEqual(await it.engine.question('q-1'), permission({ lines, whole: false }), 'a line that shows nothing was not shown');
      await refuses(it, { allow: true });
      assert.equal(await it.engine.answer('q-1', { allow: false }), 'taken');
    }
  }
  const unread = [permission({ lines: [line('x', ' ')] }), undefined, null, 'npm test', {}, CHOICE, permission({ lines: [] }), permission({ lines: 'npm test' }), permission({ lines: [{ name: 'command' }] }), permission({ lines: [line(7)] }), permission({ lines: [line('x', '')] }), permission({ whole: 'yes' }), permission({ tool: 'rm -rf /' }), permission({ input: 'x' })];
  for (const about of unread) {
    const it = await asked(about, 'permission');
    assert.deepEqual({ ...(await it.engine.question('q-1')), tool: 'Bash' }, permission({ lines: about?.whole === 'yes' ? PERMISSION.lines : [], whole: false }), JSON.stringify(about));
    assert.equal(it.room().questions.length, 1, 'the hand is up all the same');
    await refuses(it, { allow: true });
    assert.equal(await it.engine.answer('q-1', { allow: false }), 'taken');
  }
});

test('a choice that was cut or could not be read has nothing to choose, and takes only a no', async () => {
  const [ask, other] = CHOICE.asks;
  const wrong = [
    undefined, PERMISSION, { about: 'choice' }, { about: 'choice', asks: [] }, { about: 'choice', asks: [{ ...ask, options: [] }] }, { about: 'choice', asks: [ask, ask] }, { about: 'choice', asks: [{ ...ask, options: [ask.options[0], ask.options[0]] }] },
    { about: 'choice', asks: [{ ...ask, key: '__proto__' }] }, { about: 'choice', asks: [{ ...ask, several: 'no' }] }, { about: 'choice', asks: [{ ...ask, text: '' }] }, { about: 'choice', asks: [{ ...ask, options: [{ key: 'csv', label: '', more: '' }] }] }, { about: 'choice', asks: [{ ...ask, options: [{ key: 'csv', label: ' \u2800', more: '' }] }] },
    { about: 'choice', asks: [ask, { ...other, text: 'x'.repeat(LONGEST_QUESTION) }] },
  ];
  for (const about of wrong) {
    const it = await asked(about, 'choice');
    assert.deepEqual(await it.engine.question('q-1'), { about: 'choice', asks: [] }, JSON.stringify(about)?.slice(0, 200));
    for (const reply of [{ choices: {} }, { choices: { a: ['csv'] } }, YES.choice, { allow: true }]) await refuses(it, reply);
    assert.equal(await it.engine.answer('q-1', { allow: false }), 'taken');
  }
});

test('choices are the keys of options that were offered, for every question and no other', async () => {
  const given = [];
  const it = await asked(CHOICE, 'choice', { answer: async (...what) => { given.push(what); return 'taken'; } });
  const wrong = [{ a: 'csv', b: ['now'] }, { a: ['csv'] }, { a: ['csv'], b: ['now'], c: ['x'] }, { a: ['CSV'], b: ['now'] }, { a: [], b: ['now'] }, { a: ['csv', 'pdf'], b: ['now'] }, { a: ['csv'], b: ['now', 'now'] }, { a: ['csv'], b: [] }, { a: ['now'], b: ['csv'] }, { a: [['csv']], b: ['now'] }, null, []];
  for (const choices of wrong) await refuses(it, { choices });
  await refuses(it, { ...YES.choice, allow: true });
  await refuses(it, { allow: true });
  assert.equal(await it.engine.answer('q-1', YES.choice), 'taken');
  assert.deepEqual(given, [['q-1', YES.choice]], 'only what fits reaches the program');
});

test('an answer or a message that fails, or gets none in ten seconds, is not known, and the hand goes down', async () => {
  const fails = [async () => { throw new Error('x'); }, () => { throw new Error('x'); }, async () => 'maybe', async () => undefined, never];
  for (const [act, said, told] of [...fails.map((act) => [act, 'not-known', 'not-known']), [async () => 'taken', 'taken', 'taken'], [() => 'taken', 'taken', 'taken'], [async () => 'too-late', 'too-late', 'not-known'], [async () => 'over', 'not-known', 'over']]) {
    const it = await asked(PERMISSION, 'permission', { answer: act, tell: act });
    const answers = [it.engine.answer('q-1', { allow: true }), it.engine.tell('r-1', 'Go on')];
    await it.clock.advance(LONGEST_STOP_MS);
    assert.deepEqual([...(await Promise.all(answers.map(byNow))), it.room().questions], [said, told, []], String(act));
    assert.equal(await it.engine.tell('r-9', 'Go on'), 'over', 'there is no such run');
  }
});

test('a hand that goes down is not news of a worker: after a long silence it stays not known, however the answer went', async () => {
  for (const answer of [async () => 'taken', async () => 'too-late', async () => { throw new Error('x'); }]) {
    const it = await asked(PERMISSION, 'permission', { answer });
    const heardAt = it.room().workers[0].heardAt;
    await it.clock.advance(LONGER);
    assert.deepEqual([it.room().state, it.room().workers[0].state], ['asking', 'asking']);
    await it.engine.answer('q-1', { allow: true });
    assert.deepEqual([it.kinds().at(-1), it.room().state, it.room().workers[0].state, it.room().workers[0].heardAt], ['question-closed', 'not-known', 'not-known', heardAt]);
    it.say({ kind: 'worker-busy', worker: { id: ANALYST.id, run: 1 }, tool: 'Bash' });
    assert.deepEqual([it.room().state, it.room().workers[0].state], ['going', 'working'], 'until it is heard again');
  }
  const soon = await asked(PERMISSION);
  await soon.clock.advance(20_000);
  await soon.engine.answer('q-1', { allow: true });
  assert.equal(soon.room().workers[0].state, 'working', 'it was heard twenty seconds ago');
  await soon.clock.advance(40_000);
  assert.deepEqual([soon.kinds().at(-1), soon.events.at(-1).worker, soon.room().state, soon.room().workers[0].state], ['quiet', undefined, 'not-known', 'not-known'], 'a minute after its question, not after the answer');
  await soon.clock.advance(LONGER);
  assert.equal(soon.kinds().filter((kind) => kind === 'quiet').length, 1, 'and an answer does not make it be said again');
});

test('a question that was open when the phase was said to be completed leaves it open, and an answered one does not', async () => {
  const done = { kind: 'phase-ended', status: 'completed' };
  const endOf = async (...parts) => {
    let finish;
    const it = await asked(PERMISSION, 'permission', { answer: () => new Promise((resolve) => { finish = () => resolve('taken'); }) });
    let answer;
    for (const part of parts) {
      if (part === 'answer') { answer = it.engine.answer('q-1', { allow: true }); await byNow(answer); }
      else if (part === 'taken') { finish(); await answer; } else it.say(part);
    }
    it.say({ kind: 'run-ended', ended: 'finished' });
    await it.clock.advance(1);
    return [it.room().phase, it.room().cause];
  };
  const left = { kind: 'worker-ended', worker: { id: ANALYST.id, run: 1 }, status: 'completed' };
  const asksAll = { kind: 'question', question: { id: 'q-2', about: 'permission' } };
  assert.deepEqual(await endOf('answer', 'taken', left, done), ['completed', null]);
  assert.deepEqual(await endOf('answer', left, done, 'taken'), ['completed', null], 'the program was only slow to say that it took the answer');
  assert.deepEqual(await endOf(left, asksAll, done), ['not-known', 'work-not-over']);
  assert.deepEqual(await endOf(left, asksAll, done, { kind: 'question-closed', question: { id: 'q-2', about: 'permission' } }), ['not-known', 'work-not-over']);
});
