/** What is read of a project's documents, with real repositories: only what git knows, inside the project, up to a size, and nothing started. */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readdir, readFile, realpath, rename, rm, symlink, truncate, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as disk from '../../src/computer/files.mjs';
import { run } from '../../src/computer/run.mjs';
import { createDocumentFiles, LARGEST_FILE, MOST_FILES } from '../../src/computer/tasks/document-files.mjs';
import { createMainBranchFile } from '../../src/computer/tasks/main-branch-file.mjs';
import { runProgram } from '../../src/computer/tasks/program.mjs';
import { createWorkbench } from '../../src/computer/workbench.mjs';
import { plainAll } from '../../src/core/plain.mjs';
import { createCommands } from '../../src/main/commands.mjs';
import { partsOfAddress } from '../../src/parts/documents/computer.mjs';
import { DOCUMENTS as LIST } from '../../src/parts/documents/groups.mjs';
import part from '../../src/parts/documents/part.mjs';
import { testHost } from '../host.mjs';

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
/** `run` takes the place of what starts git. */
const filesWith = ({ run: startProgram, ...change } = {}) => createDocumentFiles({ describe: async (given) => ({ ...await describe(given), ...change }), startProgram });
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
  const tooMuch = filesWith({ run: async () => ({ code: null, stdout: '100644 0 0\tdocs/a.md\0', stderr: '', reason: 'too-much' }) });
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

test('a document is opened only to read it: the list of what can change a file says so of this one', async () => {
  const source = await readFile(new URL('../../src/computer/tasks/document-files.mjs', import.meta.url), 'utf8');
  assert.match(source, /import \{ lstat, open \} from 'node:fs\/promises';/);
  assert.deepEqual(source.match(/\bopen\([^)]*/g), ['open(at, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0']);
  assert.doesNotMatch(source, /O_(?:WRONLY|RDWR|CREAT|TRUNC|APPEND)|\.(?:write|writeFile|appendFile|truncate|createWriteStream|chmod|utimes)\(/);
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
    if (args.includes('log')) { asked.push(args.length - from - 1); if (args.length - from - 1 > 100) return { code: null, stdout: '', stderr: '', reason: 'too-much' }; }
    assert.ok(args.join(' ').length < 30_000, 'as much as every system takes');
    return run(program, args, options);
  } });
  assert.equal((await strict.history(project, names)).size, 900);
  assert.ok(asked.some((n) => n > 100) && asked.some((n) => n <= 100));
  assert.equal((await strict.known(project, names)).size, 900);
  const failing = filesWith({ run: async (program, args, options) => (args.includes('log') ? { code: 128, stdout: '', stderr: 'missing', reason: null } : run(program, args, options)) });
  assert.equal(await failing.history(project, names), null);
});

test('git is started for the documents as it is for the rules: the same settings, and nothing of the network', async () => {
  const project = await repository({ 'docs/a.md': 'x' });
  const calls = [];
  const note = (program, args, options) => { calls.push({ args, options }); return runProgram(program, args, options); };
  const watched = filesWith({ run: note });
  await watched.list(project, LIST);
  await watched.known(project, ['docs/a.md']);
  assert.equal((await watched.history(project, ['docs/a.md'])).size, 1);
  const rules = createMainBranchFile({ workbench: { describe }, env: ENV }, { startProgram: note });
  const ours = calls.length;
  await rules.read(project, 'tracker.json');
  assert.ok(ours === 4 && calls.length > ours);
  const startOf = ({ args, options: { cwd, env } }) => ({ before: args.slice(0, args.indexOf('-C')), cwd, env });
  for (const one of calls) assert.deepEqual(startOf(one), startOf(calls[ours]));
  assert.ok(startOf(calls[0]).before.includes('core.commitGraph=false') && calls[0].options.env.GIT_ALLOW_PROTOCOL === 'none');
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

/** The commands of the part over a real project: `asked` has each question to the person, `opened` each address and `shown` each file that left the app. */
async function commandsOver(project, { yes = true } = {}) {
  const seen = { asked: [], opened: [], shown: [] };
  const host = testHost({
    workbench: { describe }, chooseFolder: async () => project, openPage: async (address) => { seen.opened.push(address); }, showFile: (file) => { seen.shown.push(file); },
    askToConfirm: async (question) => { seen.asked.push(question); return yes; },
  });
  const all = await createCommands([PROJECT_PART, part], { ...host, cycle: {} }, { load: (file) => (file.startsWith('parts/documents/') ? import(`../../src/${file}`) : { commands: ({ project: open }) => ({ 'test.choose': () => open.choose() }) }) });
  await all['test.choose']();
  return { ...seen, ask: (name, input) => all[`documents.${name}`]({ project, ...input }) };
}
/** The list with every document looked at, and in `steps` what it was on the way. */
async function listed(ask) {
  const steps = [await ask('load')];
  while (steps.at(-1).waiting?.length > 0) steps.push({ ...steps.at(-1), ...await ask('look', { listing: steps[0].listing }) });
  return { ...steps.at(-1), steps };
}
const PROJECT_PART = { id: 'test', commands: ['test.choose'] };

test('the list is there before any document is read, and each look moves some of them to their group', async () => {
  const much = `${'Some words of a page. '.repeat(100)}\n\n`.repeat(300);
  const project = await repository({ 'docs/a.md': `# First\n\n\`src/a.mjs\`\n\n${much}`, 'docs/b.md': `# Second\n\n${much}`, 'docs/c.md': `# Third\n\n[How to go back](back.md)\n\n${much}`, 'src/a.mjs': 'x' });
  const { ask } = await commandsOver(project);
  const { steps } = await listed(ask);
  const [first, second] = steps;
  assert.deepEqual([first.state, first.count, first.old, first.fine, first.unknown, first.missing], ['read', 3, [], [], [], []]);
  assert.deepEqual(first.waiting.map(({ id, file, title, date }) => [id, file, title, date]), [[0, 'docs/a.md', null, null], [1, 'docs/b.md', null, null], [2, 'docs/c.md', null, null]], 'the history is not waited for');
  assert.ok(second.waiting.length > 0 && second.waiting.length < 3, 'not all at once');
  assert.equal(second.waiting[0].author, 'Example Person');
  assert.deepEqual(second.fine.map(({ title }) => title), ['First']);
  for (const { waiting, old, fine, unknown } of steps) assert.equal(waiting.length + old.length + fine.length + unknown.length, 3, 'each document is there once, at every moment');
  assert.deepEqual([steps.at(-1).unknown.map(({ title }) => title), steps.at(-1).missing.map(({ file, words }) => [file, words])], [['Second', 'Third'], [['docs/back.md', 'How to go back']]]);
  const { listing } = await ask('load');
  assert.deepEqual(await ask('look', { listing: listing - 1 }), { state: 'stale' });
  await listed(ask);
  assert.deepEqual((await ask('look', { listing: listing + 1 })).waiting, [], 'one more look finds nothing left');
});
const LINKS = '[web](https://example.com/a?b=1#c) [mail](mailto:a@example.com) [two](sub/two.md#why) [code](../src/a.mjs) [gone](gone.md) [out](../../secret.md) [coded](%2e%2e/%2e%2e/secret.md) [link](link.md) [script](javascript:alert(1)) [folder](../src)';

test('a page is asked for by its number in the last list, and a link by its number in the last page', async () => {
  const project = await repository({ 'docs/one.md': `# One\n\n${LINKS}\n`, 'docs/sub/two.md': '# Two\n', 'src/a.mjs': 'x' });
  const { ask, asked, opened, shown } = await commandsOver(project);
  const list = await listed(ask);
  assert.deepEqual([list.state, list.count, list.folders, list.more], ['read', 2, [{ folder: 'docs', count: 1 }, { folder: 'docs/sub', count: 1 }], 0]);
  assert.deepEqual([list.fine.map(({ title }) => title), list.unknown.map(({ file, why }) => [file, why])], [['One'], [['docs/sub/two.md', 'names-nothing']]]);
  assert.deepEqual(list.missing.map(({ file, from }) => [file, from.file]), [['docs/gone.md', 'docs/one.md'], ['docs/link.md', 'docs/one.md']]);
  const id = list.fine[0].id;
  const read = await ask('read', { listing: list.listing, id });
  assert.deepEqual([read.state, read.id, read.file, read.approvable], ['read', id, 'docs/one.md', true]);
  const press = (link) => ask('open', { reading: read.reading, link });
  assert.deepEqual(await press(0), { outcome: 'opened' });
  assert.deepEqual(await press(1), { outcome: 'opened' });
  assert.deepEqual(opened, ['https://example.com/a?b=1#c', 'mailto:a@example.com']);
  assert.ok(asked[0].lines.some(([, values]) => values?.part === 'https://example.com/a?b=1#c'), 'and the address was in the question');
  assert.deepEqual(await press(2), { outcome: 'document', id: list.unknown[0].id, heading: 'why' });
  assert.deepEqual(await press(3), { outcome: 'other', file: 'src/a.mjs' });
  assert.deepEqual(await press(4), { outcome: 'missing', file: 'docs/gone.md' });
  for (const link of [5, 6]) assert.deepEqual(await press(link), { outcome: 'outside' });
  assert.deepEqual(await press(8), { outcome: 'refused' });
  assert.deepEqual(await press(9), { outcome: 'missing', file: 'src' });
  for (const link of [99, -1, '0', null, 'length']) assert.deepEqual(await press(link), { outcome: 'stale' }, String(link));
  assert.deepEqual([asked.length, opened.length], [2, 2], 'nothing else was asked or opened');
  assert.deepEqual(await ask('show', { listing: list.listing, id }), { outcome: 'shown' });
  assert.deepEqual(shown, [path.join(project, 'docs', 'one.md')]);
});

test('a number of an older list or page opens nothing, and neither does a no', async () => {
  const project = await repository({ 'docs/a.md': '[a](https://a.example/)', 'docs/b.md': '[b](https://b.example/)' });
  const { ask, opened } = await commandsOver(project, { yes: false });
  const { listing } = await ask('load');
  const first = await ask('read', { listing, id: 0 });
  const second = await ask('read', { listing, id: 1 });
  assert.deepEqual(await ask('open', { reading: first.reading, link: 0 }), { outcome: 'stale' });
  assert.deepEqual(await ask('open', { reading: second.reading, link: 0 }), { outcome: 'kept' });
  await ask('load');
  for (const id of [0, 7, '0']) assert.deepEqual(await ask('read', { listing, id }), { state: 'stale' });
  assert.deepEqual(await ask('show', { listing, id: 0 }), { outcome: 'stale' });
  assert.deepEqual(opened, []);
  await assert.rejects(ask('load', { project: '/another' }), { message: 'other-project' });
});

test('an address of any length is whole in the question, and one that would not be is not opened', async () => {
  const long = `https://example.com/${'a%20b/'.repeat(330)}end`;
  const project = await repository({ 'docs/a.md': `[a](${long}) [b](mailto:${'x'.repeat(30)}@example.com)` });
  const { ask, asked, opened } = await commandsOver(project);
  const { listing } = await ask('load');
  const { reading } = await ask('read', { listing, id: 0 });
  assert.deepEqual(await ask('open', { reading, link: 0 }), { outcome: 'opened' });
  assert.equal(asked[0].lines.map(([, values]) => values?.part ?? '').join(''), long);
  assert.ok(asked[0].lines.length <= 20 && asked[0].lines.every((line) => JSON.stringify(plainAll(line)) === JSON.stringify(line)), 'the dialog cuts nothing');
  assert.deepEqual(opened, [long]);
  assert.equal(partsOfAddress(`mailto:a${'\u3000'}b@example.com`), null, 'a dialog would write it in another way');
});

test('a link, and a page changed into a link after the list was made, open nothing', { skip: WINDOWS && 'making a link needs a right that a person may not have' }, async () => {
  const secret = path.join(root, 'outside.md');
  await writeFile(secret, 'a secret');
  const project = await repository();
  await mkdir(path.join(project, 'docs'));
  await symlink(secret, path.join(project, 'docs', 'link.md'));
  await commit(project, { 'docs/a.md': '[the link](link.md)', 'docs/b.md': 'mine' });
  const { ask, shown } = await commandsOver(project);
  const list = await listed(ask);
  assert.deepEqual([list.links, list.missing], [['docs/link.md'], []]);
  const { reading } = await ask('read', { listing: list.listing, id: 0 });
  assert.deepEqual(await ask('open', { reading, link: 0 }), { outcome: 'link', file: 'docs/link.md' });
  await unlink(path.join(project, 'docs', 'b.md'));
  await symlink(secret, path.join(project, 'docs', 'b.md'));
  const refused = await ask('read', { listing: list.listing, id: 1 });
  assert.deepEqual([refused.state, refused.reason], ['refused', 'link']);
  assert.deepEqual(await ask('show', { listing: list.listing, id: 1 }), { outcome: 'link' });
  assert.deepEqual(shown, []);
  assert.doesNotMatch(JSON.stringify([list, refused]), /a secret/);
});

test('a list that could not be made says why, and a file that is gone or too large is refused with its size', async () => {
  const plain = path.join(root, 'plain-folder');
  await mkdir(plain);
  assert.equal((await (await commandsOver(plain)).ask('load')).state, 'no-repository');
  const project = await repository({ 'docs/a.md': 'x', 'docs/b.md': 'x' });
  const { ask } = await commandsOver(project);
  await truncate(path.join(project, 'docs/a.md'), LARGEST_FILE + 1);
  await unlink(path.join(project, 'docs/b.md'));
  const { listing, unknown } = await listed(ask);
  assert.deepEqual(unknown.map(({ why }) => why), ['unread', 'unread']);
  const [large, gone] = [await ask('read', { listing, id: 0 }), await ask('read', { listing, id: 1 })];
  assert.deepEqual([large.reason, large.size, gone.reason], ['too-large', LARGEST_FILE + 1, 'absent']);
});

test('what is asked of git stops when the project is left', async () => {
  const project = await repository({ 'docs/a.md': 'x' });
  const { signal } = { signal: AbortSignal.abort() };
  assert.equal((await files.list(project, { ...LIST, signal })).state, 'unreadable');
  assert.equal(await files.history(project, ['docs/a.md'], { signal }), null);
});
