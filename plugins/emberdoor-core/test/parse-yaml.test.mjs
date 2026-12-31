import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parseYaml } from '../lib/parse/index.mjs';
import { fixture, assertCnm, plain } from './parse-helpers.mjs';

const expected = {
  name: 'emberdoor', version: 1.5, enabled: true, nothing: null, quoted: 'a: b # c',
  items: ['one', 'two', { key: 'v', other: 2 }],
  nested: { deep: { x: 1 } },
  same: ['a', 'b'],
};

describe('restricted YAML', () => {
  test('basic, CRLF, BOM fixtures agree', () => {
    for (const f of ['basic', 'crlf', 'bom']) assert.deepEqual(plain(parseYaml(fixture('yaml', `${f}.yaml`)).value), expected, f);
  });
  test('empty input is null', () => assert.equal(parseYaml(fixture('yaml', 'empty.yaml')).value, null));
  test('anchors, aliases, flow maps, tabs are could-not-measure', () => {
    assertCnm(parseYaml(fixture('yaml', 'malformed.yaml')), 'anchor-or-alias');
    assertCnm(parseYaml(fixture('yaml', 'flow.yaml')), 'flow-collection');
    assertCnm(parseYaml(fixture('yaml', 'tabs.yaml')), 'tab-indentation');
  });
  test('other unsupported constructs', () => {
    assertCnm(parseYaml('a: [1, 2]\n'), 'flow-collection');
    assertCnm(parseYaml('a: *x\n'), 'anchor-or-alias');
    assertCnm(parseYaml('a: !!str 1\n'), 'tag');
    assertCnm(parseYaml('a: |\n  text\n'), 'block-scalar');
    assertCnm(parseYaml('a: >\n  text\n'), 'block-scalar');
    assertCnm(parseYaml('<<: x\n'), 'merge-key');
    assertCnm(parseYaml('a: 1\na: 2\n'), 'duplicate-key');
    assertCnm(parseYaml('a: 1\n---\nb: 2\n'), 'multi-document');
    assertCnm(parseYaml('---\n---\na: 1\n'), 'multi-document');
    assertCnm(parseYaml('a: b: c\n'), 'nested-mapping');
    assertCnm(parseYaml('a: "x\n'), 'bad-quote');
    assertCnm(parseYaml("a: 'x\n"), 'bad-quote');
    assertCnm(parseYaml('a: "\\q"\n'), 'bad-quote');
    assertCnm(parseYaml('"a: 1\n'), 'bad-quote');
    assertCnm(parseYaml('just text\n'), 'bad-line');
    assertCnm(parseYaml('"a" b\n'), 'bad-line');
    assertCnm(parseYaml('&k: 1\n'), 'anchor-or-alias');
    assertCnm(parseYaml(null), 'invalid-input');
  });
  test('indentation errors', () => {
    assertCnm(parseYaml('a:\n    b: 1\n  c: 2\n'), 'bad-indentation');
    assertCnm(parseYaml('a: 1\n  b: 2\n'), 'bad-indentation');
    assertCnm(parseYaml('a: 1\nb: 2\n  - x\n'), 'bad-indentation');
    assertCnm(parseYaml('  a: 1\nb: 2\n'), 'bad-indentation');
  });
  test('scalars', () => {
    const r = plain(parseYaml("a: 'it''s'\nb: ~\nc: -3\nd: 0.5\ne: false\nf: 007\ng: http://x/y\n'k k': 1\n\"q\": 2\nh: v # note\n").value);
    assert.deepEqual(r, { a: "it's", b: null, c: -3, d: 0.5, e: false, f: '007', g: 'http://x/y', 'k k': 1, q: 2, h: 'v' });
  });
  test('lists: empty items, nested lists, quoted entries, trailing key', () => {
    const r = plain(parseYaml('l:\n  -\n    a: 1\n  - "q": 2\n    r: 3\n  - "plain"\n  - empty:\ne:\n').value);
    assert.deepEqual(r, { l: [{ a: 1 }, { q: 2, r: 3 }, 'plain', { empty: null }], e: null });
  });
  test('inline nested lists are rejected', () => assertCnm(parseYaml('- - x\n'), 'inline-nested-list'));
  test('a bare list, and a list item with trailing empty', () => {
    assert.deepEqual(plain(parseYaml('- a\n-\n').value), ['a', null]);
  });
  test('content after a root list of a different shape fails', () => {
    assertCnm(parseYaml('- a\nb: 1\n'), 'bad-indentation');
  });
  test('__proto__ is plain data', () => {
    const r = parseYaml('__proto__:\n  x: 1\n');
    assert.equal(Object.getPrototypeOf(r.value), null);
    assert.equal({}.x, undefined);
  });
});
