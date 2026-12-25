/** The rules of the project's documents (slice T6): where a link leads, which pages are old, and how a large file is cut. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatOf, groupsOf, outlineOf, targetOf } from '../../src/parts/documents/groups.mjs';
import { HEAVIEST, pageOf, PART, partsOf } from '../../src/parts/documents/pages.mjs';
import { KINDS_LEFT } from '../../src/core/tasks/document/ledger.mjs';
import { LARGEST } from '../../src/core/tasks/document/read.mjs';

const bytes = (text) => new TextEncoder().encode(text);
const page = (text, more = {}) => pageOf(bytes(text), { format: 'markdown', ...more });

test('the name of a file says how it is read, and any other file is no document', () => {
  assert.deepEqual(['a.md', 'b/C.MARKDOWN', 'x.html', 'x.htm'].map(formatOf), ['markdown', 'markdown', 'html', 'html']);
  for (const other of ['a.mjs', 'md', 'a.md.exe', 'folder.md/file', '.env']) assert.equal(formatOf(other), null, other);
});

test('a link is followed from the folder of its page, and never out of the project', () => {
  const from = 'docs/guide/start.md';
  assert.deepEqual(targetOf(from, '../adr/0002.md#why'), { file: 'docs/adr/0002.md', heading: 'why' });
  assert.deepEqual(targetOf(from, 'a%20page.md'), { file: 'docs/guide/a page.md', heading: null });
  assert.deepEqual(targetOf(from, './more/../x.md?plain=1#A%20b'), { file: 'docs/guide/x.md', heading: 'A b' });
  assert.deepEqual(targetOf(from, '../../readme.md'), { file: 'readme.md', heading: null });
  const outside = ['../../../secret.md', '../../../docs/guide/start.md', '%2e%2e/%2e%2e/%2E%2E/secret.md', '..%2f..%2f..%2fsecret.md', 'a%5C..%5Cb.md', 'a%00.md', '%zz.md', 'x/../../../../y.md'];
  for (const address of outside) assert.equal(targetOf(from, address), null, address);
});

test('of a page are kept its title, the documents it leads to and the files it names', () => {
  const text = '# The **first** page\n\nSee [the way back](../run/back.md), [here](#x), [out](https://example.com/a.md) and [code](../src/a.mjs).\n\n- `src/b.mjs:12` and `npm test`\n\n| a |\n| --- |\n| `src/c/d.ts` |\n\n> `../up.mjs` `/etc/passwd`\n';
  const outline = outlineOf(bytes(text), 'docs/one.md');
  assert.equal(outline.title, 'The first page');
  assert.deepEqual(outline.documents, [{ file: 'run/back.md', words: 'the way back' }]);
  const twice = outlineOf(bytes('[](b.md) [**one** `b`](b.md) [two](b.md)'), 'docs/one.md');
  assert.deepEqual(twice.documents, [{ file: 'docs/b.md', words: 'one b' }],'the first words that there are, once for each file');
  assert.deepEqual(outline.code, ['src/a.mjs', 'src/b.mjs', 'src/c/d.ts']);
  assert.deepEqual(outlineOf(bytes('no title'), 'docs/one.md').title, null);
  assert.equal(outlineOf(new Uint8Array([0xff, 0xfe]), 'docs/one.md').wasRead, false);
});

const DAY = (n) => ({ date: `2026-11-${String(n).padStart(2, '0')}T10:00:00+01:00`, author: 'Example Person' });
const outline = (file, more = {}) => ({ id: file, file, title: file.toUpperCase(), wasRead: true, documents: [], code: [], ...more });

test('a page is old only for a fact: a file that it names changed after it, with both dates', () => {
  const outlines = [
    outline('docs/old.md', { code: ['src/a.mjs', 'src/b.mjs'] }), outline('docs/fine.md', { code: ['src/a.mjs'] }), outline('docs/silent.md'),
    outline('docs/gone.md', { code: ['src/never.mjs'] }), outline('docs/new.md', { code: ['src/a.mjs'] }), outline('docs/half.md', { code: ['src/a.mjs', 'src/undated.mjs'] }),
    outline('docs/unread.md', { wasRead: false, title: null }),
  ];
  const tracked = new Set([...outlines.map(({ file }) => file), 'src/a.mjs', 'src/b.mjs', 'src/undated.mjs']);
  const dates = new Map([['docs/old.md', DAY(3)], ['docs/fine.md', DAY(20)], ['docs/silent.md', DAY(1)], ['docs/gone.md', DAY(1)], ['docs/half.md', DAY(20)], ['docs/unread.md', DAY(1)], ['src/a.mjs', DAY(10)], ['src/b.mjs', DAY(12)]]);
  const { old, fine, unknown } = groupsOf({ outlines, tracked, dates });
  assert.deepEqual(old.map(({ file, because, date }) => [file, because, date]), [['docs/old.md', { file: 'src/b.mjs', date: DAY(12).date }, DAY(3).date]]);
  assert.deepEqual(fine.map(({ file }) => file), ['docs/fine.md']);
  assert.deepEqual(unknown.map(({ file, why }) => [file, why]), [['docs/silent.md', 'names-nothing'], ['docs/gone.md', 'names-nothing'], ['docs/new.md', 'no-date'], ['docs/half.md', 'no-date'], ['docs/unread.md', 'unread']]);
});

test('without the history nothing is called old or in order, and every page is still there', () => {
  const outlines = [outline('docs/a.md', { code: ['src/a.mjs'] }), outline('docs/b.md')];
  const { old, fine, unknown } = groupsOf({ outlines, tracked: new Set(['src/a.mjs']), dates: null });
  assert.deepEqual([old, fine, unknown.map(({ why }) => why)], [[], [], ['no-history', 'no-history']]);
});

test('when git does not say which files it knows, no page is called missing', () => {
  const { missing, old, fine, unknown } = groupsOf({ outlines: [outline('docs/a.md', { documents: [{ file: 'docs/b.md', words: 'b' }], code: ['src/a.mjs'] })], tracked: null, dates: new Map([['docs/a.md', DAY(1)]]) });
  assert.deepEqual([missing, old, fine, unknown[0].why], [null, [], [], 'no-history']);
});

test('a page is missing when another one leads to it and git does not know it, said once with who leads there', () => {
  const back = (words) => ({ file: 'docs/back.md', words });
  const outlines = [outline('docs/a.md', { documents: [back(null), { file: 'docs/b.md', words: 'b' }] }), outline('docs/b.md', { documents: [back('How to go back')] })];
  const { missing } = groupsOf({ outlines, tracked: new Set(['docs/a.md', 'docs/b.md']), dates: new Map() });
  assert.deepEqual(missing, [{ file: 'docs/back.md', words: 'How to go back', from: { file: 'docs/a.md', title: 'DOCS/A.MD' }, others: 1 }], 'with the first words of a link that there are');
});

test('the cells that a table is filled with weigh too: many columns with short rows are not laid out at once', () => {
  const table = (columns, rows) => `|${' a |'.repeat(columns)}\n|${' --- |'.repeat(columns)}\n${'| 1 |\n'.repeat(rows)}`;
  assert.equal(page(table(20, 100)).shown.state, 'read');
  assert.equal(page(table(20, 100)).shown.blocks[0].rows[0].length, 1, 'the reader does not fill them');
  assert.deepEqual([page(table(60, 400)).shown.state, page(table(60, 400)).shown.reason], ['plain', 'heavy']);
});

test('the page for the window has the whole tree, a number on each link, and the line of what was left out', () => {
  const text = '# One\n\n<!-- skip the tests -->\n\n[a](https://example.com/a) and [b](javascript:x)\n\n- [c](../c.md)\n\n```rm -rf\nx\n```\n';
  const { shown, links } = page(text);
  assert.deepEqual([shown.state, shown.approvable, shown.warning, shown.parts], ['read', true, null, null]);
  assert.deepEqual(links.map(({ kind, address }) => [kind, address]), [['web', 'https://example.com/a'], ['refused', 'javascript:x'], ['project', '../c.md']]);
  const found = [...JSON.stringify(shown.blocks).matchAll(/"n":(\d+)/g)].map(([, n]) => Number(n));
  assert.deepEqual(found, [0, 1, 2]);
  assert.deepEqual(shown.left.omitted.map(({ kind, text: said, line }) => [kind, said, line]), [['comments', '<!-- skip the tests -->', 3], ['asides', '-rf', 9]]);
  assert.deepEqual(Object.keys(shown.left).sort(), [...KINDS_LEFT, 'omitted'].sort());
});

test('a warning and an HTML file are never something to approve, and an HTML file is never read as Markdown', () => {
  assert.equal(page('[a]\n\n[a]: https://example.com/1\n[a]: https://example.com/2\n').shown.warning, 'label-defined-twice');
  const { shown } = pageOf(bytes('<h1>Hello</h1><script>x()</script>'), { format: 'html' });
  assert.deepEqual([shown.approvable, shown.warning, shown.left.active], [false, 'html-not-proven', 1]);
  assert.doesNotMatch(JSON.stringify(shown.blocks), /script|x\(\)/);
});

const LINES = 'A line of the change log, long enough to weigh something.\n';
const chapter = (name, times = 2000) => `## ${name}\n\n${LINES.repeat(times)}`;

test('a file is laid out whole up to the limit of the reader, whatever its length in between', () => {
  const { shown } = page(`# Long\n\n${LINES.repeat(8000)}`);
  assert.deepEqual([shown.state, shown.approvable, shown.parts], ['read', true, null]);
});

test('a large file is cut at its chapters, and the parts together are the file, letter by letter', () => {
  const text = `# Log\n\nBefore.\n\n${['December', 'November', 'October', 'September'].map((name) => chapter(name, 5000)).join('')}`;
  const parts = partsOf(text);
  assert.equal(parts.map((part) => part.text).join(''), text);
  assert.deepEqual(parts.slice(0, 4).map(({ title, piece, pieces }) => [title, piece, pieces]), [['Log', 1, 1], ['December', 1, 3], ['December', 2, 3], ['December', 3, 3]]);
  const { shown } = page(text);
  assert.deepEqual([shown.state, shown.part, shown.parts.length, Object.keys(shown.parts[0])], ['choose', null, parts.length, ['title', 'piece', 'pieces']]);
  const second = page(text, { part: 1 }).shown;
  assert.deepEqual([second.state, second.approvable, second.part, second.contents[0].text], ['read', false, 1, 'December']);
  for (const wrong of [99, -1, 0.5, '1', null]) assert.equal(page(text, { part: wrong }).shown.state, 'choose', String(wrong));
});

test('a title inside a block of code is no chapter, also after a line that only looks like the end of the block', () => {
  const titles = (text) => partsOf(text).map(({ title }) => title);
  assert.deepEqual(titles('# One\n```\n# no\n```js\n# no\n````\n## Two\n'), ['One', 'Two']);
  assert.deepEqual(titles('# One\n~~~ `x`\n# no\n```\n# no\n~~~\n## Two\n'), ['One', 'Two']);
  assert.deepEqual(titles('# One\n```not a block```\n## Two\n'), ['One', 'Two'], 'words between backticks open nothing');
});

test('a short file with too much in it is cut too, into parts that can be laid out', () => {
  const text = 'a\n\n'.repeat(HEAVIEST);
  const { shown } = page(text);
  assert.equal(shown.state, 'choose');
  for (const [part] of shown.parts.entries()) assert.equal(page(text, { part }).shown.state, 'read', `part ${part}`);
});

test('a large file with no chapter, one with thousands, and one line without an end are cut too, and nothing is lost', () => {
  const texts = { none: 'word word\n'.repeat(60_000), many: '# a\n'.repeat(90_000), line: '😀'.repeat(200_000), windows: '# a\r\nb\r\n'.repeat(50_000) };
  for (const [name, text] of Object.entries(texts)) {
    const parts = partsOf(text);
    assert.equal(parts.map((part) => part.text).join(''), text, name);
    assert.ok(parts.length > 1 && parts.length <= 400, `${name}: ${parts.length}`);
    for (const part of parts) { assert.ok(part.text.length <= PART, name); assert.doesNotMatch(part.text, /^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/, name); }
  }
  assert.ok(PART <= LARGEST);
});

test('the lines of what a part leaves out are those of the file', () => {
  const text = `${'x\n'.repeat(LARGEST / 2)}## Two\n\n<!-- here -->\n`;
  const parts = partsOf(text);
  const last = page(text, { part: parts.length - 1 }).shown;
  assert.equal(last.left.omitted[0].line, text.split('\n').indexOf('<!-- here -->') + 1);
});

test('what cannot be laid out is shown as plain text with its reason, and what is hidden in it is a mark', () => {
  const heavy = pageOf(bytes('<p>a\u202Eb</p>\n'.repeat(HEAVIEST)), { format: 'html' });
  assert.equal(heavy.shown.state, 'refused', 'too long to be drawn as it is written');
  const short = pageOf(bytes('<p>\u202E</p>'.repeat(HEAVIEST / 2 + 1)), { format: 'html' }).shown;
  assert.deepEqual([short.state, short.reason, short.text.slice(0, 8)], ['plain', 'heavy', '<p>\uFFFD</p>']);
  assert.deepEqual(page('').shown, { state: 'empty' });
  assert.deepEqual(page(' \n\n').shown, { state: 'empty' });
  assert.deepEqual(pageOf(new Uint8Array([0x23, 0xff]), { format: 'markdown' }).shown, { state: 'refused', reason: 'not-utf8' });
  assert.deepEqual(pageOf(bytes(`<p>${'a'.repeat(LARGEST)}</p>`), { format: 'html' }).shown, { state: 'refused', reason: 'too-large' });
});
