/**
 * `emberdoor inventory` on repositories built while the test runs (ROADMAP M137, REQ-ADOPT-001 to -006).
 * The real command is run, so exit codes, streams and files are the ones a user gets.
 */
import { test, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpDir, cleanup, materialise } from './scan-helpers.mjs';
import { STATE_DIRS } from '../lib/names.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'emberdoor.mjs');
const POSIX = process.platform !== 'win32';
after(cleanup);

const HOME = tmpDir('inventory-home-');
const ENV = {
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(GIT_|CLAUDE_|EMBERDOOR_)/i.test(k))),
  HOME, USERPROFILE: HOME, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(HOME, 'none'),
  GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@example.invalid', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@example.invalid',
};
const git = (root, ...args) => execFileSync('git', ['-C', root, ...args], { env: ENV, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const run = (root, ...args) => {
  const r = spawnSync(process.execPath, [CLI, 'inventory', ...args], { cwd: root, env: { ...ENV, EMBERDOOR_PROJECT_DIR: root }, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
};
const stored = (root) => JSON.parse(fs.readFileSync(path.join(root, '.emberdoor', 'inventory', 'inventory.json'), 'utf8'));
const gitPaths = (root) => [...new Set(git(root, 'ls-files', '-z', '--cached', '--others', '--exclude-standard').split('\0').filter(Boolean))].sort();
const entry = (inv, p) => inv.entries.find((e) => e.path === p);

function repository(files, { commit = true } = {}) {
  const root = materialise(tmpDir('inventory-'), { '.emberdoor/config.json': {}, ...files });
  git(root, 'init', '-q');
  if (commit) { git(root, 'add', '-A'); git(root, 'commit', '-qm', 'first'); }
  return root;
}

describe('REQ-ADOPT-001: every file is accounted for once', () => {
  test('entries are what git prints plus the ignored environment files, each with one state', () => {
    const root = repository({
      '.gitignore': '.env\nout/\nnode_modules/\n', 'README.md': '# x\n', 'src/a.js': 'export const a = 1;\n', 'gone.txt': 'x\n', 'logo.bin': '\x7fELF\0\0\0\0binary',
      '.env': 'A=1\n', 'packages/web/.env': 'B=2\n', 'packages/web/a.txt': 'x', 'site/reference/agents.md': 'a page about agents', 'out/1.txt': '1', 'out/2.txt': '2', 'node_modules/x/index.js': '1', 'node_modules/x/.env': 'C=3\n',
    });
    fs.rmSync(path.join(root, 'gone.txt'));
    fs.writeFileSync(path.join(root, 'new file ü.md'), 'untracked\n');
    fs.mkdirSync(path.join(root, 'inner'));
    git(path.join(root, 'inner'), 'init', '-q');
    fs.writeFileSync(path.join(root, 'inner', 'f'), 'x');
    git(path.join(root, 'inner'), 'add', 'f');
    git(path.join(root, 'inner'), 'commit', '-qm', 'inner');
    git(root, 'update-index', '--add', '--cacheinfo', `160000,${git(path.join(root, 'inner'), 'rev-parse', 'HEAD').trim()},vendor/sub`);
    const printed = gitPaths(root);

    const r = run(root, 'build');
    assert.equal(r.code, 0, r.err);
    const inv = stored(root);
    assert.deepEqual(inv.entries.map((e) => e.path).sort(), [...printed, '.env', 'packages/web/.env'].sort());
    for (const e of inv.entries) {
      assert.ok(['scanned', 'skipped'].includes(e.state), e.path);
      assert.equal(e.state === 'skipped', typeof e.reason === 'string', e.path);
    }
    assert.equal(entry(inv, 'gone.txt').reason, 'absent');
    assert.equal(entry(inv, 'inner/').reason, 'nested-repository');
    assert.equal(entry(inv, 'vendor/sub').reason, 'submodule');
    assert.equal(entry(inv, 'logo.bin').leftOut, 'binary');
    assert.equal(entry(inv, '.env').class, 'environment');
    assert.equal(entry(inv, 'site/reference/agents.md').class, 'document');
    assert.deepEqual(inv.ignored.filter((p) => p !== '.emberdoor/inventory/').sort(), ['node_modules/', 'out/'], 'one line for a whole folder');
    assert.equal(inv.counts.scanned + inv.counts.skipped, inv.counts.entries);
  });

  test('a link that leaves the repository, and one to a folder, are entries and are not followed', { skip: !POSIX && 'links need a privilege on Windows' }, () => {
    const outside = materialise(tmpDir('inventory-out-'), { 'secret.md': 'outside' });
    const root = repository({ 'docs/a.md': 'a\n' });
    fs.symlinkSync(path.join(outside, 'secret.md'), path.join(root, 'leaves.md'));
    fs.symlinkSync('docs', path.join(root, 'inside'));
    assert.equal(run(root, 'build').code, 0);
    const inv = stored(root);
    assert.equal(entry(inv, 'leaves.md').reason, 'link');
    assert.equal(entry(inv, 'inside').reason, 'link');
    assert.ok(!inv.entries.some((e) => e.path.startsWith('inside/')));
  });

  test('a file it may not read makes it exit 2 and name the file; the others are written', { skip: (!POSIX || process.getuid?.() === 0) && 'needs a user that a mode can stop' }, () => {
    const root = repository({ 'a.md': 'a\n', 'b.md': 'b\n' });
    fs.chmodSync(path.join(root, 'a.md'), 0o000);
    const r = run(root, 'build');
    fs.chmodSync(path.join(root, 'a.md'), 0o644);
    assert.equal(r.code, 2);
    assert.match(r.err, /could-not-measure: a\.md/);
    assert.equal(entry(stored(root), 'b.md').state, 'scanned');
    const s = run(root, 'status');
    assert.equal(s.code, 2, 'nothing shows that the file changed, only that it could not be read before');
    assert.match(s.err, /could-not-measure/);
    assert.doesNotMatch(s.out, /changed/);
    assert.doesNotMatch(s.out, /fresh/);
  });

  for (const state of STATE_DIRS) {
    test(`with no git, a project that keeps its state in ${state} does not list what this command wrote`, () => {
      const root = materialise(tmpDir('inventory-state-'), { [`${state}/config.json`]: {}, 'a.md': 'a\n' });
      assert.equal(run(root, 'build').code, 0);
      assert.equal(run(root, 'build').code, 0);
      const inv = JSON.parse(fs.readFileSync(path.join(root, state, 'inventory', 'inventory.json'), 'utf8'));
      assert.deepEqual(inv.entries.map((e) => e.path), [`${state}/config.json`, 'a.md']);
      assert.equal(run(root, 'status').code, 2, 'freshness needs git');
    });
  }

  test('with no git the file system is walked, and what needs git is not measured', () => {
    const root = materialise(tmpDir('inventory-nogit-'), { '.emberdoor/config.json': {}, 'a.md': 'a\n', 'src/b.js': '1\n' });
    const r = run(root, 'build');
    assert.equal(r.code, 0, r.err);
    const inv = stored(root);
    assert.equal(inv.basis, 'file system');
    assert.deepEqual(inv.entries.map((e) => e.path), ['.emberdoor/config.json', 'a.md', 'src/b.js']);
    assert.match(inv.notMeasured.join('\n'), /what git ignores/);
    assert.equal(run(root, 'status').out, '', 'its own output is not a change');
  });

  test('a git repository that git cannot list is could-not-measure, not a walk', () => {
    const root = materialise(tmpDir('inventory-badgit-'), { '.emberdoor/config.json': {}, '.git': 'gitdir: /nowhere\n', 'a.md': 'a\n' });
    const r = run(root, 'build');
    assert.equal(r.code, 2);
    assert.match(r.err, /git could not list/);
    assert.ok(!fs.existsSync(path.join(root, '.emberdoor', 'inventory')));
  });

  test('the repository\'s own git settings start no program', { skip: !POSIX && 'the planted program is a shell script' }, () => {
    const root = repository({ 'a.md': 'a\n' });
    const proof = path.join(HOME, 'ran');
    const hook = path.join(HOME, 'hook.sh');
    fs.writeFileSync(hook, `#!/bin/sh\necho x > '${proof}'\n`, { mode: 0o755 });
    git(root, 'config', 'core.fsmonitor', hook);
    assert.equal(run(root, 'build').code, 0);
    assert.ok(!fs.existsSync(proof));
  });

  test('a git setting that names another work tree neither hides a file nor brings one in', () => {
    const other = materialise(tmpDir('inventory-other-'), { 'foreign.md': 'x' });
    const root = repository({ 'src/a.js': '1\n', '.gitignore': 'out/\n', 'out/x': '1' });
    fs.writeFileSync(path.join(root, 'untracked.md'), 'x');
    git(root, 'config', 'core.worktree', other);
    const r = run(root, 'build');
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(stored(root).entries.map((e) => `${e.path} ${e.state}`), ['.emberdoor/config.json scanned', '.gitignore scanned', 'src/a.js scanned', 'untracked.md scanned']);
    assert.deepEqual(stored(root).ignored.filter((p) => !p.startsWith('.emberdoor/')), ['out/']);
  });

  test('a project in a folder of a repository, and one in a linked work tree, list their own files', () => {
    const root = repository({ 'top.md': 'x\n', 'app/.emberdoor/config.json': {}, 'app/a.md': 'a\n' });
    const app = path.join(root, 'app');
    fs.writeFileSync(path.join(app, 'new.md'), 'x');
    assert.equal(run(app, 'build').code, 0);
    assert.deepEqual(stored(app).entries.map((e) => [e.path, e.git]), [['.emberdoor/config.json', 'unchanged'], ['a.md', 'unchanged'], ['new.md', 'untracked']]);
    const linked = path.join(tmpDir('inventory-linked-'), 'tree');
    git(root, 'worktree', 'add', '-q', linked);
    fs.writeFileSync(path.join(linked, 'only-here.md'), 'x');
    assert.equal(run(linked, 'build').code, 0);
    assert.deepEqual(stored(linked).entries.map((e) => e.path), ['.emberdoor/config.json', 'app/.emberdoor/config.json', 'app/a.md', 'only-here.md', 'top.md']);
  });

  test('a project that was never initialised is told so, and nothing is created', () => {
    const root = materialise(tmpDir('inventory-raw-'), { 'a.md': 'a\n' });
    assert.equal(run(root, 'build').code, 2);
    assert.ok(!fs.existsSync(path.join(root, '.emberdoor')));
  });
});

const WORKSPACE = {
  'packages/web/package.json': { name: '@acme/web', main: './lib/app.js', bin: { web: './bin/web.js' }, scripts: { test: 'node --test', build: 'node build.js', deploy: 'x', start: 'node lib/app.js' } },
  'packages/web/lib/app.js': 'export const x = 1;\n', 'packages/web/bin/web.js': '1;\n', 'packages/web/test/app.test.js': '1;\n',
  'services/api/pyproject.toml': '[project]\nname = "acme-api"\n\n[project.scripts]\nacme-api = "acme.cli:main"\n',
  'services/api/src/acme/cli.py': 'def main(): pass\n', 'services/api/src/acme/__main__.py': '1\n', 'services/api/tests/test_cli.py': 'def test_a(): pass\n',
};

describe('REQ-ADOPT-002: modules and entry points of a workspace with two languages', () => {
  test('both modules, with path:line and a basis for each fact', () => {
    const root = repository(WORKSPACE);
    assert.equal(run(root, 'build').code, 0);
    const [web, api] = stored(root).modules;
    assert.equal(web.path, 'packages/web');
    assert.deepEqual(web.name, { value: '@acme/web', path: 'packages/web/package.json', line: 2, basis: 'declared' });
    assert.deepEqual(web.stacks.map((s) => s.id), ['node']);
    assert.deepEqual(web.entryPoints, [
      { file: 'packages/web/lib/app.js', path: 'packages/web/package.json', line: 3, basis: 'declared' },
      { file: 'packages/web/bin/web.js', path: 'packages/web/package.json', line: 4, basis: 'declared' },
    ]);
    assert.deepEqual(web.commands.map((c) => [c.kind, c.script, c.line]), [['test', 'test', 8], ['build', 'build', 9], ['run', 'start', 11]]);
    assert.deepEqual(web.tests.map((t) => t.path), ['packages/web/test/app.test.js']);

    assert.equal(api.path, 'services/api');
    assert.deepEqual(api.name, { value: 'acme-api', path: 'services/api/pyproject.toml', line: 2, basis: 'declared' });
    assert.deepEqual(api.entryPoints.map((e) => [e.file, e.line, e.basis]), [
      ['services/api/src/acme/cli.py', 5, 'declared'], ['services/api/src/acme/__main__.py', 1, 'matched'],
    ]);
    assert.deepEqual(api.tests.map((t) => t.path), ['services/api/tests/test_cli.py']);
    assert.match(api.notMeasured.join('\n'), /commands of python/, 'what is not read is said, never an empty list');
    assert.deepEqual(stored(root).notMeasured, [], 'both languages have an extractor');
    const shown = run(root, 'show', 'modules');
    assert.equal(shown.code, 0);
    assert.match(shown.out, /packages\/web\/package\.json:3, declared/);
  });

  test('an unknown stack is not detected and no command is suggested', () => {
    const root = repository({ 'main.zig': 'x\n' });
    run(root, 'build');
    assert.deepEqual(stored(root).modules, []);
    assert.match(run(root, 'show', 'modules').out, /not detected, so no command is suggested/);
  });

  test('a manifest that cannot be read, or that points nowhere, is said by name', () => {
    const root = repository({ 'package.json': '{ "main": ', 'b/package.json': { main: 'nope.js' } });
    assert.equal(run(root, 'build').code, 0);
    const inv = stored(root);
    assert.deepEqual(inv.manifestProblems, [{ path: 'package.json', reason: 'is not valid JSON' }]);
    assert.deepEqual(inv.modules[1].missingEntryPoints, [{ path: 'b/package.json', line: 2 }]);
  });
});

describe('REQ-ADOPT-005: the reading list', () => {
  const files = {
    'CLAUDE.md': 'a'.repeat(400), 'README.md': 'b'.repeat(400), 'docs/adr/0001-x.md': 'c'.repeat(400), 'CONTRIBUTING.md': 'd'.repeat(400),
    'package.json': { main: 'src/index.js' }, 'src/index.js': `// ${'e'.repeat(397)}\n`, 'docs/guide.md': 'f'.repeat(400), 'huge.md': 'g'.repeat(40_000), 'pic.png': '\x7fPNG\0\0\0\0binary', '.env': 'A=1\n', id_rsa: 'x\n',
  };
  test('stays inside the budget, in the written order, and names each file left out', () => {
    const root = repository(files);
    const r = run(root, 'build', '--budget', '450');
    assert.equal(r.code, 0, r.err);
    const { reading, entries } = stored(root);
    assert.deepEqual(reading.read.map((f) => f.path), ['CLAUDE.md', 'README.md', 'docs/adr/0001-x.md', 'CONTRIBUTING.md', 'package.json']);
    assert.ok(reading.tokens <= 450 && reading.tokens === reading.read.reduce((n, f) => n + f.tokens, 0));
    const scanned = entries.filter((e) => e.state === 'scanned').map((e) => e.path).sort();
    assert.deepEqual([...reading.read, ...reading.leftOut].map((f) => f.path).sort(), scanned, 'read plus not read equals scanned');
    const reason = (p) => reading.leftOut.find((f) => f.path === p).reason;
    assert.match(reason('huge.md'), /larger than the whole budget/);
    assert.match(reason('src/index.js'), /after the budget/);
    assert.match(reason('pic.png'), /is not text/);
    const shown = run(root, 'show', 'reading').out;
    for (const e of entries) assert.ok(shown.includes(e.path), `${e.path} is read, or left out with its reason`);
    assert.match(shown, /Skipped, so not on it \(1\):\n +id_rsa  \(has the name of a credential file; not opened\)/);
    assert.deepEqual(JSON.parse(run(root, 'show', 'reading', '--json').out).skipped.map((f) => f.path), ['id_rsa']);
    assert.match(reason('.env'), /is an environment file/);
  });

  test('the budget of config.json is used, and --budget wins', () => {
    const root = repository({ ...files, '.emberdoor/config.json': { inventory: { readingBudget: 150 } } });
    run(root, 'build');
    assert.equal(stored(root).reading.budget, 150);
    run(root, 'build', '--budget', '300');
    assert.equal(stored(root).reading.budget, 300);
  });

  test('with no budget it prints an estimate, asks for one, and makes no list', () => {
    const root = repository(files);
    const r = run(root, 'build');
    assert.equal(r.code, 0);
    assert.match(r.out, /no budget is set\. \d+ files can be read, about \d+ tokens/);
    assert.equal(stored(root).reading.read, null);
  });

  test('a wrong budget is a usage error or could-not-measure', () => {
    const root = repository(files);
    for (const bad of [['--budget'], ['--budget', '0'], ['--budget', 'x'], ['extra']]) assert.equal(run(root, 'build', ...bad).code, 2, bad.join(' '));
    fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), '{"inventory":{"readingBudget":"many"}}');
    assert.equal(run(root, 'build').code, 2);
  });
});

describe('REQ-ADOPT-006: status', () => {
  test('0 when fresh, 1 naming what changed, 2 when there is none', () => {
    const root = repository({ '.gitignore': '.env\n', 'a.md': 'a\n', 'b.md': 'b\n', '.env': 'A=1\n' });
    assert.equal(run(root, 'status').code, 2);
    assert.equal(run(root, 'build').code, 0);
    assert.equal(git(root, 'status', '--porcelain').trim(), '', 'the inventory is not offered to git');
    const fresh = run(root, 'status');
    assert.equal(fresh.code, 0, fresh.err);
    fs.writeFileSync(path.join(root, 'a.md'), 'changed\n');
    fs.writeFileSync(path.join(root, 'c.md'), 'c\n');
    fs.rmSync(path.join(root, 'b.md'));
    const stale = run(root, 'status');
    assert.equal(stale.code, 1);
    for (const line of [/changed +a\.md/, /added +c\.md/, /changed +b\.md/]) assert.match(stale.out, line);
    assert.equal(run(root, 'build').code, 0);
    assert.equal(run(root, 'status').code, 0);
  });

  test('an inventory that is broken, foreign or behind a link is not usable', () => {
    const root = repository({ 'a.md': 'a\n' });
    const dir = path.join(root, '.emberdoor', 'inventory');
    fs.mkdirSync(dir);
    for (const text of ['{', '[]', '{"format":999}', '{"format":1,"entries":[{"path":7}]}']) {
      fs.writeFileSync(path.join(dir, 'inventory.json'), text);
      for (const cmd of ['status', 'show']) assert.equal(run(root, cmd).code, 2, `${cmd} ${text}`);
    }
    if (!POSIX) return;
    fs.rmSync(dir, { recursive: true });
    const elsewhere = tmpDir('inventory-else-');
    fs.symlinkSync(elsewhere, dir);
    assert.equal(run(root, 'build').code, 2);
    assert.deepEqual(fs.readdirSync(elsewhere), [], 'nothing is written through a link');
  });

  test('no command and an unknown command print the usage and exit 2', () => {
    const root = repository({});
    assert.equal(run(root).code, 2);
    assert.equal(run(root, 'nope').code, 2);
    assert.equal(run(root, '--help').code, 0);
  });
});
