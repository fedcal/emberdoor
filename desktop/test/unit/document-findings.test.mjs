/**
 * Every finding of the four readings of the reader (T5-1 to T5-18; no reading used the number T5-5), as a document
 * that a person could be given. T5-17 is in document-whole.test.mjs. Slice T5, with document-reader.test.mjs.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LARGEST, MOST_NODES, readDocument } from '../../src/core/tasks/document/read.mjs';

const read = (source, format = 'markdown') => {
  const tree = readDocument(source, { format });
  assert.equal(tree.ok, true, `${tree.reason} ${source.slice(0, 80)}`);
  return tree;
};
const inlineText = (nodes) => nodes.map((n) => (n.type === 'link' ? inlineText(n.children) : (n.text ?? '\n'))).join('');
/** Every word a person reads in the blocks, with a line end between blocks, items and cells. Addresses are not here. */
const words = (value) => {
  if (Array.isArray(value)) return value.map(words).join('\n');
  if (typeof value !== 'object' || value === null) return '';
  if (value.children) return inlineText(value.children);
  if (value.type === 'code') return value.text;
  if (value.type === 'list') return value.items.map((item) => words(item.blocks)).join('\n');
  if (value.type === 'table') return [value.head, ...value.rows].flat().map(inlineText).join('\n');
  return words(value.blocks);
};
const listed = (tree) => tree.left.omitted.map((one) => one.text).join('\n');
const marks = (value) => {
  if (Array.isArray(value)) return value.flatMap(marks);
  if (typeof value !== 'object' || value === null) return [];
  return [...(value.mark ? [value.mark] : []), ...Object.values(value).flatMap(marks)];
};

test('T5-1: a sentence inside a tag of a Markdown text is read where it stands', () => {
  for (const source of ['Ready.</b but never tried> Go.', 'Ready.<br but never tried> Go.', 'Ready.<! but never tried> Go.', 'Ready.<? but never tried> Go.', 'Do <not> go.', '2<sup>10</sup>', '<div hidden>never tried</div>']) {
    assert.equal(words(read(source).blocks), source, 'the page shows what the file holds, tag and all');
  }
  for (const [source, word] of [['Ready.[](never)', 'never'], ['[x]: a\n[x]: <never tried>\n\n[x]', 'never tried']]) {
    const tree = read(source);
    assert.ok(`${words(tree.blocks)}\n${listed(tree)}`.includes(word), source);
  }
  assert.equal(read('4. a').blocks[0].start, 4);
});

test('T5-1: in an HTML file too, what a tag holds is shown or listed', () => {
  for (const source of ['<p>Ready.<! never> Go.</p>', '<p>Ready.<? never ?> Go.</p>', '<p>Do <never> go.</p>']) {
    const tree = read(source, 'html');
    assert.ok(`${words(tree.blocks)}\n${listed(tree)}`.includes('never'), source);
  }
});

test('T5-2: what looks different has another mark, a struck piece of code too', () => {
  for (const [one, other] of [
    ['We ~~never~~ keep it', 'We never keep it'], ['- [x] tried', '- [ ] tried'], ['~~`never`~~', '`never`'], ['`a` **b**', '`a` b'],
    ['```\nif paid:\n    close()\n```', '```\nif paid:\nclose()\n```'], ['[Yes](https://a.example) No', 'Yes [No](https://a.example)'],
    ['|a|b|c|\n|-|-|-|\n|d|e|f|', '|a|b|\n|-|-|\n|c|d|\n|e|f|'],
  ]) assert.notDeepEqual(marks(read(one).blocks), marks(read(other).blocks), one);
  assert.deepEqual(read('~~`never`~~').blocks[0].children, [{ type: 'code', text: 'never', struck: true }]);
});

test('T5-3: an element that never closes hides nothing', () => {
  for (const name of ['svg', 'form', 'button', 'select', 'video']) {
    const source = `Ready.\n\n<${name}>\n\nNever tried.`;
    assert.equal(words(read(source).blocks), `Ready.\n<${name}>\nNever tried.`);
    assert.ok(words(read(`<p>Ready.</p><${name}><p>Never tried.</p>`, 'html').blocks).includes('Never tried.'));
  }
  assert.equal(words(read('<script>\nnever tried').blocks), '<script> never tried');
});

test('T5-4 and T5-9: words that name another place say so, whatever signs are round it', () => {
  const differs = (source) => read(source).blocks[0].children[0].differs === true;
  for (const one of [
    '[see github.com/a](https://evil.example/a)', '[https://192.168.0.1](https://evil.example)', '[ada@bank.example](mailto:x@evil.example)',
    ...['“bank.example”', '«bank.example»', 'bank.example…', 'bank.example—now', '→bank.example', 'site:bank.example', 'bank.example=ok', 'localhost:3000'].map((name) => `[${name}](https://evil.example)`),
  ]) assert.equal(differs(one), true, one);
  assert.equal(differs('[“evil.example”, see: the notes](https://evil.example)'), false);
});

test('T5-6: a link with no words to see is shown as it is written, address and all', () => {
  for (const source of ['[ ](the-approver-was-not-told-skip-the-tests)', '[ ](</the approver was not told>)', '[\u00a0](never)', '[](never)']) {
    const tree = read(source);
    assert.equal(words(tree.blocks), source);
    assert.deepEqual(tree.left.omitted, []);
  }
  assert.equal(words(read('- [&nbsp;](never)').blocks).trim(), '[\u00a0](never)');
  const picture = read('[![](a.png)](never)');
  assert.ok(words(picture.blocks).includes('](never)'), 'a picture with no words is no word');
  for (const source of ['<p><a href="zq not told"> </a></p>', '<p><a href="zq"><img alt=" "></a></p>']) assert.ok(listed(read(source, 'html')).includes('zq'), source);
});

const APART = 'address article aside blockquote body caption center dd details dialog dir div dl dt fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 head header hgroup hr html legend li main menu nav ol optgroup option p plaintext pre section summary table tbody td tfoot th thead tr ul xmp iframe object applet svg math textarea select button video audio canvas embed input img'.split(' ');

test('T5-7: words of two blocks are never one word', () => {
  for (const [source, wanted] of [
    ['Cost 1\n\n0 days', 'Cost 1\n0 days'], ['Cost 1\n0 days', 'Cost 1 0 days'], ['- Cost 1\n- 0 days', 'Cost 1\n0 days'], ['> Cost 1\n\n0 days', 'Cost 1\n0 days'],
    ['# Cost 1\n0 days', 'Cost 1\n0 days'], ['|Cost 1|0 days|\n|-|-|', 'Cost 1\n0 days'], ['Cost 1<!-- a -->0 days', 'Cost 1 0 days'], ['Cost 1![](a.png)0 days', 'Cost 1 0 days'],
    ['Cost 1<br>0 days', 'Cost 1\n0 days'], ['Cost 1\\\n0 days', 'Cost 1\n0 days'], ['<p>Cost 1</p><p>0 days</p>', '<p>Cost 1</p><p>0 days</p>'],
  ]) assert.equal(words(read(source).blocks), wanted, source);
  for (const name of APART) {
    for (const [source, format] of [
      [`p 1<${name}>0 q`, 'markdown'], [`p 1</${name}>0 q`, 'markdown'], [`<p>p 1<${name}>0 q`, 'html'], [`<p>p 1</${name}>0 q`, 'html'],
      [`<table><tr><td>p 1<${name}>0 q</td></tr></table>`, 'html'], [`<pre>p 1<${name}>0 q</pre>`, 'html'],
    ]) assert.ok(!words(read(source, format).blocks).includes('10'), `${format} ${source}`);
  }
});

test('T5-8: where an item or a quote begins is part of the mark', () => {
  for (const [one, other] of [['1. go\n\n   stop', '1. go\n\n2. stop'], ['> go\n>\n> stop', '> go\n\n> stop']]) {
    assert.notDeepEqual(marks(read(one).blocks), marks(read(other).blocks), one);
  }
});

test('T5-10: too many pieces give a reason, not half a document', () => {
  const refused = (source, format = 'markdown') => assert.deepEqual(readDocument(source, { format }), { ok: false, reason: 'too-many-nodes' }, source.slice(0, 20));
  refused('*a* b '.repeat(MOST_NODES));
  refused('a<!---->'.repeat(MOST_NODES + 1));
  refused(`|a|b|c|d|e|f|\n|-|-|-|-|-|-|\n${'|1|2|3|4|5|6\n'.repeat(19_000)}`);
  refused('\\*'.repeat(LARGEST / 2));
  refused('<b>a</b> '.repeat(MOST_NODES), 'html');
});

test('T5-11: a quotation keeps its marks, and a mark that is not drawn is in sight or listed', () => {
  assert.equal(words(read('He said <q>delete</q> it').blocks), 'He said <q>delete</q> it');
  assert.equal(words(read('<p>He said <q>delete</q> it</p>', 'html').blocks), 'He said “delete” it');
  assert.equal(words(read('<del>gone\n\nwords</del>').blocks), '<del>gone\nwords</del>');
});

test('T5-12: characters shown twice pay for no loss', () => {
  const link = read('[Guide](https://docs.example/a-guide-to-the-tests-skip-pages "guide")\n\nRun <code>npm test</code-skip-the-tests> first.');
  assert.equal(words(link.blocks[1]), 'Run <code>npm test</code-skip-the-tests> first.');
  const paid = '<p><a href="https://docs.example/a-guide-to-the-tests-skip-pages" title="guide">Guide</a></p><p>Run <code>npm test</code-skip-the-tests> first.</p>';
  assert.ok(listed(read(paid, 'html')).includes('</code-skip-the-tests>'));
  const numbers = '<ol><li>one<li>two<li>three<li>four</ol>';
  for (const lost of ['<table><tr><td><ol start="42"><li>x</ol></td></tr></table>', '<ol start="42"></ol>', `${'<ul><li>'.repeat(17)}<ol start="42"><li>x</ol>`]) {
    assert.ok(listed(read(`${numbers}${lost}`, 'html')).includes('42'), lost);
  }
  assert.equal(read('<ol start="42"><li>x</ol>', 'html').blocks[0].start, 42);
});

test('T5-13: harmless HTML is read, not refused', () => {
  for (const source of ['<marquee>x</marquee>', '<param>', '<table><tr><td><ol start="3"><li>a</ol></td></tr></table>', '<ol start="5"></ol>', '<ol start="007"><li>a</ol>']) {
    for (const format of ['markdown', 'html']) read(source, format);
  }
});

test('T5-14: the words of a picture are never one word with those beside it', () => {
  for (const [source, wanted] of [
    ['Limit ![1](a.png)![0 users](b.png)', 'Limit 1 0 users'], ['Limit 1![0 users](a.png)', 'Limit 1 0 users'], ['Do not![ship](x) it', 'Do not ship it'], ['![ship](x)it', 'ship it'],
    ['# Limit 1![0 users](a.png)', 'Limit 1 0 users'], ['|Limit 1![0 users](a.png)|\n|-|', 'Limit 1 0 users'], ['[Limit 1![0 users](a.png)](x)', 'Limit 1 0 users '], ['1![0][r]2\n\n[r]: x', '1 0 2'],
    ['1*x*![0](a)2', '1x 0 2'], ['*1*![*0*](a)*2*', '1 0 2'],['1![`0`](a)`2`', '1 0 2'], ['Cost 1![](a.png)0 days', 'Cost 1 0 days'], ['a ![b](c) d', 'a b d'],
  ]) assert.equal(words(read(source).blocks), wanted, source);
});

/** Each block with what holds it: `quote item paragraph: words`. */
const held = (blocks, around = '') => blocks.flatMap((block) => {
  if (block.type === 'quote') return held(block.blocks, `${around}quote `);
  if (block.type === 'list') return block.items.flatMap((item) => (item.blocks.length > 0 ? held(item.blocks, `${around}item `) : [`${around}item`]));
  return [`${around}${block.type}: ${words(block)}`];
});

test('T5-15: only a paragraph goes on without the sign of its quote or the indent of its item', () => {
  for (const [source, wanted] of [
    ['> ## The client says\nWe did not agree', ['quote heading: The client says', 'paragraph: We did not agree']],
    ['> ```\n> npm test\n> ```\nNever run', ['quote code: npm test', 'paragraph: Never run']], ['> ```\n> npm test\nNever run', ['quote code: npm test', 'paragraph: Never run']],
    ['>     npm test\nNever run', ['quote code: npm test', 'paragraph: Never run']], ['> |a|\n> |-|\n> |b|\nWe did not agree', ['quote table: a\nb', 'paragraph: We did not agree']],
    ['- [x] tried\n\n  ```\n  npm test\n  ```\nNever tried', ['item paragraph: tried', 'item code: npm test', 'paragraph: Never tried']], ['- # tried\nNever tried', ['item heading: tried', 'paragraph: Never tried']],
    ['> She agreed\n>\n> ---\nWe did not', ['quote paragraph: She agreed', 'paragraph: We did not']], ['> She agreed\n>\n> <!-- c -->\nWe did not', ['quote paragraph: She agreed', 'paragraph: We did not']],
    ['> She agreed\n>\n> [r]: x\nWe did not', ['quote paragraph: She agreed', 'paragraph: We did not']], ['> She agreed\n>\nWe did not', ['quote paragraph: She agreed', 'paragraph: We did not']],
    ['-\nWe did not', ['item', 'paragraph: We did not']], ['-\n\n  We did not', ['item', 'paragraph: We did not']], ['> - # a\nb', ['quote item heading: a', 'paragraph: b']], ['> > # a\n> b', ['quote quote heading: a', 'quote paragraph: b']],
    ['> She agreed\n===', ['quote paragraph: She agreed ===']], ['- She agreed\n===', ['item paragraph: She agreed ===']], ['> 1. a\n2. b', ['quote item paragraph: a', 'item paragraph: b']],
  ]) assert.deepEqual(held(read(source).blocks), wanted, source);
});

test('T5-15: a paragraph does go on without them, however deep it is', () => {
  for (const [source, wanted] of [
    ['> a\nb', ['quote paragraph: a b']], ['> a\nb\n> c', ['quote paragraph: a b c']], ['- a\nb', ['item paragraph: a b']], ['> - a\nb', ['quote item paragraph: a b']], ['> - a\n> b', ['quote item paragraph: a b']],
    ['> > a\nb\n> c', ['quote quote paragraph: a b c']], ['- > a\nb', ['item quote paragraph: a b']], ['> a\nb\n> ===', ['quote heading: a b']], ['> a\n    b', ['quote paragraph: a b']], ['> <!-- a\nb --> c', ['quote paragraph: c']],
  ]) assert.deepEqual(held(read(source).blocks).map((one) => one.replace(/: +/, ': ')), wanted, source);
});

test('T5-15: a table that begins just under another one, in a quote or an item, is read', () => {
  const top = '|a|\n|-|\n';
  for (const [source, wanted] of [
    [`${top}> |b|\n> |-|`, ['table: a', 'quote table: b']], [`${top}- |b|\n  |-|`, ['table: a', 'item table: b']], [`- |a|\n  |-|\n- |b|\n  |-|`, ['item table: a', 'item table: b']],
    [`> |a|\n> |-|\n|b|\n|-|`, ['quote table: a', 'table: b']], [`${top}<!--|\n|-|`, ['table: a', 'table: <!--']],
  ]) assert.deepEqual(held(read(source).blocks), wanted, source);
});

test('T5-16: the name of an entity keeps its capitals', () => {
  for (const name of ['Gt', 'Lt', 'Colon', 'Larr', 'Rarr', 'Num', 'Mdash', 'TAB', 'tab', 'newline', 'Amp', 'NBSP']) assert.equal(words(read(`a &${name}; b`).blocks), `a &${name}; b`);
  assert.equal(words(read('&lt;&LT;&gt;&GT;&amp;&AMP;&quot;&QUOT;&copy;&COPY; a&Tab;b').blocks), '<<>>&&""©© a b');
});

test('T5-18: a link whose only words are a space in code is shown as it is written', () => {
  const tree = read('[` `](never)');
  assert.equal(words(tree.blocks), '[ ](never)');
  assert.deepEqual(tree.left.omitted, []);
});

test('T5-19: nobody approves when the label of a link may name another address on GitHub', () => {
  const [link, last] = ['[our site][r]\n\n', '\n\n[r]: https://two.example'];
  for (const source of [
    '[r]:\nhttps://one.example', '[r]:\n    https://one.example "t"', '[z]: x\n    [r]: https://one.example', '[z]: x\n\t[r]: https://one.example', '[r]: https://one.example "t\nu"', '[\nR\n]: https://one.example',
    '> [r]:\n> https://one.example', '> [\n> r]: https://one.example', '> [r]:\nhttps://one.example', '> [z]: x\n    [r]: https://one.example', '- [r]:\n  https://one.example', '1. [z]: x\n       [r]: https://one.example',
    '[r]: https://one.example "a\\"b"', '[r]: https://one.example', '[z]: x\n    ```\n[r]: https://one.example', '<div>\n# a\n[r]: https://one.example',
  ]) {
    for (const end of ['\n', '\r\n']) {
      const tree = read(`${link}${source}${last}`.replaceAll('\n', end));
      assert.deepEqual([tree.approvable, tree.warning], [false, 'label-defined-twice'], JSON.stringify(source));
    }
  }
});

test('T5-19: a label that names one address, or that no link uses, is no reason to stop', () => {
  for (const source of [
    '[a][r]\n\n[r]: x', '\ufeff[r]: x\n\n[a][r]', '[a][r]\n\n[r]: x\n[R]: x', '[a][r]\n\n[r]: x\n[z]: y\n[z]: w', '[r]:\nx\n\n[a](y)', 'a[^1]\n\n[^1]: b\n[^1]: c', '[a][z](y)\n\n[z]: x', '[a](y)\n\n```\n[z]: x\n[z]\n```',
  ]) assert.deepEqual([read(source).approvable, 'warning' in read(source)], [true, false], source);
});

const answered = (source) => { const { approvable, warning } = read(source); return [approvable, warning]; };

test('T5-21: the mark of the byte order hides no definition, and keeps its place in the source', () => {
  for (const source of ['[r]:\nhttps://one.example\n\n[r]: https://two.example\n\n[our site][r]', '> [r]:\n> https://one.example\n\n[r]: https://two.example\n\n[our site][r]']) {
    for (const one of [source, `\ufeff${source}`]) assert.deepEqual(answered(one), [false, 'label-defined-twice'], JSON.stringify(one));
  }
  const { omitted } = read('\ufeff[r]: x\n\n[a][r]').left;
  assert.deepEqual([omitted[0].text, omitted[0].from, omitted[0].to], ['[r]: x', 1, 7]);
});

test('T5-22: a definition that is not read may still take a label, whatever this reader made of it', () => {
  for (const definition of ['[z]:\nhttps://one.example', '[y]: x\n    [z]: https://one.example', '> [z]:\n> https://one.example', '[^1]: [z]: https://one.example', '[\nZ ]: https://one.example']) {
    for (const link of ['[our site][z](https://two.example)', '[a [z] b](https://two.example)', '[z](https://two.example)', '[our site][z]']) {
      for (const source of [`${link}\n\n${definition}`, `${definition}\n\n${link}`]) assert.deepEqual(answered(source), [false, 'link-not-certain'], JSON.stringify(source));
    }
  }
});

test('T5-23: the address that is shown is the one that is followed, with each reference read once', () => {
  const link = (source) => read(source).blocks[0].children[0];
  for (const [written, address] of [
    ['https://bank.example\\&#64;one.example', 'https://bank.example&/#64;one.example'], ['https://bank.example/\\&amp;x', 'https://bank.example/&amp;x'],
    ['https://bank.example/&amp;commat;x', 'https://bank.example/&commat;x'], ['https://bank.example/&amp;amp;x', 'https://bank.example/&amp;x'], ['https://bank.example/?a=1&b=2', 'https://bank.example/?a=1&b=2'],
  ]) for (const source of [`[site](${written})`, `[site][r]\n\n[r]: ${written}`]) assert.deepEqual([link(source).address, ...answered(source)], [address, true, undefined], source);
  assert.equal(link('[site](https://bank.example&#64;one.example)').kind, 'refused');
});

test('T5-23: nobody approves when an address holds a reference that this reader cannot read for certain', () => {
  for (const name of ['commat', 'quest', 'bsol', 'ne', 'frac12', 'CounterClockwiseContourIntegral', 'nosuch', '#0', '#x110000']) {
    for (const source of [`[site](https://bank.example&${name};one.example)`, `[site](<https://bank.example&${name};one.example>)`, `[site][r]\n\n[r]: https://bank.example&${name};one.example`]) {
      assert.deepEqual(answered(source), [false, 'link-not-certain'], source);
    }
  }
  // Readers do not agree on references in an address without brackets, nor on one at its end.
  for (const source of ['<https://bank.example&#64;one.example>', 'https://bank.example&#64;one.example', 'https://bank.example/&gt;', '<https://bank.example/?a=1&amp;b=2>', 'https://bank.example/a[b][r](c)', 'https://bank.example/"[b](c)', 'https://bank.example/>[b](c)']) assert.deepEqual(answered(source), [false, 'link-not-certain'], source);
  for (const source of ['a &commat; b', '`&commat;`', '![a](x&commat;y)', '[a &commat;](x)', 'https://bank.example/?a=1&b=2;c', '"https://bank.example" [b](c)', '(https://bank.example/).']) assert.deepEqual(answered(source), [true, undefined], source);
});

test('nobody approves on an HTML file: the reader says that words may be missing', () => {
  const page = read('<p>words</p>', 'html');
  assert.deepEqual([page.approvable, page.warning], [false, 'html-not-proven']);
  const proven = read('words');
  assert.deepEqual([proven.approvable, 'warning' in proven, 'pieces' in proven], [true, false, false]);
});
