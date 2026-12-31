/** A document that a skill writes takes the format of its scope (ROADMAP M138, REQ-ADOPT-024). */
import { test, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { attempt, CONVERTERS, lossOf } from '../skills/docs-site/scripts/lib/doc-convert.mjs';
import { written } from '../skills/docs-site/scripts/doc-write.mjs';
import { joined, toRst } from '../skills/docs-site/scripts/lib/doc-to-rst.mjs';

const PLUGINS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const INVENTORY = path.join(PLUGINS, 'emberdoor-core', 'bin', 'emberdoor.mjs');
const SCRIPT = path.join(PLUGINS, 'emberdoor-research', 'skills', 'docs-site', 'scripts', 'doc-write.mjs');
const made = [];
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'doc-write-')); made.push(d); return d; };
const HOME = tmp();
const ENV = {
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(GIT_|CLAUDE_|EMBERDOOR_)/i.test(k))),
  HOME, USERPROFILE: HOME, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(HOME, 'none'),
  GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@example.invalid', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@example.invalid',
};
const node = (root, args, input) => {
  const r = spawnSync(process.execPath, args, { cwd: root, env: { ...ENV, EMBERDOOR_PROJECT_DIR: root }, encoding: 'utf8', timeout: 60_000, input });
  return { code: r.status, all: r.stdout + r.stderr };
};
const write = (root, rel, text) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); };
const read = (root, rel) => fs.readFileSync(path.join(root, rel), 'utf8');
function project(files, documents = {}) {
  const root = tmp();
  for (const [rel, text] of Object.entries({ '.emberdoor/config.json': JSON.stringify({ research: { documents } }), '.gitignore': '.emberdoor/inventory/\nout/\n', ...files })) write(root, rel, text);
  for (const args of [['init', '-q'], ['add', '-A'], ['commit', '-qm', 'one']]) execFileSync('git', ['-C', root, ...args], { env: ENV });
  assert.equal(node(root, [INVENTORY, 'inventory', 'build']).code, 0);
  return root;
}
const put = (root, draft, to, ...more) => node(root, [SCRIPT, '-', '--to', to, ...more], draft);
const RST = { 'docs/conf.py': "extensions = []\nsource_suffix = '.rst'\n", 'docs/index.rst': 'Home\n====\n', 'README.md': '# R\n' };

/** The text of a worked example that a skill gives, after its introduction. */
const ADR = () => {
  const text = fs.readFileSync(path.join(PLUGINS, 'emberdoor-dev', 'skills', 'write-adr', 'references', 'example.md'), 'utf8');
  const from = text.indexOf('# 0007.');
  return `${text.slice(from, text.indexOf('\n---\n', from)).trim()}\n`;
};
const back = (rst) => attempt(() => CONVERTERS.restructuredtext(rst));

describe('REQ-ADOPT-024: a new document is written in the format of its scope', () => {
  test('in a scope of reStructuredText the decision that write-adr writes is reStructuredText, and comes back whole', () => {
    const root = project(RST);
    const done = put(root, ADR(), 'docs/adr/0007-outbox.md');
    assert.equal(done.code, 0, done.all);
    assert.match(done.all, /written docs\/adr\/0007-outbox\.rst \(restructuredtext; step: declaration; docs\/conf\.py declares restructuredtext\)/);
    assert.equal(fs.existsSync(path.join(root, 'docs/adr/0007-outbox.md')), false);
    const rst = read(root, 'docs/adr/0007-outbox.rst');
    assert.match(rst, /^0007\. Publish order events through a transactional outbox\n=+\n/);
    const { text, consumed } = back(rst);
    assert.equal(text, ADR().replace(/^\|[-: |]+\|$/gm, (row) => `|${'---|'.repeat(row.split('|').length - 2)}`));
    assert.equal(lossOf(rst, { text, consumed }, 'restructuredtext'), null);
  });

  test('in a scope of Markdown the draft is written as it is', () => {
    const root = project(RST);
    const done = put(root, '# A\n\n> quoted\n', 'notes/a.md');
    assert.equal(done.code, 0, done.all);
    assert.equal(read(root, 'notes/a.md'), '# A\n\n> quoted\n');
  });

  test('a scope with no document yet is known by its setting', () => {
    const root = project({ 'README.md': '# R\n' }, { scopes: { handbook: 'restructuredtext' } });
    assert.equal(put(root, '# A\n', 'handbook/a').code, 0);
    assert.equal(read(root, 'handbook/a.rst'), 'A\n====\n');
  });

  test('what cannot be written without loss is named with its line, and nothing is written', () => {
    const root = project(RST);
    const r = put(root, '# A\n\ntext\n\n- a\n  - b\n', 'docs/a.md');
    assert.equal(r.code, 1, r.all);
    assert.match(r.all, /a nested list at line 6/);
    assert.equal(fs.existsSync(path.join(root, 'docs/a.rst')), false);
  });

  test('a format Emberdoor cannot write is said, not replaced by Markdown', () => {
    const root = project({ 'README.md': '# R\n' }, { scopes: { docs: 'asciidoc' } });
    const r = put(root, '# A\n', 'docs/a.md');
    assert.equal(r.code, 1, r.all);
    assert.match(r.all, /no writer for asciidoc/);
  });

  test('exit 2: a file already there, a path outside, an ignored path, a link, a draft that is missing, no inventory', () => {
    const root = project(RST);
    fs.symlinkSync(tmp(), path.join(root, 'docs', 'away'));
    for (const [to, why] of [['docs/index.md', /already exists/], ['../x.md', /inside the project/], ['/x.md', /inside the project/], ['out/x.md', /git ignores/], ['docs/away/x.md', /is a link/]]) {
      const r = put(root, '# A\n', to);
      assert.equal(r.code, 2, `${to} ${r.all}`);
      assert.match(r.all, why);
    }
    assert.equal(node(root, [SCRIPT, 'missing.md', '--to', 'docs/x.md']).code, 2);
    assert.equal(node(root, [SCRIPT]).code, 2);
    const bare = tmp();
    assert.match(put(bare, '# A\n', 'a.md').all, /there is no inventory/);
  });

  test('a draft that is not UTF-8 is refused, never written with the replacement character', () => {
    const root = project(RST);
    for (const bytes of [Buffer.from('# Perch\xe9\n', 'latin1'), Buffer.from('\uFEFF# Ciao\n', 'utf16le')]) {
      for (const to of ['notes/a.md', 'docs/a']) {
        const r = put(root, bytes, to);
        assert.equal(r.code, 2, r.all);
        assert.match(r.all, /draft is not UTF-8/);
      }
    }
    assert.equal(fs.existsSync(path.join(root, 'notes')), false);
    assert.equal(fs.existsSync(path.join(root, 'docs/a.rst')), false);
  });

  test('a path the gate protects is refused, judged by the name that is written', () => {
    const root = project({ ...RST, '.emberdoor/config.json': JSON.stringify({ protectedPaths: ['secret/**', 'docs/legal/**'] }) });
    for (const to of ['secret/new.md', 'docs/legal/new']) {
      const r = put(root, '# A\n', to);
      assert.equal(r.code, 2, `${to} ${r.all}`);
      assert.match(r.all, /on a protected path \((secret|docs\/legal)\/\*\*\)/, to);
    }
    assert.equal(fs.existsSync(path.join(root, 'secret')), false);
    assert.equal(put(root, '# A\n', 'docs/free').code, 0);
    const outer = project(RST);
    write(outer, '.emberdoor/config.json', JSON.stringify({ protectedPaths: ['docs/*.rst'] }));
    assert.equal(put(outer, '# A\n', 'docs/x.md').code, 2, 'judged with the ending it gets');
  });
});

test('REQ-ADOPT-024: every skill that writes a document of the project says how it takes the format of the project', () => {
  const skills = fs.readdirSync(PLUGINS).flatMap((p) => { const dir = path.join(PLUGINS, p, 'skills'); return fs.existsSync(dir) ? fs.readdirSync(dir).map((s) => path.join(dir, s, 'SKILL.md')) : []; }).filter((f) => fs.existsSync(f));
  const writers = skills.filter((f) => /^\s+emberdoor\.io:.*> .*\bdocs\//m.test(fs.readFileSync(f, 'utf8')));
  assert.ok(writers.length >= 17, `${writers.length}`);
  assert.deepEqual(writers.filter((f) => !fs.readFileSync(f, 'utf8').includes('doc-write.mjs')).map((f) => path.relative(PLUGINS, f)), []);
});

/** The template as an author fills it: guidance and section marks go, each placeholder is a word. */
const filled = (text) => text.replace(/<!--[\s\S]*?-->\n?/g, '').replace(/^>? ?\{\{[#/^][^}]*\}\}\n/gm, '').replace(/\{\{[#/^][^}]*\}\}/g, '')
  .replace(/<?\{\{[^}]*\}\}>?/g, 'word').replace(/<(?!https?:)[^<>\n]*(?:\n[^<>\n]*)?>/g, 'word').replace(/^- *$/gm, '- word')
  .replace(/draft \\\|.*closed/, 'draft').replace(/```\n```/g, '```\nword\n```').replace(/^\n+/, '');

test('REQ-ADOPT-024: the documents that the skills write from a template convert, and come back with no loss', () => {
  for (const file of ['pmo/skills/status-report/templates/status.md', 'pmo/skills/write-requirements/templates/requirement.md', 'pmo/skills/risk-review/templates/risk-register.md', 'pmo/skills/roadmap/templates/ROADMAP.md',
    'quality/skills/define-slo/references/policy-template.md', 'quality/skills/postmortem/templates/postmortem.md', 'quality/skills/postmortem/templates/runbook.md', 'oss/skills/rfc/templates/rfc.md', 'oss/skills/version-bump/templates/migration-guide.md']) {
    const made = written(filled(fs.readFileSync(path.join(PLUGINS, `emberdoor-${file}`), 'utf8')), 'restructuredtext');
    assert.equal(made.no, undefined, file);
    assert.ok(made.text.length > 200, file);
  }
});

describe('Markdown to reStructuredText, one construct at a time', () => {
  const PAIRS = [
    ['# A\n\n## B\n\n# C\n', 'A\n====\n\nB\n----\n\nC\n====\n'],
    ['a `b_c`, **d** and *e*\nf\n', 'a ``b_c``, **d** and *e*\nf\n'],
    ['see [the b](b.rst#x).\n', 'see `the b <b.rst#x>`__.\n'],
    ['- a\n- b\n  c\n\n1. d\n2. e\n', '- a\n- b\n  c\n\n1. d\n2. e\n'],
    ['- [ ] a\n- [x] b\n', '- [ ] a\n- [x] b\n'],
    ['```sh\nls -a\n\n  x\n```\n', '.. code-block:: sh\n\n   ls -a\n\n     x\n'],
    ['```\nx\n```\n', '::\n\n   x\n'],
    ['![A cat](a.png)\n', '.. image:: a.png\n   :alt: A cat\n'],
    ['---\nid: R-1\ntags: [a, b]\nowner:\n---\n\n# A\n', ':id: R-1\n:tags: [a, b]\n:owner:\n\nA\n====\n'],
    ['<!-- to do\nlater -->\n\na < 5\n', '.. to do\n   later\n\na < 5\n'],
    ['a\n\n> b\n> c\n>\n> d\n\n---\n\ne\n', 'a\n\n   b\n   c\n\n   d\n\n----\n\ne\n'],
    ['- a\n\n> b\n', '- a\n\n..\n\n   b\n'],
    ['3. a\n4. b\n', '3. a\n4. b\n'],
    ['| a | `b` |\n|---|---|\n| > 1 | **2** |\n', '.. list-table::\n   :header-rows: 1\n\n   * - a\n     - ``b``\n   * - > 1\n     - **2**\n'],
  ];
  for (const [md, rst] of PAIRS) {
    test(JSON.stringify(md), () => {
      assert.equal(toRst(md).text, rst);
      assert.equal(back(rst).text, md);
    });
  }

  test('emphasis around code or a link is written in parts, because the format does not nest', () => {
    for (const [md, rst] of [['**a `b` c** d\n', '**a** ``b`` **c** d\n'], ['*(Every `must` counts.)*\n', '*(Every* ``must`` *counts.)*\n'], ['**[a](b.md)**\n', '`a <b.md>`__\n'], ['**`a`**: b\n', '``a``: b\n'], ['*(a `b`. C)*\n', '*(a* ``b``. *C)*\n'], ['- [x] a [[fact-1]]\n', '- [x] a [[fact-1]]\n'], ['- a\n\n# 2. B\n\nc\n', '- a\n\n2. B\n====\n\nc\n']]) assert.equal(toRst(md).text, rst);
    assert.equal(back('- a\n\n2. B\n====\n\nc\n').text, '- a\n\n# 2. B\n\nc\n');
    assert.ok(back('a [CIT]_ b\n').outside);
  });

  test('an underscore or a star that is no mark stays, and the marks pair as CommonMark pairs them', () => {
    for (const [md, rst] of [
      ['The _id field is _required_.\n', 'The _id field is *required*.\n'], ['_a stays, _c_ and __d e__ do not\n', '_a stays, *c* and **d e** do not\n'],
      ['a_b_c and _a_b_ and x_1_y\n', 'a_b_c and *a_b* and x_1_y\n'], ['*(a _id)* and _(b)_, "_c_"\n', '*(a _id)* and *(b)*, "*c*"\n'], ['**a _b_ c** d\n', '**a** *b* **c** d\n'], ['_a **b** c_ d\n', '*a* **b** *c* d\n'],
      ['the _id\nis _a\nb_ here\n', 'the _id\nis *a b* here\n'],
    ]) {
      const got = written(md, 'restructuredtext');
      assert.equal(got.text, rst, `${JSON.stringify(md)} ${got.no}`);
    }
    assert.match(written('a __b\n', 'restructuredtext').no, /does not read back: the character `__`/);
    for (const md of ['call __init__ first\n', 'a*b*c\n', '2 * 3 * 4\n', '2*x + y*3\n', 'f(*a, *b)\n', '*a\n', 'a_ and _b\n', '**a*\n', 'x **__all__** y\n']) assert.match(written(md, 'restructuredtext').no ?? 'written', /the draft holds .* at line 1; say it/, md);
  });

  test('a literal underscore that is gone is a loss, also when every word is there', () => {
    const lost = (from, to) => lossOf(`${from}\n`, { text: `${to}\n`, consumed: [] }, 'markdown');
    assert.match(lost('The _id field is _required_.', 'The *id field is _required*.')?.what ?? 'none', /underscore/);
    assert.match(lost('a_b', 'a b')?.what ?? 'none', /underscore/);
    assert.equal(lost('The _id is _required_, `a_b` and [c](d_e.md).', 'The _id is *required*, `a_b` and [c](d_e.md).'), null);
  });

  test('what looks like a link in a code block is text on both sides', () => {
    const root = project(RST);
    assert.equal(put(root, '# A\n\n```\n[b c](https://e.invalid/x)\n`d <e>`_\n```\n', 'docs/a').code, 0);
  });

  test('marked text and links that go over a line end are put on one line, and a refusal still names the line of the draft', () => {
    const draft = '# A\n\na **b\nc** and [d\ne](f.md)\ng\n\n> x *y\n> z*\n\n- h `i\n  j`\n\n```\n**k\nl**\n```\n';
    assert.equal(joined(draft).text, '# A\n\na **b c** and [d e](f.md)\ng\n\n> x *y z*\n\n- h `i j`\n\n```\n**k\nl**\n```\n');
    const root = project(RST);
    assert.equal(put(root, draft, 'docs/a').code, 0);
    assert.match(read(root, 'docs/a.rst'), /^a \*\*b c\*\* and `d e <f\.md>`__\ng$/m);
    const no = put(root, `${draft}\n- a\n  - b\n`, 'docs/b');
    assert.match(no.all, /a nested list at line 20/);
  });

  test('two lists that touch get an empty line between them, and spaces that break no line are dropped', () => {
    for (const [md, rst] of [['* a\n- b\n', '* a\n\n- b\n'], ['1. a\n- b\n', '1. a\n\n- b\n'], ['- a  \n- b  \n\nc  \n', '- a\n- b\n\nc\n'], ['a  \n# B\n', 'a\n\nB\n====\n']]) assert.equal(toRst(md).text, rst);
    assert.equal(written('```\na  \nb\n```\n', 'restructuredtext').no, undefined, 'code keeps its spaces');
  });

  test('what reStructuredText reads as something else is refused, never written', () => {
    for (const [md, what, line] of [
      ['## A\n', /first heading/, 1], ['> - b\n', /more than paragraphs/, 1], ['<!-- a -- b -->\n', /comment/, 1], ['---\na:\n  - b\n---\n', /front matter/, 3], ['a\n\n---\n', /at the end/, 3], ['# A\n\n### B\n', /skips a level/, 3],
      ['- a\n  - b\n', /nested list/, 2], ['a_ b\n', /`_`/, 1], ['a `b`c\n', /beside/, 1], ['a\\*b\n', /\\/, 1], ['**`b`a**\n', /beside/, 1], ['a [b]_ c\n', /\]/, 1], ['see [`b`](c)\n', /inside/, 1],
      ['a::\n', /`::`/, 1], ['```js title=x\na\n```\n', /first line of a code block/, 1], ['```\n  a\n```\n', /indented/, 1], ['```\n```\n', /empty/, 1], ['a |b| c\n', /\|/, 1], ['.. a\n', /starts like/, 1],
      ['| a |\n|---|\n| - b |\n', /starts like/, 3], ['a\tb\n', /tab/, 1], ['1) a\n', /numbered/, 1], ['a ![x](y) b\n', /image/, 1], ['```\nopen\n', /not closed/, 1],
      ['1. a\n1. b\n', /numbers do not go up by one/, 2], ['1. a\n\n3. b\n', /numbers do not go up by one/, 3], ['in\n1986. A year\n', /number inside a paragraph/, 2],
      ['# A\n\na  \nb\n', /line break/, 3], ['- a  \n  b\n', /line break/, 1], ['> a  \n> b\n', /line break/, 1], ['a **b  \nc** d\n', /line break/, 1],
    ]) {
      const got = attempt(() => toRst(md)).outside;
      assert.ok(got, `${JSON.stringify(md)} was written`);
      assert.match(got.construct, what, md);
      assert.equal(got.line, line, md);
    }
  });
});
