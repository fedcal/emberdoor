/** Text of others as a report may show it: one line, nothing hidden, nothing redrawn, bounded. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { visibleLine, printJson } from '../lib/printable.mjs';

test('a line break or a control character is shown, never obeyed', () => {
  assert.equal(visibleLine('a\nresult 0: passed'), 'a\\nresult 0: passed');
  assert.equal(visibleLine('a\r\n\tb'), 'a\\r\\n\\tb');
  assert.equal(visibleLine('\x1b[8mhidden'), '\\u{1b}[8mhidden');
  // C1 controls, line separators, direction marks, zero-width characters and half a character.
  assert.equal(visibleLine('\u009b\u0085\u2028\u2029\u202e\u200b\ud800'), '\\u{9b}\\u{85}\\u{2028}\\u{2029}\\u{202e}\\u{200b}\\u{d800}');
});

test('a letter that shows as an empty space is written out', () => {
  // Hangul fillers and the empty Braille pattern: no terminal shows them, and they are neither spaces nor controls.
  assert.equal(visibleLine('a\u3164\u2800\uffa0\u115f\u1160b'), 'a\\u{3164}\\u{2800}\\u{ffa0}\\u{115f}\\u{1160}b');
  assert.equal(printJson('\u3164\u2800'), '"\\u3164\\u2800"');
});

test('ordinary text is left as it is', () => {
  for (const s of ['  Città "x" – 12.000 €, 日本語, 👍', 'C:\\new\\table', '']) assert.equal(visibleLine(s), s);
});

test('the joiner inside an emoji stays, and nowhere else', () => {
  for (const s of ['👩‍💻', '👩🏽‍💻', '🏳️‍🌈', '👨‍👩‍👧']) { assert.match(s, /\u200d/); assert.equal(visibleLine(`by ${s}`), `by ${s}`); }
  for (const s of ['a\u200db', '👩\u200d', '\u200d👩', '👩\u200db', '👩\u200d\u200d💻', '1\u200d2']) assert.doesNotMatch(visibleLine(s), /\u200d/, JSON.stringify(s));
});

test('a run of spaces cannot push text to the start of the next row of a terminal', () => {
  assert.equal(visibleLine(`x${' '.repeat(200)}result 0`), 'x  result 0');
  assert.equal(visibleLine(`x${'\u00a0\u3000'.repeat(100)}result 0`), 'x  result 0');
});

test('a long text is cut in the middle, so that what the check says after it stays', () => {
  const s = visibleLine(`category "${'x'.repeat(5000)}": 2 tickets and no article`);
  assert.equal(s.length, 1000);
  assert.match(s, /^category "x+ … x+": 2 tickets and no article$/);
  assert.equal(visibleLine('x'.repeat(1000)).length, 1000);
  assert.ok(visibleLine('\n'.repeat(5000)).length <= 1000, 'measured after the characters are written out');
});

test('a value that is not a text is written as one', () => {
  assert.deepEqual([visibleLine(undefined), visibleLine(null), visibleLine(3)], ['undefined', 'null', '3']);
});

test('JSON holds the same values, with the unsafe characters written as escapes', () => {
  const value = { 'k\u202e': 'a\n\x1b\u009b\u2028\u{e0041}é👍' };
  const text = printJson(value);
  assert.deepEqual(JSON.parse(text), value);
  assert.doesNotMatch(text.replaceAll('\n', ''), /[\p{Cc}\p{Cf}\u2028\u2029]/u);
  assert.match(text, /é👍/);
});
