// node --test scripts/rename/cross.test.mjs
// cross.sh on a small repository of its own: the real rename.mjs and map, stand-ins for the generators.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OTHER = 'foundry';
const Other = 'Foundry';
const env = {
  ...process.env, GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com',
};
for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete env[k];

const run = (cwd, cmd, args, extra = {}) => spawnSync(cmd, args, { cwd, encoding: 'utf8', env: { ...env, ...extra }, timeout: 60_000 });
const git = (cwd, ...args) => {
  const r = run(cwd, 'git', args);
  assert.equal(r.status, 0, `git ${args.join(' ')}\n${r.stderr}`);
  return r.stdout.trim();
};
const put = (root, files) => {
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  }
};
const read = (root, rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const commit = (root, message) => { git(root, 'add', '-A'); git(root, 'commit', '-qm', message); return git(root, 'rev-parse', 'HEAD'); };

const QUICK = 'site/src/content/docs/en/start/quickstart.mdx';
const quick = (n) => `# Start\n\n{/* gen:count */}\n${n} files\n{/* /gen:count */}\n`;
const changelog = (unreleased, released = '') => `# Changelog\n\n## [Unreleased]\n${unreleased}${released}\n## [0.1.0]\n\n- First.\n`;
const GUARD = `plugins/${OTHER}-core/hooks/guard.mjs`;

function oldTree() {
  return {
    '.gitignore': 'node_modules/\n.claude/worktrees/\n',
    'README.md': `# ${Other}\n\nIt has 1 test.\n`,
    'CHANGELOG.md': changelog('\n### Fixed\n\n- One thing.\n'),
    [GUARD]: 'export const guard = 1;\n',
    [`plugins/${OTHER}-core/hooks/integrity.json`]: 'export const guard = 1;\n',
    [`plugins/${OTHER}-core/lib/a.mjs`]: `export const NAME = '${OTHER}';\n`,
    'scripts/hook-integrity.mjs': `import fs from 'node:fs';
const at = (f) => new URL('../plugins/${OTHER}-core/hooks/' + f, import.meta.url);
if (process.argv.includes('--write')) fs.copyFileSync(at('guard.mjs'), at('integrity.json'));
process.exit(fs.readFileSync(at('guard.mjs')).equals(fs.readFileSync(at('integrity.json'))) ? 0 : 1);\n`,
    'scripts/gen-plugin-readmes.mjs': '',
    'scripts/validate-assets.mjs': "console.log('conform');\n",
    'site/package.json': '{ "private": true, "scripts": { "gen": "node gen.mjs" } }\n',
    'site/package-lock.json': '{}\n',
    'site/gen.mjs': `import fs from 'node:fs';
const n = fs.readdirSync('../plugins/${OTHER}-core/lib').length;
const f = 'src/content/docs/en/start/quickstart.mdx';
fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/\\d+ files/, n + ' files'));
fs.writeFileSync('src/data/project-status.json', JSON.stringify({ n }) + '\\n');\n`,
    'site/src/data/project-status.json': '{"n":1}\n',
    [QUICK]: quick(1),
  };
}

/** { repo, old, now, cross } : `main` is pushed to a bare origin, renamed and released. */
function setup() {
  const top = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cross-')));
  const repo = path.join(top, 'repo');
  fs.mkdirSync(repo);
  git(top, 'init', '-q', '--bare', 'origin.git');
  git(repo, 'init', '-q', '-b', 'main');
  git(repo, 'remote', 'add', 'origin', path.join(top, 'origin.git'));
  put(repo, oldTree());
  for (const f of ['rename.mjs', 'map.json']) {
    fs.mkdirSync(path.join(repo, 'scripts', 'rename'), { recursive: true });
    fs.copyFileSync(path.join(HERE, f), path.join(repo, 'scripts', 'rename', f));
  }
  // What rename.mjs imports from beside its folder, when it does.
  const beside = path.join(HERE, '..', 'lib', 'entry.mjs');
  if (fs.existsSync(beside)) put(repo, { 'scripts/lib/entry.mjs': fs.readFileSync(beside, 'utf8') });
  const old = commit(repo, 'old');
  const renamed = run(repo, process.execPath, ['scripts/rename/rename.mjs', '--apply']);
  assert.equal(renamed.status, 0, renamed.stderr);
  const now = commit(repo, 'rename');
  put(repo, { 'README.md': '# Emberdoor\n\nIt has 5 tests.\n', [QUICK]: quick(7), 'CHANGELOG.md': changelog('', '\n## [0.2.0]\n\n### Fixed\n\n- One thing.\n') });
  commit(repo, 'release');
  git(repo, 'push', '-q', 'origin', 'main');
  put(repo, { 'site/node_modules/here': '' });
  const cross = (...args) => run(repo, 'bash', [path.join(HERE, 'cross.sh'), ...args], { CROSS_OLD: old, CROSS_NEW: now, CROSS_TRAILER: 'Seen-by: test' });
  return { repo, old, now, cross };
}

/** Commit `files` on a new branch from `from`, and go back to main. */
function branch(repo, name, from, files) {
  git(repo, 'checkout', '-q', '-b', name, from);
  put(repo, files);
  const at = commit(repo, `work on ${name}`);
  git(repo, 'checkout', '-q', 'main');
  return at;
}

describe('cross.sh', { skip: process.platform === 'win32' && 'a tool for maintainers, in bash' }, () => {
  test('stops for a person three times, solves only what is generated, and leaves the branch alone', () => {
    const { repo, old, cross } = setup();
    const at = branch(repo, 'work/one', old, {
      'README.md': `# ${Other}\n\nIt has 2 tests.\n`,
      [QUICK]: quick(2),
      'site/src/data/project-status.json': '{"n":2}\n',
      'CHANGELOG.md': changelog(`\n### Fixed\n\n- One thing.\n- ${Other} does two.\n`),
      [GUARD]: 'export const guard = 2;\n',
      [`plugins/${OTHER}-core/lib/b.mjs`]: `export const dir = '.${OTHER}';\nexport const names = /${OTHER}|emberdoor/;\n`,
      [`plugins/${OTHER}-core/test/fixtures/p/.${OTHER}/config.json`]: '{}\n',
    });
    const tree = path.join(repo, '.claude', 'worktrees', 'x-work-one');

    const first = cross('work/one');
    assert.equal(first.status, 3, first.stdout + first.stderr);
    assert.match(first.stdout, /UU README\.md: 1 place/);
    assert.match(first.stdout, /only in generated regions.*quickstart\.mdx/);
    assert.doesNotMatch(first.stdout, /UU .*quickstart/);
    assert.equal(cross('--continue', 'work/one').status, 3, 'nothing was solved yet');
    git(tree, 'add', 'README.md');
    assert.match(cross('--continue', 'work/one').stdout, /conflict marks are still in/);

    put(tree, { 'README.md': '# Emberdoor\n\nIt has 6 tests.\n' });
    git(tree, 'add', 'README.md');
    const second = cross('--continue', 'work/one');
    assert.equal(second.status, 3, second.stdout + second.stderr);
    assert.match(second.stdout, /already released/);
    const proposal = /diff '([^']+)'/.exec(second.stdout)[1];
    assert.equal(fs.readFileSync(proposal, 'utf8'), changelog('\n### Fixed\n\n- Emberdoor does two.\n', '\n## [0.2.0]\n\n### Fixed\n\n- One thing.\n'));

    fs.copyFileSync(proposal, path.join(tree, 'CHANGELOG.md'));
    git(tree, 'add', 'CHANGELOG.md');
    const third = cross('--continue', 'work/one');
    assert.equal(third.status, 3, third.stdout + third.stderr);
    assert.match(third.stdout, /Read this first/);
    const shown = run(tree, 'bash', ['-c', /^ +(git diff .*)$/m.exec(third.stdout)[1]]).stdout;
    assert.match(shown, /guard\.mjs[^]*\+export const guard = 2;/, 'the command it gives shows the change');
    assert.equal(read(tree, 'plugins/emberdoor-core/hooks/integrity.json'), 'export const guard = 1;\n');

    const last = cross('--continue', 'work/one', '--hooks-read');
    assert.equal(last.status, 0, last.stdout + last.stderr);
    assert.match(last.stdout, /READ: 1 line[^]*lib\/b\.mjs/);
    assert.match(last.stdout, /BOTH NAMES: 1 line[^]*lib\/b\.mjs: export const names/);
    assert.match(last.stdout, /OLD FOLDER:[^]*test\/fixtures\/p\/\.f/);
    assert.equal(read(tree, QUICK), quick(2), 'written again: two files in lib');
    assert.equal(read(tree, 'README.md'), '# Emberdoor\n\nIt has 6 tests.\n');
    assert.equal(git(tree, 'status', '--porcelain'), '');
    assert.equal(git(tree, 'merge-base', 'HEAD', 'origin/main'), git(repo, 'rev-parse', 'origin/main'));
    assert.match(git(tree, 'log', '--format=%B', 'work/one..HEAD', '--not', 'origin/main'), /Seen-by: test/);
    assert.equal(git(repo, 'rev-parse', 'work/one'), at, 'the branch did not move');
    assert.equal(git(repo, 'ls-remote', '--heads', 'origin').split('\n').length, 1, 'nothing was pushed');
  });

  test('a branch built on work that main received squashed becomes one commit', () => {
    const { repo, old, cross } = setup();
    const base = git(repo, 'commit-tree', `${old}^{tree}`, '-m', 'the original work');
    git(repo, 'update-ref', 'refs/cross/squashed', base);
    branch(repo, 'work/two', base, { [`plugins/${OTHER}-core/lib/c.mjs`]: 'export const c = 1;\n' });
    const refused = cross('work/two');
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /-m/);
    const r = cross('work/two', '-m', 'feat: one subject');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const subjects = git(repo, 'log', '--format=%s', 'origin/main..x/work/two').split('\n');
    assert.equal(subjects.at(-1), 'feat: one subject');
    assert.ok(!subjects.some((s) => /original work|work on/.test(s)), subjects.join());
    git(repo, 'update-ref', 'refs/cross/squashed', git(repo, 'rev-parse', 'origin/main'));
    assert.match(cross('work/three-missing').stderr, /no such branch/);
    branch(repo, 'work/three', old, { a: '1\n' });
    assert.match(cross('work/three').stderr, /does not have the tree/);
  });

  test('refuses a wrong call, a second start and a branch that has the new name', () => {
    const { repo, old, cross } = setup();
    assert.equal(cross().status, 2);
    assert.equal(cross('--nothing').status, 2);
    assert.equal(cross('--continue', 'work/four').status, 1);
    branch(repo, 'work/four', old, { a: '1\n' });
    assert.equal(cross('work/four').status, 0);
    assert.match(cross('work/four').stderr, /exists/);
    branch(repo, 'work/five', 'main', { a: '1\n' });
    assert.match(cross('work/five').stderr, /new name already/);
  });
});

describe('cross-regions.mjs', () => {
  let dir;
  before(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cross-regions-')); });
  const hunk = ['<<<<<<< HEAD', 'ours', '||||||| base', 'base', '=======', 'main', '>>>>>>> main'];
  const solve = (...lines) => {
    const file = path.join(dir, 'page.md');
    fs.writeFileSync(file, lines.join('\n'));
    const { status } = run(dir, process.execPath, [path.join(HERE, 'cross-regions.mjs'), file]);
    return { status, text: fs.readFileSync(file, 'utf8').split('\n') };
  };

  test('takes main only between two marks', () => {
    for (const [open, close] of [['<!-- gen:a -->', '<!-- /gen:a -->'], ['{/* gen:a */}', '{/* /gen:a */}'], ['<!-- gen:a:start -->', '<!-- gen:a:end -->']]) {
      assert.deepEqual(solve(open, ...hunk, close), { status: 0, text: [open, 'main', close] });
      for (const lines of [hunk, [open, close, ...hunk], [...hunk, open, close]]) assert.deepEqual(solve(...lines), { status: 1, text: lines }, open);
      const both = solve(open, ...hunk, close, ...hunk);
      assert.deepEqual(both, { status: 1, text: [open, 'main', close, ...hunk] });
    }
  });

  test('leaves a conflict that holds a mark, and what follows it', () => {
    const lines = ['<!-- gen:a -->', ...hunk.toSpliced(5, 0, '<!-- /gen:a -->'), ...hunk];
    assert.deepEqual(solve(...lines), { status: 1, text: lines });
  });
});

test('cross-changelog.mjs proposes nothing when the branch changed a line, or main has unreleased entries', () => {
  const { repo, old, now } = setup();
  const at = (text) => {
    git(repo, 'checkout', '-q', '--detach', now);
    put(repo, { 'CHANGELOG.md': text });
    const c = commit(repo, 'c');
    git(repo, 'checkout', '-q', 'main');
    return c;
  };
  const added = at(changelog('\n### Fixed\n\n- One thing.\n- Two.\n'));
  const changed = at(changelog('\n### Fixed\n\n- One other thing.\n'));
  const out = path.join(repo, '..', 'proposal.md');
  const propose = (branchCommit, main) => run(repo, process.execPath, [path.join(HERE, 'cross-changelog.mjs'), repo, now, branchCommit, main, out]).status;
  assert.equal(propose(changed, 'main'), 1);
  assert.equal(propose(added, old), 1, 'the old main has unreleased entries');
  assert.equal(fs.existsSync(out), false);
  assert.equal(propose(added, 'main'), 0);
});
