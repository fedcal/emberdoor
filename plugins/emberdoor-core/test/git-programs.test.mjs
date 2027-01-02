/**
 * A repository's own configuration can name programs that git starts: a file monitor, filters,
 * hooks, a signature checker, a transport. In a project that arrives as an archive, `.git/config`
 * is the sender's. No git call of Emberdoor's may start one of them.
 *
 * The program used here only appends a line to a marker file in a temporary folder. Each case first
 * runs plain git as a control: where this git does not start the program, the case is skipped, so a
 * pass always means "git would have, Emberdoor did not". A git that Emberdoor stopped because it took too long is no pass
 * either: nothingStarted() tries once more, and then fails as "not measured".
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { ensureDirs } from '../lib/emberdoor.mjs';
import { readCommittedManifest } from '../lib/integrity.mjs';
import { checkoutInfo } from '../lib/worktrees.mjs';
import { gitState } from '../lib/receipt-build.mjs';
import { unexplained } from '../lib/learning.mjs';
import { gitCalls, renamed, startsProgram } from './git-calls.mjs';
import { LOADED, NOT_MEASURED, inTime } from './helpers/late-git.mjs';
import { SUPPORTED_AI_AGENT } from './runtime-fixture.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });
function tempDir(label) {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), `emberdoor-git-${label}-`)));
  made.push(dir);
  return dir;
}
const HOME = tempDir('home');
process.env.EMBERDOOR_TEST_LATE = path.join(HOME, 'late');
function environment() {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
  for (const k of ['CLAUDE_PROJECT_DIR', 'EMBERDOOR_PROJECT_DIR', 'EMBERDOOR_PROFILES_DIR']) delete env[k];
  return { ...env, HOME, USERPROFILE: HOME, XDG_CONFIG_HOME: HOME, NODE_OPTIONS: LOADED, AI_AGENT: SUPPORTED_AI_AGENT };
}
const git = (cwd, args, opts = {}) => execFileSync('git', args, { cwd, encoding: 'utf8', env: environment(), stdio: ['pipe', 'pipe', 'ignore'], ...opts }).trim();
const plainGit = (cwd, args) => spawnSync('git', args, { cwd, env: environment(), stdio: 'ignore' });
const posix = (p) => p.replaceAll('\\', '/');
/** Before 2.38 git has no `safe.bareRepository` and no `merge-tree --write-tree`. */
const [MAJOR, MINOR] = git(HOME, ['version']).match(/\d+/g).map(Number);
const OLD_GIT = MAJOR < 2 || (MAJOR === 2 && MINOR < 38);

/** A committed project, and a program that says it ran. */
function project() {
  const root = tempDir('project');
  const marker = path.join(tempDir('marker'), 'ran');
  git(root, ['init', '-q', '-b', 'main']);
  git(root, ['config', 'user.name', 'Test']);
  git(root, ['config', 'user.email', 'test@example.invalid']);
  // After a commit git tidies `.git` up in the background, while a test may be copying it.
  git(root, ['config', 'maintenance.auto', 'false']);
  git(root, ['config', 'gc.auto', '0']);
  ensureDirs(root);
  fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), '{}');
  fs.writeFileSync(path.join(root, 'a.txt'), 'text\n');
  const program = path.join(path.dirname(marker), 'program.sh');
  fs.writeFileSync(program, `#!/bin/sh\necho ran >> '${posix(marker)}'\nexit 1\n`, { mode: 0o755 });
  const commit = () => { git(root, ['add', '-A']); git(root, ['commit', '-q', '-m', 'first']); };
  const ran = () => { const yes = fs.existsSync(marker); fs.rmSync(marker, { force: true }); return yes; };
  return { root, program: posix(program), commit, ran, set: (k, v) => git(root, ['config', k, v]) };
}
/** What `work` gives, when it started no program of `p` and no git was too late to say so. */
function nothingStarted(p, work, started = 'started a program that the project names') {
  const { answer, late } = inTime(work);
  assert.equal(p.ran(), false, started);
  assert.equal(late, false, NOT_MEASURED);
  return answer;
}
/** Make git read the file again: its date differs from the one in the index. */
const touch = (file) => fs.utimesSync(file, new Date(1e12), new Date(1e12));

const SESSION_START = path.join(CORE, 'hooks', 'session-start.mjs');
function sessionStart(cwd) {
  const r = spawnSync(process.execPath, [SESSION_START], { cwd, encoding: 'utf8', env: environment(),
    input: JSON.stringify({ cwd, hook_event_name: 'SessionStart', source: 'startup', session_id: 'git-programs' }) });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
}

function filtered(p, name, key) {
  fs.writeFileSync(path.join(p.root, '.gitattributes'), `a.txt filter=${name}\n`);
  p.commit();
  p.set(`filter.${name}.${key}`, p.program);
  p.set(`filter.${name}.required`, 'true');
  touch(path.join(p.root, 'a.txt'));
}
/** A partial clone with the object `spec` missing: git asks the remote for it. */
function incomplete(p, spec, settings) {
  p.commit();
  const id = git(p.root, ['rev-parse', spec]);
  const file = path.join(p.root, '.git', 'objects', id.slice(0, 2), id.slice(2));
  fs.chmodSync(file, 0o644);
  fs.rmSync(file);
  for (const [k, v] of Object.entries({ 'core.repositoryformatversion': '1', 'extensions.partialClone': 'origin', 'remote.origin.promisor': 'true', ...settings })) p.set(k, v);
}
const localRemote = (p) => ({ 'remote.origin.url': posix(p.root), 'remote.origin.uploadpack': p.program });

const STATUS = ['status', '--porcelain'];
const LOG = ['log', '-1', '--format=%h %s'];
const CASES = [
  ['core.fsmonitor', STATUS, (p) => { p.commit(); p.set('core.fsmonitor', p.program); }],
  ['filter.<name>.clean', STATUS, (p) => filtered(p, 'x', 'clean')],
  ['filter.<name>.process', STATUS, (p) => filtered(p, 'x', 'process')],
  ['a filter with an equals sign in its name', STATUS, (p) => filtered(p, 'a=b', 'clean')],
  ['a filter in a file that .git/config includes', STATUS, (p) => {
    fs.writeFileSync(path.join(p.root, 'more.cfg'), `[FILTER "X"]\n\tCLEAN = ${p.program}\n\tprocess = ${p.program}\n`);
    fs.writeFileSync(path.join(p.root, '.gitattributes'), 'a.txt filter=X\n');
    p.commit();
    p.set('include.path', '../more.cfg');
    touch(path.join(p.root, 'a.txt'));
  }],
  ['a hook in .git/hooks', STATUS, (p) => {
    p.commit();
    fs.mkdirSync(path.join(p.root, '.git', 'hooks'), { recursive: true });
    fs.copyFileSync(p.program, path.join(p.root, '.git', 'hooks', 'post-index-change'));
    touch(path.join(p.root, 'a.txt'));
  }],
  ['core.hooksPath', STATUS, (p) => {
    fs.mkdirSync(path.join(p.root, 'tools'));
    fs.copyFileSync(p.program, path.join(p.root, 'tools', 'post-index-change'));
    p.commit();
    p.set('core.hooksPath', 'tools');
    touch(path.join(p.root, 'a.txt'));
  }],
  ['a filter in a submodule', STATUS, (p) => {
    const sub = path.join(p.root, 'sub');
    fs.mkdirSync(sub);
    git(sub, ['init', '-q']);
    fs.writeFileSync(path.join(sub, '.gitattributes'), 'b.txt filter=y\n');
    fs.writeFileSync(path.join(sub, 'b.txt'), 'text\n');
    git(sub, ['add', '-A']);
    git(sub, ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-q', '-m', 'sub']);
    p.commit();
    git(sub, ['config', 'filter.y.clean', p.program]);
    touch(path.join(sub, 'b.txt'));
  }],
  ['gpg.program', LOG, (p) => {
    p.commit();
    const [head, ...body] = git(p.root, ['cat-file', 'commit', 'HEAD']).split('\n\n');
    const signed = `${head}\ngpgsig -----BEGIN PGP SIGNATURE-----\n \n x\n -----END PGP SIGNATURE-----\n\n${body.join('\n\n')}\n`;
    git(p.root, ['update-ref', 'HEAD', git(p.root, ['hash-object', '-t', 'commit', '-w', '--stdin'], { input: signed })]);
    p.set('log.showSignature', 'true');
    p.set('gpg.program', p.program);
  }],
  ['the remote of a partial clone, for a missing commit', LOG, (p) => incomplete(p, 'HEAD', localRemote(p))],
  ['the remote of a partial clone, for a missing tree', STATUS, (p) => incomplete(p, 'HEAD^{tree}', localRemote(p))],
  ['core.sshCommand', LOG, (p) => incomplete(p, 'HEAD', { 'remote.origin.url': 'ssh://example.invalid/r', 'core.sshCommand': p.program })],
];

describe('session start starts no program that .git/config names', () => {
  for (const [name, command, prepare] of CASES) {
    test(name, (t) => {
      const [control, p] = [project(), project()];
      for (const one of [control, p]) { prepare(one); one.ran(); }
      plainGit(control.root, command);
      if (!control.ran()) return t.skip('this git does not start it');
      nothingStarted(p, () => sessionStart(p.root), `session start ran the program named by ${name}`);
    });
  }

  test('the fixture leaves nothing running after a commit', () => {
    const p = project();
    const { status, stderr } = spawnSync('git', ['commit', '-q', '--allow-empty', '-m', 'x'], { cwd: p.root, encoding: 'utf8', env: { ...environment(), GIT_TRACE: '1' } });
    assert.equal(status, 0, stderr);
    assert.doesNotMatch(stderr, /maintenance run|gc --auto/);
  });

  test('a folder of a clone that is laid out as a repository is not taken for one', (t) => {
    const p = project();
    p.commit(); // so that git has a branch and a commit to say, and only the refusal can hide them
    const folder = path.join(p.root, 'package');
    fs.cpSync(path.join(p.root, '.git'), folder, { recursive: true });
    ensureDirs(folder);
    git(folder, ['config', '--file', path.join(folder, 'config'), 'core.bare', 'false']);
    git(folder, ['config', '--file', path.join(folder, 'config'), 'core.worktree', posix(folder)]);
    git(folder, ['config', '--file', path.join(folder, 'config'), 'core.fsmonitor', p.program]);
    plainGit(folder, STATUS);
    if (!p.ran()) return t.skip('this git does not start it');
    const said = nothingStarted(p, () => sessionStart(folder));
    if (OLD_GIT) t.diagnostic('this git takes the folder for a repository: refusing that needs 2.38');
    else assert.doesNotMatch(said, /## Repository/);
  });
});

describe('session start still says where the repository is', () => {
  test('branch and last commit, in a plain checkout and in a linked worktree', () => {
    const p = project();
    p.commit();
    assert.match(sessionStart(p.root), /branch `main` · last commit [0-9a-f]+ first/);
    const other = path.join(tempDir('worktree'), 'other');
    git(p.root, ['worktree', 'add', '-q', '-b', 'side', other]);
    ensureDirs(other);
    assert.match(sessionStart(other), /branch `side` · last commit [0-9a-f]+ first/);
  });
});

describe('the other git calls', () => {
  test('models audit --diff, for a missing commit', (t) => {
    const [control, p] = [project(), project()];
    for (const one of [control, p]) {
      fs.mkdirSync(path.join(one.root, 'agents'));
      fs.writeFileSync(path.join(one.root, 'agents', 'one.md'), '---\nname: one\ndescription: x\nmodel: sonnet\n---\ntext\n');
      incomplete(one, 'HEAD', localRemote(one));
      one.ran();
    }
    plainGit(control.root, ['rev-parse', '--verify', '--quiet', 'HEAD^{commit}']);
    if (!control.ran()) return t.skip('this git does not start it');
    const r = nothingStarted(p, () => spawnSync(process.execPath, [path.join(CORE, 'bin', 'emberdoor.mjs'), 'models', 'audit', '--agents', path.join(p.root, 'agents'), '--diff', 'HEAD'],
      { cwd: p.root, encoding: 'utf8', env: environment() }));
    assert.equal(r.status, 2, 'could not measure, not a pass');
  });

  test('the committed hook manifest, for a missing commit', (t) => {
    const p = project();
    fs.mkdirSync(path.join(p.root, 'hooks'));
    fs.writeFileSync(path.join(p.root, 'hooks', 'integrity.json'), '{}');
    p.commit();
    assert.deepEqual(nothingStarted(p, () => readCommittedManifest(p.root)), { text: '{}' }, 'read when nothing is missing');
    fs.writeFileSync(path.join(p.root, 'a.txt'), 'second\n');
    incomplete(p, 'HEAD', localRemote(p));
    plainGit(p.root, ['cat-file', '-e', 'HEAD:./hooks/integrity.json']);
    if (!p.ran()) return t.skip('this git does not start it');
    assert.ok(nothingStarted(p, () => readCommittedManifest(p.root)).absent);
  });

  for (const key of ['diff.external', 'diff.x.textconv', 'diff.x.command']) {
    test(`the history of a refused rule, with a submodule that names ${key}`, (t) => {
      const p = project();
      const at = '.emberdoor/memory/facts/fact-0001.md';
      const sub = path.join(p.root, at);
      const save = (text) => {
        fs.writeFileSync(path.join(sub, 'b.txt'), text);
        git(sub, ['add', '-A']);
        git(sub, ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-q', '-m', 'sub']);
        p.commit();
      };
      fs.mkdirSync(sub, { recursive: true });
      git(sub, ['init', '-q']);
      git(sub, ['config', 'maintenance.auto', 'false']);
      fs.writeFileSync(path.join(sub, '.gitattributes'), 'b.txt diff=x\n');
      save('one\n');
      save('two\n');
      git(sub, ['config', key, p.program]);
      p.set('diff.submodule', 'diff');
      fs.writeFileSync(path.join(p.root, '.emberdoor', 'memory', 'learned.jsonl'), `${JSON.stringify({ words: 'a'.repeat(64), fact: 'fact-0001' })}\n`);
      plainGit(p.root, ['log', '--all', '--no-ext-diff', '--no-textconv', '-p', '--format=', '--', at]);
      if (!p.ran()) return t.skip('this git does not start it');
      assert.equal(nothingStarted(p, () => unexplained(p.root)).length, 1, 'the refusal has no trace');
    });
  }

  test('the list of checkouts names the branch and starts nothing', () => {
    const p = project();
    filtered(p, 'x', 'clean');
    for (const [k, v] of Object.entries({ 'core.fsmonitor': p.program, 'core.pager': p.program, 'pager.worktree': p.program, 'core.sshCommand': p.program })) p.set(k, v);
    p.ran();
    assert.equal(nothingStarted(p, () => checkoutInfo(p.root)).branch, 'main');
  });
});

describe('the review scripts of emberdoor-workflow', () => {
  const script = (p, name, args) => spawnSync(process.execPath, [path.join(CORE, '..', 'emberdoor-workflow', 'scripts', name), ...args], { cwd: p.root, encoding: 'utf8', env: environment() });

  for (const [name, command, prepare] of CASES) {
    test(`review-package: ${name}`, (t) => {
      const [control, p] = [project(), project()];
      const bases = [control, p].map((one) => {
        git(one.root, ['commit', '-q', '--allow-empty', '-m', 'base']);
        const base = git(one.root, ['rev-parse', 'HEAD']);
        prepare(one);
        one.ran();
        return base;
      });
      plainGit(control.root, command);
      if (!control.ran()) return t.skip('this git does not start it');
      const r = nothingStarted(p, () => script(p, 'review-package.mjs', [bases[1], 'HEAD']), `ran the program named by ${name}`);
      if (/^(filter|a filter with|a filter in a file)/.test(name)) {
        assert.equal(r.status, 0, r.stderr);
        assert.match(fs.readFileSync(r.stdout.split('\n')[0], 'utf8'), /NOT REVIEWED: uncommitted changes, if any\. They were not counted: .*set it for your account/);
      }
    });
  }

  test('review-package still counts when only the account of the person names a filter', () => {
    const p = project();
    git(p.root, ['commit', '-q', '--allow-empty', '-m', 'base']);
    p.commit();
    git(p.root, ['config', '--global', 'filter.mine.clean', 'cat']);
    fs.writeFileSync(path.join(p.root, 'a.txt'), 'changed\n');
    const r = script(p, 'review-package.mjs', ['HEAD^', 'HEAD']);
    fs.rmSync(path.join(HOME, '.gitconfig'), { force: true });
    fs.rmSync(path.join(HOME, 'git'), { recursive: true, force: true });
    assert.match(fs.readFileSync(r.stdout.split('\n')[0], 'utf8'), /NOT REVIEWED: 1 uncommitted path/);
  });

  test('review-package writes nothing through a linked state folder', (t) => {
    const p = project();
    git(p.root, ['commit', '-q', '--allow-empty', '-m', 'base']);
    p.commit();
    const other = tempDir('other');
    const at = path.join(p.root, '.emberdoor', 'scratch');
    fs.rmSync(at, { recursive: true, force: true });
    try { fs.symlinkSync(other, at, process.platform === 'win32' ? 'junction' : 'dir'); } catch { return t.skip('no links here'); }
    const r = script(p, 'review-package.mjs', ['HEAD^', 'HEAD']);
    assert.equal(r.status, 2, r.stdout);
    assert.deepEqual(fs.readdirSync(other), []);
  });

  for (const [name, attributes, key] of [['of one kind of file', 'a.txt merge=x\n', 'merge.x.driver'], ['for every file', null, 'merge.all.driver']]) {
    test(`review-status: a merge program ${name}`, (t) => {
      if (OLD_GIT) return t.skip('this git cannot recompute a merge: it needs 2.38');
      const p = project();
      const text = (first, last) => `${[first, '2', '3', '4', '5', '6', '7', '8', last].join('\n')}\n`;
      const save = (body) => { fs.writeFileSync(path.join(p.root, 'a.txt'), body); p.commit(); return git(p.root, ['rev-parse', 'HEAD']); };
      if (attributes) fs.writeFileSync(path.join(p.root, '.gitattributes'), attributes);
      const base = save(text('1', '9'));
      git(p.root, ['checkout', '-q', '-b', 'feat']);
      const feat = save(text('feat', '9'));
      git(p.root, ['checkout', '-q', 'main']);
      const main = save(text('1', 'main'));
      git(p.root, ['checkout', '-q', 'feat']);
      git(p.root, ['merge', '-q', '--no-edit', 'main']);
      const merged = git(p.root, ['rev-parse', 'HEAD']);
      const round = path.join(tempDir('round'), `feat-${feat.slice(0, 7)}`);
      fs.mkdirSync(round);
      const review = path.join(round, 'code-reviewer.json');
      fs.writeFileSync(review, JSON.stringify({ schema: 'review.v2', author: { kind: 'reviewer', name: 'r' }, base, head: feat, mergeVerdict: 'ready', findings: [], declinedToJudge: [] }));
      const args = ['--head', merged, '--base', 'main', review];
      const before = script(p, 'review-status.mjs', args);
      assert.equal(before.status, 0, before.stdout + before.stderr);

      p.set(key, p.program);
      if (!attributes) p.set('merge.default', 'all');
      plainGit(p.root, ['merge-tree', '--write-tree', feat, main]);
      if (!p.ran()) return t.skip('this git does not start it');
      const r = nothingStarted(p, () => script(p, 'review-status.mjs', args));
      assert.equal(r.status, 2, 'could not tell, not a pass');
      assert.match(r.stderr, /name a program \(merge\.\w+\.driver\)/);
    });
  }
});

describe('every way to git in the code that ships is followed to its commands', () => {
  // scripts/ and desktop/scripts do not ship: they run on a checkout of this repository.
  const repository = path.join(CORE, '..', '..');
  const sources = ['plugins', 'desktop/src'].filter((dir) => fs.existsSync(path.join(repository, dir)))
    .flatMap((dir) => fs.readdirSync(path.join(repository, dir), { recursive: true }).map((f) => `${dir}/${posix(String(f))}`))
    .filter((f) => /\.[cm]?js$/.test(f) && !/\/(?:test|evals|node_modules)\//.test(f) && path.posix.basename(f) !== 'safe-git.mjs')
    .map((file) => ({ file, text: fs.readFileSync(path.join(repository, file), 'utf8') }));
  const starters = [...fs.readFileSync(path.join(CORE, 'lib', 'safe-git.mjs'), 'utf8').matchAll(/^export function (\w+)\(cwd, args\b/gm)].map((m) => m[1]);
  /** Handed on as a value, by name: a plugin with a command gets it as `kernel.askGit`, and its calls are read where it makes them. */
  const HANDED_ON = { 'plugins/emberdoor-core/lib/plugin-commands.mjs': ['askGit'] };
  const textOf = new Map(sources.map((s) => [s.file, s.text]));
  const problems = (files) => gitCalls(files, starters).flatMap((c) => { const why = startsProgram(c); return why ? [`${c.file}:${c.line} ${why}`] : []; });

  test('each of the ways asks what the project names before it starts git', () => {
    const text = fs.readFileSync(path.join(CORE, 'lib', 'safe-git.mjs'), 'utf8');
    for (const name of starters) assert.match(text, new RegExp(`export function ${name}\\([^\\n]*\\{\\n  refuseToStart\\(cwd, args, timeoutMs(?:, \\{ env, settings, extra, spawn \\})?\\);`), name);
  });

  test('none starts a program that the project names', () => {
    assert.deepEqual([...starters].sort(), ['askGit', 'runGit', 'runGitWhole']);
    const calls = gitCalls(sources, starters);
    assert.ok(calls.length >= 75, `only ${calls.length} calls were found`);
    const reached = new Set(calls.map((c) => c.file));
    const silent = sources.filter((s) => new RegExp(`import \\{[^}]*\\b(?:${starters.join('|')})\\b[^}]*\\} from`).test(s.text) && !reached.has(s.file) && !HANDED_ON[s.file]).map((s) => s.file);
    assert.deepEqual(silent, [], 'files that import a way to git and where no call was found');
    assert.deepEqual(problems(sources), []);
    assert.deepEqual(sources.flatMap((s) => renamed(s, starters).filter((name) => !HANDED_ON[s.file]?.includes(name)).map((name) => `${s.file} ${name}`)), [], 'handed on as a value, so its calls are not followed');
  });

  test('none names an option that starts one, and none starts git by another way', () => {
    for (const file of new Set(gitCalls(sources, starters).map((c) => c.file))) assert.doesNotMatch(textOf.get(file), /['"`]--(?:ext-diff|textconv|filters)\b/, file);
    for (const s of sources) assert.doesNotMatch(s.text, /\b\w+\(\s*['"`]git(?:\.exe)?['"`]\s*,\s*\[/, `${s.file} starts git itself`);
  });

  const wrappers = {
    'a list after the folder': "const git = (root, args) => runGit(root, args);\ngit(top, ['diff', '--name-only']);",
    'a function with a body, and another name': 'function look(root, args) {\n  try { return runGitWhole(root, args, { timeoutMs: 1 }).output; } catch { return null; }\n}\nlook(top, ["diff"]);',
    'the words one by one': "const git = (...args) => runGit(root, args);\ngit('diff', base);",
    'two functions deep': "const git = (...args) => runGit(root, args);\nfunction attempt(...args) { return git(...args); }\nattempt('status');",
    'options before the command': "const git = (...args) => runGitWhole(top, ['-C', root, `--work-tree=${top}`, '-c', 'a.b=c', ...args]);\ngit('diff', base);",
    'the command from a constant': "const DIFF = ['diff', '-r'];\nconst git = (...args) => runGit(root, args);\ngit(...DIFF, base);",
    'the options from the caller': "const list = (root, ...more) => runGit(root, ['ls-files', '-z', ...more]);\nlist(top, '--modified');",
    'a function of the kernel': "kernel.runGit(root, ['status']);",
    'a function that the caller gives': "export const look = ({ git }) => git(['diff', base]);",
    'a call in a template': "const git = (...args) => runGit(root, args);\nconst text = `it's ${git('diff', base)}`;",
    'a command that nobody can tell': 'runGit(root, [command, base]);',
    'changes with the converters on': "runGit(root, ['show', commit]);",
    'changes as a binary patch': "runGit(root, ['log', '--format=%H', '--binary']);",
    'a history in the format of the project': "runGit(root, ['log', '-1', '--', file]);",
    'a name that is written': "runGit(root, ['symbolic-ref', 'HEAD', ref]);",
    'a setting that is written': "runGit(root, ['config', 'core.bare', 'true']);",
    'a status that looks into the submodules': "runGit(root, ['status', '--porcelain']);",
    'a command that is not in the table': "runGit(root, ['add', '-A']);",
    'a command for a remote in another file': "askGit(root, ['fetch', '--no-recurse-submodules', 'origin']);",
    'an object that is written through a filter': "askGit(root, ['hash-object', '-w', '--', file]);",
    'a remote that is asked for': "askGit(root, ['remote', 'update']);",
    'a commit that is signed': "askGit(root, ['commit-tree', tree, '-S']);",
  };
  for (const [name, text] of Object.entries(wrappers)) test(`the guard sees ${name}`, () => assert.equal(problems([{ file: 'x.mjs', text }]).length, 1));

  test('the guard sees a way to git that another file exports, and a starter under another name', () => {
    const files = [{ file: 'a.mjs', text: 'export const look = (root, args) => runGit(root, args);' }, { file: 'b.mjs', text: "import { look } from './a.mjs';\nlook(root, ['diff']);" }];
    assert.deepEqual(problems(files), ['b.mjs:2 diff looks into the submodules']);
    assert.deepEqual(renamed({ text: "import { runGit as run } from './safe-git.mjs';" }, starters), ['runGit']);
    assert.deepEqual(renamed({ text: 'const run = runGit;' }, starters), ['runGit']);
  });

  test('what only reads is left alone, and so are words in comments and strings', () => {
    const text = "// git('diff') would\nconst git = (...args) => runGit(root, args);\nconst say = \"git('diff')\";\ngit('log', '--format=%H', '--', file);\ngit('show', `${base}:./${file}`);\n";
    assert.deepEqual(problems([{ file: 'x.mjs', text }]), []);
    assert.equal(gitCalls([{ file: 'x.mjs', text }], starters).length, 2);
  });
});

describe('the verification receipt reads git without starting a program the project names', () => {
  for (const [what, key, attributes] of [['a file monitor', 'core.fsmonitor', null], ['a filter', 'filter.x.clean', 'a.txt filter=x\n']]) {
    test(what, (t) => {
      const p = project();
      if (attributes) fs.writeFileSync(path.join(p.root, '.gitattributes'), attributes);
      p.commit();
      const head = git(p.root, ['rev-parse', 'HEAD']);
      p.set(key, p.program);
      const edited = () => fs.writeFileSync(path.join(p.root, 'a.txt'), 'next\n');
      edited();
      plainGit(p.root, ['status']);
      if (!p.ran()) return t.skip('this git does not start it');
      edited();
      const state = nothingStarted(p, () => gitState(p.root));
      assert.equal(state.commit, head);
      if (attributes) assert.match(state.limitations.join(' '), /name a program \(filter\.x\.clean\)/);
      else assert.deepEqual(state.changedFiles, ['a.txt']);
    });
  }
});

test('every git call of the plugins goes through lib/safe-git.mjs', () => {
  const plugins = path.join(CORE, '..');
  const sources = fs.readdirSync(plugins, { recursive: true }).map(String)
    .filter((f) => f.endsWith('.mjs') && !/(^|[\\/])(test|evals|node_modules)[\\/]/.test(f) && path.basename(f) !== 'safe-git.mjs');
  assert.ok(sources.length > 50);
  for (const f of sources) {
    const text = fs.readFileSync(path.join(plugins, f), 'utf8');
    assert.doesNotMatch(text, /(?:spawn|spawnSync|execFile|execFileSync|exec|execSync|findProgram)\(\s*['"`]git\b/, `${f} starts git itself`);
  }
});
