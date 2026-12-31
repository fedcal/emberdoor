// scripts/release-tags.mjs: the release consistency gate and the per-plugin tags.
//
// Every test builds a throwaway git repository with two plugins; none touches the real tree or the
// real remote. Subprocess budget is 3 s (runners took 540-660 ms at a 500 ms budget). Paths in the
// output are matched with both separators, because the Windows leg may print either.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { parseArgs, findViolations, tagNames, MeasureError } from '../../../scripts/release-tags.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.resolve(HERE, '..', '..', '..', 'scripts', 'release-tags.mjs');
// 3 s was exceeded on a loaded Windows runner by a test that pushes tags (two git processes per
// step); the budget only bounds a hung process, so it is generous.
const BUDGET_MS = 15000;

// An empty file, not os.devNull: on Windows git cannot read its configuration from the null
// device and fails every command with "unable to access".
const GIT_CONFIG_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'release-tags-gitconfig-'));
const EMPTY_GIT_CONFIG = path.join(GIT_CONFIG_DIR, 'gitconfig');
fs.writeFileSync(EMPTY_GIT_CONFIG, '');

const ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: EMPTY_GIT_CONFIG,
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.invalid',
  GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.invalid',
};

const temps = [GIT_CONFIG_DIR];
after(() => { for (const d of temps) fs.rmSync(d, { recursive: true, force: true }); });
const tmp = (prefix) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix)); temps.push(d); return d; };

const git = (cwd, ...args) => {
  const r = spawnSync('git', args, { cwd, env: ENV, encoding: 'utf8', timeout: BUDGET_MS });
  assert.equal(r.status, 0, `git ${args.join(' ')} failed: ${r.stderr}`);
  return r.stdout.trim();
};
const write = (root, rel, text) => {
  const file = path.join(root, ...rel.split('/'));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};
const plugin = (name, version) => JSON.stringify({ name, version, description: 'x' }, null, 2);

/** A repository at version 1.2.3 with two plugins, committed once. */
function makeRepo({ version = '1.2.3' } = {}) {
  const root = tmp('release-tags-');
  git(root, 'init', '-q', '-b', 'main');
  write(root, '.claude-plugin/marketplace.json', JSON.stringify({
    name: 'm', metadata: { version },
    plugins: [{ name: 'alpha', source: './plugins/alpha' }, { name: 'beta', source: './plugins/beta' }],
  }, null, 2));
  write(root, 'plugins/alpha/.claude-plugin/plugin.json', plugin('alpha', version));
  write(root, 'plugins/beta/.claude-plugin/plugin.json', plugin('beta', version));
  write(root, 'CHANGELOG.md', `# Changelog\n\n## [Unreleased]\n\n## [${version}] — 2026-01-01\n\n- x\n`);
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'init');
  return root;
}

const run = (root, ...args) => {
  const r = spawnSync(process.execPath, [SCRIPT, '--root', root, ...args], {
    env: ENV, encoding: 'utf8', timeout: BUDGET_MS,
  });
  return { code: r.status, out: r.stdout, err: r.stderr };
};
const sep = String.raw`[\\/]`;

describe('--check', () => {
  test('a consistent tree exits 0', () => {
    const r = run(makeRepo(), '--check');
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /2 plugins.*1\.2\.3/);
  });

  test('a plugin at another version exits 1 and names that file', () => {
    const root = makeRepo();
    write(root, 'plugins/beta/.claude-plugin/plugin.json', plugin('beta', '1.2.2'));
    const r = run(root, '--check');
    assert.equal(r.code, 1);
    assert.match(r.err, new RegExp(`plugins${sep}beta${sep}\\.claude-plugin${sep}plugin\\.json.*1\\.2\\.2`));
    assert.doesNotMatch(r.err, /alpha/);
  });

  test('an entry whose name differs from plugin.json exits 1 naming the marketplace', () => {
    const root = makeRepo();
    write(root, 'plugins/alpha/.claude-plugin/plugin.json', plugin('alpha-renamed', '1.2.3'));
    const r = run(root, '--check');
    assert.equal(r.code, 1);
    assert.match(r.err, new RegExp(`\\.claude-plugin${sep}marketplace\\.json.*alpha-renamed`));
  });

  test('a missing CHANGELOG section exits 1', () => {
    const root = makeRepo();
    write(root, 'CHANGELOG.md', '# Changelog\n\n## [Unreleased]\n\n## [1.2.2] — 2026-01-01\n');
    const r = run(root, '--check');
    assert.equal(r.code, 1);
    assert.match(r.err, /CHANGELOG\.md.*\[1\.2\.3\]/);
  });

  test('--tag must equal v<version>', () => {
    const root = makeRepo();
    assert.equal(run(root, '--check', '--tag', 'v1.2.3').code, 0);
    const bad = run(root, '--check', '--tag', 'v1.2.4');
    assert.equal(bad.code, 1);
    assert.match(bad.err, /v1\.2\.4.*v1\.2\.3/);
  });

  test('a missing marketplace file exits 2, never 0', () => {
    const root = tmp('release-tags-empty-');
    const r = run(root, '--check');
    assert.equal(r.code, 2);
    assert.match(r.err, /could not measure/);
  });

  test('invalid JSON exits 2 naming the file', () => {
    const root = makeRepo();
    write(root, 'plugins/alpha/.claude-plugin/plugin.json', '{ nope');
    const r = run(root, '--check');
    assert.equal(r.code, 2);
    assert.match(r.err, new RegExp(`plugins${sep}alpha`));
  });

  test('--commit reads the tagged commit, not a dirty working tree', () => {
    const root = makeRepo();
    const sha = git(root, 'rev-parse', 'HEAD');
    write(root, 'plugins/alpha/.claude-plugin/plugin.json', plugin('alpha', '9.9.9'));
    assert.equal(run(root, '--check').code, 1);
    assert.equal(run(root, '--check', '--commit', sha).code, 0);
  });
});

describe('--check, what the lowest allowed core can read', () => {
  const RULES = 'plugins/emberdoor-core/lib/register-description.mjs';
  /** Core 1.2.3 is published without pack.v4 and `within`; the tree then gets both, and beta may use one of them. */
  function release({ version = '1.2.3', range = '^1.2.3', pack = 'pack.v4', within = false, tag = true } = {}) {
    const root = makeRepo();
    const entries = [{ name: 'alpha', source: './plugins/alpha' }, { name: 'beta', source: './plugins/beta' }, { name: 'emberdoor-core', source: './plugins/emberdoor-core' }];
    const market = (v) => write(root, '.claude-plugin/marketplace.json', JSON.stringify({ name: 'm', metadata: { version: v }, plugins: entries }));
    market('1.2.3');
    write(root, 'plugins/emberdoor-core/.claude-plugin/plugin.json', plugin('emberdoor-core', '1.2.3'));
    write(root, 'plugins/emberdoor-core/schemas/pack.v3.schema.json', '{}');
    write(root, RULES, '/** A day within reach. */\n  due: [when],\n');
    git(root, 'add', '-A');
    git(root, 'commit', '-q', '-m', 'core 1.2.3');
    if (tag) git(root, 'tag', '-a', 'emberdoor-core--v1.2.3', '-m', 'x');
    write(root, 'plugins/emberdoor-core/schemas/pack.v4.schema.json', '{}');
    write(root, RULES, '/** A day within reach. */\n  due: [when, within],\n');
    if (pack) write(root, 'plugins/beta/packs/deep/eu.json', JSON.stringify({ schema: pack }));
    write(root, 'plugins/beta/registers/r.json', JSON.stringify({ rules: [{ kind: 'due', field: 'x', ...(within && { within: { field: 'n' } }) }] }));
    for (const name of ['alpha', 'emberdoor-core']) write(root, `plugins/${name}/.claude-plugin/plugin.json`, plugin(name, version));
    write(root, 'plugins/beta/.claude-plugin/plugin.json', JSON.stringify({ name: 'beta', version, dependencies: [{ name: 'emberdoor-core', version: range }] }));
    market(version);
    write(root, 'CHANGELOG.md', `## [${version}] - 2026-01-02\n`);
    git(root, 'add', '-A');
    git(root, 'commit', '-q', '-m', 'work');
    return root;
  }

  test('a work branch, whose version is not raised yet, is green', () => {
    const r = run(release(), '--check');
    assert.equal(r.code, 0, r.err);
  });

  test('the version is raised and the range is not: 1, naming the plugin, the pack format and the core', () => {
    const root = release({ version: '1.2.4' });
    for (const argv of [['--check'], ['--check', '--commit', 'HEAD'], ['--create', '--dry-run']]) {
      const r = run(root, ...argv);
      assert.equal(r.code, 1, argv.join(' '));
      assert.match(r.err, /plugins\/beta\/\.claude-plugin\/plugin\.json.*\^1\.2\.3.*core 1\.2\.3.*pack\.v4/);
    }
    assert.equal(run(release({ version: '1.2.4', range: '^1.2.4' }), '--check').code, 0);
    assert.equal(run(release({ version: '1.2.4', pack: 'pack.v3' }), '--check').code, 0, 'the old core has that schema');
    assert.equal(run(release({ version: '1.2.4', pack: null }), '--check').code, 0);
  });

  test('a register rule that the lowest core cannot read is named too', () => {
    const r = run(release({ version: '1.2.4', pack: null, within: true }), '--check');
    assert.equal(r.code, 1);
    assert.match(r.err, /core 1\.2\.3.*within/);
  });

  test('with no published core at hand it says so, and a release does not pass on it', () => {
    const root = release({ version: '1.2.4', tag: false });
    const open = run(root, '--check');
    assert.equal(open.code, 0);
    assert.match(open.err, /not measured/);
    assert.equal(run(root, '--check', '--tag', 'v1.2.4').code, 2);
  });
});


describe('--check, released sections', () => {
  const log = (top) => `# Changelog\n\n## [Unreleased]\n\n${top}`;
  const OLD = '## [1.2.2] — 2025-12-01\n\n- a\n- b\n';
  const NOW = '## [1.2.3] — 2026-01-01\n\n- x\n\n';

  /** The fixture plus an older section that its tag released. */
  const released = () => {
    const root = makeRepo();
    write(root, 'CHANGELOG.md', log(NOW + OLD));
    git(root, 'add', '-A');
    git(root, 'commit', '-q', '-m', 'older section');
    git(root, 'tag', 'v1.2.2');
    return root;
  };
  const check = (root, changelog) => {
    write(root, 'CHANGELOG.md', changelog);
    return run(root, '--check');
  };

  test('equal to its tag exits 0, and new entries under [Unreleased] do not count', () => {
    const r = check(released(), log(`- new\n\n${NOW}${OLD}`));
    assert.equal(r.code, 0, r.err);
  });

  test('a bullet added to a released section exits 1 and names the section', () => {
    const r = check(released(), log(`${NOW}${OLD}- late\n`));
    assert.equal(r.code, 1);
    assert.match(r.err, /section \[1\.2\.2\] differs/);
  });

  test('a released section that was removed exits 1', () => {
    const r = check(released(), log(NOW));
    assert.equal(r.code, 1);
    assert.match(r.err, /no section \[1\.2\.2\]/);
  });

  test('a section whose tag cannot be read exits 2, never 0', () => {
    const r = check(makeRepo(), log(NOW + OLD));
    assert.equal(r.code, 2, r.err);
    assert.match(r.err, /\[1\.2\.2\].*v1\.2\.2 cannot be read/);
  });

  test('the version of the manifests without a tag is named and does not count', () => {
    const r = check(released(), log(NOW + OLD));
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /\[1\.2\.3\] not tagged yet/);
  });

  test('a shallow clone has no tags and exits 2; a clone with the whole history exits 0', () => {
    const origin = released();
    write(origin, 'extra.txt', 'x');
    git(origin, 'add', '-A');
    git(origin, 'commit', '-q', '-m', 'after the tag');
    const clone = (...args) => {
      const to = tmp('release-tags-clone-');
      git(origin, 'clone', '-q', ...args, pathToFileURL(origin).href, to);
      return run(to, '--check');
    };
    assert.equal(clone('--depth', '1').code, 2);
    const full = clone();
    assert.equal(full.code, 0, full.err);
  });

  test('once its tag exists, the version itself is compared too', () => {
    const root = released();
    git(root, 'tag', 'v1.2.3');
    const r = check(root, log(`## [1.2.3] — 2026-01-01\n\n- y\n\n${OLD}`));
    assert.equal(r.code, 1);
    assert.match(r.err, /\[1\.2\.3\] differs/);
  });
});

describe('--list and arguments', () => {
  test('lists <plugin>--v<version> only, never the vX.Y.Z tag', () => {
    const r = run(makeRepo());
    assert.equal(r.code, 0);
    assert.deepEqual(r.out.trim().split(/\r?\n/), ['alpha--v1.2.3', 'beta--v1.2.3']);
  });

  test('unknown arguments exit 2', () => {
    assert.equal(run(makeRepo(), '--frobnicate').code, 2);
    assert.equal(run(makeRepo(), '--push').code, 2);
  });

  test('parseArgs rejects a flag without its value', () => {
    assert.throws(() => parseArgs(['--tag']), MeasureError);
    assert.equal(parseArgs(['--create', '--push', '--dry-run']).mode, 'create');
  });

  test('findViolations is pure and reports every offender', () => {
    const release = {
      marketplace: { metadata: { version: '1.0.0' }, plugins: [{ name: 'a', source: './plugins/a' }] },
      plugins: [{ dir: 'plugins/a', file: 'plugins/a/.claude-plugin/plugin.json', name: 'a', version: '1.0.1' }],
      changelog: '## [1.0.0]\n',
    };
    assert.equal(findViolations(release).length, 1);
    assert.deepEqual(tagNames(release.plugins, '1.0.0'), ['a--v1.0.0']);
  });
});

describe('--create', () => {
  test('creates annotated tags at HEAD, and a second run skips them', () => {
    const root = makeRepo();
    const sha = git(root, 'rev-parse', 'HEAD');
    const first = run(root, '--create');
    assert.equal(first.code, 0, first.err);
    for (const t of ['alpha--v1.2.3', 'beta--v1.2.3']) {
      assert.equal(git(root, 'cat-file', '-t', `refs/tags/${t}`), 'tag', 'annotated, not lightweight');
      assert.equal(git(root, 'rev-parse', `${t}^{commit}`), sha);
    }
    const objectBefore = git(root, 'rev-parse', 'refs/tags/alpha--v1.2.3');
    const second = run(root, '--create');
    assert.equal(second.code, 0, second.err);
    assert.match(second.out, /skip/);
    assert.equal(git(root, 'rev-parse', 'refs/tags/alpha--v1.2.3'), objectBefore, 'the tag was not rewritten');
  });

  test('--dry-run creates nothing', () => {
    const root = makeRepo();
    const r = run(root, '--create', '--dry-run');
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /would create: alpha--v1\.2\.3/);
    assert.equal(git(root, 'tag', '--list'), '');
  });

  test('a tag at a different commit fails with exit 1 and is left where it was', () => {
    const root = makeRepo();
    const old = git(root, 'rev-parse', 'HEAD');
    git(root, 'tag', 'alpha--v1.2.3');
    write(root, 'extra.txt', 'x');
    git(root, 'add', '-A');
    git(root, 'commit', '-q', '-m', 'later');
    const r = run(root, '--create');
    assert.equal(r.code, 1);
    assert.match(r.err, /alpha--v1\.2\.3 already exists/);
    assert.equal(git(root, 'rev-parse', 'alpha--v1.2.3^{commit}'), old);
    assert.equal(git(root, 'tag', '--list', 'beta*'), '', 'no partial tagging after the refusal');
  });

  test('--commit tags an older commit', () => {
    const root = makeRepo();
    const old = git(root, 'rev-parse', 'HEAD');
    write(root, 'extra.txt', 'x');
    git(root, 'add', '-A');
    git(root, 'commit', '-q', '-m', 'later');
    assert.equal(run(root, '--create', '--commit', old).code, 0);
    assert.equal(git(root, 'rev-parse', 'beta--v1.2.3^{commit}'), old);
  });

  test('refuses an inconsistent release', () => {
    const root = makeRepo();
    write(root, 'plugins/beta/.claude-plugin/plugin.json', plugin('beta', '0.0.1'));
    git(root, 'add', '-A');
    git(root, 'commit', '-q', '-m', 'skew');
    const r = run(root, '--create');
    assert.equal(r.code, 1);
    assert.equal(git(root, 'tag', '--list'), '');
  });

  test('--push sends the tags to origin, and a rerun is a no-op', () => {
    const root = makeRepo();
    const remote = tmp('release-tags-remote-');
    git(remote, 'init', '-q', '--bare');
    git(root, 'remote', 'add', 'origin', remote);
    const r = run(root, '--create', '--push');
    assert.equal(r.code, 0, r.err);
    assert.match(git(remote, 'tag', '--list'), /alpha--v1\.2\.3[\s\S]*beta--v1\.2\.3/);
    assert.equal(run(root, '--create', '--push').code, 0);
  });

  test('--push fails before tagging when the remote holds a tag at another commit', () => {
    const root = makeRepo();
    const remote = tmp('release-tags-remote-');
    git(remote, 'init', '-q', '--bare');
    git(root, 'remote', 'add', 'origin', remote);
    git(root, 'tag', '-a', 'beta--v1.2.3', '-m', 'old');
    git(root, 'push', '-q', 'origin', 'refs/tags/beta--v1.2.3');
    git(root, 'tag', '-d', 'beta--v1.2.3');
    write(root, 'extra.txt', 'x');
    git(root, 'add', '-A');
    git(root, 'commit', '-q', '-m', 'later');
    const r = run(root, '--create', '--push');
    assert.equal(r.code, 1);
    assert.match(r.err, /beta--v1\.2\.3 already exists/);
    assert.equal(git(root, 'tag', '--list'), '', 'nothing created locally either');
  });
});
