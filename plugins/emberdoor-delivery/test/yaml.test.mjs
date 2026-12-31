// The reader of pipeline files: what it cannot read has to be an error, never a file with nothing in it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { YamlError, readYaml } from '../lib/yaml.mjs';

test('it reads what pipeline files use', () => {
  const text = ['# head', 'on:', '  push: { branches: [main, "a b"] }', "name: 'it''s' # tail", 'jobs:', '  one:', '    if: ${{ a == \'x\' }}', '    needs: []', '    steps:', '      - run: |', '          a: b', '', '          # kept', '        id: x', '      - uses: o/r@abc # v1', '    n: 5', '    t: true', '    nothing:'].join('\n');
  assert.deepEqual(readYaml(text), {
    on: { push: { branches: ['main', 'a b'] } }, name: "it's",
    jobs: { one: { if: "${{ a == 'x' }}", needs: [], steps: [{ run: 'a: b\n\n# kept\n', id: 'x' }, { uses: 'o/r@abc' }], n: 5, t: true, nothing: null } },
  });
});

test('what it does not read is an error with its line: an anchor, an alias, a tag, a merge key, a key written twice, a tab, an open quote or list', () => {
  for (const text of ['a: &x 1', 'a: *x', 'a: !!str 1', '<<: 1\nb: *x', 'a: 1\na: 2', 'a:\n\tb: 1', 'a: "x', 'a: [1, 2', 'a: 1\n---\nb: 2']) {
    assert.throws(() => readYaml(text), (err) => err instanceof YamlError && err.line >= 1, text);
  }
});
