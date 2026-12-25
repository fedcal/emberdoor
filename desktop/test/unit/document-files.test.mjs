/** What is read of a project's documents, with real repositories: only what git knows, inside the project, up to a size, and nothing started. */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readdir, realpath, rename, rm, symlink, truncate, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as disk from '../../src/computer/files.mjs';
import { run } from '../../src/computer/run.mjs';
import { createDocumentFiles, LARGEST_FILE, MOST_FILES } from '../../src/computer/tasks/document-files.mjs';
import { createWorkbench } from '../../src/computer/workbench.mjs';
import { DOCUMENTS as LIST } from '../../src/parts/documents/groups.mjs';

const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'documents-')));
after(() => rm(root, { recursive: true, force: true }));
const HOME = path.join(root, 'home');
const ENV = { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_|^SHELL$/i.test(key))), HOME, USERPROFILE: HOME, XDG_CONFIG_HOME: HOME };
await mkdir(HOME);
await writeFile(path.join(HOME, '.gitconfig'), '[user]\n\tname = Example Person\n\temail = test@example.invalid\n[init]\n\tdefaultBranch = main\n[core]\n\tautocrlf = false\n[protocol "file"]\n\tallow = always\n');
const WINDOWS = process.platform === 'win32';

const git = (cwd, args, at) => execFileSync('git', args, { cwd, env: { ...ENV, ...(at && { GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at }) }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
async function put(folder, files) {
  for (const [name, text] of Object.entries(files)) { await mkdir(path.dirname(path.join(folder, name)), { recursive: true }); await writeFile(path.join(folder, name), text); }
}
async function commit(folder, files, at = '2026-11-01T10:00:00+01:00') { await put(folder, files); git(folder, ['add', '-A']); git(folder, ['commit', '-q', '-m', 'one'], at); }
let count = 0;
async function repository(files) {
  const project = path.join(root, `project-${count += 1}`);
  await mkdir(project);
  git(project, ['init', '-q']);
  if (files) await commit(project, files);
  return project;
}
const { describe } = createWorkbench({ env: ENV, platform: process.platform, home: HOME, files: disk, run });
const filesWith = (change = {}) => createDocumentFiles({ describe: async (given) => ({ ...await describe(given), ...change }) });
const files = filesWith();
const text = async (project, file, most) => { const { bytes, ...said } = await files.read(project, file, most); return { ...said, ...(bytes && { text: Buffer.from(bytes).toString('utf8') }) }; };

test('the documents are those that git knows, at the top and in the folders for documents, and no other file', async () => {
  const project = await repository({ 'readme.md': 'x', 'top.html': 'x', 'docs/a.md': 'x', 'docs/deep/B.HTML': 'x', 'src/Docs/c.markdown': 'x', 'src/notes.md': 'x', 'docs/a.txt': 'x', 'docs/with space [1].md': 'x', '.gitignore': 'secret.md\n' });
  await put(project, { 'docs/new.md': 'not added', 'secret.md': 'ignored' });
  const listed = await files.list(project, LIST);
  assert.deepEqual([listed.state, listed.files.toSorted(), listed.links, listed.more], ['read', ['docs/a.md', 'docs/deep/B.HTML', 'docs/with space [1].md', 'readme.md', 'src/Docs/c.markdown'], [], 0]);
});

test('a project that is a folder of a repository has its own documents only, by their path in it', async () => {
  const project = await repository({ 'readme.md': 'x', 'app/readme.md': 'x', 'app/docs/a.md': 'x', 'app/src/a.mjs': 'x' });
  const inside = path.join(project, 'app');
  assert.deepEqual((await files.list(inside, LIST)).files, ['docs/a.md', 'readme.md']);
  assert.deepEqual([...await files.known(inside, ['docs/a.md', 'src/a.mjs', 'app/readme.md', 'src'])], ['docs/a.md', 'src/a.mjs']);
  assert.deepEqual([...(await files.history(inside, ['docs/a.md', 'src/a.mjs'])).keys()].toSorted(), ['docs/a.md', 'src/a.mjs']);
  assert.equal((await text(inside, '../readme.md')).state, 'outside');
});

test('without git, without a repository, and without a document, it says which', async () => {
  const empty = await repository();
  assert.deepEqual((await files.list(empty, LIST)), { state: 'read', files: [], links: [], more: 0 });
  assert.equal(await files.history(empty, ['a.md']), null);
  assert.equal(await files.known(empty, ['a.md']), null, 'no commit yet, so nobody knows');
  assert.deepEqual([...await files.known(empty, [])], []);
  const plain = path.join(root, 'no-repository');
  await mkdir(plain);
  assert.equal((await files.list(plain, LIST)).state, 'no-repository');
  assert.equal((await filesWith({ searchPath: '' }).list(empty, LIST)).state, 'no-git');
  assert.equal((await filesWith({ run: async () => ({ code: null, stdout: '', stderr: '', reason: 'timeout' }) }).list(empty, LIST)).state, 'unreadable');
});

test('a list too long for one answer is not half a list, and one with too many documents says how many more there are', async () => {
  const project = await repository({ 'readme.md': 'x' });
  const tooMuch = filesWith({ run: async () => ({ code: null, stdout: '100644 0 0\tdocs/a.md\0', stderr: '', reason: 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' }) });
  assert.deepEqual(await tooMuch.list(project, LIST), { state: 'too-many', files: [], links: [], more: 0 });
  const stdout = Array.from({ length: MOST_FILES + 3 }, (_, i) => `100644 ${'0'.repeat(40)} 0\tdocs/${i}.md\0`).join('');
  const long = await filesWith({ run: async () => ({ code: 0, stdout, stderr: '', reason: null }) }).list(project, LIST);
  assert.deepEqual([long.files.length, long.more], [MOST_FILES, 3]);
});

test('names in a made-up index that lead out of the project are no documents', async () => {
  const project = await repository({ 'readme.md': 'x' });
  const stdout = ['../out.md', '/etc/a.md', 'docs/../../b.md', 'docs/./c.md', 'docs//d.md', 'docs\\..\\e.md', '.git/f.md', 'docs/fine.md'].map((name) => `100644 ${'0'.repeat(40)} 0\t${name}\0`).join('');
  assert.deepEqual((await filesWith({ run: async () => ({ code: 0, stdout, stderr: '', reason: null }) }).list(project, LIST)).files, ['docs/fine.md']);
});

test('a symbolic link is never followed: as git knows it, put there later, or on the way to the file', { skip: WINDOWS && 'making a link needs a right that a person may not have' }, async () => {
  const secret = path.join(root, 'secret.md');
  await writeFile(secret, 'a secret');
  await put(root, { 'elsewhere/a.md': 'a secret' });
  const project = await repository();
  await mkdir(path.join(project, 'docs'));
  await symlink(secret, path.join(project, 'docs', 'link.md'));
  await commit(project, { 'docs/later.md': 'mine', 'docs/folder/a.md': 'mine', 'docs/fine.md': 'mine' });
  const listed = await files.list(project, LIST);
  assert.deepEqual([listed.files, listed.links], [['docs/fine.md', 'docs/folder/a.md', 'docs/later.md'], ['docs/link.md']]);
  await unlink(path.join(project, 'docs', 'later.md'));
  await symlink(secret, path.join(project, 'docs', 'later.md'));
  await rename(path.join(project, 'docs', 'folder'), path.join(project, 'kept'));
  await symlink(path.join(root, 'elsewhere'), path.join(project, 'docs', 'folder'));
  for (const name of ['docs/link.md', 'docs/later.md', 'docs/folder/a.md']) assert.deepEqual(await text(project, name), { state: 'link' }, name);
  assert.deepEqual(await text(project, 'docs/fine.md'), { state: 'read', text: 'mine' });
});

test('a name that leaves the project is refused before the disk is asked', async () => {
  const project = await repository({ 'docs/a.md': 'x' });
  await writeFile(path.join(root, 'beside.md'), 'a secret');
  for (const name of ['../beside.md', 'docs/../../beside.md', path.join(root, 'beside.md'), 'docs\\..\\..\\beside.md', '', '.', 'docs/a\0.md']) assert.deepEqual(await text(project, name), { state: 'outside' }, JSON.stringify(name));
});

test('a file is read up to a size, and what is no file, is gone or may not be read says so', async () => {
  const project = await repository({ 'docs/a.md': '12345', 'docs/big.md': 'x', 'docs/gone.md': 'x' });
  assert.deepEqual(await text(project, 'docs/a.md', 5), { state: 'read', text: '12345' });
  assert.deepEqual(await text(project, 'docs/a.md', 4), { state: 'too-large', size: 5 });
  await truncate(path.join(project, 'docs/big.md'), LARGEST_FILE + 1);
  assert.deepEqual(await text(project, 'docs/big.md'), { state: 'too-large', size: LARGEST_FILE + 1 });
  await unlink(path.join(project, 'docs/gone.md'));
  assert.deepEqual(await text(project, 'docs/gone.md'), { state: 'absent' });
  assert.deepEqual(await text(project, 'docs'), { state: 'no-file' });
  if (WINDOWS || process.getuid() === 0) return;
  await chmod(path.join(project, 'docs/a.md'), 0);
  assert.deepEqual(await text(project, 'docs/a.md'), { state: 'unreadable' });
  execFileSync('mkfifo', [path.join(project, 'docs', 'pipe.md')]);
  assert.deepEqual(await text(project, 'docs/pipe.md'), { state: 'no-file' }, 'and nobody waits for who writes in it');
});

test('the history has the last commit of each file, and names that it does not know are not there', async () => {
  const project = await repository({ 'docs/a.md': '1', 'src/a.mjs': '1', 'docs/ù [x].md': '1' });
  await commit(project, { 'src/a.mjs': '2' }, '2026-11-20T09:00:00+01:00');
  const history = await files.history(project, ['docs/a.md', 'src/a.mjs', 'docs/ù [x].md', 'never.md']);
  assert.deepEqual([...history].toSorted(), [['docs/a.md', '2026-11-01T10:00:00+01:00'], ['docs/ù [x].md', '2026-11-01T10:00:00+01:00'], ['src/a.mjs', '2026-11-20T09:00:00+01:00']].map(([name, date]) => [name, { date, author: 'Example Person' }]));
  assert.deepEqual([...await files.known(project, ['src/a.mjs', 'src', 'never.md', 'docs/*'])], ['src/a.mjs']);
});

test('a copy with only a part of the history gives no date at all', async () => {
  const whole = await repository({ 'docs/a.md': '1' });
  await commit(whole, { 'src/a.mjs': '1' });
  const copy = path.join(root, 'shallow');
  git(root, ['clone', '-q', '--depth', '1', pathToFileURL(whole).href, copy]);
  assert.deepEqual((await files.list(copy, LIST)).files, ['docs/a.md']);
  assert.equal(await files.history(copy, ['docs/a.md']), null);
});

test('many names are asked in turns, and a turn that says too much is asked again in halves', async () => {
  const names = Array.from({ length: 900 }, (_, i) => `docs/${'a-long-folder-name/'.repeat(3)}${i}.md`);
  const project = await repository(Object.fromEntries(names.map((name) => [name, 'x'])));
  const asked = [];
  const strict = filesWith({ run: async (program, args, options) => {
    const from = args.lastIndexOf('--');
    if (args.includes('log')) { asked.push(args.length - from - 1); if (args.length - from - 1 > 100) return { code: null, stdout: '', stderr: '', reason: 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' }; }
    assert.ok(args.join(' ').length < 30_000, 'as much as every system takes');
    return run(program, args, options);
  } });
  assert.equal((await strict.history(project, names)).size, 900);
  assert.ok(asked.some((n) => n > 100) && asked.some((n) => n <= 100));
  assert.equal((await strict.known(project, names)).size, 900);
  const failing = filesWith({ run: async (program, args, options) => (args.includes('log') ? { code: 128, stdout: '', stderr: 'missing', reason: null } : run(program, args, options)) });
  assert.equal(await failing.history(project, names), null);
});

test('nothing that the project names in its own configuration is started, and nothing is fetched or written', { skip: WINDOWS && 'the stand-in is a script of a shell' }, async () => {
  const project = await repository({ 'docs/a.md': 'x' });
  const marker = path.join(root, 'started');
  const script = path.join(root, 'program.sh');
  await writeFile(script, `#!/bin/sh\necho "$0" >> '${marker}'\n`);
  await chmod(script, 0o755);
  for (const [key, value] of [['core.fsmonitor', script], ['core.pager', script], ['pager.log', script], ['gpg.program', script], ['log.showSignature', 'true'], ['diff.external', script], ['core.sshCommand', script], ['alias.ls-files', `!${script}`]]) git(project, ['config', key, value]);
  const before = await readdir(path.join(project, '.git'));
  await files.list(project, LIST);
  await files.known(project, ['docs/a.md']);
  assert.equal((await files.history(project, ['docs/a.md'])).size, 1);
  await assert.rejects(realpath(marker), { code: 'ENOENT' });
  assert.deepEqual(await readdir(path.join(project, '.git')), before);
  // The stand-in is one that git starts when nobody stops it.
  git(project, ['status']);
  assert.ok(await realpath(marker));
});

test('what is asked of git stops when the project is left', async () => {
  const project = await repository({ 'docs/a.md': 'x' });
  const { signal } = { signal: AbortSignal.abort() };
  assert.equal((await files.list(project, { ...LIST, signal })).state, 'unreadable');
  assert.equal(await files.history(project, ['docs/a.md'], { signal }), null);
});
