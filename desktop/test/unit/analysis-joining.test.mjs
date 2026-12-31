/** Two people wrote at once: the conditions are joined one by one, and a number stays with the condition that had it in a version. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { skeletonOf } from '../../src/core/tasks/analysis.mjs';
import { formOf, withAct, withField } from '../../src/parts/analysis/forms.mjs';
import { joinedAnalyses } from '../../src/parts/analysis/joining.mjs';
import { whole } from '../tasks/analysis-text.mjs';

const put = (text, field, value) => { const next = withField(text, 'en', field, value); assert.equal(next.ok, true, next.reason); return next.text; };
/** One more condition with these words. */
const more = (text, what, earlier = [text]) => { const { text: next, id } = withAct(text, 'en', { do: 'add-condition', earlier }); return put(next, `condition:${id}:what`, what); };
const rowsOf = (text) => formOf(text, 'en').conditions.rows.map(({ id, what }) => [id, what]);
const FIRST = [['C1', 'The customer moves it'], ['C2', 'The old time is free again']];
const join = (base, mine, theirs, choices) => joinedAnalyses({ language: 'en', base, mine, theirs, versions: [base ?? '', theirs], choices });

describe('the conditions of two people', () => {
  test('two new ones with the same number both stay: the one of the version keeps it, and mine gets the next', () => {
    const { text, conflicts, changed, renumbered } = join(whole(), more(whole(), 'Mine'), more(whole(), 'Theirs'));
    assert.deepEqual([rowsOf(text), conflicts, changed, renumbered], [[...FIRST, ['C3', 'Theirs'], ['C4', 'Mine']], [], ['proofs'], [{ from: 'C3', to: 'C4' }]]);
  });

  test('the same words from both are one condition', () => {
    const both = more(whole(), 'The same');
    assert.deepEqual([rowsOf(join(whole(), both, both).text), join(whole(), both, both).renumbered], [[...FIRST, ['C3', 'The same']], []]);
  });

  test('a number that an earlier version had is not taken either', () => {
    const [mine, theirs] = [more(whole(), 'Mine'), whole({ risks: 'Theirs.' })];
    const { text, renumbered } = joinedAnalyses({ language: 'en', base: whole(), mine, theirs, versions: [whole(), more(more(whole(), 'Gone'), 'Gone too'), theirs] });
    assert.deepEqual([rowsOf(text).at(-1), renumbered], [['C5', 'Mine'], [{ from: 'C3', to: 'C5' }]]);
  });

  test('what only one of the two changed or took away is as that one left it', () => {
    const mine = put(whole(), 'condition:C1:code', 'My proof');
    const theirs = withAct(whole(), 'en', { do: 'drop-condition', which: 'C2' }).text;
    const { text, conflicts } = join(whole(), mine, theirs);
    assert.deepEqual([formOf(text, 'en').conditions.rows, conflicts], [[{ id: 'C1', what: 'The customer moves it', code: 'My proof', product: 'Move one from a message' }], []]);
  });

  test('where both changed the same one the person chooses, and the others of both stay whatever is chosen', () => {
    const mine = more(put(whole(), 'condition:C1:what', 'Mine of C1'), 'My new one');
    const theirs = more(put(whole(), 'condition:C1:what', 'Theirs of C1'), 'Their new one');
    const asked = join(whole(), mine, theirs);
    assert.deepEqual([asked.text, asked.conflicts.map(({ id }) => id)], [null, ['proofs']]);
    for (const [whose, words] of [['mine', 'Mine of C1'], ['theirs', 'Theirs of C1']]) {
      const { text } = join(whole(), mine, theirs, { proofs: whose });
      assert.deepEqual(rowsOf(text), [['C1', words], FIRST[1], ['C3', 'Their new one'], ['C4', 'My new one']], whose);
    }
  });
});

test('a new analysis is joined part by part with the first version of somebody else', () => {
  const blank = skeletonOf({ language: 'en', title: 'Move a booking' });
  const mine = more(put(put(blank, 'part:risks', 'My risks.'), 'touch:law:answer', 'yes'), 'Mine', []);
  const theirs = more(put(blank, 'part:goal', 'Their goal.'), 'Theirs', []);
  const { text, conflicts, renumbered } = join(null, mine, theirs);
  const { parts, touches } = formOf(text, 'en');
  const words = Object.fromEntries(parts.map((part) => [part.id, part.words]));
  assert.deepEqual([conflicts, words.risks, words.goal, touches.rows.law.answer, rowsOf(text), renumbered], [[], 'My risks.', 'Their goal.', 'yes', [['C1', 'Theirs'], ['C2', 'Mine']], [{ from: 'C1', to: 'C2' }]]);
});

test('conditions that a form cannot give back are one text, as before', () => {
  const [mine, theirs] = ['Mine', 'Theirs'].map((one) => whole({ proofs: `| Done | Code | Product |\n|---|---|---|\n| ${one} | a | b |` }));
  assert.deepEqual(join(whole(), mine, theirs).conflicts.map(({ id }) => id), ['proofs']);
});
