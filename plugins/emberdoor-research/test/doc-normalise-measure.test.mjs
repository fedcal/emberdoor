/** "No content lost" is judged on the bytes and the code, not on what a converter says (findings H3, H4). */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { bytes, cleanup, exists, planAndApply, project, read } from './normalise-helpers.mjs';
import { emphasisIn } from '../skills/docs-site/scripts/lib/doc-emphasis.mjs';
import { CONVERTERS, attempt, lossOf, restyleHeadings } from '../skills/docs-site/scripts/lib/doc-convert.mjs';

after(cleanup);

test('inline code keeps every character, a link written inside it included', () => {
  const root = project({ 'guide.rst': 'G\n=\n\ntext\n', 'a.md': '# A\n\nWrite `[b](guide.rst)` and follow [b](guide.rst).\n', 'b.md': '# B\n' });
  planAndApply(root);
  assert.equal(read(root, 'a.md').includes('`[b](guide.rst)`'), true, read(root, 'a.md'));
  const got = CONVERTERS.restructuredtext('run ``a b``\n');
  assert.match(lossOf('run ``a b``\n', { ...got, text: got.text.replace('a b', 'a  b') }, 'restructuredtext').what, /inline code/);
});

test('CRLF stays CRLF, code blocks included, and mixed line ends leave the file as it is', () => {
  const rst = 'T\r\n=\r\n\r\nRun::\r\n\r\n  a\r\n  b\r\n';
  const root = project({ 'c.rst': rst, 'm.rst': 'T\n=\n\r\nmixed\n' });
  const { plan } = planAndApply(root);
  assert.equal(bytes(root, 'c.md').toString(), '# T\r\n\r\nRun:\r\n\r\n```\r\na\r\nb\r\n```\r\n');
  assert.match(plan.out, /left +m\.rst .*line ends/);
  assert.ok(exists(root, 'm.rst'));
  const got = CONVERTERS.restructuredtext('x\n');
  assert.match(lossOf('x\r\n', got, 'restructuredtext').what, /line ends/);
});

test('a converter that claims a word of the text as markup is not believed', () => {
  const source = 'keep this word\n';
  const lie = { text: 'keep word\n', consumed: [{ line: 1, words: ['this'] }] };
  assert.match(lossOf(source, lie, 'restructuredtext').what, /"this"/);
  const image = '.. image:: a.png\n';
  assert.equal(lossOf(image, CONVERTERS.restructuredtext(image), 'restructuredtext'), null);
});

test('a reference or footnote definition before a line of dashes is not turned into a heading', () => {
  for (const source of ['[ref]: http://x.invalid/a\n---\n', '[^1]: a note\n---\n', '    code\n---\n', '1. item\n---\n', '<div>\n---\n']) {
    const got = attempt(() => ({ text: restyleHeadings(source, 'atx') }));
    assert.ok(got.outside || got.text === source, JSON.stringify([source, got.text]));
  }
});

test('a sign or a number that changed is a loss, also when every word is there', () => {
  const lost = (rst, md, format = 'restructuredtext') => lossOf(`${rst}\n`, { text: `${md}\n`, consumed: [] }, format);
  for (const [from, to] of [['≤ 3, not −5', '≥ 3; not 5'], ['keep −5', 'keep 5'], ['keep -5', 'keep 5'], ['w < 3', 'w > 3'], ['w <= 3', 'w < 3'], ['about 3.5 m', 'about 3,5 m'],
    ['1.000', '1 000'], ['10 %', '10 ‰'], ['5 €', '5 $'], ['± 2', '2'], ['a → b', 'a ← b'], ['a ≠ b', 'a = b']]) {
    assert.match(lost(from, to)?.what ?? 'null', /sign|number/, `${from} | ${to}`);
    assert.equal(lost(from, from), null, from);
  }
  for (const [from, to] of [['5 - 3', '5 + 3'], ['5 - 3', '5 3'], ['5-3', '5+3'], ['a - b', 'a + b'], ['a < b', 'a > b'], ['a <= b', 'a < b'], ['a != b', 'a == b'], ['a!=b', 'a==b'], ['a !== b', 'a != b'], ['a = b', 'a == b'], ['a=b', 'a b'], ['x += 1', 'x -= 1'],
    ['-.5', '.5'], ['.5 m', '5 m'], ['+.5', '-.5'], ['a / b', 'a + b'], ['a => b', 'a <= b'], ['a -> b', 'a <- b'], ['a && b', 'a b'], ['!a', 'a'], ['a := b', 'a = b'], ['(a) - (b)', '(a) + (b)'], ['a + b', 'a b'], ['a+b', 'a b'], ['x ~ 3', 'x 3'], ['a % b', 'a b'], ['2 ^ 3', '2 3'], ['a >> b', 'a << b'], ['a & b', 'a b']]) {
    assert.match(lost(from, to)?.what ?? 'null', /sign|number/, `${from} | ${to}`);
    assert.equal(lost(from, from), null, from);
  }
  assert.equal(lost('T\n=\n\n* 3 a\n* -4 b\n', '# T\n\n- 3 a\n- -4 b\n'), null, 'marks of a list or a title are not signs');
  assert.equal(lossOf('T\n=\n\na\n\n   at most 3.5\n', { text: '# T\n\na\n\n> at most 3.5\n', consumed: [] }, 'restructuredtext'), null, 'nor is the mark of a quote');
});

test('the marks of a long line are paired in a time that grows with its length', () => {
  const cost = (n) => Math.min(...[1, 2, 3].map(() => {
    const from = process.cpuUsage();
    for (const one of ['*a ', 'a** ', '*a_ ', 'a*b ', 'a***b_c ', '**a *b_ ']) emphasisIn(one.repeat(n));
    const used = process.cpuUsage(from);
    return used.user + used.system;
  }));
  cost(2000);
  const ratio = cost(32000) / cost(4000);
  assert.ok(ratio < 24, `eight times the length costs ${ratio.toFixed(1)} times as much`);
});
