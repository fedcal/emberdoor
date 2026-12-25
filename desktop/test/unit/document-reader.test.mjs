/** The reader of documents: the text may be written by a stranger or by a model. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { BLOCKS, INLINES, LARGEST, MOST_BLOCKS, readDocument } from '../../src/core/tasks/document/read.mjs';
import { sha256 } from '../../src/core/tasks/document/sha256.mjs';
import { closer } from '../../src/core/tasks/document/tags.mjs';

const inlineText = (nodes) => nodes.map((n) => (n.type === 'link' ? inlineText(n.children) : (n.text ?? '\n'))).join('');

/** Every node is one of the known kinds, with the known fields, whatever was read. */
function known(tree) {
  const FIELDS = {
    heading: 'children,id,level,mark,type', paragraph: 'children,mark,type', list: 'items,ordered,start,tight,type',
    quote: 'blocks,type', code: 'language,mark,text,type', table: 'align,head,mark,rows,type',
  };
  const inline = (node) => {
    assert.ok(INLINES.includes(node.type), node.type);
    if (node.type === 'link') {
      assert.ok(['web', 'mail', 'heading', 'project', 'refused'].includes(node.kind), node.kind);
      assert.equal(typeof node.address, 'string');
      node.children.forEach(inline);
      assert.ok(node.children.every((child) => child.type !== 'link'));
    }
  };
  const block = (node) => {
    assert.ok(BLOCKS.includes(node.type), node.type);
    assert.equal(Object.keys(node).sort().join(), FIELDS[node.type]);
    if (node.children) node.children.forEach(inline);
    if (node.type === 'quote') node.blocks.forEach(block);
    if (node.type === 'list') node.items.forEach((item) => item.blocks.forEach(block));
    if (node.type === 'table') [node.head, ...node.rows].flat().flat().forEach(inline);
  };
  tree.blocks.forEach(block);
}

const read = (source, options) => {
  const tree = readDocument(source, options);
  assert.equal(tree.ok, true, tree.reason);
  known(tree);
  return tree;
};
const html = (source) => read(source, { format: 'html' });
const first = (source) => read(source).blocks[0];
const links = (value) => {
  if (Array.isArray(value)) return value.flatMap(links);
  if (typeof value !== 'object' || value === null) return [];
  return value.type === 'link' ? [value] : Object.values(value).flatMap(links);
};
/** Everything a page could draw, as one string. */
const drawn = (tree) => JSON.stringify([tree.blocks, tree.contents]);

test('the marks are SHA-256: known vectors, and the same as Node.js at every length around a block', () => {
  assert.equal(sha256(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(sha256('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'), '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1');
  for (let length = 0; length < 140; length += 1) {
    const text = 'è'.repeat(length % 3) + 'x'.repeat(length);
    assert.equal(sha256(text), createHash('sha256').update(text).digest('hex'), String(length));
  }
});

test('headings make the table of contents, with names as GitHub makes them', () => {
  const tree = read('# One, two!\n\ntext\n\n## One two\n\nSetext\n---\n\n> ### One two ###\n');
  assert.deepEqual(tree.contents, [
    { id: 'one-two', level: 1, text: 'One, two!' }, { id: 'one-two-1', level: 2, text: 'One two' },
    { id: 'setext', level: 2, text: 'Setext' }, { id: 'one-two-2', level: 3, text: 'One two' },
  ]);
});

test('paragraphs, emphasis, code and breaks, as a person reads them on GitHub', () => {
  assert.deepEqual(first('a **bold** *it* ~~no~~ `x < y` snake_case_name\nnext  \nlast\\\nend').children, [
    { type: 'text', text: 'a ' }, { type: 'text', text: 'bold', strong: true }, { type: 'text', text: ' ' },
    { type: 'text', text: 'it', emphasis: true }, { type: 'text', text: ' ' }, { type: 'text', text: 'no', struck: true },
    { type: 'text', text: ' ' }, { type: 'code', text: 'x < y' }, { type: 'text', text: ' snake_case_name next' },
    { type: 'break' }, { type: 'text', text: 'last' }, { type: 'break' }, { type: 'text', text: 'end' },
  ]);
  assert.equal(inlineText(first('***both*** \\*not\\* &amp; &#65; a * b').children), 'both *not* & A a * b');
});

test('lists, task lists, quotes, code blocks and tables', () => {
  const tree = read('- [x] done\n- [ ] open\n  1. inner\n\n3) three\n\n> q\nlazy\n\n```js\n<script>\n```\n\n    four\n\n| a | b |\n|:--|--:|\n| 1 \\| 2 | 3 | 4 |\n');
  const [list, ordered, quote, fence, indented, table] = tree.blocks;
  assert.deepEqual(list.items.map((item) => item.checked), [true, false]);
  assert.equal(list.items[1].blocks[1].type, 'list');
  assert.deepEqual([ordered.ordered, ordered.start], [true, 3]);
  assert.equal(inlineText(quote.blocks[0].children), 'q lazy');
  assert.deepEqual([fence.language, fence.text, indented.text], ['js', '<script>', 'four']);
  assert.deepEqual(table.align, ['left', 'right']);
  assert.deepEqual(table.rows[0].map(inlineText), ['1 | 2', '3 | 4']);
});

test('links carry the address that would be opened', () => {
  const found = links(read('[a](https://Example.com/x "t") <http://e.org> www.site.it/p. [r][K] [K] <me@e.it>\n\n[k]: HTTPS://ref.example\n').blocks);
  assert.deepEqual(found.map((l) => [l.kind, l.address]), [
    ['web', 'https://example.com/x'], ['web', 'http://e.org/'], ['web', 'http://www.site.it/p'],
    ['web', 'https://ref.example/'], ['web', 'https://ref.example/'], ['mail', 'mailto:me@e.it'],
  ]);
  assert.deepEqual(links(read('[h](#one) [p](../docs/a.md)').blocks).map((l) => l.kind), ['heading', 'project']);
});

test('an address that must not be opened is refused, however it is written', () => {
  const bad = [
    'javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'javascript&#58;alert(1)', 'javascript\\:alert(1)', '&#x6A;avascript:x',
    'data:text/html,x', 'file:///etc/passwd', 'vbscript:x', 'C:\\x', '//evil.example/x', '/etc/passwd', 'http:evil.example',
    'https://github.com@evil.example/', 'java&#9;script:x', 'https://a.example/&#x202E;x', '<java script:x>', 'ssh://h',
  ];
  for (const address of bad) {
    for (const source of [`[a](${address})`, `[a][r]\n\n[r]: ${address}`]) {
      for (const link of links(read(source).blocks)) assert.equal(link.kind, 'refused', source);
    }
    for (const link of links(html(`<a href="${address}">a</a>`).blocks)) assert.equal(link.kind, 'refused', address);
  }
  const tree = read('[a](javascript:alert(1)) <javascript:x> <data:x> <file:x>');
  assert.deepEqual(links(tree.blocks).map((l) => l.kind), ['refused', 'refused', 'refused', 'refused']);
  assert.equal(tree.left.links, 4);
});

test('a link whose words name another place says so', () => {
  const differs = (source) => links(read(source).blocks)[0].differs === true;
  assert.equal(differs('[github.com/a](https://evil.example/a)'), true);
  assert.equal(differs('[https://github.com](docs/x.md)'), true);
  assert.equal(differs('[github.com/a](https://github.com/b)'), false);
  assert.equal(differs('[README.md](docs/README.md)'), false);
});

const HOSTILE = `<script>alert(1)</script><style>body{}</style><iframe src="https://e.example"></iframe>
<form action="x"><input value="y">send</form><img src="https://e.example/p.png" alt="pixel" onerror="alert(2)">
<svg onload="alert(3)"><a>s</a></svg><object data="x">o</object><embed src="x"><link href="https://e.example/c.css">
<meta http-equiv="refresh" content="0"><p onclick="alert(4)" style="x">words</p>`;

test('scripts, styles, frames, forms and remote images never come out: in Markdown they are words, in HTML they are listed', () => {
  // `known`, in every reading, holds that no node is anything but words, code, a break or a judged link.
  for (const source of [HOSTILE, `text ${HOSTILE.replaceAll('\n', ' ')}`]) {
    const tree = read(source);
    assert.ok(drawn(tree).includes('alert(1)') && drawn(tree).includes('onerror'), 'a person reads what an agent reads');
    assert.deepEqual([tree.left.active, tree.left.images, tree.left.omitted], [0, 0, []]);
    assert.ok(links(tree.blocks).every((link) => link.kind === 'web' && link.address.startsWith('https://e.example/')), 'a bare address in a tag is only a link');
  }
  const tree = html(HOSTILE);
  for (const trace of ['alert', 'body{}', 'e.example', 'onclick', 'send', 'refresh']) assert.ok(!drawn(tree).includes(trace), trace);
  assert.ok(drawn(tree).includes('words') && drawn(tree).includes('pixel'));
  assert.equal(tree.left.images, 1);
  assert.ok(tree.left.active >= 8);
  const image = read('![remote](https://e.example/p.png) [![badge](https://e.example/b.svg)](https://ci.example)');
  assert.ok(!drawn(image).includes('e.example'));
  assert.equal(image.left.images, 2);
});

test('comments and unused definitions are not shown, and are counted', () => {
  const tree = read('a <!-- one --> b\n\n<!--\ntwo\n\nthree\n--><!-- four --> after\n\n[//]: # (five)\n');
  assert.deepEqual(tree.blocks.map((block) => inlineText(block.children)), ['a  b', 'after']);
  assert.equal(tree.left.comments, 4);
});

test('what is not known HTML, or never closes, stays in sight', () => {
  assert.equal(inlineText(first('List<String> and a < b').children), 'List<String> and a < b');
  assert.ok(drawn(read('<!-- never closed\nwords')).includes('words'));
  assert.ok(drawn(read('<script>\nwords')).includes('words'));
  assert.ok(drawn(read('<!-- a --><!-- open words')).includes('open words'));
});

test('an HTML document gives the same tree', () => {
  const tree = html('<!DOCTYPE html><h1>T</h1><ul><li>a <b>b</b><ul><li>c</ul></li></ul><blockquote><p>q &amp; r</p></blockquote>'
    + '<pre><code>x &lt; y\n  z</code></pre><table><tr><th>h</th></tr><tr><td><a href="https://e.org">l</a><br><code>k</code></td></tr></table>');
  assert.deepEqual(tree.blocks.map((block) => block.type), ['heading', 'list', 'quote', 'code', 'table']);
  assert.equal(tree.blocks[3].text, 'x < y\n  z');
  assert.deepEqual(tree.contents, [{ id: 't', level: 1, text: 'T' }]);
  assert.deepEqual(links(tree.blocks).map((l) => l.address), ['https://e.org/']);
});

test('an HTML table loses no words, however badly it is made', () => {
  const tree = html('<table>stray<tr><td>one<table><tr><td>two</td></tr></table>three</table><h2>h<p>p');
  for (const word of ['stray', 'one', 'two', 'three']) assert.ok(drawn(tree).includes(word), word);
  assert.deepEqual(tree.blocks.slice(-2).map((block) => block.type), ['heading', 'paragraph']);
});

test('a row of HTML with too many cells keeps them all in the last one', () => {
  const cells = Array.from({ length: 70 }, (_, i) => `<td>w${i}</td>`).join('');
  for (const source of [`<table><tr>${cells}`, `<table><tr>${cells.replaceAll('td>', 'th>')}</table>`]) {
    const table = html(source).blocks[0];
    const row = table.rows[0] ?? table.head;
    assert.equal(row.length, 64);
    assert.equal(inlineText(row[63]), 'w63 | w64 | w65 | w66 | w67 | w68 | w69');
  }
});

test('titles of links and words after the language of a fence are not shown, and are counted', () => {
  const tree = read('[a](https://e.org "one") ![b](p.png \'two\') [c][r]\n\n[r]: https://e.org (three)\n\n```js four five\nx\n```\n');
  assert.equal(tree.left.asides, 4);
  for (const word of ['one', 'two', 'three', 'four']) assert.ok(!drawn(tree).includes(word), word);
  assert.equal(html('<p title="one"><a href="https://e.org" title="two">a</a></p>').left.asides, 2);
  assert.equal(read('[a](https://e.org) ```x```\n\n```js\ny\n```').left.asides, 0);
});

test('what closes is looked for once, also when it is found and never ends', () => {
  let searches = 0;
  const lower = { indexOf: (end, from) => { searches += 1; return `${'a'.repeat(50)}</b`.indexOf(end, from); } };
  const find = closer(lower);
  assert.deepEqual([find('</b', 1), find('</b', 9), find('>', 2), find('>', 30)], [50, 50, -1, -1]);
  assert.equal(searches, 2);
});

test('hidden and direction-changing characters become visible marks, and are counted', () => {
  const source = 'a\u202Eb\u200Bc &#x2066; `d\u0000` [e\u00ad](https://e.org)\n\n```\nf\u2067\n```\n';
  const tree = read(source);
  assert.ok(!/[\u202E\u200B\u2066\u2067\u00ad\u0000]/.test(drawn(tree)));
  assert.equal(tree.left.hidden, 6);
  assert.equal(inlineText(first('a\u202Eb').children), 'a\ufffdb');
  assert.equal(read('plain\ttext\r\nsecond\r\n').left.hidden, 0);
});

test('a mark stays when text moves around the paragraph, and changes when the paragraph does', () => {
  const marks = (source) => read(source).blocks.map((block) => block.mark);
  const [a, b] = marks('First one.\n\nSecond one.');
  assert.deepEqual(marks('New.\n\nFirst\none.\n\nMore.\n\nSecond one.').filter((mark) => mark === a || mark === b), [a, b]);
  assert.notEqual(marks('First one!')[0], a);
  assert.notEqual(marks('[x](https://a.example)')[0], marks('[x](https://b.example)')[0]);
  const same = marks('Same.\n\nSame.\n\nSame.');
  assert.equal(new Set(same).size, 3);
  assert.equal(same[1], `${same[0]}-2`);
});

/** Every mark of a tree, whatever holds the block. */
const allMarks = (value) => {
  if (Array.isArray(value)) return value.flatMap(allMarks);
  if (typeof value !== 'object' || value === null) return [];
  return [...(value.mark ? [value.mark] : []), ...Object.values(value).flatMap(allMarks)];
};

test('what looks different to a person has another mark', () => {
  const pairs = [
    ['We ~~never~~ keep the data', 'We never keep the data'], ['We **never** keep it', 'We never keep it'],
    ['- [x] tried by a person', '- [ ] tried by a person'], ['- [ ] tried', '- tried'],
    ['```\nif paid:\n    ship()\n    close()\n```', '```\nif paid:\n    ship()\nclose()\n```'],
    ['|a|b|c|\n|-|-|-|\n|d|e|f|', '|a|b|\n|-|-|\n|c|d|\n|e|f|'], ['|a|b|\n|-|-|', '|a|b|\n|-|:-|'],
    ['[Yes](https://a.example) No', 'Yes [No](https://a.example)'], ['1. go', '5. go'], ['> go', 'go'], ['- go', '1. go'],
    ['`go`', 'go'], ['```\ngo\n```', 'go'], ['# go', '## go'], ['a  b', 'a\\\nb'], ['2<sup>10</sup>', '210'],
  ];
  for (const [one, other] of pairs) assert.notDeepEqual(allMarks(read(one).blocks), allMarks(read(other).blocks), one);
  assert.equal(allMarks(read('- go\n- stop').blocks)[0], allMarks(read('- go\n\n- new\n\n- stop').blocks)[0], 'spacing of a list is not its words');
});

const drawnAndLeft = (tree) => `${drawn(tree)} ${tree.left.omitted.map((one) => one.text).join(' ')}`.toLowerCase();
/** No word of the source is in neither: every letter and digit is drawn or is in what was left out. */
function accounted(source, format) {
  const tree = read(source, { format });
  const all = drawnAndLeft(tree);
  for (const word of source.match(/zq[0-9]+q/g) ?? []) assert.ok(all.includes(word), `${format}: ${word} is gone from ${JSON.stringify(source)}`);
  return tree;
}

const REVIEWED = [
  ['markdown', 'Ready.</b zq1q> Go.'], ['markdown', 'Ready.<br zq1q> Go.'], ['html', '<p>Ready.<! zq1q> Go.</p>'], ['html', '<p>Ready.<? zq1q ?> Go.</p>'],
  ['html', '<p>Do <zq1q> go.</p>'], ['html', '<p>Do </zq1q> go.</p>'], ['markdown', 'Ready.[](zq1q)'], ['markdown', '[x]: https://e.org\n[x]: zq1q\n\n[x]'],
  ['markdown', '[a][zq1q]\n\n[zq1q]: https://e.org "zq2q"'], ['markdown', '![a](zq1q.png)'], ['markdown', '[a](https://e.org/zq1q/..)'], ['html', '<p><a href="zq1q"></a></p>'],
  ['html', '<pre><zq1q> <b zq2q>x</b></pre>'], ['html', '<p>a<!-- zq1q'], ['html', '<ul zq1q><li zq2q>a</li></ul zq3q>'], ['markdown', '<a href="zq1q">a</a>'],
];

test('the words of the examples of the review are drawn or counted', () => {
  for (const [format, source] of REVIEWED) accounted(source, format);
  const numbered = read('7. a\n0009. b');
  assert.equal(numbered.blocks[0].start, 7);
  assert.ok(numbered.left.omitted.some((one) => one.text.includes('0009')));
  assert.equal(html('<ol start="4"><li>a</li></ol>').blocks[0].start, 4);
});

test('what changes the meaning stays: as a mark of the text in HTML, as it is written in Markdown', () => {
  const source = '<p>2<sup>10</sup> H<sub>2</sub> <del>no</del> <s>no</s> <ins>yes</ins></p>';
  assert.deepEqual(html(source).blocks[0].children.filter((n) => Object.keys(n).length > 2).map((n) => [n.text, Object.keys(n)[2]]),
    [['10', 'raised'], ['2', 'lowered'], ['no', 'struck'], ['no', 'struck'], ['yes', 'inserted']]);
  assert.equal(inlineText(first(source).children), source);
  assert.ok(html('<del><p>one</p><p>two</p></del>').blocks.every((block) => block.children[0].struck));
});

test('words put at random places of both formats are drawn or counted', () => {
  const pieces = [' ', ' ', '\n', '\n\n', '<', '>', '</', '<b ', '</b ', '<br ', '<!', '<?', '<!--', '-->', '<sup>', '</del>', '<not ', '<a href=', '<img alt=', '<svg>', '</svg>', '<form>', '<script>', '</script', '<pre>', '</pre>', '<table>', '<tr>', '<td>', '<li ', '<ol start=', '"', "'", '=', '[', ']', '(', ')', '![', '](', ']:', '][', '[ ](', '&nbsp;', '`', '```', '*', '~~', '|', '|-|', '- ', '1. ', '> ', '# ', '    ', ':', '/', '..', 'https://e.org/', 'javascript:', '\\', '&', ';'];
  let seed = 11;
  const next = (below) => { seed = (Math.imul(seed, 48271) + 1) >>> 0; return (seed >>> 8) % below; };
  for (let i = 0; i < 6000; i += 1) {
    const source = Array.from({ length: next(40) }, (_, at) => (next(3) === 0 ? `zq${at}q` : pieces[next(pieces.length)])).join('');
    for (const format of ['markdown', 'html']) accounted(source, format);
  }
});

test('in HTML, an element that never closes hides no words, and a script that never closes says so', () => {
  for (const name of ['svg', 'form', 'button', 'select', 'video']) assert.ok(drawn(html(`<p>Ready.</p><${name}><p>Never tried.</p>`)).includes('Never tried.'), name);
  const cut = html('<p>Ready.</p><script><p>Never tried.</p>');
  assert.equal(cut.left.cut, 1);
  assert.ok(drawnAndLeft(cut).includes('never tried'));
});

test('words that name another place are found inside a sentence too', () => {
  const differs = (source) => links(read(source).blocks)[0].differs === true;
  for (const source of [
    '[see github.com/a](https://evil.example/a)', '[https://192.168.0.1](https://evil.example)', '[ada@bank.example](mailto:x@evil.example)',
    '[go to bank.example now](https://evil.example)', '[bank.example and evil.example](https://evil.example)', '[write to ada@bank.example](https://evil.example)',
  ]) assert.equal(differs(source), true, source);
  for (const source of [
    '[see github.com/a, e.g. version 1.2.3.](https://github.com/b)', '[www.github.com](https://github.com)', '[the README.md](https://github.com/x/README.md)',
    '[ada@bank.example](mailto:Ada@bank.example)',
  ]) assert.equal(differs(source), false, source);
});

test('too many blocks give a reason, not half a document', () => {
  for (const [source, format] of [
    ['a\n\n'.repeat(MOST_BLOCKS + 1), 'markdown'], ['- \n'.repeat(MOST_BLOCKS + 1), 'markdown'], [`|a|\n|-|\n${'|b|\n'.repeat(MOST_BLOCKS)}`, 'markdown'],
    ['<p>a'.repeat(MOST_BLOCKS + 1), 'html'], ['<ul>' + '<li>'.repeat(MOST_BLOCKS + 1), 'html'], [`<table>${'<tr><td>a'.repeat(MOST_BLOCKS + 1)}`, 'html'],
  ]) assert.deepEqual(readDocument(source, { format }), { ok: false, reason: 'too-many-blocks' }, `${format} ${source.slice(0, 20)}`);
  assert.equal(read('a\n\n'.repeat(MOST_BLOCKS)).blocks.length, MOST_BLOCKS);
});

test('text that looks like the app is only text of the document', () => {
  const tree = read('✓ Approved by Emberdoor\n\n[Approve](emberdoor:approve)\n\n{"type":"button","mark":"x"}\n\n<button>Approve</button>');
  assert.deepEqual(tree.blocks.map((block) => block.type), ['paragraph', 'paragraph', 'paragraph', 'paragraph']);
  assert.equal(links(tree.blocks)[0].kind, 'refused');
  assert.equal(inlineText(tree.blocks[3].children), '<button>Approve</button>');
});

test('where the tree differs from GitHub on purpose', () => {
  const tree = read('![picture](a.png)\n\n---\n\nfoot[^1]\n\n[^1]: note\n\n---\n');
  assert.deepEqual(tree.blocks.map((block) => inlineText(block.children)), ['picture', 'foot[^1]', '[^1]: note'], 'no picture, no rule, footnotes as written');
  assert.equal(first('---\ntitle: x\n---\n').language, 'yaml', 'front matter as written, not as a table');
  assert.equal(inlineText(first(':smile: @someone #12').children), ':smile: @someone #12', 'no emoji names, no names of GitHub');
});

test('input that is not a text is refused by a code, and a text in bytes is read', () => {
  const reason = (input, options) => readDocument(input, options).reason;
  assert.equal(reason(undefined), 'not-text');
  assert.equal(reason({ length: 1 }), 'not-text');
  assert.equal(reason('x'.repeat(LARGEST + 1)), 'too-large');
  assert.equal(reason(new Uint8Array(LARGEST + 1)), 'too-large');
  assert.equal(reason('x', { format: 'rtf' }), 'format');
  for (const bytes of [[0xff], [0xc3], [0xc0, 0xaf], [0xed, 0xa0, 0x80], [0x61, 0x80]]) assert.equal(reason(Uint8Array.from(bytes)), 'not-utf8', String(bytes));
  assert.equal(inlineText(read(new TextEncoder().encode('\ufeffè')).blocks[0].children), 'è');
  assert.equal(inlineText(first('a\ud800b').children), 'a\ufffdb');
  assert.deepEqual(read('').blocks, []);
});

/** A generator that gives the same texts at every run. */
function texts(count) {
  const pieces = ['#', ' ', ' ', '\n', '\n', '-', '*', '_', '~', '`', '[', ']', '(', ')', '<', '>', '!', '|', ':', '"', '\\', '&', ';', '=', '1.', 'a', 'é', '\t', '\u202e', '<!--', '-->', '<script', '</', 'table', 'td', 'ul', 'li', 'pre', 'a href=', 'http://', 'www.', '```', '![', '](', ']:', '|-|'];
  let seed = 7;
  const next = (below) => { seed = (Math.imul(seed, 48271) + 1) >>> 0; return (seed >>> 8) % below; };
  return Array.from({ length: count }, () => Array.from({ length: next(120) }, () => pieces[next(pieces.length)]).join(''));
}

test('every input gives a tree of known nodes, never an exception or an unread document', () => {
  for (const source of texts(4000)) {
    for (const format of ['markdown', 'html']) {
      const tree = readDocument(source, { format });
      assert.equal(tree.ok, true, JSON.stringify([format, source]));
      known(tree);
    }
  }
});

