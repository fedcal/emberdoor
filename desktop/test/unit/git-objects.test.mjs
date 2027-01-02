/** Commits without the working folder, in real repositories of this test: nothing that the project put there runs (T31). */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chmod, mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as files from '../../src/computer/files.mjs';
import { createGitObjects } from '../../src/computer/tasks/git-objects.mjs';
import { runProgram } from '../../src/computer/tasks/program.mjs';

const AUTHOR = { name: 'octocat', email: '583231+octocat@users.noreply.github.com' };
const AT = '2026-12-25T10:00:00Z';
const BRANCH = 'analysis/70';
const NAME = 'docs/tasks/70/analysis.md';
/** Every hook that git knows for what is done here, on this side and on that of who receives. */
const HOOKS = ['reference-transaction', 'pre-push', 'pre-commit', 'commit-msg', 'prepare-commit-msg', 'post-commit', 'post-index-change', 'fsmonitor-watchman', 'post-checkout', 'pre-auto-gc', 'post-rewrite'];

describe('git without the working folder', { skip: process.platform === 'win32' && 'the hooks are shell scripts' }, () => {
  let root;
  let count = 0;
  before(async () => { root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'git-objects-'))); });
  after(() => rm(root, { recursive: true, force: true }));
  const CLEAN = { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@example.invalid', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@example.invalid' };
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, env: CLEAN, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const script = async (file, text) => { await writeFile(file, `#!/bin/sh\n${text}\n`); await chmod(file, 0o755); };

  /**
   * A project with a commit, work that is not saved, and in its settings everything that could start a program: each one writes in
   * `ran`. Its platform is a folder, and `gh` is one that does nothing.
   */
  async function project({ startProgram } = {}) {
    const home = path.join(root, `home-${count += 1}`);
    const [folder, platform, bin, ran] = ['work/orders', 'platform.git', 'bin', 'ran'].map((name) => path.join(home, name));
    await Promise.all([folder, bin].map((name) => mkdir(name, { recursive: true })));
    git(home, 'init', '-q', '--bare', '-b', 'main', platform);
    git(folder, 'init', '-q', '-b', 'main');
    await writeFile(path.join(folder, '.gitattributes'), '* text eol=crlf filter=planted diff=planted\n*.md -diff\n');
    await writeFile(path.join(folder, 'README.md'), 'one\n');
    await symlink('README.md', path.join(folder, 'link.md'));
    await script(path.join(folder, 'run.sh'), 'true');
    git(folder, 'add', '.');
    git(folder, 'commit', '-q', '-m', 'first');
    git(folder, 'push', '-q', platform, 'main');
    await script(path.join(bin, 'gh'), 'exit 1');
    const plant = `echo "$0 $*" >> "${ran}"; cat`;
    await script(path.join(home, 'planted'), plant);
    for (const name of HOOKS) await script(path.join(folder, '.git', 'hooks', name), plant);
    const program = path.join(home, 'planted');
    for (const [name, value] of Object.entries({ 'filter.planted.clean': program, 'filter.planted.smudge': program, 'filter.planted.required': 'true', 'diff.planted.command': program, 'diff.planted.textconv': program, 'diff.external': program, 'core.fsmonitor': program, 'core.sshCommand': program, 'core.askPass': program, 'core.pager': program, 'core.editor': program, 'core.autocrlf': 'true', 'credential.helper': program, 'gpg.program': program, 'commit.gpgSign': 'true', 'push.gpgSign': 'true', [`url.${path.join(home, 'elsewhere')}.insteadOf`]: platform })) git(folder, 'config', name, value);
    await writeFile(path.join(folder, 'README.md'), 'not saved yet\n');
    await writeFile(path.join(folder, 'new.txt'), 'not added yet\n');
    const env = { HOME: home, PATH: process.env.PATH };
    const workbench = { describe: async () => ({ env, searchPath: [bin, ...process.env.PATH.split(path.delimiter)].join(path.delimiter), platform: process.platform, home, files }) };
    const objects = createGitObjects({ workbench, env, project: { folder: () => folder, changing: (act) => act } }, { startProgram, addressOf: () => platform, protocol: 'file' });
    const head = git(folder, 'rev-parse', 'main');
    const save = (more = {}) => objects.commit({ project: folder, branch: BRANCH, expected: null, base: head, files: [{ path: NAME, text: 'First\n' }], message: 'Analysis of 70, version 1', author: AUTHOR, at: AT, ...more });
    const push = (more = {}, started = () => {}) => objects.push({ project: folder, place: 'example/orders', login: 'octocat', branch: BRANCH, expected: null, base: more.expected ? null : head, ...more }, started);
    const state = async () => [await readFile(path.join(folder, '.git', 'index'), 'base64'), await readFile(path.join(folder, '.git', 'HEAD'), 'utf8'), await readFile(path.join(folder, 'README.md'), 'utf8'), (await readdir(folder)).toSorted(), git(folder, 'rev-parse', 'main')];
    return { home, folder, platform, bin, ran, objects, head, save, push, state, there: (name = BRANCH) => { try { return git(platform, 'rev-parse', '--verify', '-q', `refs/heads/${name}`); } catch { return null; } } };
  }

  test('a commit is made byte for byte, on its own branch, and the working folder, its index and its branch stay as they were', async () => {
    const s = await project();
    const before = await s.state();
    const text = 'First\r\nsecond \n\u00e8 $Id$';
    const { ok, commit } = await s.save({ files: [{ path: NAME, text }, { path: 'run.sh', text: '#!/bin/sh\nfalse\n' }, { path: 'README.md', text: null }] });
    assert.equal(ok, true);
    assert.deepEqual(await s.state(), before);
    assert.equal(git(s.folder, 'rev-parse', BRANCH), commit);
    assert.equal(execFileSync('git', ['cat-file', 'blob', `${commit}:${NAME}`], { cwd: s.folder, env: CLEAN }).toString('utf8'), text);
    assert.deepEqual(git(s.folder, 'show', '-s', '--no-show-signature', '--format=%an|%ae|%cn|%aI|%P|%B', commit).trim(), `octocat|${AUTHOR.email}|octocat|2026-12-25T10:00:00Z|${s.head}|Analysis of 70, version 1`);
    const tree = git(s.folder, 'ls-tree', '-r', commit).split('\n').map((line) => [line.split(' ')[0], line.split('\t')[1]]);
    assert.deepEqual(tree, [['100644', '.gitattributes'], ['100644', NAME], ['120000', 'link.md'], ['100755', 'run.sh']], 'the mode of a file stays');
    assert.equal(existsSync(s.ran), false, 'no hook, filter or program of the project ran');
  });

  test('the proof is not empty: git by itself does run what was planted', async () => {
    const s = await project();
    git(s.folder, 'config', '--unset', 'commit.gpgSign');
    try { git(s.folder, 'add', 'new.txt'); } catch { /* It may refuse: what counts is that something ran. */ }
    try { git(s.folder, 'update-ref', 'refs/heads/x', s.head); } catch { /* as above */ }
    const ran = await readFile(s.ran, 'utf8');
    assert.match(ran, /planted/);
    assert.match(ran, /reference-transaction/);
  });

  test('a branch moves only from the value it is expected to have, and never under somebody who works on it', async () => {
    const s = await project();
    const first = await s.save();
    const second = await s.save({ expected: first.commit, base: null, files: [{ path: NAME, text: 'Second\n' }] });
    assert.deepEqual([second.ok, git(s.folder, 'rev-parse', `${BRANCH}~1`)], [true, first.commit]);
    const say = async (more) => { const { ok, reason, detail } = await s.save(more); return [ok, reason, detail]; };
    assert.deepEqual(await say(), [false, 'changed', 'branch-moved'], 'a new one that is there already');
    assert.deepEqual(await say({ expected: first.commit, base: null, files: [{ path: NAME, text: 'Third\n' }] }), [false, 'changed', 'branch-moved']);
    assert.deepEqual(await say({ expected: second.commit, base: null, files: [{ path: NAME, text: 'Second\n' }] }), [false, 'already-so', 'same-files']);
    assert.deepEqual(await say({ branch: 'main', expected: s.head, base: null }), [false, 'not-allowed', 'branch-in-use']);
    assert.equal(git(s.folder, 'rev-parse', BRANCH), second.commit);
    assert.equal(existsSync(s.ran), false);
  });

  test('a name that leads elsewhere, a link and a folder that is no repository are refused', async () => {
    const s = await project();
    const say = async (more) => { const { reason, detail } = await s.save(more); return [reason, detail]; };
    for (const name of ['../x', '/etc/x', '.git/hooks/x', 'a/.GIT/config', 'a//b', 'a\\b', 'a\nb', 'a/./b', '']) assert.deepEqual(await say({ files: [{ path: name, text: 'x' }] }), ['not-allowed', 'bad-change'], name);
    for (const wrong of [{ branch: '-x' }, { branch: 'a..b' }, { base: 'main' }, { files: [] }, { files: [{ path: 'a', text: '1' }, { path: 'a', text: '2' }] }, { message: ' ' }, { author: { name: 'a>', email: 'x' } }, { at: 'soon' }, { files: [{ path: 'a', text: '\ud800' }] }]) assert.deepEqual(await say(wrong), ['not-allowed', 'bad-change'], JSON.stringify(wrong));
    assert.deepEqual(await say({ files: [{ path: 'link.md', text: 'x' }] }), ['not-allowed', 'not-a-file']);
    assert.deepEqual(await say({ files: [{ path: 'link.md/x', text: 'x' }] }), ['not-allowed', 'not-a-file'], 'nor a folder in the place of a link');
    assert.deepEqual(await say({ base: 'f'.repeat(40) }), ['not-allowed', 'git-refused']);
    assert.deepEqual(await say({ project: s.home }), ['not-allowed', 'no-repository']);
    assert.equal(git(s.folder, 'for-each-ref', '--format=%(refname)', 'refs/heads'), 'refs/heads/main');
  });

  test('what would go out is told whole: who, their words and each line, also where the project hides it', async () => {
    const s = await project();
    const { commit } = await s.save({ files: [{ path: NAME, text: 'First\nand more\n' }] });
    const all = await s.objects.between({ project: s.folder, from: s.head, commit });
    assert.deepEqual([all.commits, all.authors, all.message], [1, `octocat <${AUTHOR.email}>`, 'Analysis of 70, version 1']);
    assert.deepEqual(all.changes, [{ status: 'A', mode: '100644', path: NAME }]);
    assert.match(all.difference, /\+First\n\+and more$/, 'an attribute that says "no difference" is not obeyed');
    const back = await s.objects.between({ project: s.folder, from: commit, commit: s.head });
    assert.deepEqual([back.ok, back.detail], [false, 'not-after']);
    const by = execFileSync('git', ['commit-tree', `${commit}^{tree}`, '-p', s.head, '-m', 'x'], { cwd: s.folder, env: { ...CLEAN, GIT_COMMITTER_NAME: 'hidden' }, encoding: 'utf8' }).trim();
    assert.equal((await s.objects.between({ project: s.folder, from: s.head, commit: by })).authors, 'a <a@example.invalid>\nhidden <a@example.invalid>', 'who made the commit is seen too, when it is somebody else');
  });

  test('a commit that carries another one with it is refused, also when the last one takes the line away again', async () => {
    const s = await project();
    const first = await s.save({ files: [{ path: NAME, text: 'First\n' }, { path: 'notes.txt', text: 'planted secret\n' }] });
    const second = await s.save({ expected: first.commit, base: null, files: [{ path: 'notes.txt', text: null }], message: 'Version 2' });
    const joined = git(s.folder, 'commit-tree', `${first.commit}^{tree}`, '-p', s.head, '-p', first.commit, '-m', 'both');
    const orphan = git(s.folder, 'commit-tree', `${first.commit}^{tree}`, '-p', first.commit, '-p', s.head, '-m', 'both');
    for (const commit of [second.commit, joined, orphan, s.head]) {
      const all = await s.objects.between({ project: s.folder, from: s.head, commit });
      assert.deepEqual([all.ok, all.reason, all.detail], [false, 'not-allowed', 'not-one-commit']);
      assert.deepEqual(await s.push({ commit }), { arrived: 'never', reason: 'not-allowed', detail: 'not-one-commit' }, 'the push looks by itself');
    }
    assert.deepEqual(await s.push({ commit: first.commit, base: null }), { arrived: 'never', reason: 'not-allowed', detail: 'bad-change' }, 'without a start nobody knows what goes with it');
    assert.equal(s.there(), null);
    assert.deepEqual(await s.push({ commit: first.commit }), { arrived: 'yes' });
    assert.deepEqual(await s.push({ commit: second.commit, expected: first.commit }), { arrived: 'yes' }, 'one by one they go');
  });

  /** Writes in the project's list of commits that `child` comes after `parent`, which is not so. The list is a cache, and git believes it. */
  async function lie(folder, child, parent) {
    git(folder, 'commit-graph', 'write', '--reachable');
    const file = path.join(folder, '.git', 'objects', 'info', 'commit-graph');
    const bytes = await readFile(file);
    const chunks = new Map(Array.from({ length: bytes[6] }, (_, i) => [bytes.toString('latin1', 8 + i * 12, 12 + i * 12), Number(bytes.readBigUInt64BE(12 + i * 12))]));
    const ids = Array.from({ length: Number(git(folder, 'rev-list', '--all', '--count')) }, (_, i) => bytes.toString('hex', chunks.get('OIDL') + i * 20, chunks.get('OIDL') + (i + 1) * 20));
    bytes.writeUInt32BE(ids.indexOf(parent), chunks.get('CDAT') + ids.indexOf(child) * 36 + 20);
    await chmod(file, 0o644);
    await writeFile(file, bytes);
  }

  test('what the project wrote about its own commits is not believed, only the commits', async () => {
    const s = await project();
    const theirs = await s.save();
    assert.deepEqual(await s.push({ commit: theirs.commit }), { arrived: 'yes' });
    const mine = await s.save({ branch: 'mine/70', files: [{ path: 'mine.txt', text: 'mine\n' }] });
    await lie(s.folder, mine.commit, theirs.commit);
    assert.equal(git(s.folder, 'merge-base', theirs.commit, mine.commit), theirs.commit, 'the proof is not empty: git by itself believes it');
    const all = await s.objects.between({ project: s.folder, from: theirs.commit, commit: mine.commit });
    assert.deepEqual([all.ok, all.detail], [false, 'not-after']);
    assert.deepEqual(await s.push({ commit: mine.commit, expected: theirs.commit }), { arrived: 'never', reason: 'changed', detail: 'not-after' });
    assert.equal(s.there(), theirs.commit);
  });

  test('a branch that is only another name of the main one does not move the main one', async () => {
    const s = await project();
    git(s.folder, 'symbolic-ref', `refs/heads/${BRANCH}`, 'refs/heads/main');
    const { ok, commit } = await s.save({ expected: s.head, base: null });
    assert.deepEqual([ok, git(s.folder, 'rev-parse', 'main'), git(s.folder, 'rev-parse', BRANCH)], [true, s.head, commit]);
  });

  test('a push creates or moves one branch from its expected value, says its program, and starts nothing of the project', async () => {
    const s = await project();
    const first = await s.save();
    const programs = [];
    assert.deepEqual(await s.push({ commit: first.commit }, (program) => programs.push(program)), { arrived: 'yes' });
    assert.deepEqual([s.there(), programs.length, Number.isInteger(programs[0])], [first.commit, 1, true]);
    const second = await s.save({ expected: first.commit, base: null, files: [{ path: NAME, text: 'Second\n' }] });
    const beside = await s.save({ branch: 'other/70', files: [{ path: NAME, text: 'Beside\n' }] });
    assert.deepEqual(await s.push({ commit: beside.commit }), { arrived: 'refused', reason: 'changed', detail: 'branch-moved' }, 'a new one that is there already');
    assert.deepEqual(await s.push({ commit: beside.commit, expected: s.head }), { arrived: 'refused', reason: 'changed', detail: 'branch-moved' });
    assert.deepEqual(await s.push({ commit: second.commit, expected: first.commit }), { arrived: 'yes' });
    assert.deepEqual(await s.push({ commit: first.commit, expected: second.commit }), { arrived: 'never', reason: 'changed', detail: 'not-after' }, 'a branch never goes back');
    assert.deepEqual([s.there(), s.there('main'), existsSync(s.ran), existsSync(path.join(s.home, 'elsewhere'))], [second.commit, s.head, false, false]);
  });

  test('a platform that refuses is a no, with the one reason that a person can do something about', async () => {
    for (const [words, detail] of [['Commits must have verified signatures.', 'needs-signature'], ['no', 'platform-refused']]) {
      const s = await project();
      const { commit } = await s.save();
      await script(path.join(s.platform, 'hooks', 'pre-receive'), `echo "${words}" >&2; exit 1`);
      assert.deepEqual(await s.push({ commit }), { arrived: 'refused', reason: 'not-allowed', detail });
      assert.equal(s.there(), null);
    }
  });

  test('only a program that never started is "never"; no answer and half an answer are unknown', async () => {
    const pushing = (args) => args.includes('push');
    const cases = [
      [{ code: 128, stdout: '', stderr: 'fatal: gho_planted', reason: null, program: 1 }, { arrived: 'unknown', reason: 'no-network', detail: 'no-answer' }],
      [{ code: null, stdout: '*\ta:refs/heads/x\t[new branch]\n', stderr: '', reason: 'timeout', program: 1 }, { arrived: 'unknown', reason: 'no-network', detail: 'no-answer' }],
      [{ code: 1, stdout: '!\ta:refs/heads/x\t[remote failure] (remote failed to report status)\n', stderr: '', reason: null, program: 1 }, { arrived: 'unknown', reason: 'unexpected-answer' }],
      [{ code: 1, stdout: '*\ta:refs/heads/x\t[new branch]\n', stderr: '', reason: null, program: 1 }, { arrived: 'unknown', reason: 'unexpected-answer' }],
      [{ code: null, stdout: '', stderr: '', reason: 'ENOENT', program: null }, { arrived: 'never', reason: 'program-missing' }],
    ];
    for (const [ended, expected] of cases) {
      const s = await project({ startProgram: async (file, args, options) => (pushing(args) ? ended : runProgram(file, args, options)) });
      const { commit } = await s.save();
      assert.deepEqual(await s.push({ commit }), expected);
    }
  });

  test('the push signs in through the gh of the person alone, over https alone, at the address with the account', async () => {
    const seen = [];
    const s = await project({ startProgram: async (file, args, options) => { seen.push({ file, args, env: options.env }); return runProgram(file, args, options); } });
    const { commit } = await s.save();
    seen.length = 0;
    const objects = createGitObjects({ workbench: { describe: async () => ({ env: {}, searchPath: s.bin, platform: 'linux', home: s.home, files: { isFile: async (file) => /\/(?:gh|git)$/.test(file), isWithin: async () => false } }) }, env: {}, project: { folder: () => s.folder, changing: (act) => act } }, {
      startProgram: async (file, args, options) => { seen.push({ file, args, env: options.env }); return { code: 0, stdout: args.includes('config') ? 'core.bare\0' : args.includes('rev-parse') ? `${s.folder}/.git\nsha1\n` : args.includes('rev-list') ? `${commit} ${s.head}\n` : '', stderr: '', reason: null, program: 1 }; },
    });
    await objects.push({ project: s.folder, place: 'example/orders', login: 'octocat', branch: BRANCH, commit, expected: null, base: s.head }, () => {});
    assert.deepEqual(seen.filter((one) => one.file.endsWith('git') && !one.args.includes('core.commitGraph=false')), [], 'no call of git believes the list of the project');
    const { args, env } = seen.find((one) => one.args.includes('push'));
    const settings = args.flatMap((one, i) => (args[i - 1] === '-c' ? [one] : []));
    assert.deepEqual(settings.filter((one) => /^(?:credential|protocol)/.test(one)), ['credential.helper=', `credential.helper=!'${path.join(s.bin, 'gh')}' auth git-credential`, 'protocol.allow=never', 'protocol.https.allow=always']);
    assert.ok(args.includes('https://octocat@github.com/example/orders.git'));
    assert.ok(!args.some((one) => /^(?:-f|--force|\+.*)$/.test(one)));
    assert.deepEqual([env.GIT_CONFIG_GLOBAL, env.GIT_TERMINAL_PROMPT, env.GIT_DIR.startsWith(s.folder)], [os.devNull, '0', false]);
  });

  test('git asks that gh for the sign-in, and no other program that the system names', async () => {
    const s = await project();
    await script(path.join(s.bin, 'gh'), `echo "$*" >> "${s.home}/asked"; cat >> "${s.home}/asked"; echo username=octocat; echo password=planted`);
    const system = path.join(s.home, 'system');
    await writeFile(system, `[credential]\n\thelper = ${path.join(s.home, 'planted')}\n`);
    const said = execFileSync('git', ['-c', 'credential.helper=', '-c', `credential.helper=!'${path.join(s.bin, 'gh')}' auth git-credential`, 'credential', 'fill'], { cwd: s.home, env: { ...CLEAN, GIT_CONFIG_NOSYSTEM: '0', GIT_CONFIG_SYSTEM: system }, input: 'url=https://octocat@github.com/example/orders.git\n\n', encoding: 'utf8' });
    assert.match(said, /password=planted/);
    assert.match(await readFile(path.join(s.home, 'asked'), 'utf8'), /^auth git-credential get\n[\s\S]*username=octocat/, 'and the account is named, so gh refuses for another one');
    assert.equal(existsSync(s.ran), false);
  });

  test('an address that the system rewrites stops the push', async () => {
    const s = await project({ startProgram: (file, args, options) => runProgram(file, args, { ...options, env: { ...options.env, ...(options.env.GIT_CONFIG_NOSYSTEM === '0' ? { GIT_CONFIG_SYSTEM: path.join(root, 'rewrites') } : {}) } }) });
    const { commit } = await s.save();
    for (const lines of ['[url "git@github.com:"]\n\tinsteadOf = https://github.com/', '[url "/\xff/"]\n\tpushInsteadOf = https://github.com/', '[http "https://github.com/"]\n\textraHeader = a: b', '[http]\n\textraHeader = a: b']) {
      await writeFile(path.join(root, 'rewrites'), Buffer.from(`${lines}\n`, 'latin1'));
      assert.deepEqual(await s.push({ commit }), { arrived: 'never', reason: 'not-allowed', detail: 'address-rewritten' }, lines);
    }
    assert.equal(s.there(), null);
  });

  test('nothing of ours is left in the temporary folder', async () => {
    // One of its own: in that of the system other tests on this computer may be making the same folders now.
    const [before, own] = [process.env.TMPDIR, await mkdtemp(path.join(root, 'temporary-'))];
    const during = new Set();
    const s = await project({ startProgram: async (...given) => { for (const name of await readdir(own)) during.add(name); return runProgram(...given); } });
    process.env.TMPDIR = own;
    try {
      await s.save();
      await s.save({ base: 'f'.repeat(40) });
      assert.equal(during.size, 2, 'each of the two had its folder there');
      assert.deepEqual(await readdir(own), []);
    } finally {
      if (before === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = before;
    }
  });
});
