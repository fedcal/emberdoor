/** The reader checks itself at every reading, and what the second review found. Slice T5, with document-reader.test.mjs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shownWhole } from '../../src/core/tasks/document/faithful.mjs';
import { MOST_NODES, PARSERS, readDocument, readWith } from '../../src/core/tasks/document/read.mjs';

const read = (source, format = 'markdown') => {
  const tree = readDocument(source, { format });
  assert.equal(tree.ok, true, `${tree.reason} ${source.slice(0, 80)}`);
  return tree;
};
const inlineText = (nodes) => nodes.map((n) => (n.type === 'link' ? inlineText(n.children) : (n.text ?? '\n'))).join('');
/** Every word a person reads in the blocks, with a space between blocks, items and cells. */
const words = (value) => {
  if (Array.isArray(value)) return value.map(words).join(' ');
  if (typeof value !== 'object' || value === null) return '';
  if (value.children) return inlineText(value.children);
  if (value.type === 'code') return value.text;
  return Object.values(value).map(words).join(' ');
};
const marks = (value) => {
  if (Array.isArray(value)) return value.flatMap(marks);
  if (typeof value !== 'object' || value === null) return [];
  return [...(value.mark ? [value.mark] : []), ...Object.values(value).flatMap(marks)];
};

test('a parser that loses a word gives no document, whatever it lost it by', () => {
  const forget = (parse) => (text, left, ...more) => {
    const tree = parse(text.replace('never', ''), left, ...more);
    return tree;
  };
  const silent = (parse) => (text, left, ...more) => {
    const tree = parse(text, left, ...more);
    left.omitted.length = 0;
    return tree;
  };
  for (const format of ['markdown', 'html']) {
    for (const [broken, source] of [[forget, 'It was never tried.'], [silent, '<!-- never --> tried']]) {
      const parsers = { ...PARSERS, [format]: broken(PARSERS[format]) };
      assert.deepEqual(readWith(parsers, source, { format }), { ok: false, reason: 'not-shown-whole' }, `${format} ${source}`);
    }
    assert.equal(readWith(PARSERS, 'It was never tried.', { format }).ok, true);
  }
});

test('the check counts each letter and digit, and knows what is only syntax', () => {
  const tree = (text, omitted = []) => [[{ type: 'paragraph', children: [{ type: 'text', text }] }], { omitted: omitted.map((one) => ({ kind: 'html', text: one })) }];
  assert.equal(shownWhole('a1 b', ...tree('a 1b')), true);
  assert.equal(shownWhole('aab', ...tree('ab')), false, 'twice is twice');
  assert.equal(shownWhole('ab 2', ...tree('ab')), false);
  assert.equal(shownWhole('A', ...tree('', ['a'])), true);
  assert.equal(shownWhole('<p>x &amp; &#65;</p><br/><!DOCTYPE html>', ...tree('x & A')), true);
  assert.equal(shownWhole('<p lost>x</p>', ...tree('x')), false);
});

test('a link whose words are only a space keeps its address in sight', () => {
  for (const [source, format] of [
    ['[ ](zq-the-approver-was-not-told)', 'markdown'], ['[\t](</zq was not told>)', 'markdown'], ['- [&nbsp;](zq)', 'markdown'],
    ['<p><a href="zq not told"> </a></p>', 'html'], ['<p><a href="zq"><img alt=" "></a></p>', 'html'],
  ]) {
    const tree = read(source, format);
    assert.ok(tree.left.omitted.some((one) => one.text.includes('zq')), source);
  }
  assert.equal(inlineText(read('a[ ](zq)b').blocks[0].children), 'a b');
});

const APART = 'address article aside blockquote body caption center dd details dialog dir div dl dt fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 head header hgroup hr html legend li main menu nav ol optgroup option p plaintext pre section summary table tbody td tfoot th thead tr ul xmp iframe object applet svg math textarea select button video audio canvas embed input img'.split(' ');

test('words that a browser sets apart are never joined', () => {
  const joined = [];
  for (const name of APART) {
    for (const [source, format] of [
      [`p 1<${name}>0 q`, 'markdown'], [`p 1</${name}>0 q`, 'markdown'], [`<p>p 1<${name}>0 q`, 'html'], [`<p>p 1</${name}>0 q`, 'html'],
      [`<table><tr><td>p 1<${name}>0 q</td></tr></table>`, 'html'], [`<pre>p 1<${name}>0 q</pre>`, 'html'],
    ]) {
      const tree = read(source, format);
      if (words(tree.blocks).includes('10')) joined.push(`${format} ${source}`);
    }
  }
  assert.deepEqual(joined, []);
  for (const source of ['<p>Cost 1</p><p>0 days</p>', '<table><tr><td>Cost 1</td><td>0 days</td></tr></table>', '<ul><li>Cost 1</li><li>0 days</li></ul>']) {
    assert.ok(!words(read(source).blocks).includes('10'), source);
  }
  for (const source of ['<td><ul><li>Limit 1</li><li>0 users</li></ul></td>', '<td><h3>Limit 1</h3>0 users</td>']) {
    assert.ok(!words(read(`<table><tr>${source}</tr></table>`, 'html').blocks).includes('10'), source);
  }
  assert.equal(words(read('<p>1<script></script>0 <span>1</span>0</p>', 'html').blocks).trim(), '10 10', 'these set nothing apart');
});

test('a quotation keeps its marks', () => {
  for (const format of ['markdown', 'html']) assert.equal(inlineText(read('<p>He said <q>delete</q> it</p>', format).blocks[0].children).trim(), 'He said “delete” it');
});

test('a mark that is not drawn says where', () => {
  const [first] = read('<del>gone\n\nwords</del>').left.omitted.filter((one) => one.kind === 'marks');
  assert.equal(first.text, 'gone');
  assert.equal(read('<del><p>one</p><p>two</p></del>', 'html').left.marks, 0, 'a mark that goes on in HTML is drawn');
});

test('where a list item or a quote begins is part of the mark', () => {
  for (const [one, other] of [['1. go\n\n   stop', '1. go\n\n2. stop'], ['> go\n>\n> stop', '> go\n\n> stop']]) {
    assert.notDeepEqual(marks(read(one).blocks), marks(read(other).blocks), one);
  }
});

test('signs round the name of a site do not hide it', () => {
  const differs = (words) => read(`[${words}](https://evil.example)`).blocks[0].children[0].differs === true;
  for (const one of ['“bank.example”', '«bank.example»', 'bank.example…', 'bank.example—now', '→bank.example', 'site:bank.example', 'bank.example=ok', 'localhost:3000']) {
    assert.equal(differs(one), true, one);
  }
  assert.equal(differs('“evil.example”, see: the notes'), false);
});

test('too many nodes give a reason, not half a document', () => {
  const refused = (source, format = 'markdown') => assert.deepEqual(readDocument(source, { format }), { ok: false, reason: 'too-many-nodes' }, source.slice(0, 20));
  refused('*a* '.repeat(MOST_NODES));
  refused('<b a>'.repeat(MOST_NODES + 1));
  refused(`|a|b|c|d|e|f|\n|-|-|-|-|-|-|\n${'|1|2|3|4|5|6\n'.repeat(19_000)}`);
  refused('<b>a</b> '.repeat(MOST_NODES), 'html');
});
