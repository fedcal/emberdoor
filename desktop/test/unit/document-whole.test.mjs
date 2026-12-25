/**
 * The proof that a page shows its source whole: random documents judged by the place of each word, and mistakes put
 * into the answer of the parser, one at a time, to see the check refuse each. Slice T5, with document-findings.test.mjs.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FORMS, meaning } from '../../src/core/tasks/document/check/grammar.mjs';
import { shownWhole, tiles } from '../../src/core/tasks/document/check/whole.mjs';
import { NAMED } from '../../src/core/tasks/document/entities.mjs';
import { entity } from '../../src/core/tasks/document/links.mjs';
import { LARGEST, PARSERS, readDocument, readWith } from '../../src/core/tasks/document/read.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const parse = PARSERS.markdown;
/** What the reader answers when its parser makes this mistake. */
const answer = (source, mistake) => readWith({ ...PARSERS, markdown: (text) => { const page = structuredClone(parse(text)); return mistake(page, text) ?? page; } }, source);
const refused = (source, mistake, name) => {
  assert.equal(answer(source, () => undefined).ok, true, `${name}: read without the mistake`);
  assert.deepEqual(answer(source, mistake), { ok: false, reason: 'not-shown-whole' }, `${name}: ${source}`);
};

/** Every node of a tree. */
const nodes = (value) => {
  if (Array.isArray(value)) return value.flatMap(nodes);
  if (typeof value !== 'object' || value === null) return [];
  return [value, ...Object.values(value).flatMap(nodes)];
};
const textNode = (page, word) => nodes(page.blocks).find((node) => typeof node.text === 'string' && node.text.includes(word));

function random(first) {
  let seed = first;
  return (below) => { seed = (Math.imul(seed, 48271) + 1) >>> 0; return (seed >>> 8) % below; };
}
const PIECES = [' ', ' ', '\n', '\n', '\n\n', '\r\n', '\r', '\t', '    ', '- ', '-\t', '1. ', '007. ', '[ ] ', '[x] ', '> ', '>', '# ', ' #\n', '===', '---', '```', '```js ', '~~~', '`', '``', '*', '**', '_', '~~', '[', ']', '(', ')', '![', '](', '][', '][r]', '[r]: https://e.org/A "t"\n', ']: ', '[ ](', '<', '>', '</', '<br>', '<br ', '<b ', '</b', '<!', '<?', '<!--', '-->', '<https://e.org/', '<me@e.org>', 'https://e.org/?b=', 'www.e.org/', '/../', '|', '\\|', '|-|-|\n', '|a|b|\n|-|-|\n', '\\', '\\\n', '&', '&amp;', '&#110;', '&nbsp;', '&#x202e;', ';', '"', ' "', '=', '1', '\u202e', '\u00a0', '\ufeff', '\u2028', '\ud800', '😀', '\ufe0f', 'javascript:', '\f'];
/** Words that are there once each, at random places between the signs of the format. */
const written = (next, most) => Array.from({ length: next(most) }, (_, at) => (next(3) === 0 ? `zq${at}q` : PIECES[next(PIECES.length)])).join('');

test('random documents: each word is in the page or in the list at the very place where it is written', () => {
  const next = random(11);
  for (let i = 0; i < 12_000; i += 1) {
    const source = written(next, i % 2 ? 14 : 45);
    const answered = readDocument(source);
    assert.equal(answered.ok, true, `${answered.reason} ${JSON.stringify(source)}`);
    const { blocks, left, pieces } = parse(source);
    assert.ok(tiles(source, pieces));
    const texts = nodes(blocks).map((node) => node.text ?? '');
    const addresses = nodes(blocks).map((node) => node.address ?? '');
    for (const { 0: word, index: from } of source.matchAll(/zq[0-9]+q/g)) {
      const to = from + word.length;
      const piece = pieces.find((one) => one.from <= from && one.to >= to);
      const about = `${word} in ${JSON.stringify(source)}`;
      assert.ok(['same', 'address', 'left', 'language'].includes(piece?.as), `${piece?.as}: ${about}`);
      if (piece.as === 'left') assert.ok(left.omitted.some((one) => one.from === piece.from && one.to === piece.to && one.text.includes(word)), about);
      else if (piece.as === 'address') assert.ok(addresses.some((one) => one.includes(word)), about);
      else if (piece.as === 'language') assert.ok(nodes(blocks).some((node) => node.language?.includes(word)), about);
      // Only in a text, and in one: a word beside an address that repeats it is judged by itself.
      else assert.equal(texts.filter((text) => text.includes(word)).length, 1, about);
    }
  }
});

const HOLDERS = ['', '', '', ' ', '  ', '    ', '\t', '> ', '> ', '>', '>\t', '- ', '-', '-\t', '1. ', '7) ', '-      ', '- [ ] ', '<!-- c -->', '<!-- > --> ', '<!--'];
const HELD = ['', '', 'a', '# h', '#', '```', '```js x', '~~~', '===', '---', '|a|', '|-|', 'a|b', '-|-', '[r]: x', '[r]', '-->', '--> a', '    a', '`a', 'b` c', '**a', 'b**', '![a](b)c', 'a  ', '[a](', 'b)'];

test('no document of quotes, items, tables and code is refused, however its lines stand', () => {
  const next = random(5);
  const line = () => `${Array.from({ length: next(4) }, () => HOLDERS[next(HOLDERS.length)]).join('')}${HELD[next(HELD.length)]}`;
  const once = ['-\t> -\n\n\n\ta', '- > 1. \n\n    a', '> <!--\n> a\n><!-- c -->-      #', '|a|\n|-|\n- |b|\n  |-|', '\ufeff- a\n  b\n\n  c', '- [ ] - a\n  - b\n    - c'];
  for (const source of [...once, ...Array.from({ length: 12_000 }, () => Array.from({ length: 1 + next(7) }, line).join('\n'))]) {
    assert.equal(readDocument(source).ok, true, JSON.stringify(source));
  }
});

/** Takes a word out of the page and gives its characters another form, as a parser that swallows it would. */
const swallow = (word, as) => (page, source) => {
  const from = source.lastIndexOf(word);
  const to = from + word.length;
  const at = page.pieces.findIndex((piece) => piece.from <= from && piece.to >= to);
  const whole = page.pieces[at];
  const parts = [{ ...whole, to: from }, { from, to, as }, { ...whole, from: to }].filter((piece) => piece.to > piece.from);
  const node = nodes(page.blocks).filter((one) => typeof one.text === 'string' && one.text.includes(word)).at(-1);
  node.text = node.text.split(word).slice(0, -1).join(word) + node.text.split(word).at(-1);
  if (page.contents[0]?.text.includes(word)) page.contents[0].text = node.text.trim();
  return { ...page, pieces: [...page.pieces.slice(0, at), ...parts, ...page.pieces.slice(at + 1)] };
};

test('a word or a sign that is lost is noticed, whatever the parser calls it, also when a repetition would cover it', () => {
  /** Each shows the letters of the lost words more often than they are written. */
  const COVERS = ['', 'https://e.org/never10 <https://e.org/never10>\n\n', '[never][r] [10][r] [a][r]\n\n[r]: https://e.org/never10\n\n', '&#110;&#101;&#118;er\n\n', '1. a\n2. b\n\n'];
  for (const cover of COVERS) {
    for (const [word, source] of [['never', 'It was never tried.'], ['never ', '# It was never tried'], ['10', '- costs 10 euro'], ['tried', 'never tried'], ['x', '|a|x|\n|-|-|'], ['never', '```\nnever\n```']]) {
      for (const as of Object.keys(FORMS)) refused(`${cover}${source}`, swallow(word, as), `${word} as ${as}`);
    }
  }
  for (const [sign, source] of [
    ['-', 'take -5 now'], ['>', 'a > b'], ['>', 'a >'], ['|', 'a | b'], ['|', 'a |'], ['#', 'a # b'], ['#', 'a #'], ['=', 'a = b'], ['(', 'a ( b'], [')', 'a )'], ['*', 'a * b'], ['~', 'a ~ b'],
    ['`', 'a ` b'], ['!', 'a != b'], ['[', 'a [ b'], [']', 'a ]'], ['<', 'a < b'], ['\\', 'a \\ b'], ['.', '1.5 is it'], ['&', 'a & b'], ['"', 'a " b'], ['```', '````\na\n```\n````'], [' ', 'a b'], ['    ', '```\nif:\n    never\n```'],
  ]) for (const as of Object.keys(FORMS)) refused(source, swallow(sign, as), `${sign} as ${as}`);
});

test('what the page shows is what the source says, value by value', () => {
  const change = (find, key, value) => (page) => { const node = nodes(page.blocks).find(find); assert.ok(node); node[key] = value; };
  const type = (name) => (node) => node.type === name;
  for (const [name, source, mistake] of [
    ['another word', 'It was never tried.', (page) => { textNode(page, 'never').text = 'It was often tried.'; }],
    ['letters in another order', 'It was never tried.', (page) => { textNode(page, 'never').text = 'It was reven tried.'; }],
    ['a struck word that is not struck', 'We ~~never~~ keep it', change((node) => node.struck, 'struck', undefined)],
    ['a struck word made of nothing', 'We never keep it', change((node) => node.text, 'struck', true)],
    ['another first number', '4. a\n5. b', change(type('list'), 'start', 5)], ['numbers for signs', '- a', change(type('list'), 'ordered', true)],
    ['a tick that nobody made', '- [ ] tried', change((node) => node.checked === false, 'checked', true)], ['a tick that is gone', '- [x] tried', change((node) => node.checked, 'checked', null)],
    ['another address', '[a](https://e.org/x)', change(type('link'), 'address', 'https://evil.example/')], ['another site', '[a](https://e.org/x)', change(type('link'), 'host', 'e.com')],
    ['another address for a mail', '<me@e.org>', change(type('link'), 'address', 'mailto:you@e.org')], ['another file', '[a](docs/a.md)', change(type('link'), 'address', 'docs/b.md')],
    ['a bare address that goes elsewhere', 'https://e.org/x', change(type('link'), 'address', 'https://e.org/y')], ['another address from a definition', '[a][r]\n\n[r]: https://e.org', change(type('link'), 'address', 'https://e.com/')],
    ['another address where the written one has a sign to read', '[a][r]\n\n[r]: https://e.org/?a=1&b=2', change(type('link'), 'address', 'https://e.org/?a=1&b=3')],
    ['another address where the written one has an escape', '[a](docs/a\\_b.md)', change(type('link'), 'address', 'docs/a_c.md')], ['another address where the written one has an entity', '[a](docs/a&amp;b.md)', change(type('link'), 'address', 'docs/a&c.md')],
    ['another language','```js\na\n```', change(type('code'), 'language', 'py')], ['an indent that is gone', '```\nif:\n    a\n```', change(type('code'), 'text', 'if:\na')],
    ['another level', '# a', change(type('heading'), 'level', 2)], ['a heading of nothing', 'a\n===', change(type('heading'), 'level', 2)],
    ['a node of another kind', 'a', change(type('text'), 'type', 'html')],
    ['a quote that is no quote', '> a', (page) => { page.blocks = page.blocks[0].blocks; }], ['a quote made of nothing', 'a', (page) => { page.blocks = [{ type: 'quote', blocks: page.blocks }]; }],
    ['two blocks in another order', 'one\n\ntwo', (page) => { page.blocks.reverse(); }], ['a block shown twice', 'one', (page) => { page.blocks.push(page.blocks[0]); }], ['a block that is gone', 'one\n\none', (page) => { page.blocks.pop(); }],
    ['two blocks joined', 'Cost 1\n\n0 days', (page) => { const [one, two] = page.blocks; one.children[0].text += two.children[0].text; page.blocks.pop(); page.pieces = page.pieces.filter((piece) => piece.as !== 'block' || piece.from === 0); }],
    ['a cell in another row', '|a|b|\n|-|-|\n|c|d|', (page) => { const [table] = page.blocks; table.rows = [table.rows[0].slice(0, 1), table.rows[0].slice(1)]; }],
    ['a row above the names', '|a|\n|-|\n|c|', (page) => { const [table] = page.blocks; [table.head, table.rows] = [[], [table.head, ...table.rows]]; }],
    ['a table of contents without a heading', '# a', (page) => { page.contents = []; }], ['one with another name', '# a', (page) => { page.contents[0].text = 'b'; }],
    ['a comment that is not listed', 'a <!-- never --> b', (page) => { page.left.omitted = []; }], ['one that is listed with other words', 'a <!-- never --> b', (page) => { page.left.omitted[0].text = '<!-- always -->'; }],
    ['one that is not counted', 'a <!-- never --> b', (page) => { page.left.comments = 0; }], ['one whose place is another', 'a <!-- never --> b', (page) => { page.left.omitted[0].from += 1; }],
    ['a comment that joins two words', '1<!-- a -->0', (page) => { textNode(page, '1 0').text = '10'; for (const piece of page.pieces) delete piece.apart; }],
    ['a number that is written otherwise, and not listed', '1. a\n7. b', (page) => { page.left.omitted = []; page.pieces = page.pieces.map((piece) => (piece.as === 'left' ? { ...piece, as: 'number' } : piece)); }],
  ]) refused(source, (page) => { mistake(page); }, name);
});

test('T5-17: what a link is, and whether its words name another place, are worked out again', () => {
  const change = (key, value) => (page) => { const link = nodes(page.blocks).find((node) => node.type === 'link'); if (value === undefined) delete link[key]; else link[key] = value; };
  for (const [name, source, mistake] of [
    ['a refused link that may be opened', '[a](javascript:x)', change('kind', 'project')], ['a link to a site called a file', '[a](https://e.org)', change('kind', 'project')], ['a file called a site', '[a](e.org)', change('kind', 'web')],
    ['a file opened as a site', '[a](e.org)', (page) => Object.assign(nodes(page.blocks).find((node) => node.type === 'link'), { kind: 'web', address: 'http://e.org/', host: 'e.org' }) && undefined],
    ['a site with a name before it', '[a](https://bank.example@evil.example)', (page) => Object.assign(nodes(page.blocks).find((node) => node.type === 'link'), { kind: 'web', address: 'https://bank.example@evil.example/', host: 'evil.example' }) && undefined],
    ['a heading called a file', '[a](#b)', change('kind', 'project')], ['a mail called a file', '<me@e.org>', change('kind', 'project')], ['a file written as a mail', '[a](me@e.org)', (page) => Object.assign(nodes(page.blocks).find((node) => node.type === 'link'), { kind: 'mail', address: 'mailto:me@e.org' }) && undefined],
    ['a warning that is gone', '[bank.example](https://evil.example)', change('differs')], ['a warning about nothing', '[here](https://e.org)', change('differs', true)], ['a warning that is no warning', '[bank.example](https://evil.example)', change('differs', 'no')],
    ['a value that no link has', '[here](docs/a.md)', change('host', 'e.org')],
  ]) refused(source, mistake, name);
});

/** Gives some characters other forms, in the pieces only: `forms` are `[length, form]`, in order. */
const reformed = (page, from, to, forms) => {
  const inside = [];
  let at = from;
  for (const [length, as] of forms) { inside.push({ from: at, to: at + length, as }); at += length; }
  const cutBy = page.pieces.flatMap((piece) => (piece.to <= from || piece.from >= to ? [piece] : [{ ...piece, to: Math.max(piece.from, from) }, { ...piece, from: Math.min(piece.to, to) }].filter((part) => part.to > part.from)));
  page.pieces = [...cutBy.filter((piece) => piece.to <= from), ...inside, ...cutBy.filter((piece) => piece.from >= to)];
};

test('a sign that could be markup is no markup where it is not', () => {
  const code = (page) => nodes(page.blocks).find((node) => node.type === 'code' && node.mark);
  for (const [name, source, mistake] of [
    ['a power sign as two marks round nothing', '2 ** 3', (page) => { page.blocks[0].children[0].text = '2  3'; reformed(page, 2, 4, [[1, 'on'], [1, 'off']]); }],
    ['two signs of a product as marks', 'a * b * c', (page) => { page.blocks[0].children = [{ type: 'text', text: 'a ' }, { type: 'text', text: ' b ', emphasis: true }, { type: 'text', text: ' c' }]; reformed(page, 2, 7, [[1, 'on'], [3, 'same'], [1, 'off']]); }],
    ['the last line of code as a quote', '```\na\n>\n```', (page) => { code(page).text = 'a'; reformed(page, 5, 7, [[1, 'space'], [1, 'quote']]); }],
    ['a second sign in quoted code', '> ```\n> a\n> >\n> ```', (page) => { code(page).text = 'a'; reformed(page, 9, 13, [[1, 'space'], [1, 'quote'], [1, 'space'], [1, 'quote']]); }],
    ['the last line of indented code as a quote', '    a\n    >', (page) => { code(page).text = 'a'; reformed(page, 5, 11, [[5, 'space'], [1, 'quote']]); }],
    ['the last line of code as a rule', '```\na\n---\n```', (page) => { code(page).text = 'a'; reformed(page, 5, 9, [[1, 'space'], [3, 'rule']]); }],
    ['the indent of the first line of code', '```\n  a\nb\n```', (page) => { code(page).text = 'a\nb'; page.pieces = page.pieces.filter((piece) => piece.as !== 'block'); reformed(page, 4, 7, [[2, 'space'], [0, 'block'], [1, 'same']]); Object.assign(page.pieces.find((piece) => piece.as === 'block'), { type: 'code', quotes: 0 }); }],
    ['an empty cell', '|a|b|c|\n|-|-|-|\n|1||3|', (page) => { page.blocks[0].rows[0].splice(1, 1); page.pieces = page.pieces.filter((piece) => !(piece.as === 'block' && piece.from === 19)); }],
    ['the end of a picture as an end of nothing', 'a ![b](c) d', (page) => { page.pieces = page.pieces.map((piece) => (piece.as === 'shut' ? { ...piece, as: 'close' } : piece)); }],
  ]) refused(source, mistake, name);
  const ruled = readDocument('a\n\n* * *\n\nb');
  assert.deepEqual([ruled.left.rules, ruled.left.omitted], [1, [{ kind: 'rules', text: '* * *', from: 3, to: 8 }]], 'a line across the page is not drawn, and is listed');
});

test('lines of code keep their indent, whatever holds them, and none is refused for it', () => {
  for (const [source, wanted] of [
    ['```\n  a\nb\n```', '  a\nb'], ['>```\n> a\n>  b\n> ```', 'a\n b'], ['- ```\n  a\n    b\n  ```', 'a\n  b'], ['- > ```\n  > a\n  >   b', 'a\n  b'], ['+ - >```js\n    >a', 'a'], ['+ - >```js\n  a', ''], ['> ```\n>\n> > a', '\n> a'], ['- >~~~\n> > a', ''], ['- \n  >\n  ```\n  a', 'a'], ['- a\n\n  ```\n\n   b\n  ```', '\n b'],
    ['- x\n\n\t```\n\tif:\n\t\ta\n\t```', 'if:\n    a'], ['> ```\n>\ta', '  a'], ['    a\n\tb\n\t\tc', 'a\nb\n    c'], ['1. <!-- > -->~~~\n>', ''], ['  ```\n    a\n b\n  ```', '  a\nb'],
  ]) {
    const tree = readDocument(source);
    assert.equal(tree.ok, true, `${tree.reason} ${JSON.stringify(source)}`);
    assert.equal(nodes(tree.blocks).find((node) => node.type === 'code').text, wanted, JSON.stringify(source));
  }
});

test('a mark inside the words of a link never pairs with one outside, or both signs would go unseen', () => {
  for (const [source, wanted] of [['[a*](x)*', ['a*', '*']], ['*[a*](x)', ['*', 'a*']], ['![a*](x)*', ['a* *']], ['*[a](x)*', ['a']], ['*a[*b*](x)*', ['a', 'b']]]) {
    const texts = nodes(readDocument(source).blocks).map((node) => node.text).filter((text) => text !== undefined);
    assert.deepEqual(texts, wanted, source);
  }
});

test('the pieces have no gap, no overlap and no end before the end', () => {
  const shift = (key, by) => (page) => { page.pieces[2][key] += by; };
  for (const [name, mistake] of [
    ['a gap', shift('from', 1)], ['an overlap', shift('from', -1)], ['a longer one', shift('to', 1)], ['a shorter one', shift('to', -1)],
    ['one gone', (page) => { page.pieces.splice(2, 1); }], ['one twice', (page) => { page.pieces.splice(2, 0, page.pieces[2]); }], ['the last gone', (page) => { page.pieces.pop(); }],
    ['none', (page) => { page.pieces = []; }], ['a form that is not one', (page) => { page.pieces[2].as = 'toString'; }],
  ]) refused('It *was* never tried.\n\n- a <!-- b --> c', mistake, name);
  assert.equal(shownWhole('', [], { blocks: [], contents: [], left: { omitted: [] } }), true);
});

test('random mistakes in random documents are refused', () => {
  const next = random(23);
  const pick = (list) => list[next(list.length)];
  const MISTAKES = [
    // A letter less, or two that change places, in what is drawn.
    (page) => { const node = pick(nodes(page.blocks).filter((one) => /zq/.test(one.text ?? ''))); if (!node) return false; const at = node.text.indexOf('zq'); node.text = node.text.slice(0, at) + node.text.slice(at + 1); return true; },
    // A piece that is said to be of another form.
    (page) => { const piece = pick(page.pieces.filter((one) => one.as === 'same')); if (!piece) return false; piece.as = pick(Object.keys(FORMS).filter((as) => !['same', 'address', 'language'].includes(as))); return true; },
    (page) => { if (page.left.omitted.length === 0) return false; page.left.omitted.splice(next(page.left.omitted.length), 1); return true; },
    (page) => { const at = page.pieces.findIndex((one) => one.as === 'same'); if (at === -1) return false; page.pieces.splice(at, 1); return true; },
    (page) => { const texts = nodes(page.blocks).filter((one) => /zq/.test(one.text ?? '')); if (texts.length < 2 || texts[0].text === texts[1].text) return false; [texts[0].text, texts[1].text] = [texts[1].text, texts[0].text]; return true; },
    (page) => { const node = pick(nodes(page.blocks).filter((one) => one.type === 'link' && one.address !== '')); if (!node) return false; node.address = node.address.slice(0, -1); return true; },
  ];
  const made = MISTAKES.map(() => 0);
  for (let i = 0; i < 12_000; i += 1) {
    const source = written(next, 30);
    const kind = i % MISTAKES.length;
    let changed = false;
    const answered = answer(source, (page) => { changed = MISTAKES[kind](page); });
    if (!changed) continue;
    made[kind] += 1;
    assert.equal(answered.ok, false, `${kind} ${JSON.stringify(source)}`);
  }
  assert.ok(made.every((times) => times > 100), String(made));
});

test('the check reads nothing of the parser but the names of the entities, and what it means to name another place', () => {
  const folder = path.join(ROOT, 'desktop', 'src', 'core', 'tasks', 'document');
  const importsOf = (file) => [...readFileSync(path.join(folder, file), 'utf8').matchAll(/ from '([^']+)'/g)].map((found) => found[1]);
  const files = readdirSync(path.join(folder, 'check'));
  const from = files.flatMap((file) => importsOf(path.join('check', file)));
  assert.deepEqual([...new Set(from)].filter((name) => !files.includes(name.replace('./', ''))).sort(), ['../../../plain.mjs', '../elsewhere.mjs', '../entities.mjs']);
  assert.deepEqual([...importsOf('elsewhere.mjs'), ...importsOf('entities.mjs')], [], 'these two know nothing of the parser');
});

/** The number of the character of each name, as the HTML standard has it; checked with the list in the package `character-entities`. */
const STANDARD = {
  AMP: 0x26, COPY: 0xa9, GT: 0x3e, LT: 0x3c, NewLine: 0xa, QUOT: 0x22, Tab: 0x9, amp: 0x26, apos: 0x27, colon: 0x3a, copy: 0xa9, gt: 0x3e, hellip: 0x2026, larr: 0x2190, lpar: 0x28,
  lt: 0x3c, mdash: 0x2014, nbsp: 0xa0, ndash: 0x2013, num: 0x23, period: 0x2e, quot: 0x22, rarr: 0x2192, rpar: 0x29, sol: 0x2f, times: 0xd7,
};

test('T5-16: the table of the entities is the one of the standard, and both sides read a name with its capitals', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(NAMED).map(([name, sign]) => [name, sign.codePointAt(0)])), STANDARD);
  assert.ok(Object.keys(NAMED).every((name) => meaning(`&${name};`) === NAMED[name] && entity(name) === NAMED[name] && NAMED[name].length === 1));
  for (const name of ['Gt', 'Lt', 'Colon', 'Larr', 'Rarr', 'Num', 'Mdash', 'tab', 'newline', 'nope']) assert.deepEqual([meaning(`&${name};`), entity(name)], [null, `&${name};`]);
  assert.deepEqual([meaning('&amp;'), meaning('&#65;'), meaning('&#x41;'), meaning('&#0;')], ['&', 'A', 'A', null]);
});

test('only an exact form is markup: a tag with anything more is text', () => {
  for (const tag of ['<br>', '<br/>', '<br />', '<BR>']) assert.equal(FORMS.break.test(tag), true, tag);
  for (const tag of ['</br>', '<br never>', '<br  >', '<brr>', '</code-skip-the-tests>', '<b>', '<wbr>']) assert.ok(!Object.entries(FORMS).some(([as, form]) => !['same', 'address', 'left'].includes(as) && form.test(tag)), tag);
});

function markdownIn(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith('.') || ['node_modules', 'dist', 'out'].includes(entry.name)) return [];
    const file = path.join(folder, entry.name);
    return entry.isDirectory() ? markdownIn(file) : /\.mdx?$/.test(entry.name) ? [file] : [];
  });
}

test('every Markdown file of this repository is read, but the one that is over the limit', () => {
  assert.ok(existsSync(path.join(ROOT, 'ROADMAP.md')));
  const files = markdownIn(ROOT).map((file) => [path.relative(ROOT, file), readFileSync(file)]);
  assert.ok(files.length > 800, String(files.length));
  const unread = files.map(([file, bytes]) => [file, readDocument(bytes).reason, bytes.length > LARGEST]).filter(([, reason]) => reason !== undefined);
  assert.deepEqual(unread.filter(([, reason, large]) => reason !== 'too-large' || !large), []);
  const roadmap = readFileSync(path.join(ROOT, 'ROADMAP.md'), 'utf8');
  assert.equal(readDocument(roadmap.slice(0, LARGEST)).ok, true, 'what fits of it is read');
});
