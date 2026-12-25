/**
 * One wrong reading for each rule of the check, made by hand: the pieces cover the source, the page draws what they
 * say, and one rule is broken, that one and no other. So each rule is seen to refuse by itself. Slice T5.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { RULES } from '../../src/core/tasks/document/check/rules.mjs';
import { brokenRules, shownWhole } from '../../src/core/tasks/document/check/whole.mjs';
import { PARSERS } from '../../src/core/tasks/document/read.mjs';

/** The pieces are written as `[form, characters, more]`; the source is their characters, one after the other. */
const block = (type, quotes = 0, level) => ['block', '', { type, quotes, ...(level ? { level } : {}) }];
const t = (characters) => ['same', characters];
const nl = ['space', '\n'];
const sp = ['space', ' '];
const gt = ['quote', '>'];
/** A link points at characters of the source, by their place. */
const close = (characters, from, to = from) => ['close', characters, { target: { from, to } }];
const comment = (more = {}) => ['left', '<!---->', { kind: 'comments', ...more }];
const image = (characters) => ['left', characters, { kind: 'images' }];

const words = (text, more) => ({ type: 'text', text, ...more });
const p = (...children) => ({ type: 'paragraph', children: children.map((one) => (typeof one === 'string' ? words(one) : one)) });
const h = (level, text) => ({ type: 'heading', level, id: text, children: [words(text)] });
const code = (text, language = '') => ({ type: 'code', language, text });
const quote = (...blocks) => ({ type: 'quote', blocks });
const list = (start, ...blocks) => ({ type: 'list', ordered: start !== null, start, items: [{ checked: null, blocks }] });
const table = (head, ...rows) => ({ type: 'table', head: head.map((one) => [words(one)]), rows: rows.map((row) => row.map((one) => [words(one)])) });
const link = (kind, address, text = 'a', more = {}) => ({ type: 'link', kind, address, ...more, children: text === '' ? [] : [words(text)] });

const head = [['bar', '|'], block('cell'), t('a'), ['bar', '|']];
const dashes = ['dashes', '|-|'];
const fence = [['fence', '```'], nl];
const quotedCode = [gt, sp, ['fence', '```'], nl, gt, sp, block('code', 1), t('a')];

/** `[rule, what is wrong, pieces, blocks]` */
const WRONG = [
  ['form', 'a word called an escape', [block('paragraph'), ['escape', 'x'], t('*')], [p('*')]],
  ['drawn', 'another word', [block('paragraph'), t('a')], [p('b')]],
  ['drawn', 'the words after an item, in the item', [['bullet', '-'], sp, block('paragraph'), t('a'), ['space', '\n\n'], block('paragraph'), t('b')], [list(null, p('a'), p('b'))]],
  ['drawn', 'a link that never closes', [block('paragraph'), ['open', '['], t('a')], [p(link('project', 'b'))]],

  ['first-place','the mark of the byte order after a word', [block('paragraph'), t('a'), ['first', '\ufeff']], [p('a')]],
  ['line-start', 'a bullet in the middle of a line', [block('paragraph'), t('a'), sp, ['bullet', '-'], sp, block('paragraph'), t('b')], [p('a'), list(null, p('b'))]],
  ['block-apart', 'one word as two blocks', [block('paragraph'), t('a'), block('paragraph'), t('b')], [p('a'), p('b')]],
  ['words-place', 'a word after its block', [block('paragraph'), t('a'), sp, t('b')], [p('a')]],
  ['words-place', 'a word in no block', [t('a')], []],
  ['words-place', 'a word in the address of a link', [block('paragraph'), ['open', '['], t('a'), ['to', ']('], t('b'), close(')', 0)], [p(link('refused', ''))]],
  ['sign-place', 'an escape after its block', [block('paragraph'), t('a'), sp, ['escape', '\\']], [p('a')]],
  ['words-joined', 'a comment between two digits', [block('paragraph'), t('1'), comment(), t('0')], [p('10')]],
  ['words-joined', 'a picture after a digit', [block('paragraph'), t('1'), ['picture', '!['], t('0'), ['to', ']('], image('b'), ['shut', ')']], [p('10')]],
  ['words-joined', 'a picture before a digit', [block('paragraph'), ['picture', '!['], t('1'), ['to', ']('], image('b'), ['shut', ')'], t('0')], [p('10')]],

  ['quote-depth', 'a line after a quoted heading, in the quote', [gt, sp, ['hash', '#'], sp, block('heading', 1, 1), t('a'), nl, block('paragraph', 1), t('b')], [quote(h(1, 'a'), p('b'))]],
  ['quote-depth', 'a quote that is not drawn', [gt, sp, block('paragraph'), t('a')], [p('a')]],
  ['only-a-paragraph', 'quoted code that goes on without its sign', [...quotedCode, ['line', '\n'], t('b')], [quote(code('a\nb'))]],
  ['only-a-paragraph', 'code of an item that goes on without its indent', [['bullet', '-'], sp, ['fence', '```'], ['space', '\n  '], block('code'), t('a'), ['line', '\n'], t('b')], [list(null, code('a\nb'))]],
  ['only-a-paragraph', 'code of an item that begins without its indent', [['bullet', '-'], sp, ...fence, block('code'), t('a')], [list(null, code('a'))]],
  ['only-a-paragraph', 'a heading that goes on', [['hash', '#'], sp, block('heading', 0, 1), t('a'), ['join', '\n'], t('b')], [h(1, 'a b')]],
  ['only-a-paragraph', 'a cell that goes on', [['bar', '|'], block('cell'), t('a'), ['join', '\n'], t('b'), ['bar', '|'], nl, dashes], [table(['a b'])]],
  ['line-quotes', 'a quote in a quote as more of its words', [gt, sp, block('paragraph', 1), t('a'), ['join', '\n> > '], t('b')], [quote(p('a b'))]],
  ['quote-in-code', 'a sign in code as the sign of a quote', [...fence, block('code'), t('a'), nl, gt], [code('a')]],

  ['number-written', 'a number with a zero that is not drawn', [['number', '01.'], sp, block('paragraph'), t('a')], [list(1, p('a'))]],
  ['counted-listed', 'a number that is not written', [['counted', '.'], sp, block('paragraph'), t('a')], [list(7, p('a'))]],
  ['hash-level', 'another level than the signs say', [['hash', '##'], sp, block('heading', 0, 1), t('a')], [h(1, 'a')]],
  ['hash-level', 'signs of a heading before a paragraph', [['hash', '#'], sp, block('paragraph'), t('a')], [p('a')]],
  ['hash-level', 'signs of a heading before nothing', [['hash', '#']], []],
  ['hashes-place', 'a sign that touches its word', [['hash', '#'], sp, block('heading', 0, 1), t('C'), ['hashes', '#']], [h(1, 'C')]],
  ['hashes-place', 'a sign on the next line', [['hash', '#'], sp, block('heading', 0, 1), t('a'), ['space', '\n '], ['hashes', '#']], [h(1, 'a')]],
  ['hashes-place', 'a sign after a paragraph', [block('paragraph'), t('a'), sp, ['hashes', '#']], [p('a')]],
  ['underline-level', 'another level than the line says', [block('heading', 0, 2), t('a'), nl, ['underline', '===']], [h(2, 'a')]],
  ['underline-level', 'two lines under one heading', [block('heading', 0, 1), t('a'), nl, ['underline', '==='], nl, ['underline', '===']], [h(1, 'a')]],
  ['underline-place', 'a line further down', [block('heading', 0, 1), t('a'), ['space', '\n\n'], ['underline', '===']], [h(1, 'a')]],
  ['underline-place', 'a line after a comment', [block('heading', 0, 1), t('a'), nl, comment(), nl, ['underline', '===']], [h(1, 'a')]],
  ['underline-place', 'a line outside the quote', [gt, sp, block('heading', 1, 1), t('a'), nl, ['underline', '===']], [quote(h(1, 'a'))]],
  ['underline-place', 'a line outside the item', [['bullet', '-'], sp, block('heading', 0, 1), t('a'), nl, ['underline', '===']], [list(null, h(1, 'a'))]],
  ['heading-shown', 'a heading with no sign of it', [block('heading', 0, 1), t('a')], [h(1, 'a')]],
  ['fence-code', 'a fence before a paragraph', [...fence, block('paragraph'), t('a')], [p('a')]],
  ['fence-code', 'a fence before nothing', [['fence', '```']], []],
  ['fence-code', 'two fences before one code', [...fence, ['fence', '~~~'], nl, block('code'), t('a')], [code('a')]],
  ['fence-close', 'a fence of another sign', [...fence, block('code'), t('a'), nl, ['fence', '~~~', { last: true }]], [code('a')]],
  ['fence-close', 'a shorter fence', [['fence', '````'], nl, block('code'), t('a'), nl, ['fence', '```', { last: true }]], [code('a')]],
  ['fence-close', 'a fence outside the quote', [...quotedCode, nl, ['fence', '```', { last: true }]], [quote(code('a'))]],
  ['fence-close', 'a fence in the next quote', [...quotedCode, ['space', '\n\n'], gt, sp, ['fence', '```', { last: true }]], [quote(code('a'))]],
  ['fence-close', 'a fence after a paragraph', [block('paragraph'), t('a'), nl, ['fence', '```', { last: true }]], [p('a')]],
  ['front-place', 'the end of a front matter that is not there', [block('paragraph'), t('a'), nl, ['front', '---']], [p('a')]],
  ['language-place', 'a language with no fence', [['language', 'js'], nl, block('code'), t('a')], [code('a', 'js')]],
  ['indent-kept', 'code without its indent', [['fence', '```'], ['space', '\n  '], block('code'), t('a')], [code('a')]],
  ['line-place', 'a line of code in a paragraph', [block('paragraph'), t('a'), ['line', '\n'], t('b')], [p('ab')]],
  ['line-place', 'a tab of code in a paragraph', [block('paragraph'), t('a'), ['pad', '\t', { columns: 2 }], t('b')], [p('ab')]],
  ['pad-width', 'a tab of five columns', [...fence, block('code'), t('a'), ['pad', '\t', { columns: 5 }], t('b')], [code('ab')]],
  ['bar-cell', 'a bar before a paragraph', [['bar', '|'], block('paragraph'), t('a')], [p('a')]],
  ['bar-cell', 'a bar before nothing', [['bar', '|']], []],
  ['bar-place', 'two bars with no cell between them', [['bar', '|'], ...head, nl, dashes], [table(['a'])]],
  ['bar-place', 'a bar after a paragraph', [block('paragraph'), t('a'), ['bar', '|']], [p('a')]],
  ['dashes-place', 'dashes under a paragraph', [block('paragraph'), t('a'), nl, dashes], [p('a')]],
  ['dashes-place', 'dashes further down', [...head, ['space', '\n\n'], dashes], [table(['a'])]],
  ['dashes-place', 'dashes twice', [...head, nl, dashes, nl, dashes], [table(['a'])]],
  ['dashes-place', 'dashes outside the quote', [gt, sp, ['bar', '|'], block('cell', 1), t('a'), ['bar', '|'], nl, dashes], [quote(table(['a']))]],
  ['row-place', 'a row of no table', head, [table([], ['a'])]],
  ['row-place', 'a row further down', [...head, nl, dashes, ['space', '\n\n'], ...head], [table(['a'], ['a'])]],

  ['entity-known', 'an entity that is not read', [block('paragraph'), ['entity', '&nope;']], [p('&nope;')]],
  ['entity-known', 'an entity with other capitals', [block('paragraph'), ['entity', '&Gt;']], [p('&Gt;')]],
  ['escape-sign', 'an escape before a letter', [block('paragraph'), ['escape', '\\'], t('a')], [p('a')]],
  ['mark-side', 'a mark that opens before a space', [block('paragraph'), t('a '), ['on', '*'], t(' b'), ['off', '*']], [p('a ', words(' b', { emphasis: true }))]],
  ['mark-side', 'a mark that closes after a space', [block('paragraph'), ['on', '*'], t('a '), ['off', '*']], [p(words('a ', { emphasis: true }))]],
  ['mark-words', 'marks round nothing', [block('paragraph'), t('2 '), ['on', '*'], ['off', '*'], t(' 3')], [p('2  3')]],
  ['mark-pair', 'a mark that never closes', [block('paragraph'), t('a'), ['on', '~~'], t('b')], [p('a', words('b', { struck: true }))]],
  ['mark-pair', 'a mark that never opened', [block('paragraph'), t('a'), ['off', '*'], t('b')], [p('ab')]],
  ['tick-pair', 'more ticks at the end', [block('paragraph'), ['tick', '`'], t('a'), ['tick', '``']], [p({ type: 'code', text: 'a' })]],
  ['tick-pair', 'ticks that never close', [block('paragraph'), ['tick', '`'], t('a')], [p({ type: 'code', text: 'a' })]],
  ['picture-pair', 'a picture that never closes', [block('paragraph'), ['picture', '!['], t('a')], [p('a')]],
  ['picture-pair', 'a picture that never opened', [block('paragraph'), t('a'), ['shut', ']']], [p('a')]],

  ['link-pair', 'a link that never opened', [block('paragraph'), t('a'), close(']', 0)], [p('a')]],
  ['link-end', 'a link that ends with the sign of an address', [block('paragraph'), ['open', '['], t('a'), close('>', 0)], [p(link('refused', ''))]],
  ['link-end', 'an address that ends with the sign of a link', [block('paragraph'), ['open', '<'], t('a@b.c'), close(']', 1, 6)], [p(link('mail', 'mailto:a@b.c', 'a@b.c'))]],
  ['link-end', 'a bracket that never closes', [block('paragraph'), ['open', '['], t('a'), ['to', ']('], ['address', 'b'], close(']', 4, 5)], [p(link('project', 'b'))]],
  ['link-words', 'a link with no words', [block('paragraph'), ['open', '['], ['to', ']('], ['address', 'b'], close(')', 3, 4)], [p(link('project', 'b', ''))]],
  ['link-tail', 'the brackets of an address with no link', [block('paragraph'), t('a'), ['to', '](']], [p('a')]],
  ['link-tail', 'brackets twice', [block('paragraph'), ['open', '['], t('a'), ['to', ']('], ['to', ']('], ['address', 'b'], close(')', 6, 7)], [p(link('project', 'b'))]],
  ['link-tail', 'a gap before the address', [block('paragraph'), ['open', '['], t('a'), ['to', ']('], ['gap', ' '], ['address', 'b'], close(')', 5, 6)], [p(link('project', 'b'))]],
  ['link-tail', 'two addresses', [block('paragraph'), ['open', '['], t('a'), ['to', ']('], ['address', 'b'], ['address', 'c'], close(')', 4, 5)], [p(link('project', 'b'))]],
  ['link-tail', 'an address among the words', [block('paragraph'), ['open', '['], t('a'), ['address', 'b'], close(']', 0)], [p(link('refused', ''))]],
  ['link-target', 'a word in brackets as its own address', [block('paragraph'), ['open', '['], t('a'), close(']', 1, 2)], [p(link('project', 'a'))]],
  ['link-target', 'an address that is written otherwise, and not listed', [block('paragraph'), ['open', '['], t('a'), ['to', ']('], ['address', 'b&amp;c'], close(')', 4, 11)], [p(link('project', 'b&c'))]],
  ['link-goes', 'another address', [block('paragraph'), ['open', '['], t('a'), ['to', ']('], ['address', 'b'], close(')', 4, 5)], [p(link('project', 'bc'))]],
  ['link-goes', 'another kind', [block('paragraph'), ['open', '['], t('a'), ['to', ']('], ['address', 'x:b'], close(')', 4, 7)], [p(link('project', 'x:b'))]],
  ['link-goes', 'another site', [block('paragraph'), ['open', '['], t('a'), ['to', ']('], ['address', 'http://b/'], close(')', 4, 13)], [p(link('web', 'http://b/', 'a', { host: 'c' }))]],
  ['link-differs', 'no warning', [block('paragraph'), ['open', '['], t('e.org'), ['to', ']('], ['address', 'http://b/'], close(')', 8, 17)], [p(link('web', 'http://b/', 'e.org', { host: 'b' }))]],
  ['link-differs', 'a warning about nothing', [block('paragraph'), ['open', '['], t('a'), ['to', ']('], ['address', 'b'], close(')', 4, 5)], [p(link('project', 'b', 'a', { differs: true }))]],
];

/** The source, its pieces with their places, and the page: what is left out and the headings are listed as they are. */
function made(forms, blocks) {
  const source = forms.map(([, characters]) => characters).join('');
  let at = 0;
  const pieces = forms.map(([as, characters, more]) => ({ from: at, to: (at += characters.length), as, ...more }));
  const omitted = pieces.filter((piece) => piece.as === 'left').map(({ from, to, kind }) => ({ kind, from, to, text: source.slice(from, to) }));
  const headings = (list) => list.flatMap((one) => (one.type === 'heading' ? [{ id: one.id, level: one.level, text: one.id }] : headings(one.blocks ?? one.items ?? [])));
  return { source, pieces, page: { blocks, contents: headings(blocks), left: { omitted, comments: 1, images: 1 } } };
}

test('each rule of the check refuses by itself the reading that breaks it alone', () => {
  for (const [rule, name, forms, blocks] of WRONG) {
    const { source, pieces, page } = made(forms, blocks);
    assert.deepEqual(brokenRules(source, pieces, page), [rule], `${name}: ${JSON.stringify(source)}`);
    assert.equal(shownWhole(source, pieces, page), false, name);
    const right = PARSERS.markdown(source);
    assert.deepEqual(brokenRules(source, right.pieces, right), [], `${name}: the document is read when nothing is wrong`);
  }
});

const [A, B] = [{ from: 0, to: 0, as: 'block', type: 'paragraph', quotes: 0 }, { from: 0, to: 1, as: 'same' }];
const NOTHING = { contents: [], left: { omitted: [] } };

test('the same for the rules about the pieces as a whole, and about the two lists beside the page', () => {
  for (const [name, source, pieces, text] of [
    ['a character in no piece', 'a-b', [A, B, { from: 2, to: 3, as: 'same' }], 'ab'], ['one in two pieces', 'ab', [A, { ...B, to: 2 }, { from: 1, to: 2, as: 'same' }], 'abb'],
    ['the last one in none', 'ab', [A, B], 'a'], ['a piece that ends before it begins', 'a', [A, B, { from: 1, to: 0, as: 'same' }, { from: 0, to: 1, as: 'same' }], 'aa'],
  ]) assert.deepEqual(brokenRules(source, pieces, { ...NOTHING, blocks: [p(text)] }), ['tiles'], name);

  const gone = made([block('paragraph'), t('a'), comment()], [p('a')]);
  const entry = gone.page.left.omitted[0];
  for (const [name, left] of [
    ['not listed', { omitted: [], comments: 1 }], ['listed twice', { omitted: [entry, entry], comments: 1 }], ['with other words', { omitted: [{ ...entry, text: '<!--a-->' }], comments: 1 }],
    ['at another place', { omitted: [{ ...entry, from: 0 }], comments: 1 }], ['with another end', { omitted: [{ ...entry, to: 9 }], comments: 1 }], ['not counted', { omitted: [entry], comments: 0 }],
  ]) assert.deepEqual(brokenRules(gone.source, gone.pieces, { ...gone.page, left }), ['listed'], name);

  const titled = made([['hash', '#'], sp, block('heading', 0, 1), t('a')], [h(1, 'a')]);
  for (const [name, contents] of [
    ['no heading', []], ['one more', [...titled.page.contents, ...titled.page.contents]], ['another word', [{ id: 'a', level: 1, text: 'b' }]], ['another level', [{ id: 'a', level: 2, text: 'a' }]], ['another name', [{ id: 'b', level: 1, text: 'a' }]],
  ]) assert.deepEqual(brokenRules(titled.source, titled.pieces, { ...titled.page, contents }), ['contents'], name);
  for (const { source, pieces, page } of [gone, titled]) assert.deepEqual(brokenRules(source, pieces, page), []);
});

test('every rule that the check applies has its wrong reading here', () => {
  const folder = new URL('../../src/core/tasks/document/check/', import.meta.url);
  const applied = readdirSync(folder).flatMap((file) => [...readFileSync(new URL(file, folder), 'utf8').matchAll(/must\(state, '([^']+)'/g)].map((found) => found[1]));
  const named = Object.keys(RULES).sort();
  assert.deepEqual([...new Set(applied)].sort(), named, 'each rule has a name and a meaning');
  assert.deepEqual([...new Set([...WRONG.map(([rule]) => rule), 'tiles', 'listed', 'contents'])].sort(), named);
});
