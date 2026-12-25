/** An analysis cut into the pieces that a person corrects one by one, and two versions of it put together (slice T7). */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { SECTIONS, touchesTable } from '../../src/core/tasks/analysis.mjs';
import { joined, partsOf, withPart, withPiece, writersOf } from '../../src/parts/analysis/pieces.mjs';
import { whole } from '../tasks/analysis-text.mjs';

const partOf = (text, id, language = 'en') => partsOf(text, language).find((part) => part.id === id);
const pieces = (words) => partOf(whole({ risks: words }), 'risks').pieces.map(({ kind, text }) => [kind, text]);

describe('the pieces of a part', () => {
  test('they are cut at the empty lines, and together they are all that is written', () => {
    assert.deepEqual(pieces('One.\nStill one.\n\n\nTwo.'), [['text', 'One.\nStill one.'], ['text', 'Two.']]);
    assert.deepEqual(partsOf(whole(), 'en').map(({ id }) => id), SECTIONS.map(({ id }) => id));
    assert.deepEqual(partOf(whole({ risks: '' }), 'risks').pieces, []);
  });

  test('a block of code, a comment and the rest of an item are one piece, whatever empty lines they have', () => {
    assert.deepEqual(pieces('```\na\n\nb\n```\n\nAfter.'), [['code', '```\na\n\nb\n```'], ['text', 'After.']]);
    assert.deepEqual(pieces('- One\n\n  more of one\n\nAfter.'), [['text', '- One\n\n  more of one'], ['text', 'After.']]);
    assert.deepEqual(pieces('<!-- a\n\nb -->\n\nAfter.'), [['text', '<!-- a\n\nb -->'], ['text', 'After.']]);
  });

  test('a title stands alone, and a table is known with its cells', () => {
    assert.deepEqual(pieces('### Small\nWords.'), [['heading', '### Small'], ['text', 'Words.']]);
    const { pieces: [title, table] } = partOf(whole({ changes: `### What it touches\n\n${touchesTable()}` }), 'changes');
    assert.deepEqual([title.kind, table.kind, table.columns.length, table.rows.length, table.rows[0].slice(0, 2)], ['heading', 'table', 4, 16, ['`code`', '`not-known`']]);
    const [first] = partOf(whole(), 'proofs').pieces;
    assert.deepEqual([first.kind, first.rows.length], ['table', 2]);
  });

  test('one that cannot be read has no parts', () => assert.equal(partsOf('x'.repeat(1024 * 1024 + 1), 'en'), null));
});

describe('a piece corrected by hand', () => {
  const text = whole({ risks: 'One.\n\nTwo.\n\nThree.' });
  test('only that piece changes', () => {
    assert.deepEqual(withPiece(text, 'en', 'risks:1', '\n Two, better.\n\nAnd more. \n'), { ok: true, text: whole({ risks: 'One.\n\n Two, better.\n\nAnd more.\n\nThree.' }) });
  });
  test('without words it goes away', () => {
    assert.deepEqual(withPiece(text, 'en', 'risks:1', ' \n'), { ok: true, text: whole({ risks: 'One.\n\nThree.' }) });
    assert.equal(partOf(withPiece(text, 'en', 'risks:2', '').text, 'risks').pieces.length, 2);
  });
  test('the ends of the lines stay as the file has them', () => {
    const windows = text.replaceAll('\n', '\r\n');
    assert.equal(withPiece(windows, 'en', 'risks:0', 'a\nb').text, windows.replace('One.', 'a\r\nb'));
  });
  test('what would change another part, or hide what follows, is refused', () => {
    for (const words of ['## Risks', '# Other', '## Goal\n\nx', '```', '<!-- a', 'a\n===']) assert.deepEqual(withPiece(text, 'en', 'risks:1', words), { ok: false, reason: 'breaks-parts' }, words);
  });
  test('a piece that is not there, or that is not corrected here, is refused', () => {
    for (const field of ['risks:9', 'other:0', 'proofs:0']) assert.equal(withPiece(text, 'en', field, 'x').reason, 'no-piece', field);
  });
  test('a part goes back as it was', () => {
    assert.deepEqual(withPart(withPiece(text, 'en', 'risks:1', 'Else.').text, text, 'en', 'risks'), { ok: true, text });
    assert.equal(withPart(text, whole({ risks: null }), 'en', 'risks').ok, false);
  });
});

describe('two versions put together', () => {
  const base = whole();
  test('what only one of the two changed is taken', () => {
    const found = joined({ language: 'en', base, mine: whole({ risks: 'Mine.' }), theirs: whole({ estimate: 'Theirs.' }) });
    assert.deepEqual(found, { text: whole({ risks: 'Mine.', estimate: 'Theirs.' }), changed: ['estimate'], conflicts: [] });
  });
  test('what both changed is shown twice, and nothing is chosen for the person', () => {
    const given = { language: 'en', base, mine: whole({ risks: 'Mine.' }), theirs: whole({ risks: 'Theirs.' }) };
    const { text, conflicts } = joined(given);
    assert.equal(text, null);
    assert.deepEqual(conflicts.map(({ id, mine, theirs }) => [id, mine.trim(), theirs.trim()]), [['risks', '## Risks\n\nMine.', '## Risks\n\nTheirs.']]);
    assert.equal(joined({ ...given, choices: { risks: 'mine' } }).text, whole({ risks: 'Mine.' }));
    assert.equal(joined({ ...given, choices: { risks: 'theirs' } }).text, whole({ risks: 'Theirs.' }));
  });
  test('the same change made by both is no disagreement', () => assert.deepEqual(joined({ language: 'en', base, mine: whole({ risks: 'Same.' }), theirs: whole({ risks: 'Same.' }) }).conflicts, []));
  test('when the parts are not the same ones, the two texts are shown whole', () => {
    const [mine, theirs] = [whole({ risks: 'Mine.' }), whole({ goal: null })];
    const { text, conflicts } = joined({ language: 'en', base, mine, theirs });
    assert.deepEqual([text, conflicts], [null, [{ id: 'all', mine, theirs }]]);
    assert.equal(joined({ language: 'en', base, mine, theirs, choices: { all: 'theirs' } }).text, theirs);
  });
});

test('each piece has the name of who wrote it as it is now', () => {
  const version = (number, by, text) => ({ number, by, text });
  const all = [version(1, 'Marta', whole({ risks: 'One.\n\nTwo.' })), version(2, 'Luca', whole({ risks: 'One.\n\nTwo, better.' })), version(3, 'Marta', whole({ risks: 'One.\n\nTwo, better.', goal: 'New.' }))];
  const writer = writersOf(all, 'en');
  assert.deepEqual([writer('risks', 'One.'), writer('risks', 'Two, better.'), writer('goal', 'New.'), writer('risks', 'Not kept yet.')], [{ by: 'Marta', number: 1 }, { by: 'Luca', number: 2 }, { by: 'Marta', number: 3 }, null]);
  // What is older than the versions that were looked at is not given to whoever wrote the first of them.
  assert.deepEqual(writersOf(all, 'en', 2)('risks', 'One.'), { by: null, number: null });
  assert.deepEqual(writersOf([version(1, 'Marta', null), all[1]], 'en')('risks', 'One.'), { by: 'Luca', number: 2 });
});
