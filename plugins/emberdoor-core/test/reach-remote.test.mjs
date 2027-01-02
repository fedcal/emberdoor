/**
 * lib/reach-remote.mjs: what a repository's own files may say before git is started for a remote. Each program
 * here only leaves a mark, and each case runs plain git first as a control, so a pass means "git would have".
 *
 * The remote is a folder of this disk behind an ssh address: `core.sshCommand` in the settings of the ACCOUNT, which
 * stay the person's choice, names a script that opens it. So the tests need no way in that a project could use.
 */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

import { spawnSync } from './bounded-spawn.mjs';
import { HARMLESS, askRemote } from '../lib/reach-remote.mjs';

const ADDRESS = 'git@github.com:example/orders.git';
const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5 }); });
function temp(label) {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), `emberdoor-reach-${label}-`)));
  made.push(dir);
  return dir;
}
const posix = (p) => p.replaceAll('\\', '/');
const plain = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(GIT_|HOME$|USERPROFILE$|XDG_)/i.test(k)));
const as = (home, more = {}) => ({ ...plain, HOME: home, USERPROFILE: home, GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.org', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.org', ...more });
/** Plain git, as a person would run it; the control of each case. */
const run = (cwd, home, args, more) => spawnSync('git', args, { cwd, env: as(home, more), encoding: 'utf8' });
function git(cwd, home, args) {
  const r = run(cwd, home, args);
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

/** A remote with two branches, a clone that has not seen the second one, and a program that leaves a mark. */
function world() {
  const dir = temp('world');
  const home = path.join(dir, 'home');
  const [bare, seed, clone] = ['remote.git', 'seed', 'clone'].map((n) => path.join(dir, n));
  fs.mkdirSync(home);
  git(dir, home, ['init', '-q', '--bare', '-b', 'main', bare]);
  git(dir, home, ['init', '-q', '-b', 'main', seed]);
  git(seed, home, ['commit', '-q', '--allow-empty', '-m', 'one']);
  git(seed, home, ['push', '-q', bare, 'main']);
  git(dir, home, ['clone', '-q', bare, clone]);
  git(seed, home, ['commit', '-q', '--allow-empty', '-m', 'two']);
  git(seed, home, ['push', '-q', bare, 'HEAD:refs/heads/next']);
  const ssh = path.join(home, 'ssh.sh');
  // The other end is another computer: it has none of the settings of this account.
  fs.writeFileSync(ssh, `HOME='${posix(dir)}'\nexport HOME\ncase "$2" in git-upload-pack*) exec git upload-pack '${posix(bare)}';; git-receive-pack*) exec git receive-pack '${posix(bare)}';; esac\nexit 1\n`);
  git(dir, home, ['config', '--global', 'core.sshCommand', `sh '${posix(ssh)}'`]);
  git(dir, home, ['config', '--global', 'ssh.variant', 'simple']);
  git(clone, home, ['config', 'remote.origin.url', ADDRESS]);
  const mark = path.join(dir, 'mark');
  const program = path.join(dir, 'program.sh');
  fs.writeFileSync(program, `#!/bin/sh\necho x >> '${posix(mark)}'\nexit 1\n`, { mode: 0o755 });
  const next = git(seed, home, ['rev-parse', 'HEAD']);
  const has = () => run(clone, home, ['cat-file', '-e', next], { GIT_NO_LAZY_FETCH: '1' }).status === 0;
  const ran = () => { const yes = fs.existsSync(mark); fs.rmSync(mark, { force: true }); return yes; };
  return { dir, home, bare, seed, clone, program: posix(program), has, ran, next, set: (k, v, ...more) => git(clone, home, ['config', ...more, k, v]) };
}
const FETCH = { command: 'fetch', options: ['--no-tags', '--refmap='], remote: 'origin', refs: ['refs/heads/next'] };
const accepts = (address) => address === ADDRESS;
const ofItsHost = (url) => url === 'https://github.com/';
const ask = (w, what = FETCH, more = {}) => askRemote(w.clone, what, { accepts, ofItsHost, env: as(w.home), timeoutMs: 60_000, ...more });

test('a plain clone is fetched from, listed and pushed to, with a clean environment', () => {
  const w = world();
  const seen = [];
  const spy = (program, args, options) => { seen.push({ args, env: options.env }); return spawnSync(program, args, options); };
  assert.equal(ask(w, FETCH, { spawn: spy, env: as(w.home, { MY_TOKEN: 'secret', GIT_SSH_COMMAND: w.program, GIT_TRACE: '1', SSH_ASKPASS: w.program }) }).ok, true);
  assert.equal(w.has(), true);
  assert.equal(w.ran(), false);
  for (const { env } of seen) {
    assert.deepEqual(Object.keys(env).filter((k) => /^(MY_TOKEN|SSH_ASKPASS)$/.test(k)), []);
    assert.deepEqual(Object.keys(env).filter((k) => /^GIT_/.test(k)).sort(), ['GIT_ALLOW_PROTOCOL', 'GIT_GRAFT_FILE', 'GIT_NO_LAZY_FETCH', 'GIT_NO_REPLACE_OBJECTS', 'GIT_OPTIONAL_LOCKS', 'GIT_TERMINAL_PROMPT']);
  }
  assert.deepEqual(seen.map((s) => s.env.GIT_ALLOW_PROTOCOL), [...seen.slice(1).map(() => 'none'), 'https:ssh'], 'only the last one may reach anything');
  assert.match(ask(w, { command: 'ls-remote', remote: 'origin', refs: ['HEAD'] }).out.toString(), /\tHEAD\n$/);
  assert.equal(ask(w, { command: 'push', options: ['--porcelain'], remote: 'origin', refs: ['HEAD:refs/heads/mine'] }).ok, true);
});

describe('a name that no clone has: nothing is started', () => {
  const refused = (w, names, what) => {
    const r = ask(w, what);
    assert.deepEqual([r.ok, r.refused], [false, { code: 'settings', names }], JSON.stringify(r.refused));
    assert.deepEqual([w.has(), w.ran()], [false, false]);
  };
  const NAMES = {
    // The reviewer's inputs, the names of the list that this one replaced, and what they stand for.
    'core.alternateRefsCommand': 'core.alternaterefscommand', 'push.gpgSign': 'push.gpgsign', 'gpg.program': 'gpg.program', 'fetch.bundleURI': 'fetch.bundleuri', 'gc.recentObjectsHook': 'gc.recentobjectshook',
    'core.sshCommand': null, 'core.gitProxy': null, 'core.askPass': null, 'credential.helper': null, 'credential.https://example.org.helper': 'credential.*.helper',
    'remote.origin.uploadpack': 'remote.*.uploadpack', 'remote.origin.receivepack': 'remote.*.receivepack', 'remote.origin.vcs': 'remote.*.vcs',
    // Another address, or a way there that somebody else can read.
    'remote.origin.pushurl': 'remote.*.pushurl', 'remote.origin.proxy': 'remote.*.proxy', 'url.https://example.org/.insteadOf': 'url.*.insteadof', 'url.https://example.org/.pushInsteadOf': 'url.*.pushinsteadof', 'http.proxy': null, 'http.sslVerify': 'http.sslverify', 'http.extraHeader': 'http.extraheader', 'http.https://example.org/.extraheader': 'http.*.extraheader', 'http.https://github.com/.proxy': 'http.*.proxy', 'http.https://github.com/.cookieFile': 'http.*.cookiefile', 'http.https://github.com/.sslVerify': 'http.*.sslverify',
    'remote.origin.promisor': 'remote.*.promisor', 'extensions.partialClone': 'extensions.partialclone', 'protocol.ext.allow': 'protocol.*.allow', 'ssh.variant': null,
    // Harmless as far as anybody knows, and not in the list: the list is closed.
    'gc.pruneExpire': 'gc.pruneexpire', 'submodule.active': null, 'submodule.lib.update': 'submodule.*.update', 'submodule.lib.fetchRecurseSubmodules': 'submodule.*.fetchrecursesubmodules', 'submodule.recurse': null, 'some.new.setting': 'some.*.setting', 'remote.pushDefault': 'remote.pushdefault',
    // Beside one that is in the list: each of those is one key, and not what stands around it.
    'lfs.url': null, 'lfs.access': null, 'lfs.https://example.org/.url': 'lfs.*.url', 'lfs.extension.x.clean': 'lfs.*.clean', 'lfs.customtransfer.x.path': 'lfs.*.path', 'lfs.standaloneTransferAgent': 'lfs.standalonetransferagent', 'remote.origin.lfsurl': 'remote.*.lfsurl',
    'gpg.format': null, 'gpg.ssh.defaultKeyCommand': 'gpg.*.defaultkeycommand', 'commit.template': null, 'push.default': null, 'push.followTags': 'push.followtags', 'pull.ff': null, 'core.sparseCheckoutCone': 'core.sparsecheckoutcone', 'branch.main.vscode-merge-base-x': 'branch.*.vscode-merge-base-x',
  };
  let w;
  before(() => { w = world(); });
  for (const [key, shown] of Object.entries(NAMES)) {
    test(key, () => {
      // git itself refuses some of these with a wrong value, and then the answer is another one.
      const value = /gpgsign|sslverify|promisor|recurse|sparse|followtags|pull\.ff/i.test(key) ? 'true' : key === 'push.default' ? 'current' : key === 'protocol.ext.allow' ? 'always' : key === 'ssh.variant' ? 'simple' : w.program;
      w.set(key, value);
      refused(w, [shown ?? key.toLowerCase()]);
      git(w.clone, w.home, ['config', '--unset-all', key]);
    });
  }

  test('several of them, in the settings of a worktree, and in a file that is included', () => {
    const own = world();
    const more = path.join(own.clone, 'more.cfg');
    fs.writeFileSync(more, `[core]\n\tsshCommand = ${own.program}\n`);
    own.set('include.path', '../more.cfg');
    refused(own, ['core.sshcommand']);
    const deep = world();
    fs.writeFileSync(path.join(deep.clone, 'one.cfg'), '[include]\n\tpath = two.cfg\n');
    fs.writeFileSync(path.join(deep.clone, 'two.cfg'), `[remote "origin"]\n\tuploadpack = ${deep.program}\n`);
    deep.set('include.path', '../one.cfg');
    refused(deep, ['remote.*.uploadpack']);
    const tree = world();
    tree.set('extensions.worktreeConfig', 'true');
    tree.set('core.sshCommand', tree.program, '--worktree');
    refused(tree, ['core.sshcommand', 'extensions.worktreeconfig']);
    const some = world();
    some.set(`includeIf.gitdir:${posix(some.clone)}/.git.path`, posix(path.join(some.dir, 'token.cfg')));
    fs.writeFileSync(path.join(some.dir, 'token.cfg'), `[http "https://github.com/"]\n\textraheader = AUTHORIZATION: basic c2VjcmV0\n[credential]\n\thelper = ${some.program}\n`);
    refused(some, ['credential.helper']);
  });

  test('each condition of an include: what it brings is asked about when git reads it, on this branch and for this remote', () => {
    for (const when of ['onbranch:main', `hasconfig:remote.*.url:${ADDRESS}`, 'gitdir/i:**/.GIT']) {
      const own = world();
      const more = path.join(own.dir, 'more.cfg');
      fs.writeFileSync(more, `[core]\n\tsshCommand = ${own.program}\n`);
      own.set(`includeIf.${when}.path`, posix(more));
      refused(own, ['core.sshcommand']);
    }
    const off = world();
    fs.writeFileSync(path.join(off.dir, 'more.cfg'), `[core]\n\tsshCommand = ${off.program}\n`);
    off.set('includeIf.onbranch:other.path', posix(path.join(off.dir, 'more.cfg')));
    assert.deepEqual([ask(off).ok, off.ran()], [true, false], 'a file that git does not read now does nothing');
  });

  test('a header for another host, or for every one: refused, and neither its value nor the address is shown', () => {
    for (const [key, shown] of [['http.extraheader', 'http.extraheader'], ['http.https://user:SECRET@github.com/.extraheader', 'http.*.extraheader'], ['http.https://*.github.com/.extraheader', 'http.*.extraheader']]) {
      const own = world();
      own.set(key, 'AUTHORIZATION: basic SECRET');
      const r = ask(own);
      assert.deepEqual(r.refused, { code: 'settings', names: [shown] }, key);
      assert.doesNotMatch(JSON.stringify(r), /SECRET|github/);
    }
    const none = world();
    none.set('http.https://github.com/.extraheader', 'x: y');
    assert.equal(ask(none, FETCH, { ofItsHost: undefined }).refused?.code, 'settings', 'a caller that says no host allows none');
  });

  test('a credential in a name is not shown', () => {
    const own = world();
    own.set('url.https://user:SECRET@github.com/.insteadOf', 'x:');
    const r = ask(own);
    assert.deepEqual(r.refused.names, ['url.*.insteadof']);
    assert.doesNotMatch(JSON.stringify(r), /SECRET/);
  });

  test('every way to the remote asks first', () => {
    const own = world();
    own.set('core.sshCommand', own.program);
    for (const what of [FETCH, { command: 'ls-remote', remote: 'origin' }, { command: 'push', remote: 'origin', refs: ['HEAD:refs/heads/mine'] }]) refused(own, ['core.sshcommand'], what);
    run(own.clone, own.home, ['ls-remote', 'origin']);
    assert.equal(own.ran(), true, 'plain git starts it');
  });
});

describe('the names of the list', () => {
  test('each has a reason, and what each kind of plain clone writes is in it', () => {
    for (const [name, why] of Object.entries(HARMLESS)) assert.ok(name === name.toLowerCase() && why.length > 10, name);
    const w = world();
    git(w.dir, w.home, ['config', '--global', 'branch.autoSetupRebase', 'always']);
    for (const how of [[], ['--no-tags'], ['--depth', '1'], ['--single-branch'], ['--origin', 'up'], ['--ref-format=reftable']]) {
      const to = path.join(temp('clone'), 'c');
      const r = run(w.dir, w.home, ['clone', '-q', ...how, `file://${posix(w.bare)}`, to]);
      if (r.status !== 0) continue; // an older git does not know every form
      const remote = how[0] === '--origin' ? 'up' : 'origin';
      git(to, w.home, ['config', `remote.${remote}.url`, ADDRESS]);
      const answer = askRemote(to, { command: 'ls-remote', remote }, { accepts, env: as(w.home), timeoutMs: 60_000 });
      assert.equal(answer.ok, true, `${how.join(' ')}: ${JSON.stringify(answer.refused)}`);
    }
  });

  /**
   * What people and their tools write into a clone, with the values that they write. Each was tried on a list, a fetch and a push,
   * with plain git too: nothing is started, and nothing goes anywhere else.
   */
  const ORDINARY = {
    'lfs.repositoryformatversion': ['0'], 'lfs.https://github.com/example/orders.git/info/lfs.access': ['basic'], 'lfs.https://github.com/example/orders.git/info/lfs.locksverify': ['true', 'false'],
    'remote.origin.gh-resolved': ['base', 'somebody/orders'], 'branch.main.vscode-merge-base': ['origin/main'], 'branch.main.pushRemote': ['other', '.'],
    'core.autocrlf': ['true', 'input'], 'pull.rebase': ['true', 'interactive'], 'push.autoSetupRemote': ['true'], 'commit.gpgSign': ['true'], 'user.signingKey': ['ABCDEF'], 'core.sparseCheckout': ['true'],
  };
  const CALLS = [{ command: 'ls-remote', remote: 'origin', refs: ['HEAD'] }, FETCH, { command: 'push', options: ['--porcelain'], remote: 'origin', refs: ['HEAD:refs/heads/mine'] }];
  /** The world with another remote, for a push that would go astray, and a note of each address that ssh is asked for. */
  function watched() {
    const w = world();
    const [asked, ssh] = [path.join(w.dir, 'asked'), path.join(w.home, 'ssh.sh')];
    fs.writeFileSync(ssh, `echo "$1" >> '${posix(asked)}'\n${fs.readFileSync(ssh, 'utf8')}`);
    w.set('remote.other.url', 'git@example.org:somebody/orders.git');
    git(w.dir, w.home, ['config', '--global', 'gpg.program', w.program]); // the person's own, which a signature would start
    const at = (branch) => run(w.bare, w.home, ['rev-parse', '--verify', '-q', `refs/heads/${branch}`]).stdout.trim();
    return { ...w, at, settings: () => fs.readFileSync(path.join(w.clone, '.git', 'config'), 'utf8'), asked: () => { const all = fs.existsSync(asked) ? [...new Set(fs.readFileSync(asked, 'utf8').trim().split('\n'))] : []; fs.rmSync(asked, { force: true }); return all; } };
  }

  for (const [key, values] of Object.entries(ORDINARY)) {
    test(`${key} starts nothing and sends nothing elsewhere`, () => {
      for (const value of values) {
        const w = watched();
        w.set(key, value);
        const before = w.settings();
        for (const what of CALLS) {
          assert.deepEqual([ask(w, what).refused, w.asked(), w.ran()], [undefined, ['git@github.com'], false], `${value}: ${what.command}`);
          const r = run(w.clone, w.home, [what.command, ...(what.options ?? []), what.remote, ...what.refs]);
          assert.deepEqual([r.status, w.asked(), w.ran()], [0, ['git@github.com'], false], `plain git, ${value}: ${what.command}: ${r.stderr}`);
        }
        assert.deepEqual([w.has(), w.at('mine'), w.settings()], [true, git(w.clone, w.home, ['rev-parse', 'HEAD']), before]);
      }
      // A program in place of the value: git may refuse the value, some versions already at the question, and starts nothing.
      for (const value of [null, '!', 'ext::']) {
        const w = watched();
        w.set(key, value === null ? w.program : `${value}${w.program}`);
        for (const what of CALLS) {
          assert.ok([undefined, 'unread'].includes(ask(w, what).refused?.code));
          run(w.clone, w.home, [what.command, ...(what.options ?? []), what.remote, ...what.refs]);
          assert.deepEqual([w.ran(), w.asked().filter((address) => address !== 'git@github.com')], [false, []], `${value}: ${what.command}`);
        }
      }
    });
  }

  test('branch.*.pushremote does change where a push goes that names no remote, and ours names one', () => {
    const w = watched();
    w.set('branch.main.pushRemote', 'other');
    run(w.clone, w.home, ['push', '-q', '--no-verify']);
    assert.deepEqual(w.asked(), ['git@example.org'], 'plain git, without a name');
    for (const remote of [undefined, '']) assert.equal(ask(w, { command: 'push', remote, refs: [] }).refused?.code, 'unread', 'a push without a name is not made');
    assert.deepEqual(w.asked(), []);
  });

  test('no other command is there to be asked for', () => {
    assert.throws(() => ask(world(), { command: 'pull', remote: 'origin' }), /not a command for a remote/);
  });

  test('a clone of a part of the objects and one with submodules are not plain: their names are said', () => {
    const w = world();
    git(w.bare, w.home, ['config', 'uploadpack.allowFilter', 'true']);
    const to = path.join(w.dir, 'part');
    git(w.dir, w.home, ['clone', '-q', '--filter=blob:none', '--recurse-submodules', `file://${posix(w.bare)}`, to]);
    git(to, w.home, ['config', 'remote.origin.url', ADDRESS]);
    assert.deepEqual(askRemote(to, FETCH, { accepts, env: as(w.home) }).refused.names, ['remote.*.partialclonefilter', 'remote.*.promisor', 'submodule.active']);
  });
});

describe('what actions/checkout leaves behind', () => {
  /** The settings of its version 7.0.1 with the default token, made with the same commands. */
  function checkout() {
    const w = world();
    const secret = path.join(w.dir, 'git-credentials.config');
    fs.writeFileSync(secret, '[http "https://github.com/"]\n\textraheader = AUTHORIZATION: basic c2VjcmV0\n');
    w.set('gc.auto', '0', '--local');
    const at = `${posix(w.clone)}/.git`;
    for (const dir of [at, `${at}/worktrees/*`, '/github/workspace/.git', '/github/workspace/.git/worktrees/*']) w.set(`includeIf.gitdir:${dir}.path`, posix(secret), '--local');
    return w;
  }

  test('with the default token, a name of the person and submodules: it is fetched from', () => {
    const w = checkout();
    for (const [k, v] of [['user.name', 'bot'], ['user.email', 'bot@example.org'], ['submodule.lib.url', w.program], ['submodule.lib.active', 'true']]) w.set(k, v);
    const seen = [];
    const spy = (program, args, options) => { const r = spawnSync(program, args, options); seen.push({ args, out: String(r.stdout ?? '') }); return r; };
    assert.deepEqual([ask(w, FETCH, { spawn: spy }).refused, w.has(), w.ran()], [undefined, true, false]);
    for (const { args, out } of seen) assert.doesNotMatch(args.join(' ') + out, /c2VjcmV0/, 'the header is never read');
  });

  test('an older version writes the header into the settings themselves', () => {
    const w = world();
    w.set('http.https://github.com/.extraheader', 'AUTHORIZATION: basic c2VjcmV0');
    assert.deepEqual([ask(w).ok, w.has()], [true, true]);
  });

  test('with an ssh key it names a program: refused', () => {
    const w = checkout();
    w.set('core.sshCommand', w.program);
    assert.deepEqual([ask(w).refused, w.ran()], [{ code: 'settings', names: ['core.sshcommand'] }, false]);
  });

  test('a submodule is never fetched from or pushed to, whatever the project or the account says', () => {
    const w = world();
    const lib = path.join(w.dir, 'lib');
    git(w.dir, w.home, ['init', '-q', '-b', 'main', lib]);
    git(lib, w.home, ['commit', '-q', '--allow-empty', '-m', 'lib']);
    git(w.dir, w.home, ['config', '--global', 'protocol.file.allow', 'always']);
    git(w.clone, w.home, ['submodule', '--quiet', 'add', posix(lib), 'lib']);
    git(w.clone, w.home, ['config', '-f', '.gitmodules', 'submodule.lib.fetchRecurseSubmodules', 'true']);
    git(w.clone, w.home, ['commit', '-q', '-a', '-m', 'with lib']);
    for (const [k, v] of [['submodule.recurse', 'true'], ['fetch.recurseSubmodules', 'true'], ['push.recurseSubmodules', 'on-demand']]) git(w.dir, w.home, ['config', '--global', k, v]);
    git(lib, w.home, ['commit', '-q', '--allow-empty', '-m', 'more']);
    const more = git(lib, w.home, ['rev-parse', 'HEAD']);
    const inLib = () => run(path.join(w.clone, 'lib'), w.home, ['cat-file', '-e', more]).status === 0;
    assert.equal(ask(w, { ...FETCH, options: [] }).ok, true);
    assert.equal(inLib(), false);
    assert.equal(ask(w, { command: 'push', remote: 'origin', refs: ['HEAD:refs/heads/mine'] }).ok, true);
    run(w.clone, w.home, ['fetch', '-q', 'origin', 'refs/heads/next']);
    assert.equal(inLib(), true, 'plain git fetches it');
  });
});

describe('the settings file that is built into git, which the git of Apple gives with the scope "unknown"', () => {
  /** An installation as git lays it out, in `dir`. */
  function installation(dir) {
    const [bin, share] = [path.join(dir, 'usr', 'libexec', 'git-core'), path.join(dir, 'usr', 'share', 'git-core')];
    for (const d of [bin, share]) fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(share, 'gitconfig'), '[credential]\n\thelper = osxkeychain\n');
    return { bin, file: path.join(share, 'gitconfig') };
  }
  /** git that says it is installed in `bin`, and that found these names, each with its origin, in a scope that it does not know. */
  const gitWith = (bin, names) => (program, args, options) => {
    if (args.at(-1) === '--exec-path') return { status: 0, stdout: Buffer.from(`${bin}\n`) };
    const r = spawnSync(program, args, options);
    if (!args.includes('--show-scope')) return r;
    // What the git of this computer has built in, when it is the one of Apple, is not a part of these cases.
    const width = args.includes('--show-origin') ? 3 : 2;
    const own = r.stdout.toString().split('\0').slice(0, -1);
    const known = own.filter((_, i) => own[i - (i % width)] !== 'unknown').map((part) => `${part}\0`).join('');
    const more = names.map(([origin, name]) => ['unknown', ...(args.includes('--show-origin') ? [origin] : []), name, ''].join('\0')).join('');
    return { ...r, stdout: Buffer.from(more + known) };
  };
  const NAMES = ['credential.helper', 'init.defaultbranch'];
  const namesIn = (file) => NAMES.map((n) => [`file:${file}`, n]);
  const refusedBy = (w, spawn, names = NAMES) => {
    assert.deepEqual([ask(w, FETCH, { spawn }).refused, w.has(), w.ran()], [{ code: 'settings', names }, false, false]);
  };

  test('it is a file of the installation, so its names are not the ones of the repository', () => {
    const w = world();
    const { bin, file } = installation(path.join(w.dir, 'Xcode'));
    assert.deepEqual([ask(w, FETCH, { spawn: gitWith(bin, namesIn(file)) }).refused, w.has()], [undefined, true]);
  });

  test('a name of the repository beside it is still refused, and only that one is said', () => {
    const w = world();
    const { bin, file } = installation(path.join(w.dir, 'Xcode'));
    w.set('core.sshCommand', w.program);
    refusedBy(w, gitWith(bin, namesIn(file)), ['core.sshcommand']);
  });

  test('every other origin in a scope that git does not know is refused', () => {
    const w = world();
    const { bin, file } = installation(path.join(w.dir, 'Xcode'));
    const beside = path.join(path.dirname(file), 'more.cfg');
    const copy = installation(path.join(w.clone, 'Xcode')).file;
    for (const f of [beside, copy]) fs.copyFileSync(file, f);
    const posixOnly = process.platform === 'win32' ? [] : [`file:${file.replace('/share/', '/share/../share/')}`, `file:${file}/`, `file:/${file}`];
    for (const origin of [`file:${beside}`, `file:${copy}`, `file:${path.join(w.clone, '.git', 'config')}`, 'file:.git/config', 'file:', '', file, `blob:${file}`, 'command line:', 'standard input:', ...posixOnly]) {
      refusedBy(w, gitWith(bin, [[origin, 'credential.helper']]), ['credential.helper']);
    }
  });

  test('a file of that name that is a link, or is not there, is not the one of the installation', () => {
    const w = world();
    const { bin, file } = installation(path.join(w.dir, 'Xcode'));
    const mine = path.join(w.clone, 'mine.cfg');
    fs.renameSync(file, mine);
    refusedBy(w, gitWith(bin, namesIn(file)));
    fs.mkdirSync(file);
    refusedBy(w, gitWith(bin, namesIn(file)));
    if (process.platform === 'win32') return; // a link needs a right there
    fs.rmdirSync(file);
    fs.symlinkSync(mine, file);
    refusedBy(w, gitWith(bin, namesIn(file)));
    const other = installation(path.join(w.dir, 'Other'));
    fs.rmSync(path.dirname(other.file), { recursive: true });
    for (const to of [w.clone, path.join(w.dir, 'elsewhere')]) {
      fs.mkdirSync(to, { recursive: true });
      fs.copyFileSync(mine, path.join(to, 'gitconfig'));
      fs.symlinkSync(to, path.dirname(other.file));
      refusedBy(w, gitWith(other.bin, namesIn(other.file)));
      fs.unlinkSync(path.dirname(other.file));
    }
  });

  test('an installation in the repository, in its .git, or in the repository of a worktree, is the one of nobody', () => {
    for (const at of ['', '.git']) {
      const w = world();
      const { bin, file } = installation(path.join(w.clone, at, 'Xcode'));
      refusedBy(w, gitWith(bin, namesIn(file)));
    }
    for (const at of ['', '.git']) {
      const w = world();
      const tree = path.join(w.dir, 'tree');
      git(w.clone, w.home, ['worktree', 'add', '-q', '--detach', tree]);
      const { bin, file } = installation(path.join(w.clone, at, 'Xcode'));
      refusedBy({ ...w, clone: tree }, gitWith(bin, namesIn(file)));
    }
  });

  test('git does not say where it is installed: refused', () => {
    const w = world();
    const { bin: real, file } = installation(path.join(w.dir, 'Xcode'));
    const relative = path.relative(process.cwd(), real);
    for (const bin of ['', '.', ...(path.isAbsolute(relative) ? [] : [relative]), path.join(w.dir, 'nowhere')]) refusedBy(w, gitWith(bin, namesIn(file)));
    const fails = (program, args, options) => (args.at(-1) === '--exec-path' ? { status: 1, stdout: Buffer.alloc(0) } : gitWith('', namesIn(file))(program, args, options));
    refusedBy(w, fails);
  });

  describe('with the git that Apple installs', () => {
    const APPLE = '/usr/bin/git';
    const isThere = process.platform === 'darwin' && /Apple Git/.test(spawnSync(APPLE, ['--version'], { encoding: 'utf8' }).stdout ?? '');
    const before_ = process.env.PATH;
    before(() => { if (isThere) process.env.PATH = `/usr/bin:/bin:${before_}`; });
    after(() => { process.env.PATH = before_; });
    /** Its built-in file, when this version has one. */
    const builtIn = () => path.resolve(spawnSync(APPLE, ['--exec-path'], { encoding: 'utf8' }).stdout.trim(), '..', '..', 'share', 'git-core', 'gitconfig');

    test('a plain clone is listed, fetched from and pushed to', { skip: !isThere && 'no git of Apple here' }, () => {
      const w = world();
      const scopes = spawnSync(APPLE, ['config', '--list', '--show-scope', '--show-origin'], { cwd: w.clone, env: plain, encoding: 'utf8' }).stdout;
      if (fs.existsSync(builtIn())) assert.match(scopes, /^unknown\tfile:.*\/share\/git-core\/gitconfig\t/m, 'the case is the one that is tested');
      for (const what of [{ command: 'ls-remote', remote: 'origin' }, FETCH, { command: 'push', remote: 'origin', refs: ['HEAD:refs/heads/mine'] }]) {
        const r = ask(w, what);
        assert.deepEqual([r.ok, r.refused], [true, undefined], what.command);
      }
      assert.equal(w.has(), true);
    });

    test('a repository that imitates the file, includes a copy of it, or the file itself: refused', { skip: !isThere && 'no git of Apple here' }, () => {
      const copied = world();
      const { file } = installation(path.join(copied.clone, 'Applications', 'Xcode.app', 'Contents', 'Developer'));
      fs.writeFileSync(file, `[core]\n\tsshCommand = ${copied.program}\n`);
      copied.set('include.path', file);
      refusedBy(copied, spawnSync, ['core.sshcommand']);
      run(copied.clone, copied.home, ['ls-remote', 'origin']);
      assert.equal(copied.ran(), true, 'plain git starts it');
      if (!fs.existsSync(builtIn())) return;
      const itself = world();
      itself.set('include.path', builtIn());
      assert.deepEqual(ask(itself).refused, { code: 'settings', names: [...new Set(run(itself.clone, itself.home, ['config', '-f', builtIn(), '--list', '--name-only']).stdout.trim().split('\n'))].sort() });
      const linked = world();
      fs.symlinkSync(builtIn(), path.join(linked.clone, 'gitconfig'));
      linked.set('include.path', '../gitconfig');
      assert.equal(ask(linked).refused?.code, 'settings');
    });
  });
});

describe('the address', () => {
  /** Hooks in the repository that stands behind an address on this disk. */
  const withHooks = (w, dir) => { fs.mkdirSync(dir, { recursive: true }); for (const h of ['pre-receive', 'update', 'post-receive']) fs.copyFileSync(w.program, path.join(dir, h)); };
  const PUSH = { command: 'push', remote: 'origin', refs: ['HEAD:refs/heads/mine'] };

  test('the project itself, and a folder in it: their hooks are not started', () => {
    for (const [url, hooks] of [['.', '.git/hooks'], ['./assets.git', 'assets.git/hooks']]) {
      const w = world();
      git(w.clone, w.home, ['clone', '-q', '--bare', w.bare, 'assets.git']);
      withHooks(w, path.join(w.clone, hooks));
      w.set('remote.origin.url', url);
      assert.deepEqual([ask(w, PUSH).refused, w.ran()], [{ code: 'address', names: [] }, false], url);
      run(w.clone, w.home, ['push', '-q', 'origin', 'HEAD:refs/heads/mine']);
      assert.equal(w.ran(), true, `plain git starts them for ${url}`);
    }
  });

  test('an address that "accepts" takes by mistake still reaches nothing but https and ssh', () => {
    for (const url of ['.', 'ext::sh -c true', 'foo::bar', 'git://127.0.0.1:1/x', 'http://127.0.0.1:1/x']) {
      const w = world();
      withHooks(w, path.join(w.clone, '.git', 'hooks'));
      w.set('remote.origin.url', url);
      const r = ask(w, PUSH, { accepts: () => true });
      assert.deepEqual([r.ok, r.refused, w.ran()], [false, undefined, false], url);
    }
  });

  test('every address counts, after what git makes of it: a second one, and the ones that the account rewrites', () => {
    const w = world();
    w.set('remote.origin.url', 'https://example.org/copy.git', '--add');
    assert.equal(ask(w).refused.code, 'address');
    for (const how of ['insteadOf', 'pushInsteadOf']) {
      const own = world();
      git(own.clone, own.home, ['config', '--global', `url.https://example.org/.${how}`, 'git@github.com:']);
      assert.equal(ask(own).refused.code, 'address', how);
    }
    const good = world();
    git(good.clone, good.home, ['config', '--global', 'url.git@github.com:.insteadOf', 'gh:']);
    good.set('remote.origin.url', 'gh:example/orders.git');
    assert.equal(ask(good).ok, true, 'a short form of the account that means the same');
  });

  test('a line end is a part of the address, also before it', () => {
    for (const url of [`\n${ADDRESS}`, `\n\n${ADDRESS}`, `${ADDRESS}\n`, `${ADDRESS}\r`]) {
      const w = world();
      w.set('remote.origin.url', url);
      assert.equal(ask(w).refused?.code, 'address', JSON.stringify(url));
    }
  });

  test('the environment cannot send git elsewhere', () => {
    const redirect = (w) => ({ GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: `url.${posix(w.bare)}.insteadOf`, GIT_CONFIG_VALUE_0: ADDRESS });
    const parameters = (w) => ({ GIT_CONFIG_PARAMETERS: `'url.${posix(w.bare)}.insteadof'='${ADDRESS}'` });
    const file = (w) => { const at = path.join(w.dir, 'other.cfg'); fs.writeFileSync(at, `[url "${posix(w.bare)}"]\n\tinsteadOf = ${ADDRESS}\n`); return posix(at); };
    for (const [name, make] of Object.entries({ redirect, parameters, global: (w) => ({ GIT_CONFIG_GLOBAL: file(w) }), system: (w) => ({ GIT_CONFIG_SYSTEM: file(w), GIT_CONFIG_NOSYSTEM: '0' }) })) {
      const w = world();
      assert.equal(run(w.clone, w.home, ['ls-remote', '--get-url', 'origin'], make(w)).stdout.trim(), posix(w.bare), `plain git is sent elsewhere: ${name}`);
      const seen = [];
      const r = ask(w, FETCH, { accepts: (a) => { seen.push(a); return accepts(a); }, env: as(w.home, make(w)) });
      assert.deepEqual([r.ok, seen], [true, [ADDRESS, ADDRESS]], name);
    }
    const w = world();
    const other = world();
    assert.equal(ask(w, FETCH, { env: as(w.home, { GIT_DIR: path.join(other.clone, '.git'), GIT_EXEC_PATH: w.dir, GIT_PROXY_COMMAND: w.program, GIT_ASKPASS: w.program }) }).ok, true);
    assert.deepEqual([w.has(), other.has(), w.ran()], [true, false, false]);
  });

  test('no repository, and no remote of that name: it could not be read', () => {
    const w = world();
    assert.equal(ask(w, { ...FETCH, remote: 'nobody' }).refused.code, 'unread');
    assert.equal(askRemote(temp('empty'), FETCH, { accepts, env: as(w.home) }).refused.code, 'unread');
  });

  test('git that cannot list its settings, or lists half of them, is not believed', () => {
    const w = world();
    const one = 'local\0file:.git/config\0core.bare';
    for (const out of ['', 'local', 'local\0file:.git/config', one, `${one}\0local\0`, `${one}\0local\0file:.git/config\0`, `${one}\0local\0file:.git/config\0core.filemode`]) {
      const spawn = (program, args, options) => (args.includes('--show-scope') ? { status: out === '' ? 129 : 0, out: null, stdout: Buffer.from(out) } : spawnSync(program, args, options));
      assert.equal(ask(w, FETCH, { spawn }).refused?.code, 'unread', JSON.stringify(out));
    }
  });
});

describe('what is switched off always, also when the account of the person sets it', () => {
  const account = (w, k, v) => git(w.dir, w.home, ['config', '--global', k, v]);

  test('hooks, a file monitor and the signing of a push', () => {
    const w = world();
    git(w.bare, w.home, ['config', 'receive.certNonceSeed', 'x']);
    const hooks = path.join(w.dir, 'hooks');
    fs.mkdirSync(hooks);
    for (const h of ['pre-push', 'reference-transaction']) fs.copyFileSync(w.program, path.join(hooks, h));
    for (const [k, v] of [['push.gpgSign', 'true'], ['gpg.program', w.program], ['user.signingKey', 'x'], ['core.hooksPath', posix(hooks)], ['core.fsmonitor', w.program]]) account(w, k, v);
    const r = ask(w, { command: 'push', remote: 'origin', refs: ['HEAD:refs/heads/mine'] });
    assert.deepEqual([r.ok, w.ran()], [true, false]);
    run(w.clone, w.home, ['push', '-q', 'origin', 'HEAD:refs/heads/other']);
    assert.equal(w.ran(), true, 'plain git starts them');
  });

  test('the program that names the branches of another repository', () => {
    const w = world();
    const other = path.join(w.dir, 'other');
    git(w.dir, w.home, ['clone', '-q', '--single-branch', '-b', 'main', w.bare, other]);
    fs.writeFileSync(path.join(w.clone, '.git', 'objects', 'info', 'alternates'), `${posix(path.join(other, '.git', 'objects'))}\n`);
    account(w, 'core.alternateRefsCommand', w.program);
    assert.deepEqual([ask(w).ok, w.has(), w.ran()], [true, true, false]);
    git(w.seed, w.home, ['push', '-q', w.bare, 'HEAD:refs/heads/third']);
    git(w.seed, w.home, ['commit', '-q', '--allow-empty', '-m', 'three']);
    git(w.seed, w.home, ['push', '-q', w.bare, 'HEAD:refs/heads/third']);
    run(w.clone, w.home, ['fetch', '-q', 'origin', 'refs/heads/third']);
    assert.equal(w.ran(), true, 'plain git starts it');
  });

  test('the address of a bundle', async () => {
    const asked = [];
    const server = http.createServer((req, res) => { asked.push(req.url); res.statusCode = 404; res.end(); });
    await new Promise((ok) => { server.listen(0, '127.0.0.1', ok); });
    try {
      const w = world();
      account(w, 'fetch.bundleURI', `http://127.0.0.1:${server.address().port}/bundle`);
      const seen = [];
      const spy = (program, args, options) => { seen.push(args); return spawnSync(program, args, options); };
      assert.deepEqual([ask(w, FETCH, { spawn: spy }).ok, w.has()], [true, true]);
      // The server cannot answer while git runs in this process, so what git was given is looked at too.
      await new Promise((ok) => { setTimeout(ok, 50); });
      assert.deepEqual(asked, []);
      assert.ok(seen.every((args) => args.includes('fetch.bundleURI=')));
    } finally { server.close(); }
  });
});
