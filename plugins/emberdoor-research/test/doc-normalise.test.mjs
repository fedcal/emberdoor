/** `doc-normalise` on repositories built while the test runs, over a real inventory (M137, REQ-ADOPT-007 to -016). */
import { test, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { apply, constructsPage } from '../skills/docs-site/scripts/doc-normalise.mjs';
import { blocksOf, fenceStep, headingOf, readDocument } from '../skills/docs-site/scripts/lib/markdown.mjs';
import { CONVERTERS, TABLES, attempt, codeBlocks, lossOf } from '../skills/docs-site/scripts/lib/doc-convert.mjs';
import { RST_CONSTRUCTS, rstConverter } from '../skills/docs-site/scripts/lib/doc-rst.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN = path.join(HERE, '..');
// The inventory is the other plugin's command: run as a program, as a user does, never imported.
const INVENTORY = path.join(PLUGIN, '..', 'emberdoor-core', 'bin', 'emberdoor.mjs');
const SCRIPTS = path.join(PLUGIN, 'skills', 'docs-site', 'scripts');
const SCRIPT = path.join(SCRIPTS, 'doc-normalise.mjs');
const made = [];
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'normalise-')); made.push(d); return d; };
const HOME = tmp();
const ENV = {
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(GIT_|CLAUDE_|EMBERDOOR_)/i.test(k))),
  HOME, USERPROFILE: HOME, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(HOME, 'none'),
  GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@example.invalid', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@example.invalid',
};
const git = (root, ...args) => execFileSync('git', ['-C', root, ...args], { env: ENV, encoding: 'utf8' }).trim();
const node = (root, ...args) => {
  const r = spawnSync(process.execPath, args, { cwd: root, env: { ...ENV, EMBERDOOR_PROJECT_DIR: root }, encoding: 'utf8', timeout: 60_000 });
  return { code: r.status, out: r.stdout, err: r.stderr, all: r.stdout + r.stderr };
};
const inventory = (root) => assert.equal(node(root, INVENTORY, 'inventory', 'build').code, 0);
const normalise = (root, what) => node(root, SCRIPT, what);
const write = (root, rel, text) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); };
const read = (root, rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const CONFIG = '.emberdoor/config.json';
function project(files, config = {}) {
  const root = tmp();
  for (const [rel, text] of Object.entries({ [CONFIG]: JSON.stringify(config), ...files })) write(root, rel, text);
  git(root, 'init', '-q'); git(root, 'add', '-A'); git(root, 'commit', '-qm', 'one');
  inventory(root);
  return root;
}
const documents = (root) => Object.fromEntries(fs.readdirSync(root, { recursive: true })
  .filter((f) => !/^\.(git|emberdoor)/.test(f) && fs.statSync(path.join(root, f)).isFile())
  .map((f) => [f.split(path.sep).join('/'), read(root, f)]));

const GUIDE = [
  'Guide', '=====', '', 'Install the *tool* and run ``make``.', 'See `the site <https://example.invalid/x>`_ and `notes <notes.rst>`_.', '',
  'Usage', '-----', '', '- first item', '- second item', '  goes on', '', '1. one', '2. two', '', 'Run this::', '', '  $ tool --all', '  ok', '',
  '.. code-block:: python', '', '   def f():', '       return 1', '', '.. image:: logo.png', '   :alt: The logo', '',
].join('\n');
const NOTES = 'Notes\n=====\n\nA **bold** claim.\n';
const CONVERT = { research: { documents: { format: 'markdown' } } };

describe('REQ-ADOPT-007: detection', () => {
  test('nine formats, inside and outside docs/, each with its evidence; a disagreement is ambiguous', () => {
    const root = project({
      'README.md': '# R\n', 'docs/a.rst': NOTES, 'docs/b.adoc': '= T\n\n== Two\n', 'docs/c.html': '<!doctype html>\n<html></html>\n',
      'd.org': '#+TITLE: x\n', 'e.wiki': '== H ==\n', 'docs/f.docx': 'PK\u0003\u0004zip', 'g.txt': 'plain words\n', 'docs/h.pdf': '%PDF-1.7\n',
      'docs/wrong.md': '.. note::\n\n   x\n',
    });
    const rows = JSON.parse(node(root, SCRIPT, 'detect', '--json').out);
    assert.deepEqual(Object.fromEntries(rows.map((r) => [r.path, r.format])), {
      'README.md': 'markdown', 'd.org': 'org', 'docs/a.rst': 'restructuredtext', 'docs/b.adoc': 'asciidoc', 'docs/c.html': 'html',
      'docs/f.docx': 'word-processor', 'docs/h.pdf': 'pdf', 'docs/wrong.md': 'ambiguous', 'e.wiki': 'mediawiki', 'g.txt': 'plain-text',
    });
    assert.ok(rows.every((r) => r.evidence.length));
    const planned = node(root, SCRIPT, 'plan');
    assert.equal(planned.code, 1, planned.all);
    assert.match(planned.out, /docs\/wrong\.md .*ambiguous/);
  });
});

describe('REQ-ADOPT-008: each step of the target rule', () => {
  const rst = { 'a.rst': NOTES, 'b.rst': NOTES };
  test('setting, declaration, majority, default; half does not decide', () => {
    const plan = (files, config) => normalise(project(files, config), 'plan').out;
    assert.match(plan(rst, CONVERT), /scope \.: markdown \(step: setting; research\.documents\.format\)/);
    assert.match(plan({ 'mkdocs.yml': 'site_name: x\n', 'docs/a.rst': NOTES }), /scope docs: markdown \(step: declaration; mkdocs\.yml declares markdown\)/);
    assert.match(plan(rst), /scope \.: restructuredtext \(step: majority; 2 of 2 documents/);
    assert.match(plan({ 'a.rst': NOTES, 'b.md': '# B\n' }), /scope \.: markdown \(step: default;/);
  });

  test('the heading style most documents use decides, and converted documents take it', () => {
    const root = project({ 'a.md': 'A\n=\n', 'b.md': 'B\n=\n', 'c.md': '# C\n', 'd.rst': NOTES }, CONVERT);
    assert.match(normalise(root, 'plan').out, /headings: setext \(step: majority\)/);
    assert.equal(normalise(root, 'apply').code, 0);
    assert.deepEqual([read(root, 'c.md'), read(root, 'd.md')], ['C\n===\n', 'Notes\n=====\n\nA **bold** claim.\n']);
  });

  test('two declarations that disagree exit 2 and change nothing there', () => {
    const root = project({ 'mkdocs.yml': 'docs_dir: docs\n', 'docs/antora.yml': 'name: x\n', 'docs/a.rst': NOTES });
    const r = normalise(root, 'plan');
    assert.equal(r.code, 2, r.all);
    assert.match(r.err, /declares asciidoc and .* declares markdown/);
    assert.equal(normalise(root, 'apply').code, 2);
    assert.equal(read(root, 'docs/a.rst'), NOTES);
  });

  test('all reStructuredText is kept, the plan names the setting, and with it all becomes Markdown', () => {
    const root = project({ 'docs/guide.rst': GUIDE, 'docs/notes.rst': NOTES });
    const kept = normalise(root, 'plan');
    assert.equal(kept.code, 0, kept.all);
    assert.match(kept.out, /0 document\(s\) to change/);
    for (const file of ['docs/guide.rst', 'docs/notes.rst']) assert.match(kept.out, new RegExp(`keep +${file}`));
    assert.match(kept.out, /"research": \{ "documents": \{ "format": "markdown" \} \}/);
    write(root, CONFIG, JSON.stringify(CONVERT));
    assert.equal(normalise(root, 'plan').code, 0);
    assert.equal(normalise(root, 'apply').code, 0);
    assert.deepEqual(Object.keys(documents(root)).sort(), ['docs/guide.md', 'docs/notes.md']);
  });
});

const PAIR = { 'docs/guide.rst': GUIDE, 'docs/notes.rst': NOTES, 'README.md': '# R\n\nSee [the guide](docs/guide.rst).\n' };

describe('REQ-ADOPT-009 to -014: preview, apply, proof and undo', () => {
  test('the preview writes no document and shows paths, formats and the diff', () => {
    const root = project(PAIR, CONVERT);
    const before = documents(root);
    assert.equal(normalise(root, 'apply').code, 2, 'no plan yet');
    const r = normalise(root, 'plan');
    assert.equal(r.code, 0, r.all);
    assert.match(r.out, /convert docs\/guide\.rst \(restructuredtext\) -> docs\/guide\.md \(markdown\)/);
    assert.match(r.out, /\n- =====\n/);
    assert.match(r.out, /consumed markup: code \(line \d+\), block \(line \d+\), image/);
    assert.deepEqual(documents(root), before);
    write(root, 'docs/notes.rst', `${NOTES}\nMore.\n`);
    const changed = normalise(root, 'apply');
    assert.equal(changed.code, 2);
    assert.match(changed.err, /changed since the plan/);
    assert.ok(fs.existsSync(path.join(root, 'docs/guide.rst')), 'nothing was written');
  });

  test('apply converts, keeps words, code and links, makes no commit, a second plan is empty, revert undoes', () => {
    const root = project(PAIR, CONVERT);
    const tree = git(root, 'rev-parse', 'HEAD^{tree}');
    const head = git(root, 'rev-parse', 'HEAD');
    normalise(root, 'plan');
    const r = normalise(root, 'apply');
    assert.equal(r.code, 0, r.all);
    assert.equal(git(root, 'rev-parse', 'HEAD'), head);
    assert.equal(read(root, 'docs/guide.md'), [
      '# Guide', '', 'Install the *tool* and run `make`.', 'See [the site](https://example.invalid/x) and [notes](notes.md).', '',
      '## Usage', '', '- first item', '- second item', '  goes on', '', '1. one', '2. two', '', 'Run this:', '', '```', '$ tool --all', 'ok', '```', '',
      '```python', 'def f():', '    return 1', '```', '', '![The logo](logo.png)', '',
    ].join('\n'));
    assert.equal(read(root, 'README.md'), '# R\n\nSee [the guide](docs/guide.md).\n');
    git(root, 'add', '-A'); git(root, 'commit', '-qm', 'convert');
    inventory(root);
    assert.match(normalise(root, 'plan').out, /0 document\(s\) to change/);
    git(root, 'revert', '--no-edit', 'HEAD');
    assert.equal(git(root, 'rev-parse', 'HEAD^{tree}'), tree);
  });

  test('a converter that drops one word makes apply exit 1, name the line and write nothing', () => {
    const root = project({ 'a.rst': 'Title\n=====\n\nkeep this word\n' }, CONVERT);
    normalise(root, 'plan');
    const drop = (source) => { const out = CONVERTERS.restructuredtext(source); return { ...out, text: out.text.replace(' this', '') }; };
    const r = apply(root, { converters: { restructuredtext: drop } });
    assert.equal(r.code, 1);
    assert.match(r.lines.join('\n'), /a\.rst:4: the word "this"/);
    assert.ok(fs.existsSync(path.join(root, 'a.rst')) && !fs.existsSync(path.join(root, 'a.md')));
  });

  test('a changed code block or link is a loss too', () => {
    const out = CONVERTERS.restructuredtext(GUIDE);
    assert.equal(lossOf(GUIDE, out, 'restructuredtext'), null);
    assert.match(lossOf(GUIDE, { ...out, text: out.text.replace('    return 1', '  return 1') }, 'restructuredtext').what, /code block/);
    assert.match(lossOf(GUIDE, { ...out, text: out.text.replace('(logo.png)', '(other.png)') }, 'restructuredtext').what, /links or images/);
  });

  test('a document that another kind of file names stays, with the line printed', () => {
    const root = project({ 'docs/a.rst': NOTES, 'setup.py': '# x\nREADME = "docs/a.rst"\n' }, CONVERT);
    assert.match(normalise(root, 'plan').out, /left +docs\/a\.rst .*names it, at setup\.py:2/);
  });

  test('a conversion that would break an anchor leaves the document', () => {
    const root = project({ 'a.rst': NOTES, 'b.md': '# B\n\n[x](a.rst#no-such)\n' }, CONVERT);
    const r = normalise(root, 'plan');
    assert.equal(r.code, 1, r.all);
    assert.match(r.out, /left +a\.rst .*would break a link/);
  });

  test('licences, generated, vendored, fixtures and protected documents keep their bytes and are listed', () => {
    const files = {
      'LICENSE.rst': NOTES, 'vendor/x/a.rst': NOTES, 'tests/fixtures/f.rst': NOTES, 'gen.rst': `.. This file is generated\n\n${NOTES}`, 'keep/k.rst': NOTES, 'never.rst': NOTES,
    };
    const root = project(files, { research: { documents: { format: 'markdown', never: ['never.rst'] } }, protectedPaths: ['keep/**'] });
    const r = normalise(root, 'plan');
    for (const [file, why] of [['LICENSE.rst', 'licence'], ['vendor/x/a.rst', 'vendored'], ['tests/fixtures/f.rst', 'fixture'], ['gen.rst', 'generated'], ['keep/k.rst', 'protected path'], ['never.rst', 'never']]) {
      assert.match(r.out, new RegExp(`left +${file.replace(/\./g, '\\.')} .*${why}`), file);
    }
    normalise(root, 'apply');
    assert.deepEqual(documents(root), files);
  });

  test('an uncommitted or untracked document refuses the whole apply', () => {
    for (const make of [(root) => write(root, 'b.rst', NOTES), (root) => write(root, 'a.rst', `${NOTES}x\n`)]) {
      const root = project({ 'a.rst': NOTES }, CONVERT);
      make(root);
      inventory(root);
      const before = documents(root);
      normalise(root, 'plan');
      const r = normalise(root, 'apply');
      assert.equal(r.code, 2, r.all);
      assert.match(r.err, /uncommitted or untracked/);
      assert.deepEqual(documents(root), before);
    }
  });
});

describe('REQ-ADOPT-015 and -016: the list of constructs', () => {
  const FIXTURES = {
    section: ['===\nA b\n===\n', '# A b\n'], paragraph: ['one two\nthree\n', 'one two\nthree\n'], 'bullet-list': ['* a\n* b\n', '* a\n* b\n'],
    'numbered-list': ['1. a\n2. b\n', '1. a\n2. b\n'], 'literal-block': ['::\n\n  x\n', '```\nx\n```\n'], 'code-directive': ['.. code:: sh\n\n   ls\n', '```sh\nls\n```\n'],
    image: ['.. image:: a.png\n', '![](a.png)\n'], emphasis: ['*a* and **b**\n', '*a* and **b**\n'], 'inline-literal': ['``a_b*``\n', '`a_b*`\n'],
    metadata: [':id: R-1\n:owner:\n\nA\n====\n', '---\nid: R-1\nowner:\n---\n\n# A\n'], comment: ['.. to do\n   later\n\na\n', '<!-- to do\nlater -->\n\na\n'],
    'block-quote': ['a\n\n   b\n\n   c\n', 'a\n\n> b\n>\n> c\n'], transition: ['a\n\n----\n\nb\n', 'a\n\n---\n\nb\n'],
    separator: ['- a\n\n..\n\n   b\n', '- a\n\n> b\n'],
    'task-item': ['- [ ] a\n', '- [ ] a\n'], 'list-table': ['.. list-table::\n   :header-rows: 1\n\n   * - a\n     - b\n   * - c\n     -\n', '| a | b |\n|---|---|\n| c | |\n'],
    'external-link': ['`a <https://e.invalid>`_\n', '[a](https://e.invalid)\n'],
  };
  test('each construct of the table has a fixture, and the published page is the table', () => {
    assert.deepEqual(RST_CONSTRUCTS.map((c) => c.id).sort(), Object.keys(FIXTURES).sort());
    for (const [id, [rst, md]] of Object.entries(FIXTURES)) assert.equal(attempt(() => CONVERTERS.restructuredtext(rst)).text, md, id);
    assert.equal(fs.readFileSync(path.join(PLUGIN, 'skills', 'docs-site', 'references', 'constructs.md'), 'utf8'), constructsPage());
  });

  test('the converter reads that table: without a row, its fixture is left whole', () => {
    for (const [id, [rst, md]] of Object.entries(FIXTURES)) {
      const without = attempt(() => rstConverter(RST_CONSTRUCTS.filter((c) => c.id !== id))(rst));
      assert.ok(without.outside || without.text !== md, id);
    }
  });

  test('one construct outside the list leaves the document whole, with its line', () => {
    for (const [rst, what, line] of [['a\n\n.. note::\n\n   x\n', /note/, 3], ['+---+\n| a |\n+---+\n', /starts like a table/, 1], ['see other_\n', /`_`/, 1], ['term\n  meaning\n', /definition/, 2], ['a) one\nb) two\n', /numbered in another way/, 1], ['x &copy; y\n', /&copy;/, 1]]) {
      const got = attempt(() => CONVERTERS.restructuredtext(rst)).outside;
      assert.match(got.construct, what, rst);
      assert.equal(got.line, line, rst);
    }
    const root = project({ 'a.rst': 'a\n\n.. note::\n\n   x\n', 'b.docx': 'PK\u0003\u0004' }, CONVERT);
    const r = normalise(root, 'plan');
    assert.equal(r.code, 1);
    assert.match(r.out, /a\.rst .*`\.\. note::` at line 3/);
    assert.match(r.out, /b\.docx .*no converter for word-processor/);
  });
});

describe('the one Markdown reader gives what a check of steps needs', () => {
  test('headings, items, paragraphs and code lines, each with its line', () => {
    const source = '---\na: 1\n---\n## Steps\n\n1. save memory\n   first\n\n<!--\n- not this\n-->\n```sh\n# c\nrm x\n```\ntext\n';
    assert.deepEqual(blocksOf(source).map((b) => [b.line, b.kind, b.text, b.level]), [
      [4, 'heading', 'Steps', 2], [6, 'item', 'save memory first', 0], [14, 'code', 'rm x', 0], [16, 'text', 'text', 0],
    ]);
  });
});

describe('the lines of the Markdown reader', () => {
  /** The lines of a text that stand outside its blocks. */
  const outside = (text) => { let open = null; return text.split('\n').filter((l) => { const { fence, mark } = fenceStep(open, l); open = fence; return fence === null && !mark; }); };
  test('a block ends with a mark as long as the one that opened it, and inline code opens none', () => {
    assert.deepEqual(outside('a\n````sh\n```\n# b\n````\nc'), ['a', 'c']);
    assert.deepEqual(outside('~~~\n```\n~~~ x\n~~~\nc'), ['c']);
    assert.deepEqual(outside('```one``` line\nc'), ['```one``` line', 'c']);
  });
  test('a block that is not closed ends with the quote or the list item that holds it', () => {
    assert.deepEqual(outside('> ```\n> a\nseen'), ['seen']);
    assert.deepEqual(outside('- ```\n  a\n\n  b\nseen'), ['seen']);
    assert.deepEqual(outside('```\na\nnot seen'), []);
  });
  test('a heading, its level, its closing marks', () => {
    assert.deepEqual(['## A b ##', '#', '# C#', '   ### x', '    # code', '#tag', '####### 7'].map((l) => headingOf(l)),
      [{ level: 2, text: 'A b' }, { level: 1, text: '' }, { level: 1, text: 'C#' }, { level: 3, text: 'x' }, null, null, null]);
  });
  test('twice the text takes about twice the time', () => {
    const time = (n) => { const lines = [`${'- '.repeat(n)}x`, `${'> '.repeat(n)}\`\`\` ${'` '.repeat(n)}`, `# ${'# '.repeat(n)}`]; const from = process.cpuUsage(); for (let i = 0; i < 20; i += 1) for (const l of lines) { fenceStep(null, l); headingOf(l); } const { user } = process.cpuUsage(from); return user + 1; };
    time(20_000);
    const [a, b] = [time(20_000), time(160_000)];
    assert.ok(b / a < 40, `${b / a}`);
  });
  test('the views keep the number of the lines', () => assert.equal(readDocument('a\n> ```\n> b\nc\n').blocks, 'a\n     \n   \nc\n'));
});

describe('one walker of the repository', () => {
  test('a document the inventory does not list is in no answer', () => {
    const root = project({ 'a.rst': 'A\n=\n' }, CONVERT);
    write(root, 'late.rst', 'Late\n====\n');
    for (const what of ['detect', 'plan']) assert.doesNotMatch(normalise(root, what).all, /late\.rst/, what);
  });
  test('the normaliser lists no file of its own', () => {
    for (const file of ['doc-normalise.mjs', 'lib/doc-detect.mjs', 'lib/doc-convert.mjs']) {
      assert.doesNotMatch(fs.readFileSync(path.join(SCRIPTS, file), 'utf8'), /readdir|opendir|globSync|fs\.glob|ls-files/, file);
    }
  });
});

describe('REQ-ADOPT-021: AsciiDoc, HTML, Org and MediaWiki', () => {
  // For each row of each table: a source that uses it and the Markdown it gives.
  const F = {
    asciidoc: {
      title: ['== Two\n', '## Two\n'], 'bullet-list': ['* a\n* b\n', '- a\n- b\n'], 'numbered-list': ['1. a\n', '1. a\n'],
      'source-block': ['[source,sh]\n----\nls -a\n----\n', '```sh\nls -a\n```\n'], 'listing-block': ['----\nx  y\n----\n', '```\nx  y\n```\n'],
      image: ['image::a.png[A cat]\n', '![A cat](a.png)\n'], paragraph: ['one\ntwo\n', 'one\ntwo\n'], 'inline-code': ['run `a_b`\n', 'run `a_b`\n'],
      link: ['see link:b.adoc[the B] and https://e.invalid/x[x]\n', 'see [the B](b.adoc) and [x](https://e.invalid/x)\n'], strong: ['a *b* c\n', 'a **b** c\n'], emphasis: ['a _b_ c\n', 'a *b* c\n'],
    },
    org: {
      title: ['#+TITLE: T\n', '# T\n'], headline: ['** Two\n', '## Two\n'], 'bullet-list': ['+ a\n', '- a\n'], 'numbered-list': ['1. a\n', '1. a\n'],
      'source-block': ['#+BEGIN_SRC sh\nls\n#+END_SRC\n', '```sh\nls\n```\n'], paragraph: ['one\n', 'one\n'], link: ['[[file:b.org][the B]]\n', '[the B](b.org)\n'],
      code: ['=x= and ~y~\n', '`x` and `y`\n'], bold: ['a *b*\n', 'a **b**\n'], italic: ['a /b/\n', 'a *b*\n'],
    },
    mediawiki: {
      heading: ['== Two ==\n', '## Two\n'], 'bullet-list': ['* a\n', '- a\n'], 'code-block': ['<syntaxhighlight lang="sh">\nls\n</syntaxhighlight>\n', '```sh\nls\n```\n'],
      paragraph: ['one\n', 'one\n'], 'external-link': ['[https://e.invalid/x the x]\n', '[the x](https://e.invalid/x)\n'], bold: ["a '''b'''\n", 'a **b**\n'], italic: ["a ''b''\n", 'a *b*\n'],
    },
    html: {
      wrapper: ['<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"></head><body><p>a</p></body></html>\n', 'a\n'], heading: ['<h2>T</h2>\n', '## T\n'],
      paragraph: ['<p>one\ntwo</p>\n', 'one two\n'], 'bullet-list': ['<ul>\n<li>a</li>\n<li>b</li>\n</ul>\n', '- a\n- b\n'], preformatted: ['<pre><code class="language-sh">ls  -a\n</code></pre>\n', '```sh\nls  -a\n```\n'],
      strong: ['<p>a <strong>b</strong></p>\n', 'a **b**\n'], emphasis: ['<p><em>b</em></p>\n', '*b*\n'], code: ['<p><code>c</code></p>\n', '`c`\n'],
      link: ['<p><a href="b.html">the B</a></p>\n', '[the B](b.html)\n'], image: ['<p><img src="a.png" alt="A cat"></p>\n', '![A cat](a.png)\n'],
    },
  };
  for (const [format, fixtures] of Object.entries(F)) {
    test(`${format}: each row has a fixture that converts and loses nothing`, () => {
      assert.deepEqual(TABLES[format].map((c) => c.id).sort(), Object.keys(fixtures).sort());
      for (const [id, [source, md]] of Object.entries(fixtures)) {
        const got = attempt(() => CONVERTERS[format](source));
        assert.equal(got.text, md, `${id}: ${JSON.stringify(got.outside)}`);
        assert.equal(lossOf(source, got, format), null, id);
      }
    });
  }

  test('a dropped word or a changed code block is a loss, in each format', () => {
    for (const [format, fixtures] of Object.entries(F)) {
      const [source] = fixtures.paragraph;
      const got = CONVERTERS[format](source);
      assert.match(lossOf(source, { ...got, text: got.text.replace('one', '') }, format).what, /the word "one"/, format);
      const code = (fixtures['source-block'] ?? fixtures['code-block'] ?? fixtures.preformatted)[0];
      const out = CONVERTERS[format](code);
      assert.equal(codeBlocks(code, format).length, 1, format);
      assert.match(lossOf(code, { ...out, text: out.text.replace('ls', 'ls ') }, format).what, /code block/, format);
    }
  });

  test('what has no row is left whole with its line', () => {
    for (const [format, source, line] of [
      ['asciidoc', 'a\n\ninclude::b.adoc[]\n', 3], ['asciidoc', 'NOTE: {name}\n', 1], ['asciidoc', '|===\n| a\n|===\n', 1],
      ['org', '| a | b |\n', 1], ['org', '* TODO x\n', 1], ['org', ':PROPERTIES:\n', 1],
      ['mediawiki', '{{Infobox}}\n', 1], ['mediawiki', 'see [[Page]]\n', 1], ['mediawiki', '# one\n', 1],
      ['asciidoc', 'a ++b++\n', 1], ['asciidoc', 'text\n--\n', 2], ['org', 'a +gone+\n', 1],
      ['html', '<p>a</p>\n<table></table>\n', 2], ['html', '<p class="x">a</p>\n', 1], ['html', '<html><head><title>T</title></head></html>\n', 1], ['html', '<p>a &amp; b</p>\n', 1], ['html', '<!-- x -->\n', 1],
    ]) {
      const got = attempt(() => CONVERTERS[format](source));
      assert.equal(got.outside?.line, line, `${format} ${JSON.stringify(source)} ${got.text}`);
    }
  });

  test('a project is converted as a whole, links included, when its owner asks', () => {
    const root = project({ 'a.adoc': '= A\n\nsee link:b.org[the B]\n', 'b.org': '* B\n\ntext\n', 'c.wiki': '== C ==\n', 'docs/d.html': '<h1>D</h1>\n' }, CONVERT);
    const planned = normalise(root, 'plan');
    assert.equal(planned.code, 0, planned.all);
    assert.equal(normalise(root, 'apply').code, 0);
    assert.deepEqual(Object.keys(documents(root)).sort(), ['a.md', 'b.md', 'c.md', 'docs/d.md']);
    assert.equal(read(root, 'a.md'), '# A\n\nsee [the B](b.md)\n');
  });
});

describe('what a plan never shows, and what measures nothing', () => {
  test('a document with a credential gives no line of its text', () => {
    const secret = `ghp_${'a1B2c3D4'.repeat(5).slice(0, 36)}`;
    const root = project({ 'a.rst': `A\n=\n\ntoken ${secret}\n` }, CONVERT);
    const r = normalise(root, 'plan');
    assert.ok(!r.all.includes(secret), r.all);
    assert.match(r.out, /looks like a secret/);
    assert.equal(normalise(root, 'apply').code, 1);
  });

  test('a project with no document is not measured', () => {
    assert.equal(normalise(project({ 'x.js': '1\n' }), 'plan').code, 2);
  });
});
