/** Hostile shapes of a document: the reading grows with their length. Slice T5, with document-reader.test.mjs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { LARGEST, readDocument } from '../../src/core/tasks/document/read.mjs';

const repeated = (piece) => (size) => piece.repeat(Math.ceil(size / piece.length)).slice(0, size);
/** Each shape is what would make a careless reader read the same part again and again, or call itself without end. */
const SHAPES = {
  'nested lists': repeated('- a\n  - b\n    - c\n      - d\n'), 'a list in one line': repeated('- '), 'quotes in one line': repeated('>'),
  'quotes on each line': repeated('> > > q\n'), tables: repeated('|a|b|\n|-|-|\n|1|2|\n\n'), 'a wide table': (size) => `${'|a'.repeat(64)}|\n${'|-'.repeat(64)}|\n${'x\n'.repeat((size - 400) / 2)}`,
  'many columns': repeated('|'), 'open stars': repeated('*a '), 'closing stars': repeated('a* '), 'mixed marks': repeated('*a_ ~~b '),
  'open backticks': repeated('` a `` b ``` '), 'open brackets': repeated('['), 'closed brackets': repeated('[a]'), 'open images': repeated('![a'),
  'open links': repeated('[a](x '), 'open titles': repeated('[a](x "'), 'open addresses': repeated('[a](<'), 'nested images': (size) => `${'!['.repeat(size / 6)}a${'](u)'.repeat(size / 6)}`,
  'open comments': repeated('<!-- '), 'open comment lines': repeated('<!--\n'), 'comments in one line': repeated('<!---->'), 'open scripts': repeated('<script>'),
  'open tags': repeated('<a "'), 'long tag': repeated('<a b '), 'bare addresses': repeated('www.(((( '), 'trailing signs': (size) => `http://a.it/${')'.repeat(size - 12)}`,
  'open fence': (size) => `\`\`\`\n${'x\n'.repeat((size - 4) / 2)}`, 'rules that are not': (size) => `${'- '.repeat((size - 1) / 2)}x`, entities: repeated('&#'),
  'one heading': repeated('# a\n'), 'tags of html': repeated('<ul><li><blockquote><table><tr><td>a'), 'closing tags': repeated('</ul></li></table>'),
  spaces: (size) => `a${' '.repeat(size - 2)}b`, definitions: repeated('[a]: b\n'), 'definitions that are not read': repeated('[a]:\nb [a]\n\n'), 'footnotes that never end': repeated('[^1]: [^'), 'addresses side by side': repeated('"https://a.b'), 'references in addresses': repeated('[a](b&c;) '),
  'elements in one line': repeated('<svg></svg>'), 'closers that never end': (size) => `x ${'<script>'.repeat(size / 8 - 2)}</script`,
  'one row of many cells': (size) => `<table><tr>${'<td>a'.repeat(size / 5 - 3)}`,'headings with names that meet': repeated('# a-1\n# a\n# a\n'),
  'lines after a quote': repeated('> # h\nb\n'), 'paragraphs that go on': repeated('> a\nb\n'), 'the same deep down': repeated(`${'> '.repeat(15)}a\nb\n`), 'lines after an item': repeated('- # a\nb\n'),
  'empty items': repeated('-\n\n'), 'open comments in quotes': repeated('> <!--\n'), 'the same with lines after': repeated('> <!--\nb\n'), 'empty lines in deep items': (size) => `${'- '.repeat(15)}a\n${'\n'.repeat(size - 32)}`,
  'pictures side by side': repeated('1![0](a)'), 'pictures of comments': (size) => `${'a'.repeat(size / 2)}${'![<!---->](a)'.repeat(size / 28)}`, 'code after comments': repeated('<!-- c --> ```\na\n```\n'),
};

/**
 * Counts steps, not time: how often each block of the reader runs, as V8 counts it, and how far `indexOf` walks.
 * It runs in a process of its own, so that the counting does not disturb the coverage of the tests.
 */
const COUNTER = `
import { Session } from 'node:inspector/promises';
import { readFileSync } from 'node:fs';
const session = new Session();
session.connect();
await session.post('Profiler.enable');
await session.post('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
let walked = 0;
const indexOf = String.prototype.indexOf;
String.prototype.indexOf = function (what, from = 0) {
  const at = indexOf.call(this, what, from);
  walked += Math.max(0, (at === -1 ? this.length : at) - from);
  return at;
};
const { readDocument } = await import(process.env.READER);
const steps = async (source, format) => {
  await session.post('Profiler.takePreciseCoverage');
  walked = 0;
  const tree = readDocument(source, { format });
  let count = walked / 16;
  const { result } = await session.post('Profiler.takePreciseCoverage');
  for (const script of result.filter((one) => one.url.includes('/core/tasks/document/'))) {
    for (const each of script.functions) for (const range of each.ranges) count += range.count;
  }
  return { count, read: tree.ok };
};
const counted = [];
for (const [name, format, small, large] of JSON.parse(readFileSync(0, 'utf8'))) {
  counted.push([name, format, await steps(small, format), await steps(large, format)]);
}
process.stdout.write(JSON.stringify(counted));
`;

test('the steps of the reading grow with the length of the text', () => {
  const SMALL = 8 * 1024;
  /** Those that a reader of HTML could read again and again; every shape is read as Markdown. */
  const AS_HTML = new Set(['open comments', 'open scripts', 'open tags', 'long tag', 'tags of html', 'closing tags', 'elements in one line', 'spaces', 'entities', 'closers that never end', 'one row of many cells']);
  const cases = Object.entries(SHAPES).flatMap(([name, shape]) => (AS_HTML.has(name) ? ['markdown', 'html'] : ['markdown']).map((format) => [name, format, shape(SMALL), shape(SMALL * 4)]));
  const env = { ...process.env, READER: new URL('../../src/core/tasks/document/read.mjs', import.meta.url).href };
  delete env.NODE_V8_COVERAGE;
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', COUNTER], { input: JSON.stringify(cases), env, encoding: 'utf8', maxBuffer: 1e7 });
  assert.equal(run.status, 0, run.stderr);
  for (const [name, format, small, large] of JSON.parse(run.stdout)) {
    assert.ok(small.read && large.read, `${format}, ${name}: not read`);
    assert.ok(small.count > 0, 'nothing was counted');
    // Four times the text: about four times the steps, and sixteen when every part is read again for every other.
    assert.ok(large.count < small.count * 6 + 2_000, `${format}, ${name}: ${small.count} steps, then ${large.count}`);
  }
});

test('a text of 1 MiB is read or refused, never anything else', () => {
  for (const name of ['nested lists', 'tables', 'open stars', 'one heading']) {
    const tree = readDocument(SHAPES[name](LARGEST));
    assert.ok(tree.ok || /^too-many-(?:blocks|nodes)$/.test(tree.reason), `${name}: ${tree.reason}`);
  }
});
