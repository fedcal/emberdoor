/** A file written by hand is changed only where it has to be: every other character stays. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JsonProblem, readText, removeAt, setAt, valueOf, withoutComments } from '../../src/core/json-text.mjs';

const value = (text) => valueOf(readText(text).root);
const problem = (text) => { try { readText(text); return null; } catch (error) { assert.ok(error instanceof JsonProblem, String(error)); return [error.code, error.line]; } };

const HAND = `// Payments, by the platform team
{
\t"schema": "tenant.v1", // do not change
\t"tenant": "pay",
\t/* two of them
\t   for now */
\t"environments": [
\t\t{ "id": "dev", "order": 1 },
\t\t{ "id": "live", "order": 2, "x-owner": "sre" }, // paged at night
\t],
\t"limits": {"modelUsdPerRun": 5.00}
}
`;

test('every value that JSON has is read as JSON.parse reads it', () => {
  for (const text of ['{}', '[]', ' [1, -0, 2.5e3, 1E-2] ', '{"a":{"b":[true,false,null,""]}}', '"\\u0041\\n\\"\\\\"', '{"__proto__":{"a":1},"constructor":2}', '\r\n{"a"\r\n:\r\n1}\r\n', '0', '{"😀":"è"}']) {
    assert.deepEqual(value(text), JSON.parse(text), text);
    assert.equal(readText(text).strict, true, text);
  }
  assert.deepEqual(value('\uFEFF{"a":1}'), { a: 1 }, 'a mark at the start is not a value');
});

test('comments and a comma at the end are read, and said', () => {
  const { comments, strict } = readText(HAND);
  assert.equal(strict, false);
  assert.deepEqual(comments.map(({ text, line }) => [text.split('\n')[0], line]), [['// Payments, by the platform team', 1], ['// do not change', 3], ['/* two of them', 5], ['// paged at night', 9]]);
  assert.deepEqual(value(HAND).environments[1], { id: 'live', order: 2, 'x-owner': 'sre' });
  assert.equal(readText('{"a":"// not a comment, /* nor this */"}').comments.length, 0);
  assert.equal(readText('[1,]').strict, false);
});

test('what is not JSON is refused, with the line and never the text', () => {
  for (const [text, code, line] of [
    ['', 'syntax', 1], ['{', 'syntax', 1], ['{\n"a": 1\n"b": 2}', 'syntax', 3], ['{"a":01}', 'syntax', 1], ['{a:1}', 'syntax', 1], ["{'a':1}", 'syntax', 1], ['{"a":1} x', 'syntax', 1], ['[,]', 'syntax', 1], ['{,}', 'syntax', 1], ['[1,,2]', 'syntax', 1],
    ['"a\nb"', 'syntax', 1], ['/* open', 'syntax', 1], ['{"a":+1}', 'syntax', 1], ['{"a":NaN}', 'syntax', 1], ['"\\x"', 'syntax', 1], ['{"a":1,\n\n"a":2}', 'twice', 3], ['{"a":1,"\\u0061":2}', 'twice', 1], ['['.repeat(100_000), 'syntax', 1],
  ]) assert.deepEqual(problem(text), [code, line], text.slice(0, 20));
});

test('a changed value changes its own characters only', () => {
  assert.equal(setAt(HAND, ['tenant'], 'cards'), HAND.replace('"pay"', '"cards"'));
  assert.equal(setAt(HAND, ['environments', 1, 'id'], 'eu "1"'), HAND.replace('"live"', '"eu \\"1\\""'));
  assert.equal(setAt(HAND, ['environments', 0, 'order'], 3), HAND.replace('"order": 1', '"order": 3'));
});

test('a new value goes after the others, written as they are', () => {
  assert.equal(setAt(HAND, ['environments', 0, 'url'], 'https://a.example'), HAND.replace('"order": 1 }', '"order": 1, "url": "https://a.example" }'));
  assert.equal(setAt(HAND, ['environments', 2], { id: 'x' }), HAND.replace('// paged at night\n', '// paged at night\n\t\t{ "id": "x" }\n'));
  assert.equal(setAt(HAND, ['chat', 'provider'], 'slack'), HAND.replace('5.00}\n', '5.00},\n\t"chat": {\n\t\t"provider": "slack"\n\t}\n'));
  assert.equal(setAt('{\r\n  "a": 1\r\n}\r\n', ['b'], [1]), '{\r\n  "a": 1,\r\n  "b": [\r\n    1\r\n  ]\r\n}\r\n');
  assert.equal(setAt('{\n  "a": 1 // one\n}', ['b'], 2), '{\n  "a": 1, // one\n  "b": 2\n}');
  assert.equal(setAt('{"a":1/* one */}', ['b'], 2), '{"a":1,/* one */ "b": 2}');
  assert.equal(setAt('{}', ['a', 'b'], 1), '{\n  "a": {\n    "b": 1\n  }\n}');
  assert.equal(setAt('{\n  // nothing yet\n}\n', ['a'], 1), '{\n  // nothing yet\n  "a": 1\n}\n');
});

test('a value taken out takes its comma and its line, and leaves the comments of the others', () => {
  assert.equal(removeAt(HAND, ['tenant']), HAND.replace('\t"tenant": "pay",\n', ''));
  assert.equal(removeAt(HAND, ['environments', 1]), HAND.replace('\t\t{ "id": "live", "order": 2, "x-owner": "sre" }, // paged at night\n', '\t\t// paged at night\n'));
  assert.equal(removeAt(HAND, ['environments', 1, 'x-owner']), HAND.replace(', "x-owner": "sre"', ''));
  assert.equal(removeAt(HAND, ['environments', 1, 'id']), HAND.replace('{ "id": "live", ', '{ '));
  assert.equal(removeAt('{\n  "a": 1, // one\n  "b": 2\n}', ['b']), '{\n  "a": 1 // one\n}');
  assert.equal(removeAt('{"a":1}', ['a']), '{}');
  assert.equal(removeAt(HAND, ['nothing', 'here']), HAND);
});

test('without its comments a file is one that every reader of JSON reads', () => {
  const { text, comments } = withoutComments(HAND);
  assert.deepEqual(JSON.parse(text), value(HAND));
  assert.equal(comments.length, 4);
  assert.match(text, /^\{\n\t"schema": "tenant\.v1",\n\t"tenant": "pay",\n\t"environments": \[/, 'and it has no empty lines where they were');
  assert.deepEqual(withoutComments('{"a": 1}'), { text: '{"a": 1}', comments: [] });
});

/** A small generator with a fixed start, so that a failure can be seen again. */
function random(seed) {
  let state = seed;
  const next = () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };
  return { below: (n) => Math.floor(next() * n), pick: (list) => list[Math.floor(next() * list.length)] };
}
function madeUp(rnd, depth = 0) {
  const kind = rnd.below(depth > 2 ? 3 : 5);
  if (kind === 3) return Array.from({ length: rnd.below(4) }, () => madeUp(rnd, depth + 1));
  if (kind === 4) return Object.fromEntries(Array.from({ length: rnd.below(4) }, () => [rnd.pick(['a', 'b', 'c', 'd e', '"q"', '//', 'ù']), madeUp(rnd, depth + 1)]));
  return [rnd.below(100), rnd.pick(['', 'x', '/* no */', '// no', 'a,b', '}]', '\n']), rnd.pick([true, null])][kind];
}
/** Writes a value as somebody might by hand: spaces, lines, comments and commas in odd places. */
function byHand(rnd, value, note) {
  const space = () => rnd.pick(['', ' ', '\n', '\n  ', '\t', () => ` /* ${note()} */ `, () => ` // ${note()}\n`]);
  const gap = () => { const s = space(); return typeof s === 'function' ? s() : s; };
  const list = (open, close, parts) => `${open}${gap()}${parts.map((p) => p + gap()).join(`,${gap()}`)}${parts.length > 0 && rnd.below(4) === 0 ? `,${gap()}` : ''}${close}`;
  if (Array.isArray(value)) return list('[', ']', value.map((v) => byHand(rnd, v, note)));
  if (value !== null && typeof value === 'object') return list('{', '}', Object.entries(value).map(([k, v]) => `${JSON.stringify(k)}${gap()}:${gap()}${byHand(rnd, v, note)}`));
  return JSON.stringify(value);
}
const places = (value, at = []) => [at, ...(value !== null && typeof value === 'object' ? Object.entries(value).flatMap(([k, v]) => places(v, [...at, Array.isArray(value) ? Number(k) : k])) : [])];
const change = (value, [first, ...rest], edit) => {
  const copy = Array.isArray(value) ? [...value] : { ...value };
  if (rest.length > 0) copy[first] = change(value[first], rest, edit);
  else edit(copy, first);
  return copy;
};

test('whatever the file and the change, the value is the expected one and no other comment goes away', () => {
  for (let seed = 1; seed <= 1500; seed += 1) {
    const rnd = random(seed);
    let count = 0;
    const start = { top: madeUp(rnd), more: madeUp(rnd) };
    const text = byHand(rnd, start, () => `note ${count += 1};`);
    const before = readText(text);
    assert.deepEqual(valueOf(before.root), start, `seed ${seed}`);
    const at = rnd.pick(places(start).filter((place) => place.length > 0));
    const member = at.reduce(({ node }, key) => node.members.find((m) => m.key === key), { node: before.root });
    const outside = (part) => before.comments.filter((c) => c.start < part.start || c.end > part.end).map((c) => c.text);
    const stay = { remove: outside(member), set: outside(member.node), add: outside({ start: 0, end: 0 }) };
    for (const [name, next, expected] of [
      ['remove', removeAt(text, at), change(start, at, (o, k) => { if (Array.isArray(o)) o.splice(k, 1); else delete o[k]; })],
      ['set', setAt(text, at, { new: ['x'] }), change(start, at, (o, k) => { o[k] = { new: ['x'] }; })],
      ['add', setAt(text, ['added', 'deep'], 'y'), { ...start, added: { deep: 'y' } }],
    ]) {
      const after = readText(next);
      assert.deepEqual(valueOf(after.root), expected, `seed ${seed}, ${name} ${at.join('.')}\n${text}\n---\n${next}`);
      const left = after.comments.map((c) => c.text);
      assert.deepEqual(stay[name].filter((c) => !left.includes(c)), [], `seed ${seed}, ${name}: a comment is gone`);
    }
    assert.deepEqual(JSON.parse(withoutComments(text).text), start, `seed ${seed}`);
  }
});
