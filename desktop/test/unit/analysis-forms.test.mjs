/** An analysis written in a form (E-41 to E-45): every field is a place of the one document, and nothing else of it moves. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { AREAS, readAnalysis, SECTIONS, skeletonOf, touchesIn, touchesTable } from '../../src/core/tasks/analysis.mjs';
import { NOTHING_TO_SAY } from '../../src/core/tasks/analysis-phrases.mjs';
import { formOf, isBlank, withAct, withField } from '../../src/parts/analysis/forms.mjs';
import { CONDITIONS, whole } from '../tasks/analysis-text.mjs';

const blank = (language = 'en') => skeletonOf({ language, title: 'Move a booking' });
const partOf = (text, id, language = 'en') => formOf(text, language).parts.find((part) => part.id === id);
/** The text after each `[field, value]`, every one of which has to be taken. */
const filled = (text, language, ...changes) => changes.reduce((now, [field, value]) => {
  const next = withField(now, language, field, value);
  assert.equal(next.ok, true, `${field}: ${next.reason}`);
  return next.text;
}, text);
const reasonOf = (field, value, text = blank()) => withField(text, 'en', field, value).reason;
const gapsOf = (text, language = 'en') => readAnalysis(text, { language }).missing;

describe('the words of a part', () => {
  test('are put under its title, in either language, and are read again as they were typed', () => {
    const words = 'Two lines\nof it.\n\n- a list\n- of two\n\n### A small title\n\n```js\nmove(booking);\n```';
    for (const language of ['en', 'it']) {
      for (const { id } of SECTIONS.filter((one) => one.id !== 'proofs')) {
        const text = filled(blank(language), language, [`part:${id}`, words]);
        assert.equal(partOf(text, id, language).words, words, id);
        assert.deepEqual(formOf(text, language).parts.filter((part) => part.id !== id && part.words), [], `${id}: only there`);
        assert.equal(filled(text, language, [`part:${id}`, '']), blank(language), `${id}: and nothing is left when it is emptied`);
      }
    }
  });

  test('the table of what it touches stays where it is, under them', () => {
    const table = touchesTable({ law: { answer: 'yes', point: 'Risks' } });
    const text = filled(whole({ changes: `### What this task touches\n\n${table}` }), 'en', ['part:changes', 'The button is new.']);
    assert.match(text, /## What changes\n\nThe button is new\.\n\n### What this task touches\n\n<!-- emberdoor:touches -->\n/);
    assert.equal(touchesIn(text).touches.law.answer, 'yes');
  });

  test('what would become another part, hide one, or hold a sign that nobody sees is not put there, and says why', () => {
    for (const words of ['## Risks\n\nMany.', '# Notes', 'Risks\n---', '```\nnot closed']) assert.equal(reasonOf('part:goal', words, whole()), 'breaks-parts', words);
    // The reader of the app shows these as words, and a platform would hide all that comes after them.
    for (const words of ['<!-- not closed', 'Words <!-- not closed', '<pre>', '<script>\nx', '<details>\n\nMore.', '<style', '<textarea>']) assert.equal(reasonOf('part:goal', words, whole()), 'hides-rest', words);
    assert.equal(JSON.parse(JSON.stringify(withField(whole(), 'en', 'questions', JSON.stringify([{ ask: 'Why <!-- this?', answer: '' }])))).reason, 'hides-rest');
    for (const words of ['<!-- closed -->', '`<pre>` is a tag', '```\n<script>\n```', '<details>\n\nMore.\n\n</details>', 'a < b']) assert.equal(withField(whole(), 'en', 'part:goal', words).ok, true, words);
    assert.equal(reasonOf('part:goal', '<!-- emberdoor:touches -->'), 'breaks-parts', 'nor a second table');
    assert.equal(reasonOf('part:goal', 'pay\u202Eme'), 'hidden-signs');
    assert.equal(reasonOf('part:elsewhere', 'x'), 'no-piece');
    assert.equal(reasonOf('nothing', 'x'), 'no-piece');
  });

  test('a part that is not there is put in its place, and one that is there twice is left to the file', () => {
    const text = filled(whole({ risks: null, unknown: null }), 'en', ['part:unknown', 'Little.'], ['part:risks', 'One.']);
    assert.deepEqual(readAnalysis(text, { language: 'en' }).sections.toSorted((one, other) => one.from - other.from).map(({ id }) => id), SECTIONS.map(({ id }) => id));
    assert.deepEqual(gapsOf(text), []);
    const twice = `${whole()}\n## Risks\n\nAnother.\n`;
    assert.equal(partOf(twice, 'risks').words, null);
    assert.equal(reasonOf('part:risks', 'x', twice), 'in-file');
  });

  test('a file with the line ends of Windows keeps them', () => {
    const text = filled(whole().replaceAll('\n', '\r\n'), 'en', ['part:risks', 'One.\n\nTwo.']);
    assert.doesNotMatch(text, /(?<!\r)\n/);
    assert.equal(partOf(text, 'risks').words, 'One.\n\nTwo.');
  });

  test('"nothing to say" is a sentence of the document, and the part is written', () => {
    for (const language of ['en', 'it']) for (const [id, words] of Object.entries(NOTHING_TO_SAY[language])) {
      assert.ok(!gapsOf(filled(blank(language), language, [`part:${id}`, words]), language).includes(`section:${id}`), `${language} ${id}`);
    }
  });
});

describe('the conditions', () => {
  const add = (text, more = {}) => withAct(text, 'en', { do: 'add-condition', earlier: [], ...more });

  test('the app gives the number, and each field is one cell', () => {
    const one = add(blank());
    assert.deepEqual([one.ok, one.id], [true, 'C1']);
    assert.deepEqual(formOf(one.text, 'en').conditions, { state: 'rows', rows: [{ id: 'C1', what: '', code: '', product: '' }] });
    const text = filled(add(one.text).text, 'en', ['condition:C1:what', 'It is\nmoved | or not'], ['condition:C1:code', 'a test'], ['condition:C2:product', 'by hand']);
    assert.deepEqual(formOf(text, 'en').conditions.rows, [{ id: 'C1', what: 'It is moved | or not', code: 'a test', product: '' }, { id: 'C2', what: '', code: '', product: 'by hand' }]);
    assert.deepEqual(readAnalysis(text, { language: 'en' }).conditions.map(({ id, text: what }) => [id, what]), [['C1', 'It is moved | or not']]);
  });

  test('a number that any version had is never given again, also when its condition was taken away', () => {
    const dropped = withAct(whole(), 'en', { do: 'drop-condition', which: 'C2' });
    assert.deepEqual(formOf(dropped.text, 'en').conditions.rows.map(({ id }) => id), ['C1']);
    assert.equal(withAct(dropped.text, 'en', { do: 'add-condition', earlier: [whole()] }).id, 'C3');
    const most = whole({ proofs: CONDITIONS.replace('C2', 'C999') });
    assert.equal(withAct(dropped.text, 'en', { do: 'add-condition', earlier: [most] }).reason, 'no-number-left');
  });

  test('one that was taken away comes back with its number, in its place', () => {
    const { text } = withAct(whole(), 'en', { do: 'drop-condition', which: 'C1' });
    const back = withAct(text, 'en', { do: 'restore-condition', which: 'C1', base: whole() });
    assert.deepEqual(formOf(back.text, 'en').conditions, formOf(whole(), 'en').conditions);
    assert.equal(withAct(text, 'en', { do: 'restore-condition', which: 'C9', base: whole() }).reason, 'no-piece');
  });

  test('those of the platform come in as words: no link, no table, no mark, and without proofs', () => {
    const outside = ['The customer | moves it', '[here](https://evil.example) <b>now</b>\n## Risks', 'emberdoor:touches'];
    const { ok, text } = withAct(blank(), 'en', { do: 'take-conditions', earlier: [], outside });
    assert.equal(ok, true);
    const { conditions, sections } = readAnalysis(text, { language: 'en' });
    assert.deepEqual(conditions, [
      { id: 'C1', text: 'The customer | moves it', code: '', product: '' },
      { id: 'C2', text: '[here](https://evil.example) <b>now</b> ## Risks', code: '', product: '' },
      { id: 'C3', text: 'emberdoor touches', code: '', product: '' },
    ]);
    assert.equal(sections.length, 12);
    assert.equal(withAct(blank(), 'en', { do: 'take-conditions', earlier: [], outside: ['a\u202Eb'] }).reason, 'hidden-signs');
  });

  test('no words of a cell can end it, or give it another number', () => {
    for (const words of ['a\\|b', 'a\\\\|b', 'ends with \\', '`x|y`', '| | |', 'C9. Another', '**C9.** Another', 'emberdoor:touches', '<b', '- [ ] x']) {
      for (const field of ['condition:C1:what', 'condition:C1:code', 'touch:law:where']) {
        const { ok, text } = withField(whole({ changes: touchesTable() }), 'en', field, words);
        if (!ok) continue;
        const { conditions, touches } = formOf(text, 'en');
        assert.deepEqual([conditions.rows.map(({ id }) => id), touches.state, readAnalysis(text, { language: 'en' }).conditions.length], [['C1', 'C2'], 'rows', 2], `${field} ${words}`);
      }
    }
  });

  test('a table that a form could not give back whole is left to the file', () => {
    const table = (...rows) => whole({ proofs: `| Done | Code | Product |\n|---|---|---|\n${rows.join('\n')}` });
    for (const text of [table('| One | a | b |'), table('| C1. One | a | b | more |'), table('| C1. One | a | b |', '| C1. Two | a | b |'), whole({ proofs: `${CONDITIONS}\n\n${CONDITIONS.replaceAll('C', 'C1')}` }), whole({ proofs: `Words above\n${CONDITIONS}` })]) {
      assert.equal(formOf(text, 'en').conditions.state, 'in-file', text);
      assert.equal(withField(text, 'en', 'condition:C1:what', 'x').reason, 'in-file');
      assert.equal(withAct(text, 'en', { do: 'add-condition', earlier: [] }).reason, 'in-file');
    }
    assert.equal(formOf(table('| C1. One | a | b |'), 'en').conditions.state, 'rows', 'a number that is not in bold is a number');
  });
});

describe('the questions', () => {
  const asked = (...rows) => JSON.stringify(rows.map(([ask, answer = '']) => ({ ask, answer })));

  test('one without an answer is open, one with it is not, and both are read again as they were typed', () => {
    const rows = [['How many times?'], ['And the shop?', 'It gets a message.\n\nSaid by Marta.'], ['On two\nlines?', 'Yes']];
    const text = filled(blank(), 'en', ['questions', asked(...rows)]);
    assert.deepEqual(readAnalysis(text, { language: 'en' }).open, ['How many times?']);
    assert.deepEqual(formOf(text, 'en').questions, { state: 'rows', isNone: false, rows: rows.map(([ask, answer = '']) => ({ ask, answer })) });
  });

  test('an empty one is not written, and an answer to nothing is not thrown away', () => {
    assert.equal(filled(blank(), 'en', ['questions', asked(['  ', ''])]), blank());
    assert.equal(reasonOf('questions', asked(['', 'Yes, said by Marta'])), 'answer-to-nothing');
    for (const wrong of ['x', '{}', '[1]', '[{"ask":1,"answer":""}]']) assert.equal(reasonOf('questions', wrong), 'no-piece', wrong);
  });

  test('"there are none" is said in the document, and a question takes its place', () => {
    for (const language of ['en', 'it']) {
      const text = filled(blank(language), language, [`part:questions`, NOTHING_TO_SAY[language].questions]);
      assert.deepEqual(formOf(text, language).questions, { state: 'rows', isNone: true, rows: [] });
      assert.equal(formOf(filled(text, language, ['questions', asked(['Why?'])]), language).questions.isNone, false);
    }
  });

  test('those that are written in another way are corrected as text', () => {
    for (const questions of ['- [x] Does it count? Yes, said by Marta.', 'Does it count?', '1. One?', '- [ ] One?\n  - [ ] Two?']) {
      const text = whole({ questions });
      assert.equal(formOf(text, 'en').questions.state, 'text', questions);
      assert.equal(reasonOf('questions', asked(['Why?']), text), 'in-file');
      assert.equal(partOf(text, 'questions').words, questions);
    }
  });
});

describe('what the task touches', () => {
  test('sixteen rows, none answered, and the table is written from the answers', () => {
    const { state, rows } = formOf(blank(), 'en').touches;
    assert.deepEqual([state, Object.keys(rows), new Set(Object.values(rows).map(({ answer }) => answer))], ['rows', [...AREAS], new Set(['not-known'])]);
    const text = filled(blank(), 'en', ['touch:code:answer', 'yes'], ['touch:code:where', 'C1 | `src`'], ['touch:code:kinds', 'docker,angular'], ['touch:law:answer', 'no']);
    assert.deepEqual([touchesIn(text).touches.code, touchesIn(text).touches.law.answer], [{ answer: 'yes', point: 'C1 | `src`', kinds: ['docker', 'angular'] }, 'no']);
    assert.equal(text.split('\n').filter((line) => /^\| `/.test(line)).length, 16);
  });

  test('a no that says nothing of where somebody looked is still the answer that was pressed, and does not count', () => {
    const text = filled(blank(), 'en', ['touch:customer-data:answer', 'no']);
    const { rows, doubts } = formOf(text, 'en').touches;
    assert.deepEqual([rows['customer-data'].answer, doubts['customer-data'], touchesIn(text).touches['customer-data'].answer], ['no', 'no-without-a-place', 'not-known']);
    const apart = filled(text, 'en', ['touch:customer-data:where', 'src'], ['touch:new-personal-data:answer', 'yes']);
    assert.equal(formOf(apart, 'en').touches.doubts['customer-data'], 'people-data-disagree');
  });

  test('a no about the code has nothing that it is made with', () => {
    const text = filled(blank(), 'en', ['touch:code:answer', 'yes'], ['touch:code:kinds', 'docker'], ['touch:code:answer', 'no'], ['touch:code:where', 'docs']);
    assert.equal(touchesIn(text).touches.code.answer, 'no');
  });

  test('a place that says nothing, an answer and a kind that do not exist are not written', () => {
    assert.deepEqual([reasonOf('touch:law:where', '—'), reasonOf('touch:law:where', 'x'.repeat(1001)), reasonOf('touch:law:answer', 'maybe'), reasonOf('touch:sky:answer', 'yes'), reasonOf('touch:code:kinds', 'Two Words')], ['no-place', 'no-place', 'no-piece', 'no-piece', 'no-piece']);
  });

  test('a document without the table gets one, and a table that a form could not give back is left to the file', () => {
    const text = filled(whole(), 'en', ['touch:screens:answer', 'yes']);
    assert.match(text, /Something about changes\.\n\n### What this task touches\n\n<!-- emberdoor:touches -->/);
    assert.equal(partOf(text, 'changes').words, 'Something about changes.');
    const table = touchesTable();
    for (const other of [table.replace('`law`', '`sky`'), table.replace('| `law` | `not-known` |', '| `law` | `perhaps` |'), `${table}\n| \`law\` | \`no\` | | |`, `${table}\n\n${table}`, '<!-- emberdoor:touches -->\n\nLater.', table.replace('| `code` | `not-known` | |', '| `code` | `yes` | — |')]) {
      const strange = whole({ changes: `Words.\n\n${other}` });
      assert.equal(formOf(strange, 'en').touches.state, 'in-file', other);
      assert.equal(withField(strange, 'en', 'touch:law:answer', 'yes').reason, 'in-file');
    }
  });
});

test('a new one is blank until something is written or answered', () => {
  for (const language of ['en', 'it']) {
    assert.equal(isBlank(blank(language), language), true);
    assert.equal(isBlank(filled(blank(language), language, ['part:goal', 'x']), language), false);
    assert.equal(isBlank(filled(blank(language), language, ['touch:law:answer', 'yes']), language), false);
    assert.equal(isBlank(withAct(blank(language), language, { do: 'add-condition', earlier: [] }).text, language), false);
  }
});
