// M153 · what a repository's own files say to git: a setting that is not known to do no harm, or a remote that is not the
// repository of the delivery file, and nothing is read from there. The kernel's reach-remote.test.mjs has the settings one by one.
import { test, describe, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

import { openCommits } from '../lib/commits.mjs';
import { changedInEach, hunksOf, hunksOfEach } from '../lib/diff.mjs';
import { createGit } from '../lib/git.mjs';
import { openRecord } from '../lib/record-git.mjs';
import { reconcile } from '../lib/reconcile.mjs';
import { status } from '../lib/status.mjs';
import { verifyLedger } from '../lib/verify-ledger.mjs';
import { why } from '../lib/why.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { cleanTemps, emberdoorJson, tempDir, tenant } from './fixtures/project.mjs';
import { ADDRESS, git, platform } from './fixtures/platform.mjs';
import { releaseFacts, taskFacts } from './fixtures/history.mjs';

let p;
afterEach(async () => { await p?.close(); p = null; });
after(cleanTemps);

const posix = (at) => at.replaceAll('\\', '/');
/** A program that leaves a mark, and whether it ran. */
function marker() {
  const mark = path.join(tempDir(), 'ran');
  const program = path.join(tempDir(), 'program.sh');
  fs.writeFileSync(program, `#!/bin/sh\necho x > "${posix(mark)}"\n`, { mode: 0o755 });
  return { program: posix(program), ran: () => fs.existsSync(mark) };
}
/** A project whose task is delivered, with `success` on the commit that was tested. */
async function delivered(options = {}) {
  p = await platform({ tasks: { 'ORD-142': taskFacts() }, releases: { 'r-7': releaseFacts() }, ...options });
  const root = p.clone();
  assert.equal((await reconcile(p.ctx(root), { task: 'ORD-142', release: 'r-7' })).exitCode, 0);
  assert.deepEqual(conclusions(), ['success']);
  return root;
}
const conclusions = () => Object.values(p.state.checks).map((c) => c.conclusion);

/** Every command that can go to the remote. */
const COMMANDS = {
  reconcile: (ctx, options) => reconcile(ctx, { task: 'ORD-142', ...options }),
  'status --fetch': (ctx, options) => status(ctx, { fetch: true, ...options }),
  'why --fetch': (ctx, options) => why(ctx, { key: 'ORD-142', fetch: true, ...options }),
  'verify-ledger --fetch': (ctx, options) => verifyLedger(ctx, { fetch: true, ...options }),
};
/** All of them end with exit 2 and this reason, and nothing was written. */
async function allRefuse(root, reason, options = {}) {
  const before = p.record();
  for (const [name, start] of Object.entries(COMMANDS)) {
    const r = await start(p.ctx(root), options);
    assert.deepEqual([r.exitCode, r.verdict], [2, 'could-not-measure'], `${name}: ${JSON.stringify(r)}`);
    assert.match(r.reason, reason, name);
    assert.doesNotMatch(JSON.stringify(r), /SECRET/, name);
  }
  assert.deepEqual(p.record(), before);
}

describe('a setting in the files of the repository', () => {
  for (const [key, shown] of Object.entries({
    'core.sshCommand': 'core.sshcommand', 'credential.https://user:SECRET@example.org.helper': 'credential.*.helper', 'remote.origin.uploadpack': 'remote.*.uploadpack',
    'core.alternateRefsCommand': 'core.alternaterefscommand', 'push.gpgSign': 'push.gpgsign', 'fetch.bundleURI': 'fetch.bundleuri', 'core.fsmonitor': 'core.fsmonitor',
    'http.https://example.org/.extraheader': 'http.*.extraheader', 'url.https://user:SECRET@example.org/.insteadOf': 'url.*.insteadof',
  })) {
    test(`${shown}: exit 2 for every command, the name and the way out are said, and it works again without it`, async () => {
      const root = await delivered();
      const m = marker();
      git(root, ['config', key, key === 'push.gpgSign' ? 'true' : m.program]);
      await allRefuse(root, new RegExp(`${shown.replaceAll('.', '\\.').replaceAll('*', '\\*')}\\. .*"git --no-pager config --show-origin --name-only --list".*"git config --global"`));
      assert.deepEqual([m.ran(), conclusions()], [false, ['pending']], 'nothing was started, and what was said is not proven now');
      git(root, ['config', '--unset-all', key]);
      assert.equal((await reconcile(p.ctx(root), { task: 'ORD-142' })).exitCode, 0);
      assert.deepEqual(conclusions(), ['success']);
    });
  }

  test('what people and their tools write into a clone does not stop the record, and it is the same record', async () => {
    const written = async (settings) => {
      p = await platform({ tasks: { 'ORD-142': taskFacts() }, releases: { 'r-7': releaseFacts() } });
      const root = p.clone();
      for (const [key, value] of Object.entries(settings)) git(root, ['config', key, value]);
      for (const options of [{ release: 'r-7' }, { task: 'ORD-142' }]) {
        const r = await reconcile(p.ctx(root), options);
        assert.equal(r.exitCode, 0, JSON.stringify(r));
      }
      for (const start of Object.values(COMMANDS)) assert.equal((await start(p.ctx(root))).exitCode, 0);
      // The commit of the delivery file is another one in every run.
      const record = JSON.stringify(p.record()).replaceAll(git(p.remote, ['rev-parse', 'main']), 'MAIN');
      await p.close();
      return record;
    };
    const m = marker();
    const plain = await written({});
    assert.equal(await written({
      'lfs.repositoryformatversion': '0', 'lfs.https://github.com/example/orders.git/info/lfs.access': 'basic', 'lfs.https://github.com/example/orders.git/info/lfs.locksverify': 'true',
      'remote.origin.gh-resolved': 'base', 'branch.main.vscode-merge-base': 'origin/main', 'branch.main.pushRemote': m.program, 'core.autocrlf': 'true', 'pull.rebase': 'true', 'push.autoSetupRemote': 'true',
      'commit.gpgSign': 'true', 'user.signingKey': m.program, 'core.sparseCheckout': 'true',
    }), plain);
    assert.equal(m.ran(), false);
  });

  test('in a file of the project that the settings include', async () => {
    const root = await delivered();
    const m = marker();
    fs.writeFileSync(path.join(root, 'team.gitconfig'), `[core]\n\tsshCommand = ${m.program}\n`);
    git(root, ['config', 'include.path', '../team.gitconfig']);
    await allRefuse(root, /core\.sshcommand/);
    assert.equal(m.ran(), false);
    fs.writeFileSync(path.join(root, 'team.gitconfig'), '[user]\n\tname = somebody\n');
    assert.equal((await reconcile(p.ctx(root), { task: 'ORD-142' })).exitCode, 0, 'the same file with a harmless name');
  });

  test('what actions/checkout writes with its default token does not stop the check; with an ssh key it does', async () => {
    const root = await delivered();
    const secret = path.join(tempDir(), 'git-credentials.config');
    fs.writeFileSync(secret, '[http "https://github.com/"]\n\textraheader = AUTHORIZATION: basic SECRET\n');
    git(root, ['config', 'gc.auto', '0']);
    for (const at of [posix(path.join(root, '.git')), '/github/workspace/.git']) git(root, ['config', `includeIf.gitdir:${at}.path`, posix(secret)]);
    for (const start of Object.values(COMMANDS)) {
      const r = await start(p.ctx(root));
      assert.equal(r.exitCode, 0, JSON.stringify(r));
      assert.doesNotMatch(JSON.stringify(r), /SECRET/);
    }
    git(root, ['config', 'core.sshCommand', marker().program]);
    await allRefuse(root, /core\.sshcommand/);
  });

  test('a hook of the repository is not started, and the record is written', async () => {
    p = await platform({ releases: { 'r-7': releaseFacts() } });
    const root = p.clone();
    const m = marker();
    fs.mkdirSync(path.join(root, '.git', 'hooks'), { recursive: true });
    for (const hook of ['pre-push', 'reference-transaction', 'post-index-change']) fs.copyFileSync(m.program, path.join(root, '.git', 'hooks', hook));
    const r = await reconcile(p.ctx(root), { release: 'r-7' });
    assert.deepEqual([r.exitCode, r.subjects[0].state, m.ran()], [0, 'live', false], JSON.stringify(r));
  });
});

const inConfig = (root, lines) => fs.appendFileSync(path.join(root, '.git', 'config'), Buffer.from(`\n${lines}\n`, 'latin1'));
/** And the ones that read this clone only. */
const HERE = { status: (ctx) => status(ctx), why: (ctx) => why(ctx, { key: 'ORD-142' }), 'verify-ledger': (ctx) => verifyLedger(ctx) };

describe('a program that the settings name, where a git command that the record needs could start it', () => {
  const hook = (name, event) => (program) => `[hook "${name}"]\n\tcommand = ${program}\n\tevent = ${event}`;
  const filter = (name, key) => (program) => `[filter "${name}"]\n\t${key} = ${program}\n\trequired = true`;
  const STATUS = ['status', '--porcelain'];
  const NAMED = {
    'a hook on a name that is written': [hook('x', 'reference-transaction'), ['update-ref', 'refs/heads/new', 'HEAD'], /hook\.\*\.command, hook\.\*\.event/],
    'a hook on an index that is written': [hook('x', 'post-index-change'), ['read-tree', 'HEAD'], /hook\.\*\.command, hook\.\*\.event/],
    'a hook with a name that is not UTF-8': [hook('\xff', 'post-index-change'), ['read-tree', 'HEAD'], /hook\.\*\.command, hook\.\*\.event/],
    'a filter': [filter('x', 'clean'), STATUS, /filter\.\*\.clean/],
    'a filter with a name that is not UTF-8': [filter('a\xffb', 'process'), STATUS, /filter\.\*\.process/],
  };
  for (const [what, [lines, control, named]] of Object.entries(NAMED)) {
    test(`${what}: no command of the plugin starts it`, async (t) => {
      const root = await delivered();
      fs.writeFileSync(path.join(root, '.gitattributes'), Buffer.from('a.txt filter=x\nb.txt filter=a\xffb\n', 'latin1'));
      for (const name of ['a.txt', 'b.txt']) fs.writeFileSync(path.join(root, name), 'one\n');
      git(root, ['add', '.gitattributes', 'a.txt', 'b.txt']);
      const config = path.join(root, '.git', 'config');
      const settings = fs.readFileSync(config);
      const [plain, m] = [marker(), marker()];
      /** git reads a file again when its date differs from the one in the index. */
      const plant = ({ program }) => { fs.writeFileSync(config, settings); inConfig(root, lines(program)); for (const name of ['a.txt', 'b.txt']) fs.utimesSync(path.join(root, name), new Date(1e12), new Date(1e12)); };
      plant(plain);
      spawnSync('git', control, { cwd: root, stdio: 'ignore' });
      if (!plain.ran()) return t.skip('this git does not start it');
      plant(m);
      await allRefuse(root, named);
      for (const [name, start] of Object.entries(HERE)) assert.notEqual((await start(p.ctx(root))).verdict, 'could-not-measure', name);
      assert.equal(m.ran(), false);
    });
  }

  /** The setting arrives right after the command that `isMoment` knows, so after the question about the remote: the one before the next command has to see it. */
  async function meanwhile(root, isMoment, program, work) {
    let isPlanted = false;
    const spawn = (file, args, options) => {
      const r = spawnSync(file, args, options);
      if (!isPlanted && isMoment(args)) { isPlanted = true; inConfig(root, `[hook "x"]\n\tcommand = ${program}\n\tevent = post-index-change\n\tevent = reference-transaction`); }
      return r;
    };
    const r = await work(p.ctx(root, { spawn }));
    assert.ok(isPlanted, 'the moment came');
    return r;
  }
  const NAMES = 'the git settings of this repository name a program \\(hook\\.x\\.command\\) that `git';

  test('it arrives before the steps are written: nothing is recorded, the setting is named, and no check says success', async () => {
    p = await platform({ tasks: { 'ORD-142': taskFacts() }, releases: { 'r-7': releaseFacts() } });
    const root = p.clone();
    assert.equal((await reconcile(p.ctx(root), { release: 'r-7' })).exitCode, 0);
    const m = marker();
    const before = p.record();
    const r = await meanwhile(root, (args) => args.includes('ls-remote'), m.program, (ctx) => reconcile(ctx, { task: 'ORD-142' }));
    assert.deepEqual([r.exitCode, r.verdict, m.ran()], [2, 'could-not-measure', false], JSON.stringify(r));
    assert.match(r.reason, new RegExp(`^nothing was recorded: ${NAMES} read-tree\` can start`));
    assert.deepEqual(p.record(), before);
    assert.deepEqual(conclusions(), []);
  });

  test('it arrives when the list of the steps was made: nothing is recorded, and the setting is named', async () => {
    p = await platform({ releases: { 'r-7': releaseFacts() } });
    const m = marker();
    const r = await meanwhile(p.clone(), (args) => args.includes('update-index'), m.program, (ctx) => reconcile(ctx, { release: 'r-7' }));
    assert.deepEqual([r.exitCode, r.verdict, m.ran()], [2, 'could-not-measure', false], JSON.stringify(r));
    assert.match(r.reason, new RegExp(`^nothing was recorded: ${NAMES} write-tree\` can start`));
    assert.deepEqual(p.record(), {});
  });

  test('it arrives when the commit was made: nothing was sent, and nobody says that the push may have arrived', async () => {
    p = await platform({ releases: { 'r-7': releaseFacts() } });
    const m = marker();
    const r = await meanwhile(p.clone(), (args) => args.includes('commit-tree'), m.program, (ctx) => reconcile(ctx, { release: 'r-7' }));
    assert.deepEqual([r.exitCode, r.reason, m.ran()], [2, 'the git settings or the address of the remote changed while this ran, so nothing was sent', false], JSON.stringify(r));
    assert.deepEqual([p.record(), r.calls.filter((c) => c.operation === 'record.push')], [{}, []], 'no push is counted');
  });

  test('it arrives after the steps are on the remote: that is said, and that this clone did not note them', async () => {
    p = await platform({ releases: { 'r-7': releaseFacts() } });
    const root = p.clone();
    const m = marker();
    const r = await meanwhile(root, (args) => args.includes('push'), m.program, (ctx) => reconcile(ctx, { release: 'r-7' }));
    assert.deepEqual([r.exitCode, r.verdict, m.ran()], [2, 'could-not-measure', false], JSON.stringify(r));
    assert.match(r.reason, new RegExp(`^the record is on the remote, and this clone did not note where it is: ${NAMES} update-ref\` can start`));
    assert.ok(Object.keys(p.record()).length > 0);
  });

  test('it arrives while the record is fetched: this clone did not note where it is, and the setting is named', async () => {
    await delivered();
    const other = p.clone();
    git(other, ['update-ref', '-d', 'refs/remotes/origin/emberdoor/delivery']);
    const m = marker();
    const r = await meanwhile(other, (args) => args.includes('ls-remote') || args.includes('fetch'), m.program, (ctx) => verifyLedger(ctx, { fetch: true }));
    assert.deepEqual([r.exitCode, r.verdict, m.ran()], [2, 'could-not-measure', false], JSON.stringify(r));
    assert.match(r.reason, new RegExp(`^the record is on the remote, and this clone did not note where it is: ${NAMES} update-ref\` can start`));
  });

  test('Git LFS set in the repository itself: what differs between two files is still told', () => {
    const root = tempDir();
    git(root, ['init', '-q']);
    const ids = ['1\n2\n', '1\n3\n'].map((text) => { fs.writeFileSync(path.join(root, 'a.txt'), text); return git(root, ['hash-object', '-w', 'a.txt']); });
    inConfig(root, '[filter "lfs"]\n\tclean = git-lfs clean -- %f\n\tprocess = git-lfs filter-process\n\trequired = true');
    assert.deepEqual(hunksOf(createGit({ root, kernel }), ...ids), [{ old: { start: 2, count: 1 }, now: { start: 2, count: 1 } }]);
  });

  test('a partial clone is known by its settings, also when a remote has a name that is not UTF-8', () => {
    for (const lines of ['[remote "\xff"]\n\tpromisor = true', '[extensions]\n\tpartialClone = origin']) {
      const root = tempDir();
      git(root, ['init', '-q']);
      const isPartial = () => openCommits(createGit({ root, kernel })).isPartial();
      assert.equal(isPartial(), false);
      inConfig(root, lines);
      assert.equal(isPartial(), true, lines);
    }
  });
});

describe('a remote that is not the repository of the delivery file', () => {
  /** A copy of the remote where somebody else may write whatever they like. */
  const copyOf = () => { const dir = path.join(tempDir(), 'copy.git'); git(tempDir(), ['clone', '-q', '--mirror', p.remote, dir]); return dir; };
  const ELSEWHERE = {
    'the project itself': () => '.',
    'a folder in the project': (root) => { git(root, ['clone', '-q', '--mirror', p.remote, 'assets.git']); return './assets.git'; },
    'the folder where the real one is': () => `${posix(p.remote)}/.`, // the fixture gives its own spelling the real address
    'a file: address': () => pathToFileURL(copyOf()).href,
    'an ext: address': () => 'ext::sh -c true',
    'somebody else on the platform': () => 'https://github.com/somebody/orders.git',
    'another host with the same path': () => 'https://github.example.org/example/orders.git',
    'a path that only ends like it': () => 'https://github.com/x/example/orders.git',
    'an address without encryption': () => 'http://github.com/example/orders.git',
    'an address that names two hosts, with #': () => 'https://example.org#@github.com/example/orders.git',
    'an address that names two hosts, with ?': () => 'https://example.org?@github.com/example/orders.git',
    'an address with a password in it': () => 'https://user:SECRET@example.org/example/orders.git',
  };
  for (const [what, make] of Object.entries(ELSEWHERE)) {
    test(`${what}: exit 2 for every command, no hook runs there, and success becomes pending`, async () => {
      const root = await delivered();
      const m = marker();
      const address = make(root);
      for (const dir of ['.git', 'assets.git'].map((d) => path.join(root, d)).filter((d) => fs.existsSync(d))) {
        fs.mkdirSync(path.join(dir, 'hooks'), { recursive: true });
        for (const hook of ['pre-receive', 'update', 'post-receive']) fs.copyFileSync(m.program, path.join(dir, 'hooks', hook));
      }
      git(root, ['config', 'remote.origin.url', address]);
      const r = await reconcile(p.ctx(root), { task: 'ORD-142' });
      if (address !== '.') assert.ok(!JSON.stringify(r).includes(address), 'the address is not shown');
      await allRefuse(root, /^the remote "origin" is not example\/orders on GitHub, which the delivery file names/);
      assert.deepEqual([m.ran(), conclusions()], [false, ['pending']]);
    });
  }

  test('a second remote, named with --remote: the good one does not vouch for it', async () => {
    const root = await delivered();
    git(root, ['remote', 'add', 'mine', copyOf()]);
    await allRefuse(root, /^the remote "mine" is not example\/orders on GitHub/, { remote: 'mine' });
    assert.deepEqual(conclusions(), ['pending']);
    git(root, ['config', 'remote.mine.url', 'https://github.com/somebody/orders.git']);
    await allRefuse(root, /^the remote "mine" is not/, { remote: 'mine' });
  });

  test('a line end in the address is a part of it', async () => {
    const root = await delivered();
    git(root, ['config', 'remote.origin.url', `${ADDRESS}\r`]);
    await allRefuse(root, /is not example\/orders on GitHub/);
  });

  test('a second address of the same remote counts too', async () => {
    const root = await delivered();
    git(root, ['config', '--add', 'remote.origin.url', copyOf()]);
    await allRefuse(root, /is not example\/orders on GitHub/);
  });

  test('variables cannot send git to a copy, and the account of the person cannot either', async () => {
    const root = await delivered();
    const copy = posix(copyOf());
    const env = { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: `url.${copy}.insteadOf`, GIT_CONFIG_VALUE_0: ADDRESS };
    const ctx = p.ctx(root);
    assert.equal((await reconcile({ ...ctx, env: { ...ctx.env, ...env } }, { task: 'ORD-142' })).exitCode, 0, 'the variables are not given to git');
    const own = p.ctx(root);
    fs.appendFileSync(path.join(own.env.HOME, '.gitconfig'), `[url "${copy}"]\n\tinsteadOf = ${ADDRESS}\n`);
    const r = await reconcile(own, { task: 'ORD-142' });
    assert.deepEqual([r.exitCode, /is not example\/orders on GitHub/.test(r.reason), conclusions()], [2, true, ['pending']], JSON.stringify(r));
  });

  test('the file on the default branch names another repository: nobody can say which one is meant', async () => {
    const root = await delivered();
    p.changeTenant((t) => { t.forge.repository = 'somebody/orders'; });
    const r = await reconcile(p.ctx(root), { task: 'ORD-142' });
    assert.deepEqual([r.exitCode, conclusions()], [2, ['pending']], JSON.stringify(r));
    assert.match(r.reason, /names another repository than example\/orders on GitHub/);
  });

  test('a real process, with a folder as the remote', async () => {
    const root = await delivered();
    git(root, ['config', 'remote.origin.url', p.remote]);
    for (const args of [['reconcile', '--task', 'ORD-142'], ['status', '--fetch'], ['why', 'ORD-142', '--fetch'], ['verify-ledger', '--fetch']]) {
      const r = emberdoorJson(root, args, { env: p.home() });
      assert.deepEqual([r.status, r.data?.exitCode], [2, 2], `${args}: ${r.all}`);
      assert.match(r.data.reason, /is not example\/orders on GitHub/);
    }
  });
});

describe('a clone that borrows objects from another folder', () => {
  const objectsOf = (root) => path.join(root, '.git', 'objects');
  /** What `git clone --reference` and `--shared` write, and the same folder reached through a link. */
  const BORROWED = {
    'the file alternates': (root) => {
      const store = path.join(tempDir(), 'store.git');
      git(path.dirname(store), ['clone', '-q', '--mirror', p.remote, store]);
      fs.writeFileSync(path.join(objectsOf(root), 'info', 'alternates'), `${posix(path.join(store, 'objects'))}\n`);
      return () => fs.rmSync(path.join(objectsOf(root), 'info', 'alternates'));
    },
    'a link in place of the folder': (root) => {
      const other = path.join(tempDir(), 'objects');
      fs.renameSync(objectsOf(root), other);
      fs.symlinkSync(other, objectsOf(root), 'junction');
      return () => { fs.unlinkSync(objectsOf(root)); fs.renameSync(other, objectsOf(root)); };
    },
    'a link to a folder inside': (root) => {
      const other = path.join(tempDir(), 'pack');
      const pack = path.join(objectsOf(root), 'pack');
      fs.renameSync(pack, other);
      fs.symlinkSync(other, pack, 'junction');
      return () => { fs.unlinkSync(pack); fs.renameSync(other, pack); };
    },
  };
  for (const [what, make] of Object.entries(BORROWED)) {
    test(`${what}: exit 2 for every command, offline too, success becomes pending, and it works again without it`, async () => {
      const root = await delivered();
      const undo = make(root);
      const reason = /^this clone borrows objects from another folder/;
      await allRefuse(root, reason);
      assert.deepEqual(conclusions(), ['pending']);
      for (const r of [status(p.ctx(root)), why(p.ctx(root), { key: 'ORD-142' }), verifyLedger(p.ctx(root))]) {
        assert.deepEqual([r.exitCode, r.verdict, reason.test(r.reason)], [2, 'could-not-measure', true], JSON.stringify(r));
      }
      undo();
      assert.equal((await reconcile(p.ctx(root), { task: 'ORD-142' })).exitCode, 0);
      assert.deepEqual(conclusions(), ['success']);
    });
  }

  test('a clone made with --reference is one, also from its second worktree and with an empty list; a worktree alone borrows from nobody', async () => {
    const root = await delivered();
    const other = path.join(tempDir(), 'other');
    git(path.dirname(other), ['clone', '-q', '--reference', root, pathToFileURL(p.remote).href, other]);
    const refused = async (at) => {
      const r = await reconcile(p.ctx(at), { task: 'ORD-142' });
      assert.deepEqual([r.exitCode, /^this clone borrows objects/.test(r.reason)], [2, true], JSON.stringify(r));
    };
    await refused(other);
    const second = path.join(tempDir(), 'second');
    git(other, ['worktree', 'add', '-q', '--detach', second]);
    await refused(second);
    fs.writeFileSync(path.join(objectsOf(root), 'info', 'alternates'), '');
    await refused(root);
    fs.rmSync(path.join(objectsOf(root), 'info', 'alternates'));
    const tree = path.join(tempDir(), 'tree');
    git(root, ['worktree', 'add', '-q', '--detach', tree]);
    assert.equal(status(p.ctx(tree)).exitCode, 0);
  });
});

describe('the clone does not say where the record is', () => {
  const inClone = (root) => path.join(root, '.emberdoor', 'delivery.json');

  test('no delivery file in it, one that cannot be read, or one that names no repository: exit 2', async () => {
    const root = await delivered();
    const without = tenant((t) => { delete t.forge.repository; });
    for (const text of ['{', JSON.stringify(without), null]) {
      if (text === null) fs.rmSync(inClone(root)); else fs.writeFileSync(inClone(root), text);
      const r = await reconcile(p.ctx(root), { task: 'ORD-142' });
      assert.deepEqual([r.exitCode, r.verdict], [2, 'could-not-measure'], JSON.stringify(r));
      assert.match(r.reason, /nobody can say where the record is: run emberdoor delivery check/);
    }
  });

  test('another part of it is wrong: the file of the default branch is the one that counts', async () => {
    const root = await delivered();
    fs.writeFileSync(inClone(root), JSON.stringify(tenant((t) => { t.environments = []; })));
    const r = await reconcile(p.ctx(root), { task: 'ORD-142' });
    assert.equal(r.exitCode, 0, JSON.stringify(r));
  });
});

describe('comparing commits, trees and files starts no filter, no text converter and no other diff program', () => {
  const KEYS = ['diff.external', 'diff.x.command', 'diff.x.textconv', 'filter.x.clean', 'filter.x.smudge', 'filter.x.process', 'core.fsmonitor', 'core.pager'];
  /** Two commits with a file that changed, one that moved and one named as the trees of `hunksOfEach` name theirs; then a working tree where every file is another one. */
  function repository() {
    const root = tempDir();
    git(root, ['init', '-q']);
    const m = marker();
    const save = (files) => {
      for (const [name, body] of Object.entries(files)) if (body === null) fs.rmSync(path.join(root, name)); else fs.writeFileSync(path.join(root, name), body);
      git(root, ['add', '-A']);
      git(root, ['commit', '-q', '-m', 'x']);
      return git(root, ['rev-parse', 'HEAD']);
    };
    const long = (n) => `${Array.from({ length: 20 }, (_, i) => `line ${i}`).join('\n')}\n${n}\n`;
    const number = '0'.repeat(40);
    const one = save({ '.gitattributes': '* diff=x filter=x\n', 'a.txt': '1\n2\n', 'old.txt': long(1), [number]: 'x\n' });
    const two = save({ 'a.txt': '1\n3\n', 'old.txt': null, 'new.txt': long(2), [number]: 'y\n' });
    for (const name of ['a.txt', 'new.txt', number]) fs.writeFileSync(path.join(root, name), 'only in the working tree\n');
    const id = (name) => git(root, ['rev-parse', name]);
    const calls = [];
    const own = createGit({ root, kernel, spawn: (program, args, options) => { calls.push(args); return spawnSync(program, args, options); } });
    return { root, m, one, two, id, number, calls, git: own, set: (key) => git(root, ['config', key, m.program]) };
  }
  /** Every way in which lib/diff.mjs and the history of the record compare something, and its right answer. */
  const WAYS = {
    'the hunks of two files': (r) => assert.deepEqual(hunksOf(r.git, r.id(`${r.one}:a.txt`), r.id(`${r.two}:a.txt`)), [{ old: { start: 2, count: 1 }, now: { start: 2, count: 1 } }]),
    'the hunks of many pairs at once': (r) => {
      const pairs = ['a.txt', r.number].map((n) => ({ from: r.id(`${r.one}:${n}`), to: r.id(`${r.two}:${n}`) }));
      assert.deepEqual(hunksOfEach(r.git, pairs), [2, 1].map((start) => [{ old: { start, count: 1 }, now: { start, count: 1 } }]));
    },
    'what differs between trees, names followed': (r) => {
      const [found] = changedInEach(r.git, [{ from: r.id(`${r.one}^{tree}`), to: r.id(`${r.two}^{tree}`) }]);
      assert.deepEqual(found.map((c) => [c.from, c.to, c.after.id]), [[r.number, r.number], ['a.txt', 'a.txt'], ['old.txt', 'new.txt']].map(([a, b]) => [a, b, r.id(`${r.two}:${b}`)]));
    },
    'the history of the record': (r) => {
      const { complete, problems } = openRecord({ git: r.git }).history(r.two);
      assert.deepEqual([complete, problems.map((x) => x.path)], [true, [r.number, 'a.txt', 'old.txt']]);
    },
  };

  for (const [what, compare] of Object.entries(WAYS)) {
    test(`${what}: nothing is started, and the working tree is not what is compared`, () => {
      const r = repository();
      KEYS.forEach(r.set);
      compare(r);
      assert.equal(r.m.ran(), false);
      const diffs = r.calls.filter((args) => args.some((a) => a === 'diff' || a === 'diff-tree'));
      assert.ok(diffs.length > 0);
      for (const args of diffs) {
        assert.ok(['--no-ext-diff', '--no-textconv'].every((flag) => args.includes(flag)), args.join(' '));
        const operands = args.slice(args.findIndex((a) => a === 'diff' || a === 'diff-tree') + 1).filter((a) => !a.startsWith('-'));
        assert.ok(operands.every((a) => /^[0-9a-f]{40}$/.test(a)), `only ids: ${args.join(' ')}`);
      }
    });
  }

  // Without the two flags git does start them, so the tests above see something.
  for (const key of ['diff.external', 'diff.x.command', 'diff.x.textconv']) {
    test(`the control: plain git starts ${key}`, (t) => {
      const r = repository();
      r.set(key);
      spawnSync('git', ['diff', r.id(`${r.one}:a.txt`), r.id(`${r.two}:a.txt`)], { cwd: r.root });
      if (!r.m.ran()) t.skip('this git does not start it');
    });
  }

  test('a path in place of an id is refused before git is started, for one pair and for many', () => {
    const r = repository();
    KEYS.forEach(r.set);
    const from = r.id(`${r.one}:a.txt`);
    for (const to of ['a.txt', './a.txt', `${r.two}:a.txt`, 'HEAD', '--textconv', null, undefined]) {
      r.calls.length = 0;
      assert.equal(hunksOf(r.git, from, to), null);
      assert.deepEqual(hunksOfEach(r.git, [{ from, to }, { from: to, to: from }]), [null, null]);
      assert.deepEqual(r.calls, [], String(to));
    }
    assert.equal(r.m.ran(), false);
  });
});
