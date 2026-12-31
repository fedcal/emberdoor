/** Front matter, names and layout of existing documents (ROADMAP M138, REQ-ADOPT-023), on repositories built while the test runs. */
import { test, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { foundByName, movesOf, nameOf, withKeys } from '../skills/docs-site/scripts/lib/doc-structure.mjs';

const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const INVENTORY = path.join(PLUGIN, '..', 'emberdoor-core', 'bin', 'emberdoor.mjs');
const SCRIPT = path.join(PLUGIN, 'skills', 'docs-site', 'scripts', 'doc-normalise.mjs');
const made = [];
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'structure-')); made.push(d); return d; };
const HOME = tmp();
const ENV = {
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(GIT_|CLAUDE_|EMBERDOOR_)/i.test(k))),
  HOME, USERPROFILE: HOME, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(HOME, 'none'),
  GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@example.invalid', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@example.invalid',
};
const git = (root, ...args) => execFileSync('git', ['-C', root, ...args], { env: ENV, encoding: 'utf8' }).trim();
const node = (root, ...args) => {
  const r = spawnSync(process.execPath, args, { cwd: root, env: { ...ENV, EMBERDOOR_PROJECT_DIR: root }, encoding: 'utf8', timeout: 60_000 });
  return { code: r.status, all: r.stdout + r.stderr };
};
const write = (root, rel, text) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); };
const read = (root, rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const has = (root, rel) => fs.existsSync(path.join(root, rel));
const inventory = (root) => assert.equal(node(root, INVENTORY, 'inventory', 'build').code, 0);
const run = (root, what) => node(root, SCRIPT, what);
function project(files, documents) {
  const root = tmp();
  for (const [rel, text] of Object.entries({ '.emberdoor/config.json': JSON.stringify({ research: { documents } }), '.gitignore': '.emberdoor/inventory/\n', ...files })) write(root, rel, text);
  git(root, 'init', '-q'); git(root, 'add', '-A'); git(root, 'commit', '-qm', 'one');
  inventory(root);
  return root;
}

const SITE = {
  'README.md': '# Tool\n\nRead [the setup](docs/SetupGuide.md#first-step).\n',
  'mkdocs.yml': 'site_name: Tool\nnav:\n  - Home: index.md\n  - Setup: SetupGuide.md\n',
  'docs/index.md': '# Home\n\nSee [setup](SetupGuide.md) and ![logo](img/logo.png).\n',
  'docs/SetupGuide.md': '# Setup guide\n\n## First step\n\nBack to [home](index.md), ![logo](img/logo.png), [site](https://example.invalid/SetupGuide.md).\n',
  'docs/img/logo.png': 'png\n',
};
const LAYOUT = { format: 'markdown', names: 'kebab-case', layout: { 'docs/Setup*.md': 'docs/guides' } };

describe('REQ-ADOPT-023: names and layout', () => {
  test('the plan lists each move and each reference, changes nothing, and apply does what it showed', () => {
    const root = project(SITE, LAYOUT);
    const plan = run(root, 'plan');
    assert.equal(plan.code, 0, plan.all);
    assert.match(plan.all, /move +docs\/SetupGuide\.md -> docs\/guides\/setup-guide\.md/);
    assert.match(plan.all, /update +mkdocs\.yml: 1 reference/);
    assert.equal(git(root, 'status', '--porcelain'), '');
    const done = run(root, 'apply');
    assert.equal(done.code, 0, done.all);
    assert.equal(has(root, 'docs/SetupGuide.md'), false);
    assert.equal(read(root, 'mkdocs.yml'), SITE['mkdocs.yml'].replace('SetupGuide.md', 'guides/setup-guide.md'));
    assert.match(read(root, 'README.md'), /\(docs\/guides\/setup-guide\.md#first-step\)/);
    assert.match(read(root, 'docs/index.md'), /\(guides\/setup-guide\.md\)/);
    assert.equal(read(root, 'docs/guides/setup-guide.md'), '# Setup guide\n\n## First step\n\nBack to [home](../index.md), ![logo](../img/logo.png), [site](https://example.invalid/SetupGuide.md).\n');
  });

  test('a name that differs only by case is moved where the disk tells the two apart, and named with `git mv` where it does not', () => {
    const root = project({ 'README.md': '# R\n', 'docs/Setup.md': '# Setup\n\ntext\n' }, { format: 'markdown', names: 'kebab-case' });
    const same = has(root, 'docs/setup.md');
    const plan = run(root, 'plan');
    if (same) {
      assert.match(plan.all, /only the case of docs\/setup\.md differs.*`git mv`/);
      run(root, 'apply');
      assert.deepEqual(fs.readdirSync(path.join(root, 'docs')), ['Setup.md']);
    } else {
      assert.match(plan.all, /move +docs\/Setup\.md -> docs\/setup\.md/);
      assert.equal(run(root, 'apply').code, 0);
      assert.deepEqual(fs.readdirSync(path.join(root, 'docs')), ['setup.md']);
    }
    assert.match(read(root, same ? 'docs/Setup.md' : 'docs/setup.md'), /text/);
  });

  test('the path map is written, and a second move of the same document keeps the first name', () => {
    const root = project(SITE, LAYOUT);
    assert.equal(run(root, 'plan').code, 0); assert.equal(run(root, 'apply').code, 0);
    assert.deepEqual(JSON.parse(read(root, '.emberdoor/moved-documents.json')).moved, { 'docs/SetupGuide.md': 'docs/guides/setup-guide.md' });
    write(root, '.emberdoor/config.json', JSON.stringify({ research: { documents: { format: 'markdown', layout: { 'docs/guides/*.md': 'docs/how-to' } } } }));
    git(root, 'add', '-A'); git(root, 'commit', '-qm', 'two'); inventory(root);
    assert.equal(run(root, 'plan').code, 0); assert.equal(run(root, 'apply').code, 0);
    assert.deepEqual(JSON.parse(read(root, '.emberdoor/moved-documents.json')).moved, { 'docs/SetupGuide.md': 'docs/how-to/setup-guide.md', 'docs/guides/setup-guide.md': 'docs/how-to/setup-guide.md' });
  });

  test('after apply a second plan has nothing to do', () => {
    const root = project(SITE, { ...LAYOUT, frontMatter: ['title', 'owner'] });
    assert.equal(run(root, 'plan').code, 0); assert.equal(run(root, 'apply').code, 0);
    git(root, 'add', '-A'); git(root, 'commit', '-qm', 'two'); inventory(root);
    const again = run(root, 'plan');
    assert.match(again.all, /^0 document\(s\) to change/m, again.all);
  });

  test('a file found by its name is neither renamed nor moved', () => {
    const files = { 'docs/README.md': '# A\n', 'docs/CONTRIBUTING.md': '# B\n', 'docs/index.md': '# C\n', '.github/pull_request_template.md': '# D\n', 'tools/x/SKILL.md': '# E\n', 'docs/_Index.md': '# F\n', 'docs/Other File.md': '# G\n' };
    const root = project(files, { format: 'markdown', names: 'kebab-case', layout: { '**': 'docs/all' }, frontMatter: ['owner'] });
    const plan = run(root, 'plan');
    assert.deepEqual([...plan.all.matchAll(/^move +(.+) -> (.+)$/gm)].map((m) => [m[1], m[2]]), [['docs/Other File.md', 'docs/all/other-file.md']]);
    assert.equal((plan.all.match(/found by its name/g) ?? []).length, 6, plan.all);
  });

  test('a document that something still names after the run stays, and the plan says where', () => {
    const root = project({ ...SITE, 'src/help.js': "open('docs/SetupGuide.md');\n" }, LAYOUT);
    const plan = run(root, 'plan');
    assert.match(plan.all, /stay +docs\/SetupGuide\.md: .*still names it, at src\/help\.js:1/);
    assert.doesNotMatch(plan.all, /^(move|update) /m);
  });

  test('a page that a site names by its address stays too', () => {
    const root = project({ ...SITE, 'docs/index.md': '# Home\n\nSee [setup](/docs/SetupGuide/).\n' }, LAYOUT);
    assert.match(run(root, 'plan').all, /stay +docs\/SetupGuide\.md: .*still names it, at docs\/index\.md:3/);
  });

  test('an HTML link to a file beside it keeps a document in its folder, and a link that led nowhere before stops nothing', () => {
    const html = project({ 'docs/Setup.md': '# A\n\n<img src="img/a.png">\n' }, LAYOUT);
    assert.match(run(html, 'plan').all, /stay +docs\/Setup\.md: .*an HTML link to a file beside it/);
    const broken = project({ 'docs/Setup.md': '# A\n\n[gone](nowhere.md) and [no part](b.md#none)\n', 'docs/b.md': '# B\n' }, LAYOUT);
    assert.match(run(broken, 'plan').all, /^move +docs\/Setup\.md -> docs\/guides\/setup\.md$/m);
    assert.equal(run(broken, 'apply').code, 0);
    assert.match(read(broken, 'docs/guides/setup.md'), /\(\.\.\/nowhere\.md\) and \[no part\]\(\.\.\/b\.md#none\)/);
  });

  test('a converted document is moved in the same change, with one entry in the map', () => {
    const root = project({ 'docs/Setup.rst': 'Setup\n=====\n\nSee `b <b.rst>`_.\n', 'docs/b.rst': 'B\n=\n\nBack to `a <Setup.rst>`_.\n' }, LAYOUT);
    const files = { layout: { 'docs/Setup*': 'docs/guides' } };
    write(root, '.emberdoor/config.json', JSON.stringify({ research: { documents: { ...LAYOUT, ...files } } }));
    git(root, 'add', '-A'); git(root, 'commit', '-qm', 'two'); inventory(root);
    const plan = run(root, 'plan');
    assert.equal(plan.code, 0, plan.all);
    assert.equal(run(root, 'apply').code, 0);
    assert.equal(read(root, 'docs/guides/setup.md'), '# Setup\n\nSee [b](../b.md).\n');
    assert.equal(read(root, 'docs/b.md'), '# B\n\nBack to [a](guides/setup.md).\n');
    assert.deepEqual(JSON.parse(read(root, '.emberdoor/moved-documents.json')).moved, { 'docs/Setup.rst': 'docs/guides/setup.md', 'docs/b.rst': 'docs/b.md' });
  });

  test('a side bar that names a page without its ending is changed too', () => {
    const root = project({ 'docs/SetupGuide.md': '# A\n', 'sidebars.js': "module.exports = { docs: ['SetupGuide'] };\n" }, LAYOUT);
    assert.equal(run(root, 'plan').code, 0); assert.equal(run(root, 'apply').code, 0);
    assert.equal(read(root, 'sidebars.js'), "module.exports = { docs: ['guides/setup-guide'] };\n");
  });

  test('a path map that is a link is refused, and nothing is written', () => {
    const root = project(SITE, LAYOUT);
    const outside = path.join(tmp(), 'map.json');
    fs.writeFileSync(outside, '{"moved":{}}');
    fs.symlinkSync(outside, path.join(root, '.emberdoor', 'moved-documents.json'));
    assert.equal(run(root, 'plan').code, 0);
    assert.equal(run(root, 'apply').code, 2);
    assert.equal(fs.readFileSync(outside, 'utf8'), '{"moved":{}}');
    assert.equal(has(root, 'docs/SetupGuide.md'), true);
  });

  test('two documents that would take one name both stay', () => {
    const root = project({ 'docs/a b.md': '# A\n', 'docs/a_b.md': '# B\n' }, { format: 'markdown', names: 'kebab-case' });
    const plan = run(root, 'plan');
    assert.equal((plan.all.match(/another document would take the name docs\/a-b\.md/g) ?? []).length, 2, plan.all);
  });

  test('a reference on a protected path is not rewritten, so the document stays', () => {
    const root = project(SITE, LAYOUT);
    write(root, '.emberdoor/config.json', JSON.stringify({ protectedPaths: ['mkdocs.yml'], research: { documents: LAYOUT } }));
    git(root, 'add', '-A'); git(root, 'commit', '-qm', 'two'); inventory(root);
    assert.match(run(root, 'plan').all, /stay +docs\/SetupGuide\.md: .*still names it, at mkdocs\.yml:4/);
  });

  test('with no such setting nothing is moved and no key is added', () => {
    const root = project(SITE, { format: 'markdown' });
    const plan = run(root, 'plan');
    assert.match(plan.all, /^0 document\(s\) to change/m);
  });

  for (const [what, documents] of [['a folder outside the project', { layout: { '**': '../x' } }], ['an absolute folder', { layout: { '**': '/x' } }], ['a state folder', { layout: { '**': '.git/x' } }], ['a style nobody knows', { names: 'Title Case' }], ['a key that is not a key', { frontMatter: ['a: b'] }]]) {
    test(`${what} is refused with exit 2`, () => {
      const root = project({ 'docs/a.md': '# A\n' }, { format: 'markdown', ...documents });
      const plan = run(root, 'plan');
      assert.equal(plan.code, 2, plan.all);
      assert.match(plan.all, /research\.documents\.(layout|names|frontMatter)/);
    });
  }
});

describe('REQ-ADOPT-023: front matter', () => {
  test('a key gets a value only when the document holds it; the plan names each key', () => {
    const root = project({ 'docs/a.md': '# The page\n\nText.\n', 'docs/b.md': '---\nowner: ops\n---\n# With `code`\n' }, { format: 'markdown', frontMatter: ['title', 'owner'] });
    const plan = run(root, 'plan');
    assert.match(plan.all, /add key +title to docs\/a\.md: "The page", its first heading/);
    assert.match(plan.all, /add key +owner to docs\/a\.md: no value, for a person to write/);
    assert.match(plan.all, /add key +title to docs\/b\.md: no value, for a person to write/);
    assert.equal(run(root, 'apply').code, 0);
    assert.equal(read(root, 'docs/a.md'), '---\ntitle: "The page"\nowner:\n---\n\n# The page\n\nText.\n');
    assert.equal(read(root, 'docs/b.md'), '---\nowner: ops\ntitle:\n---\n# With `code`\n');
  });

  test('keys that are there stay as they are, also empty, nested or commented', () => {
    const at = (text) => withKeys(text, ['title', 'owner']);
    assert.deepEqual(at('---\ntitle:\nowner: x\n---\nT\n'), { text: '---\ntitle:\nowner: x\n---\nT\n', added: [] });
    assert.deepEqual(at('---\nmeta:\n  title: in\n# owner: no\n---\nT\n').added.map((a) => a.key), ['title', 'owner']);
    assert.equal(at('---\r\nowner: x\r\n---\r\n# A\r\n').text, '---\r\nowner: x\r\ntitle: "A"\r\n---\r\n# A\r\n');
    assert.match(at('+++\ntitle = "x"\n+++\n').left, /not YAML/);
    assert.match(at('---\ntext\n').left, /not front matter/);
    assert.equal(at('# A\n\n# B\n').added[0].value, null, 'two first-level headings name no title');
  });
});

describe('the parts, one by one', () => {
  test('names', () => {
    assert.deepEqual(['SetupGuide.md', 'API Guide_v1.2.md', 'già-Fatto.md', 'guide.it.md', '2026-01-02-A.md'].map((n) => nameOf(n, 'kebab-case')), ['setup-guide.md', 'api-guide-v1.2.md', 'già-fatto.md', 'guide.it.md', '2026-01-02-a.md']);
    assert.equal(nameOf('Setup-Guide.md', 'snake_case'), 'setup_guide.md');
  });
  test('files found by their name', () => {
    for (const f of ['README.md', 'x/CHANGELOG.md', 'docs/index.md', 'SUMMARY.md', '.claude/agents/A.md', 'readme.md', 'a/_index.md', 'plugins/p/skills/s/SKILL.md', 'plugins/p/agents/Some.md', 'code_of_conduct.md', '_posts/2020-01-01-X.md']) assert.ok(foundByName(f), f);
    for (const f of ['docs/Guide.md', 'docs/Readme-first.md']) assert.equal(foundByName(f), null, f);
  });
  test('the first rule of the layout that fits decides, and a document already there stays', () => {
    const to = (rel) => movesOf(rel, { layout: { 'docs/adr/**': 'docs/adr', 'docs/**/*.md': 'docs/all' } });
    assert.deepEqual([to('docs/adr/x.md'), to('docs/x.md'), to('docs/all/deep/x.md'), to('x.md')], ['docs/adr/x.md', 'docs/all/x.md', 'docs/all/deep/x.md', 'x.md']);
  });
});
