/** What a question is about, which answers it takes, and what an answer changes. Run by test/unit/engine-events.test.mjs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LONGEST_QUESTION } from '../../src/core/engine/events.mjs';
import { LONGEST_STOP_MS } from '../../src/core/engine/port.mjs';
import { byNow, never, withProgram } from './by-hand.mjs';
import { ANALYST, ARCHITECT, CHOICE, PERMISSION, YES } from './runs.mjs';
import { agree, ORDER, print } from './stand-in.mjs';

const asks = (id, about, worker = ANALYST) => ({ kind: 'question', worker, tool: 'Bash', question: { id, about } });
const LONGER = 10 * 60_000;
const taken = { answer: async () => 'taken', tell: async () => 'taken' };
const permission = (more) => ({ ...PERMISSION, ...more });
const line = (text, name = 'command') => ({ name, text });
const [ASK, OTHER] = CHOICE.asks;
const choice = (...asked) => ({ ...CHOICE, asks: asked });
const withLabels = (...labels) => choice({ ...ASK, options: labels.map((label, i) => ({ key: `k${i}`, label, more: '' })) });

/** A run where `about` was asked as `q-1`. */
async function asked(about, { kind = about?.about ?? 'permission', program = taken, given = {}, news = asks('q-1', kind) } = {}) {
  const it = withProgram(program, given);
  await it.engine.start(ORDER);
  it.say(news, about);
  return it;
}
/** What is about, as a page reads it, without its print. */
const read = async (it, id = 'q-1') => { const { print: _, ...rest } = await it.engine.question(id); return rest; };
const refuses = (it, reply) => assert.rejects(it.engine.answer('q-1', reply), TypeError, JSON.stringify(reply));
/** Nothing but a no is taken, with the right print too, and the question stays open until then. */
async function onlyNo(it, why) {
  const { print: shown } = await it.engine.question('q-1');
  for (const reply of [{ allow: true, shown }, { ...YES.choice, shown }, { choices: {}, shown }, { choices: { a: ['k0'] }, shown }]) await refuses(it, reply);
  assert.equal(it.room().questions.length, 1, why);
  assert.equal(await it.engine.answer('q-1', { allow: false }), 'taken', why);
}

test('what a question is about is told to who asks for it, as long as it is open, and never in an event', async () => {
  for (const about of [PERMISSION, CHOICE]) {
    const it = await asked(about);
    assert.deepEqual([await read(it), await it.engine.question('q-9'), await it.engine.question('__proto__')], [about, null, null]);
    assert.ok(Object.isFrozen(await it.engine.question('q-1')));
    assert.doesNotMatch(JSON.stringify([it.events, it.notes, it.room()]), /npm test|Which export|[0-9a-f]{64}/);
    const { print: shown } = await it.engine.question('q-1');
    const answer = it.engine.answer('q-1', { ...YES[about.about], shown });
    assert.equal(await it.engine.question('q-1'), null, 'answered');
    assert.equal(await answer, 'taken');
  }
  const ways = [{ kind: 'question-closed', question: { id: 'q-1', about: 'permission' } }, { kind: 'worker-ended', worker: ANALYST, status: 'stopped' }, { kind: 'worker-started', worker: { ...ANALYST, run: 2 } }, { kind: 'run-ended', ended: 'finished' }];
  for (const news of ways) {
    const it = await asked(PERMISSION);
    it.say(news);
    assert.deepEqual([await it.engine.question('q-1'), await it.engine.answer('q-1', { allow: false })], [null, 'too-late'], news.kind);
  }
});

test('the print is the SHA-256 of the canonical JSON of the question with its id, as it is shown', async () => {
  const { print: made } = await (await asked(permission({ lines: [line('a\nb')] }))).engine.question('q-1');
  assert.equal(made, print('{"about":"permission","id":"q-1","lines":[{"name":"command","text":"a[U+000A]b"}],"tool":"Bash","whole":true}'));
  const one = await (await asked(CHOICE)).engine.question('q-1');
  const again = await (await asked({ asks: CHOICE.asks, whole: true, about: 'choice' })).engine.question('q-1');
  assert.equal(one.print, again.print, 'whatever the order of its fields');
  const it = await asked(PERMISSION);
  it.say(asks('q-2', 'permission'), PERMISSION);
  assert.notEqual((await it.engine.question('q-1')).print, (await it.engine.question('q-2')).print, 'the same text asked twice is two questions');
});

test('without a print that can be made only a no is taken', async () => {
  for (const wrong of [() => { throw new Error('x'); }, () => undefined, () => 'abc', async () => print('x')]) {
    const it = await asked(PERMISSION, { given: { print: wrong } });
    const { whole, print: made, lines } = await it.engine.question('q-1');
    assert.deepEqual([whole, made, lines, it.notes], [false, '', PERMISSION.lines, ['check-failed']]);
    await onlyNo(it);
  }
});

test('a yes counts only for a question that was read, and with the print of what was shown', async () => {
  for (const about of [PERMISSION, CHOICE]) {
    const yes = YES[about.about];
    const it = await asked(about);
    const { print: known } = await (await asked(about)).engine.question('q-1');
    await refuses(it, { ...yes, shown: known });
    const { print: shown } = await it.engine.question('q-1');
    assert.equal(shown, known, 'the very print that was refused, because nobody had read the question');
    it.say(asks('q-2', 'permission'), permission({ lines: [line('rm -rf build')] }));
    const { print: other } = await it.engine.question('q-2');
    for (const wrong of [yes, { ...yes, shown: other }, { ...yes, shown: shown.toUpperCase() }, { ...yes, shown: null }, { ...yes, shown, always: true }]) await refuses(it, wrong);
    assert.equal(await it.engine.answer('q-1', { ...yes, shown }), 'taken');
    const no = await asked(about);
    await refuses(no, { ...yes, shown });
    assert.equal(await no.engine.answer('q-1', { allow: false }), 'taken', 'a no needs nothing');
  }
});

test('a listener can ask what a question is about while it hears of it, and each hand has its own answer', async () => {
  const it = withProgram(taken);
  const found = [];
  it.engine.subscribe(({ kind, question }) => { if (kind === 'question') found.push(read(it, question.id)); });
  await it.engine.start(ORDER);
  it.say(asks('q-1', 'permission'), PERMISSION);
  it.say(asks('q-2', 'choice', ARCHITECT), CHOICE);
  assert.deepEqual(await Promise.all(found), [PERMISSION, CHOICE]);
  assert.equal(await agree(it.engine, 'q-2', YES.choice), 'taken');
  assert.deepEqual([await read(it), it.room().questions.map(({ id }) => id)], [PERMISSION, ['q-1']]);
});

test('hidden characters are shown as codes', async () => {
  const hidden = { '\u0000': '[U+0000]', '\n': '[U+000A]', '\u001b': '[U+001B]', '\u007f': '[U+007F]', '\u0085': '[U+0085]', '\u200b': '[U+200B]', '\u200d': '[U+200D]', '\u202e': '[U+202E]', '\u2066': '[U+2066]', '\u200f': '[U+200F]', '\u2028': '[U+2028]', '\u00ad': '[U+00AD]', '\ufeff': '[U+FEFF]', '\u3164': '[U+3164]', '\ufe0f': '[U+FE0F]', '\ud800': '[U+D800]', '\u{e0041}': '[U+E0041]' };
  for (const [one, code] of Object.entries(hidden)) {
    assert.deepEqual(await read(await asked(permission({ lines: [line(`rm${one} x`, `na${one}me`)] }))), permission({ lines: [line(`rm${code} x`, `na${code}me`)] }));
    const about = choice({ ...ASK, text: `a${one}`, options: [{ key: 'csv', label: `b${one}`, more: `c${one}` }] });
    const { whole, asks: [{ text, options: [{ label, more }] }] } = await read(await asked(about));
    assert.deepEqual([whole, text, label, more], [true, `a${code}`, `b${code}`, `c${code}`]);
  }
  const plain = permission({ lines: [line('città è 日本 "x" \\u{200b} 🙂 [a|b]')] });
  assert.deepEqual(await read(await asked(plain)), plain, 'what can be seen stays as it is');
});

test('a question that was cut shows what could be read, and takes only a no', async () => {
  assert.equal(LONGEST_QUESTION, 20_000);
  const most = LONGEST_QUESTION - 'command'.length;
  const fits = permission({ lines: [line('x'.repeat(most))] });
  assert.deepEqual(await read(await asked(fits)), fits, 'all of it fits');
  const long = 'x'.repeat(LONGEST_QUESTION);
  const cut = [
    permission({ lines: [line('x'.repeat(most + 1))] }), permission({ lines: [line('x'.repeat(LONGEST_QUESTION * 50)), line('last')] }), permission({ lines: Array.from({ length: LONGEST_QUESTION * 2 }, () => line('', 'n')) }),
    permission({ lines: [line('\n'.repeat(LONGEST_QUESTION / 2))] }), choice(ASK, { ...OTHER, text: long }), choice({ ...ASK, options: [...ASK.options, { key: 'x', label: 'Another', more: long }] }, OTHER), choice({ ...ASK, options: Array.from({ length: LONGEST_QUESTION * 2 }, (_, i) => ({ key: `k${i}`, label: 'n', more: '' })) }),
  ];
  for (const about of cut) {
    const it = await asked(about);
    const { whole, lines, asks: shown } = await read(it);
    assert.equal(whole, false);
    const texts = (lines ?? shown).flatMap(({ name = '', text, options = [] }) => [name, text, ...options.flatMap(({ label, more }) => [label, more])]);
    assert.ok(texts.length > 1 && texts.length <= LONGEST_QUESTION * 2 + 2 && texts.join('').length <= LONGEST_QUESTION);
    await onlyNo(it, JSON.stringify(about).slice(0, 80));
  }
  assert.equal((await read(await asked(cut[4]))).asks[0].text, ASK.text, 'the first is there');
  for (const about of [permission({ whole: false }), { ...CHOICE, whole: false }]) {
    const it = await asked(about);
    assert.deepEqual(await read(it), about, 'the adapter had cut it');
    await onlyNo(it);
  }
});

const BLANK = ['', ' ', '\u00a0\u2003', '\u2800', ' \u2800 ', '\u200b', '\n\t', '\u3164', '\u202e'];
test('a question with nothing to read takes only a no', async () => {
  for (const blank of BLANK) {
    for (const about of [permission({ lines: [line(blank)] }), permission({ lines: [line(blank), line(blank, 'folder')] }), choice({ ...ASK, text: blank }), choice(ASK, { ...OTHER, text: blank }), withLabels('One', blank)]) {
      const it = await asked(about);
      assert.equal((await read(it)).whole, false, JSON.stringify(about));
      await onlyNo(it, JSON.stringify(about));
    }
    const some = await asked(permission({ lines: [line('Edit the file', 'what'), line(blank, 'new text')] }));
    assert.equal((await read(some)).whole, true, 'one line to read is enough');
  }
  for (const [one, other] of [['One', 'One'], ['One', ' One '], ['One day', 'One  day'], ['One', 'O\u200bne'], ['One\u200b', 'One[U+200B]'], ['', '']]) await onlyNo(await asked(withLabels(one, other)), `${one}, ${other}`);
  const twice = await asked(choice(ASK, { ...ASK, key: 'c' }));
  assert.equal((await read(twice)).whole, true, 'the same label in two asks is not the same option');
});

test('a question that says something else than its event takes only a no', async () => {
  const news = (more) => ({ ...asks('q-1', 'permission'), ...more });
  const { tool: _, ...toolless } = asks('q-1', 'permission');
  for (const one of [news({ tool: 'Read' }), toolless]) {
    const it = await asked(PERMISSION, { news: one });
    assert.deepEqual(await read(it), permission({ whole: false }));
    await onlyNo(it);
  }
  for (const [about, kind] of [[CHOICE, 'permission'], [PERMISSION, 'choice']]) await onlyNo(await asked(about, { kind }), kind);
  const other = await asked(CHOICE, { news: { ...asks('q-1', 'choice'), tool: undefined } });
  assert.deepEqual(other.notes, ['news-refused'], 'a field without a value is no event');
});

test('a question that could not be read is up all the same, and takes only a no', async () => {
  const permissions = [undefined, null, 'npm test', {}, permission({ lines: [] }), permission({ lines: 'npm test' }), permission({ lines: [{ name: 'command' }] }), permission({ lines: [line('ls'), line(7)] }), permission({ whole: 'true' }), permission({ tool: 'rm -rf /' }), permission({ input: 'x' }), permission({ print: print('x') })];
  for (const about of permissions) {
    const it = await asked(about, { kind: 'permission' });
    assert.deepEqual(await read(it), permission({ lines: about?.whole === 'true' ? PERMISSION.lines : [], whole: false }), JSON.stringify(about));
    await onlyNo(it, JSON.stringify(about));
  }
  const { whole: _, ...unsaid } = CHOICE;
  const choices = [undefined, unsaid, choice(), choice({ ...ASK, options: [] }), choice(ASK, ASK), choice({ ...ASK, options: [ASK.options[0], ASK.options[0]] }), choice({ ...ASK, key: '__proto__' }), choice({ ...ASK, several: 'no' }), choice({ ...ASK, text: 7 }), choice({ ...ASK, options: [{ key: 'csv', label: 'CSV' }] })];
  for (const about of choices) {
    const it = await asked(about, { kind: 'choice' });
    assert.deepEqual(await read(it), { about: 'choice', asks: [], whole: false }, JSON.stringify(about));
    await onlyNo(it, JSON.stringify(about));
  }
});

test('choices are the keys of options that were offered, for every question and no other', async () => {
  const given = [];
  const it = await asked(CHOICE, { program: { answer: async (...what) => { given.push(what); return 'taken'; } } });
  const { print: shown } = await it.engine.question('q-1');
  const wrong = [{ a: 'csv', b: ['now'] }, { a: ['csv'] }, { a: ['csv'], b: ['now'], c: ['x'] }, { a: ['CSV'], b: ['now'] }, { a: [], b: ['now'] }, { a: ['csv', 'pdf'], b: ['now'] }, { a: ['csv'], b: ['now', 'now'] }, { a: ['csv'], b: [] }, { a: ['now'], b: ['csv'] }, { a: [['csv']], b: ['now'] }, null, []];
  for (const choices of wrong) await refuses(it, { choices, shown });
  await refuses(it, { ...YES.choice, shown, allow: true });
  await refuses(it, { allow: true, shown });
  assert.equal(await it.engine.answer('q-1', { ...YES.choice, shown }), 'taken');
  assert.deepEqual(given, [['q-1', { ...YES.choice, shown }]], 'only what fits reaches the program');
});

test('an answer or a message that fails, or gets none in ten seconds, is not known, and the hand goes down', async () => {
  const fails = [async () => { throw new Error('x'); }, () => { throw new Error('x'); }, async () => 'maybe', async () => undefined, never];
  for (const [act, said, told] of [...fails.map((act) => [act, 'not-known', 'not-known']), [async () => 'taken', 'taken', 'taken'], [() => 'taken', 'taken', 'taken'], [async () => 'too-late', 'too-late', 'not-known'], [async () => 'over', 'not-known', 'over']]) {
    const it = await asked(PERMISSION, { program: { answer: act, tell: act } });
    const answers = [agree(it.engine, 'q-1', YES.permission), it.engine.tell('r-1', 'Go on')];
    await it.clock.advance(1);
    if (act === never) assert.deepEqual([it.room().questions.length, await it.engine.question('q-1')], [1, null], 'the hand is still up, and nobody can answer twice');
    await it.clock.advance(LONGEST_STOP_MS);
    assert.deepEqual([...(await Promise.all(answers.map(byNow))), it.room().questions], [said, told, []], String(act));
    assert.equal(await it.engine.tell('r-9', 'Go on'), 'over', 'there is no such run');
  }
});

test('a hand that goes down is not news of a worker: after a long silence it stays not known, however the answer went', async () => {
  for (const answer of [async () => 'taken', async () => 'too-late', async () => { throw new Error('x'); }]) {
    const it = await asked(PERMISSION, { program: { answer } });
    const heardAt = it.room().workers[0].heardAt;
    await it.clock.advance(LONGER);
    assert.deepEqual([it.room().state, it.room().workers[0].state], ['asking', 'asking']);
    await agree(it.engine, 'q-1', YES.permission);
    assert.deepEqual([it.kinds().at(-1), it.room().state, it.room().workers[0].state, it.room().workers[0].heardAt], ['question-closed', 'not-known', 'not-known', heardAt]);
    it.say({ kind: 'worker-busy', worker: { id: ANALYST.id, run: 1 }, tool: 'Bash' });
    assert.deepEqual([it.room().state, it.room().workers[0].state], ['going', 'working'], 'until it is heard again');
  }
  const soon = await asked(PERMISSION);
  await soon.clock.advance(20_000);
  await agree(soon.engine, 'q-1', YES.permission);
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
    const it = await asked(PERMISSION, { program: { answer: () => new Promise((resolve) => { finish = () => resolve('taken'); }) } });
    let answer;
    for (const part of parts) {
      if (part === 'answer') { answer = agree(it.engine, 'q-1', YES.permission); await byNow(answer); }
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
