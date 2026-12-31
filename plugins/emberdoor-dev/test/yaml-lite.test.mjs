/** The small YAML reader of the review packs: what it does not read it says, and never takes for absent (ROADMAP M104). */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { block, child, items, linesOf, unreadable } from '../scripts/shared/yaml-lite.mjs';

test('a document it can read is a map of plain keys, one to a line', () => {
  for (const text of ['', '# only a comment\n', '---\na: 1\nb-c:\n  - x\n', '\uFEFFa: 1\r\n"b c": 2\r\n', '%YAML 1.2\n---\na: [\n  x,\n]\nb:\n- y\n', '{}\n', 'a: 1\n...\n']) assert.equal(unreadable(text), null, text);
});

test('every other form is named, whatever it holds', () => {
  const forms = ['a: 1\rb: 1\n', 'a: 1\u2028b: 1\n', 'a: x\u0085b: 1\n', '# c\rb: 1\n', '{ a: 1 }\n', '{\n  a: 1\n}\n', '--- { a: 1 }\n', '--- {\n  a: 1 }\n', '--- a: 1\n', '--- !!map\na: 1\n', '&x\na: 1\n', '&x a: 1\n', '!!str a: 1\n', '*x : 1\n', '? a\n: 1\n', '<<: *x\n',
    '  a: 1\n', '"\\u0061": 1\n', '${A}: 1\n', 'a: 1\n---\nb: 1\n', 'a: 1\n...\nb: 1\n', '---\n%YAML 1.2\na: 1\n', 'a: 1\na: 2\n', '- a\n', '[a]\n', 'text\n'];
  for (const text of forms) assert.notEqual(unreadable(text), null, text);
});

test('the value of a key is read only when it is a plain map, a plain list or one plain value', () => {
  const under = (text) => child(block(linesOf(`top:${text}`), 'top', true), 'key');
  assert.deepEqual(items(under('\n  other: 1\n  key: [a, "b"]\n').found), ['a', 'b']);
  assert.deepEqual(under('\n  other:\n    key: 1\n'), { found: null });
  assert.deepEqual(under(' {}\n'), { found: null });
  for (const text of [' &a\n  other: 1\n', ' !!map\n  other: 1\n', ' *a\n', ' {\n  other: 1 }\n', ' { other: 1 }\n', '\n  <<: *a\n', '\n  ? key\n', '\n  "k\\u0065y": 1\n', '\n  !!str key: 1\n', '\n  { key: 1 }\n']) assert.equal(under(text), null, text);
  for (const text of [' *a', ' &a [x]', ' !!seq [x]', ' {x: 1}', ' |\n  x', ' [x', ' "a\\u0062"', '\n  - "a\\u0062"', '\n  - *a', ' [x, *a]', ' ~', '\n  - k: 1', '\n  - - a', '\n  - [x]']) assert.equal(items(block(linesOf(`key:${text}\n`), 'key', true)), null, text);
});
