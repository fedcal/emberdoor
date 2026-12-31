/** Which file a word of a record means: certain only when one path fits, else possible with every path named. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { project, graph, stored } from './helpers.mjs';

const ask = (root, ...args) => graph(root, args[0], ...args.slice(1), '--live');
const adr = (body) => ({ 'packages/a/docs/adr/0001-x.md': `# 1. X\n${body}\n` });
/** The lines of one record in an answer. */
const said = (r, doc = '0001-x.md') => r.lines.filter((l) => l.includes(doc) && /constrains|references/.test(l));

test('a path that is in the package of the record and at the top of the tree is possible, with both named', () => {
  const root = project({ ...adr('See `src/pay.mjs`.'), 'src/pay.mjs': '', 'packages/a/src/pay.mjs': '', 'packages/a/package.json': '{}' });
  for (const file of ['src/pay.mjs', 'packages/a/src/pay.mjs']) {
    for (const question of ['impact', 'show']) {
      const r = ask(root, question, file);
      const lines = said(r);
      assert.equal(lines.length, 1, r.text);
      assert.match(lines[0], /packages\/a\/docs\/adr\/0001-x\.md:2 .*constrains.*\[possible: `src\/pay\.mjs` could be packages\/a\/src\/pay\.mjs or src\/pay\.mjs\]/);
      assert.doesNotMatch(r.text, /no use of/);
    }
    assert.equal(ask(root, 'impact', file).code, 2, 'nothing certain was found');
  }
  graph(root, 'build');
  assert.equal(stored(root).edges.filter((e) => e.kind === 'constrains' || e.kind === 'references').length, 0);
});

test('a path that is only in the package of the record, or only at the top, is certain', () => {
  const own = project({ ...adr('See `src/pay.mjs`.'), 'packages/a/src/pay.mjs': '', 'packages/b/src/pay.mjs': '' });
  assert.match(said(ask(own, 'impact', 'packages/a/src/pay.mjs')).join(), /\[matched\]/);
  assert.equal(said(ask(own, 'impact', 'packages/b/src/pay.mjs')).length, 0);
  const top = project({ ...adr('See `src/pay.mjs` and [it](../../lib/b.mjs).'), 'src/pay.mjs': '', 'packages/a/lib/b.mjs': '', 'lib/b.mjs': '' });
  assert.match(said(ask(top, 'impact', 'src/pay.mjs')).join(), /\[matched\]/);
  assert.match(said(ask(top, 'impact', 'packages/a/lib/b.mjs')).join(), /\[matched\]/, 'a path from the folder of the record is one path');
});

test('a bare name that several files have is possible, and one that a single file has is certain', () => {
  const root = project({ ...adr('`index.mjs` and `only.mjs`'), 'index.mjs': '', 'packages/a/index.mjs': '', 'only.mjs': '' });
  assert.match(said(ask(root, 'impact', 'packages/a/index.mjs')).join(), /\[possible: `index\.mjs` could be index\.mjs or packages\/a\/index\.mjs\]/);
  assert.match(said(ask(root, 'impact', 'only.mjs')).join(), /\[matched\]/);
});

test('a folder that fits twice is possible for the files of both', () => {
  const root = project({ ...adr('All of `src/` is pure.'), 'src/a.mjs': '', 'packages/a/src/b.mjs': '' });
  for (const f of ['src/a.mjs', 'packages/a/src/b.mjs']) assert.match(said(ask(root, 'show', f)).join(), /\[possible: `src\/` could be packages\/a\/src or src\]/);
});

test('a word that is the end of a path is a possible link, counted and named, and impact on that file is not clean', () => {
  const root = project({ 'docs/adr/0001-x.md': '# 1. X\nThe gate `hooks/guard.mjs` asks.\n', 'plugins/core/hooks/guard.mjs': '', 'plugins/web/hooks/guard.mjs': '' });
  const r = ask(root, 'impact', 'plugins/web/hooks/guard.mjs');
  assert.equal(r.code, 2, r.text);
  assert.match(said(r).join(), /0001-x\.md:2 .*\[possible: `hooks\/guard\.mjs` could be plugins\/core\/hooks\/guard\.mjs or plugins\/web\/hooks\/guard\.mjs\]/);
  assert.doesNotMatch(r.text, /no use of/);
  graph(root, 'build');
  assert.match(graph(root, 'status').text, /^1 path\(s\) that records name have no certain file/m);
  assert.match(graph(root, 'report').text, /^docs\/adr\/0001-x\.md:2 {2}0001 {2}`hooks\/guard\.mjs` could be /m);
  const one = project({ 'docs/adr/0001-x.md': 'The gate `hooks/guard.mjs` asks.\n', 'plugins/core/hooks/guard.mjs': '' });
  assert.match(said(ask(one, 'impact', 'plugins/core/hooks/guard.mjs')).join(), /\[possible: `hooks\/guard\.mjs` is the end of its path\]/);
});

test('a pattern is expanded and shown, and is never cut at its star', () => {
  const root = project({
    'docs/adr/0001-x.md': '# 1. X\n`src/*.test.mjs`\n`lib/<name>/{a,b}.mjs`\n`${ROOT}/bin/go.mjs`\n**src/deep/b.mjs**\n',
    'src/a.test.mjs': '', 'src/deep/b.mjs': '', 'src/deep/c.mjs': '', 'lib/x/a.mjs': '', 'lib/x/c.mjs': '', 'tools/bin/go.mjs': '',
  });
  assert.match(said(ask(root, 'impact', 'src/a.test.mjs')).join(), /:2 .*\[possible: fits the pattern `src\/\*\.test\.mjs`\]/);
  assert.match(said(ask(root, 'impact', 'lib/x/a.mjs')).join(), /:3 .*\[possible: fits the pattern `lib\/<name>\/\{a,b\}\.mjs`\]/);
  assert.match(said(ask(root, 'impact', 'tools/bin/go.mjs')).join(), /:4 .*\[possible: fits the pattern `\$\{ROOT\}\/bin\/go\.mjs`\]/);
  assert.match(said(ask(root, 'impact', 'src/deep/b.mjs')).join(), /:5 .*\[matched\]/, 'stars of bold text are no pattern');
  for (const f of ['src/deep/c.mjs', 'lib/x/c.mjs']) assert.equal(said(ask(root, 'impact', f)).length, 0, f);
  graph(root, 'build');
  assert.equal(stored(root).edges.filter((e) => e.to.startsWith('directory:') && e.kind === 'constrains').length, 0);
});

test('a pattern that fits nothing is named as not followed, and one that fits many files is one line and no clean answer', () => {
  const many = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`test/f${i}.mjs`, '']));
  const root = project({ ...many, 'use.mjs': "import './test/f1.mjs';\n", 'docs/adr/0001-x.md': '# 1. X\n`test/*.mjs` and `gone/*.mjs`\n' });
  graph(root, 'build');
  const text = graph(root, 'report').text;
  assert.match(text, /0001-x\.md:2 {2}0001 {2}the pattern `gone\/\*\.mjs` fits no file/);
  assert.match(text, /0001-x\.md:2 {2}0001 {2}the pattern `test\/\*\.mjs` fits 60 files/);
  const alone = ask(root, 'impact', 'test/f0.mjs');
  assert.equal(alone.code, 2);
  assert.match(alone.text, /0001-x\.md:2 {2}names it with the pattern `test\/\*\.mjs`, which fits 60 files/);
  const used = ask(root, 'impact', 'test/f1.mjs');
  assert.equal(used.code, 0);
  assert.match(used.text, /note: 1 pattern\(s\) of records fit it and more than 50 files, such as `test\/\*\.mjs` \(docs\/adr\/0001-x\.md:2\)/);
});

test('a path with a space is one path, and its second half is never a certain file', () => {
  const there = project({ 'docs/adr/0001-x.md': '`src/my file.mjs`\n', 'src/my file.mjs': '', 'file.mjs': '' });
  assert.match(said(ask(there, 'impact', 'src/my file.mjs')).join(), /\[matched\]/);
  assert.equal(said(ask(there, 'impact', 'file.mjs')).length, 0);
  const gone = project({ 'docs/adr/0001-x.md': '`src/my file.mjs`\n', 'file.mjs': '' });
  assert.match(said(ask(gone, 'impact', 'file.mjs')).join(), /\[possible: `file\.mjs` may be part of the name `src\/my file\.mjs`\]/);
});

test('possible records are no imports', () => {
  const root = project({ 'docs/adr/0001-x.md': '`b/c.mjs`\n', 'a/b/c.mjs': '', 'u.mjs': "import './a/b/c.mjs';\n", 'a/d.mjs': '' });
  assert.doesNotMatch(ask(root, 'importers', 'a/b/c.mjs').text, /0001-x/);
  assert.equal(ask(root, 'impact', 'a/b/c.mjs').code, 0, 'a certain import was found');
});

test('what a decision says of its own status, and when a fact ends, is on every line that shows the record', () => {
  const doc = (n, head) => [`docs/adr/000${n}-d.md`, `${head}\nIn \`a.mjs\`.\n`];
  const fact = (id, expires) => [`.emberdoor/memory/facts/${id}.md`, `---\nid: ${id}\ntitle: Cents\nexpires: ${expires}\nlinks: [a.mjs]\n---\n`];
  const root = project({ 'a.mjs': '', ...Object.fromEntries([
    doc(1, '---\nstatus: superseded\n---\n# 1. One'), doc(2, '# 2. Two\n\n* **Status:** Rejected'), doc(3, '# 3. Three\n\n## Status\n\nAccepted'),
    doc(4, '# 4. Four'), doc(5, '# 5. Five\n\nStatus: not accepted yet'), doc(6, '# 6. Six\n\n- **Status:** accepted; the first rule is superseded by 7'),
    fact('fact-1', '2020-01-01'), fact('fact-2', '2999-01-01'), fact('fact-3', 'null'),
  ]) });
  const want = ['0001 One (superseded)', '0002 Two (rejected)', '0003 Three (accepted)', '0004 Four (status not read)', '0005 Five (status not read)',
    '0006 Six (accepted, and says superseded)', 'fact-1 Cents (expired 2020-01-01)', 'fact-2 Cents (until 2999-01-01)', 'fact-3 Cents'];
  graph(root, 'build');
  for (const text of [ask(root, 'impact', 'a.mjs').text, ask(root, 'show', 'a.mjs').text, graph(root, 'export', '--format', 'dot').text]) {
    for (const w of want) assert.ok(text.includes(w), `${w} in\n${text}`);
  }
  for (const id of ['0001 One', 'fact-1']) assert.match(graph(root, 'find', id).text, /superseded|expired/);
  assert.match(ask(root, 'impact', 'a.mjs', '--json').text, /0001 One \(superseded\)/);
  assert.match(ask(root, 'show', 'a.mjs', '--json').text, /0001 One \(superseded\)/);
  assert.equal(graph(root, 'build', '--check').code, 0, 'the stored graph does not depend on the day');
});

test('a decision that is not Markdown, and a line too long to read, are named', () => {
  const root = project({ 'docs/adr/0001-x.adoc': '= X\nIn src/a.mjs.\n', 'src/a.mjs': '', 'b.mjs': '', 'docs/adr/0002-y.md': `${'x '.repeat(3000)}\`b.mjs\`\n` });
  const r = ask(root, 'impact', 'src/a.mjs');
  assert.equal(r.code, 2);
  assert.match(r.text, /docs\/adr\/0001-x\.adoc:2 {2}names it, in a decision record that is not Markdown/);
  assert.match(ask(root, 'impact', 'b.mjs').text, /1 file\(s\) could not be read, or not to the end/);
});

test('a name with a comma, a semicolon, an equals sign, an apostrophe or a space gives no certain link to another file', () => {
  for (const name of ['src/a,b.mjs', 'src/a;b.mjs', 'src/a=b.mjs', "src/a'b.mjs", 'a,b.mjs', "it's b.mjs", 'my b.mjs', 'src/my new b.mjs']) {
    const doc = { 'docs/adr/0001-x.md': `# 1. X\nSee \`${name}\`.\n`, 'b.mjs': '' };
    const there = project({ ...doc, [name]: '' });
    assert.match(said(ask(there, 'impact', name)).join(), /\[matched\]/, `${name} is there`);
    assert.equal(said(ask(there, 'impact', 'b.mjs')).length, 0, `${name} is there, and is not b.mjs`);
    const gone = ask(project(doc), 'impact', 'b.mjs');
    assert.match(said(gone).join(), /\[possible: `b\.mjs` may be part of the name `/, `${name} is not there: ${gone.text}`);
    assert.equal(gone.code, 2);
  }
  const prose = ask(project({ 'docs/adr/0001-x.md': 'See my b.mjs for it.\n', 'b.mjs': '', 'my b.mjs': '' }), 'impact', 'b.mjs');
  assert.match(said(prose).join(), /\[possible: `b\.mjs` may be part of the name `my b\.mjs`\]/, 'without quotes, when a file of the longer name is there');
});

test('lists, options, quotes and commands still name their files for certain', () => {
  for (const text of ['a.mjs,b.mjs', '`a.mjs, b.mjs`', '`a.mjs b.mjs`', '`node --test b.mjs`', '`sh b.mjs`', '`--config=b.mjs`', '`--file b.mjs`', 'key="b.mjs"', "'b.mjs'", "b.mjs's rule", '(b.mjs)', 'we say b.mjs, then', '"links": ["a.mjs","b.mjs"]', 'a.mjs;b.mjs']) {
    const r = ask(project({ 'docs/adr/0001-x.md': `${text}\n`, 'a.mjs': '', 'b.mjs': '' }), 'impact', 'b.mjs');
    assert.match(said(r).join(), /\[matched\]/, `${text}\n${r.text}`);
  }
});

test('a set of characters and a group of names are patterns too', () => {
  const root = project({ 'docs/adr/0001-x.md': '`src/[ab].mjs`\n`lib/@(a|b).mjs`\n`app/[id]/page.tsx`\n`num/[0-3].mjs`\n', 'src/a.mjs': '', 'src/c.mjs': '', 'lib/b.mjs': '', 'lib/c.mjs': '', 'app/[id]/page.tsx': '', 'num/2.mjs': '', 'num/7.mjs': '' });
  for (const [f, shown] of [['src/a.mjs', 'src/[ab].mjs'], ['lib/b.mjs', 'lib/@(a|b).mjs'], ['num/2.mjs', 'num/[0-3].mjs']]) {
    const r = ask(root, 'impact', f);
    assert.equal(r.code, 2);
    assert.ok(said(r).join().includes(`[possible: fits the pattern \`${shown}\`]`), r.text);
  }
  assert.match(said(ask(root, 'impact', 'app/[id]/page.tsx')).join(), /\[matched\]/, 'a folder of that very name is that folder');
  for (const f of ['src/c.mjs', 'lib/c.mjs', 'num/7.mjs']) assert.equal(said(ask(root, 'impact', f)).length, 0, f);
});
