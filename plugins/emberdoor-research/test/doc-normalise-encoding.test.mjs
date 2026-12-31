/** A file that is not valid UTF-8 is never rewritten (review finding C1). */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { bytes, cleanup, planAndApply, project } from './normalise-helpers.mjs';

after(cleanup);

test('latin-1 and UTF-16 files are refused by name and keep their bytes, a .md included', () => {
  const rst = 'Title\n=====\n\ncaf\u00e9 costs \u00a3 5\n';
  const files = {
    'latin.rst': Buffer.from(rst, 'latin1'), 'latin.md': Buffer.from('Caf\u00e9\n====\n\ntext\n', 'latin1'),
    'le.rst': Buffer.from(`\ufeff${rst}`, 'utf16le'), 'be.rst': Buffer.from(`\ufeff${rst}`, 'utf16le').swap16(),
    'other.md': '# A\n', 'more.md': '# B\n', 'fine.rst': 'Fine\n====\n\nok\n',
  };
  const root = project(files);
  const { plan, apply } = planAndApply(root);
  for (const name of ['latin.rst', 'latin.md', 'le.rst', 'be.rst']) {
    assert.match(plan.out, new RegExp(`left +${name.replace('.', '\\.')} .*not UTF-8`), name);
    assert.deepEqual(bytes(root, name), Buffer.from(files[name]), name);
  }
  assert.equal(plan.code, 1);
  assert.equal(apply.code, 1, apply.all);
  assert.equal(bytes(root, 'fine.md').toString(), '# Fine\n\nok\n');
});

test('a byte order mark of UTF-8 is not dropped from a Markdown file', () => {
  const root = project({ 'a.md': '\ufeffA\n=\n\ntext\n', 'b.md': '# B\n', 'c.md': '# C\n' });
  planAndApply(root);
  assert.equal(bytes(root, 'a.md').toString(), '\ufeff# A\n\ntext\n');
});
