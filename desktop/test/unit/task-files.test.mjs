/** The rules of a group and the map of its states: read from the main branch of the remote only, written with a difference that a person saw. */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as disk from '../../src/computer/files.mjs';
import { run } from '../../src/computer/run.mjs';
import { createMainBranchFile } from '../../src/computer/tasks/main-branch-file.mjs';
import { createProjectFileWriter } from '../../src/computer/tasks/project-file-writer.mjs';
import { createWorkbench } from '../../src/computer/workbench.mjs';
import { FORMER, PRODUCT } from '../../src/core/identity.mjs';
import { approvalIn, changeOf, SHAPES, taskRulesOf } from '../../src/core/tasks/rules.mjs';
import { inKernel } from '../repository.mjs';

const { APPROVAL_RULES, LIST_RULES, RULES, TASK_EXAMPLES, TASK_INVALID, TASK_VALID } = await import(inKernel('test/task-contract-fixtures.mjs').href);
const [TASKS, TRACKER] = ['tasks.json', 'tracker.json'];
const COMMIT = 'c'.repeat(40);
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

/** What the reader of the main branch answers for a file with this text. */
const onMain = (text) => ({ state: 'read', text, branch: 'main', commit: COMMIT });
const STAND = { 'task-rules.v1': (doc) => ['found', 'empty'].includes(taskRulesOf(onMain(json(doc))).state), 'approval.v1': (doc) => approvalIn(json(doc)).state === 'valid' };
const MINE = ({ 0: id }) => Object.hasOwn(STAND, id);

/** A schema without what is only text, as task-contracts.test.mjs of the plugin compares it. `named`: the keys are names of fields. */
function bare(node, named = false) {
  if (Array.isArray(node)) return node.map((one) => bare(one));
  if (node === null || typeof node !== 'object') return node;
  return Object.fromEntries(Object.entries(node).filter(([key]) => named || !['$schema', '$id', 'title', 'description'].includes(key)).map(([key, one]) => [key, bare(one, !named && key === 'properties')]));
}

test('the app holds both contracts as they are in the plugin', () => {
  for (const [id, shape] of Object.entries(SHAPES)) assert.deepEqual(shape, bare(JSON.parse(readFileSync(inKernel(`schemas/${id}.schema.json`), 'utf8'))), id);
});

test('what the contracts accept is accepted, and what they refuse gives no right', () => {
  for (const [id, stands] of Object.entries(STAND)) {
    assert.ok(stands(TASK_VALID[id]), id);
    for (const [what, change] of TASK_INVALID[id]) assert.equal(stands(change(TASK_VALID[id])), false, `${id}: ${what}`);
  }
  for (const [id, what, doc] of TASK_EXAMPLES.filter(MINE)) assert.ok(STAND[id](doc), `${id}: ${what}`);
});

test('the rules that no schema can hold are applied too, each at the place that the contract names', () => {
  for (const [what, doc, place] of [...APPROVAL_RULES, ...LIST_RULES]) {
    const { problems } = doc.schema === 'approval.v1' ? approvalIn(json(doc)) : taskRulesOf(onMain(json(doc)));
    assert.deepEqual(problems.map(({ at }) => `${at}: `), [place], what);
    assert.equal(STAND[doc.schema](doc), false, what);
  }
});

const ASK = { taking: 'ask', analysisReady: 'ask', merged: 'ask', done: 'ask' };
const NOTHING = { members: null, approvers: [], automatic: ASK, limits: { openTasksEach: null, splitAfterDays: null }, analysisLanguage: null };

test('the rules of the example are read whole, and what a file does not say is asked and has no limit', () => {
  const read = { state: 'found', problems: [], branch: 'main', commit: COMMIT };
  assert.deepEqual(taskRulesOf(onMain(json(RULES))), { ...read, members: RULES.members, approvers: RULES.approvers.analysis, automatic: { ...ASK, taking: 'alone-and-tell' }, limits: RULES.limits, analysisLanguage: 'it' });
  const least = { schema: RULES.schema, members: RULES.members, approvers: RULES.approvers };
  assert.deepEqual(taskRulesOf(onMain(json(least))), { ...read, ...NOTHING, members: RULES.members, approvers: RULES.approvers.analysis });
});

/** A text on the main branch, or an answer without one, and the state it gives. In none of them may anybody approve. */
const NOBODY = [
  ['a list with no one on it', onMain(json({ ...RULES, approvers: { analysis: [] } })), 'empty'],
  ['no file', { state: 'absent', text: null }, 'absent'],
  ['a file with nothing in it', onMain(''), 'damaged', 'syntax'],
  ['half a file', onMain(json(RULES).slice(0, 80)), 'damaged', 'syntax'],
  ['a list written twice: two readers may choose differently', onMain(json(RULES).replace('"members"', '"approvers": { "analysis": [] },\n  "members"')), 'damaged', 'twice'],
  ['a comment, which the framework does not read', onMain(`// ours\n${json(RULES)}`), 'damaged', 'comment'],
  ['a field that would change what every object has', onMain(json(RULES).replace('"members"', '"__proto__": {},\n  "members"')), 'damaged', 'unknown'],
  ['a list, not an object', onMain('[]'), 'damaged', 'type'],
  ['a later contract', onMain(json({ ...RULES, schema: 'task-rules.v2' })), 'newer', 'newer'],
  ...['no-git', 'no-repository', 'no-main-branch', 'link', 'size', 'text', 'unreadable'].map((state) => [state, { state, text: null }, state]),
  ['a text that does not say which commit it is from', { state: 'read', text: json(RULES) }, 'unreadable'],
  ['the answer of the writer, which reads the working folder', { text: json(RULES), problem: null }, 'unreadable'],
  ['a state that nobody knows', { ...onMain(json(RULES)), state: 'fine' }, 'unreadable'],
  ['a state that every object has', { ...onMain(json(RULES)), state: 'constructor' }, 'unreadable'],
];

test('missing, damaged, empty and unreadable are different answers, and in none of them may anybody approve', () => {
  for (const [what, found, state, code] of NOBODY) {
    const { state: given, problems, branch, commit, ...rights } = taskRulesOf(found);
    assert.deepEqual([given, problems[0]?.code], [state, code], what);
    // Who is in the group is not known, which is another thing than a group of nobody.
    assert.deepEqual(rights, state === 'empty' ? { ...rights, members: RULES.members, approvers: [] } : NOTHING, what);
  }
});

const said = (name, before, next) => { const { problems, difference } = changeOf(name, before, next); return [problems.map(({ code }) => code), difference]; };
const MAP = '{\n  "provider": "jira",\n  "project": "PRE"\n}\n';

test('the difference has every line that changes, and a new file is all new', () => {
  const [none, { creates, added, removed, lines }] = said(TRACKER, MAP, MAP.replace('PRE', 'ORD'));
  assert.deepEqual([none, creates, added, removed], [[], false, 1, 1]);
  assert.deepEqual(lines.filter(({ kind }) => kind !== 'same').map(({ kind, text }) => [kind, text]), [['removed', '  "project": "PRE"'], ['added', '  "project": "ORD"']]);
  const [, made] = said(TASKS, null, json(RULES));
  assert.deepEqual([made.creates, made.lines.map(({ text }) => text).join('\n')], [true, json(RULES).trimEnd()]);
  assert.deepEqual(said(TASKS, json(RULES), json(RULES)), [[], null], 'nothing changes');
});

test('nothing is offered that the difference would not show as it is, or that the readers would refuse', () => {
  const [windows, token] = [MAP.replaceAll('\n', '\r\n'), `ghp_${'a1'.repeat(12)}`];
  for (const [what, name, before, next, code] of [
    ['other ends of the lines', TRACKER, MAP, windows, 'unseen'],
    ['one line with another end', TRACKER, MAP, MAP.replace(',\n', ',\n  "x": 1,\r\n'), 'unseen'],
    ['the end of the last line', TRACKER, MAP, MAP.trimEnd(), 'unseen'],
    ['a new file with the ends of Windows', TRACKER, null, windows, 'unseen'],
    ['a letter that turns the text around', TRACKER, MAP, MAP.replace('PRE', 'P\u202ERE'), 'hidden'],
    ['half a letter, which no file can hold', TRACKER, MAP, MAP.replace('PRE', '\ud800'), 'hidden'],
    ['a mark at the start that was not there', TRACKER, MAP, `\uFEFF${MAP}`, 'hidden'],
    ['what looks like a credential', TRACKER, MAP, MAP.replace('PRE', token), 'secret'],
    ['a map that is no object', TRACKER, MAP, '[]\n', 'type'],
    ['a map with a name twice', TRACKER, MAP, MAP.replace('"project"', '"provider"'), 'twice'],
    ['a login in place of an account', TASKS, null, json(LIST_RULES[0][1]), 'account'],
    ['a contract that this app does not know', TASKS, null, json({ ...RULES, schema: 'task-rules.v2' }), 'newer'],
    ['a step that may never go on alone', TASKS, json(RULES), json({ ...RULES, automatic: { production: 'alone-and-tell' } }), 'unknown'],
    ['more lines than a person can be shown', TRACKER, null, json({ a: Array(5000).fill(1) }), 'too-long'],
  ]) assert.deepEqual(said(name, before, next), [[code], null], what);
  assert.deepEqual(said(TRACKER, windows, windows.replace('PRE', 'ORD'))[0], [], 'the ends that the file has already are kept');
  assert.doesNotMatch(JSON.stringify(said(TRACKER, MAP.replace('PRE', token), MAP)[1].lines), /ghp_/, 'a credential that goes away is not shown');
  assert.throws(() => changeOf('delivery.json', MAP, MAP), /no such file/);
});

const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'task-files-')));
after(() => rm(root, { recursive: true, force: true }));
const HOME = path.join(root, 'home');
const ENV = { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_|^SHELL$/i.test(key))), HOME, USERPROFILE: HOME, XDG_CONFIG_HOME: HOME };
await mkdir(HOME);
await writeFile(path.join(HOME, '.gitconfig'), '[user]\n\tname = Test\n\temail = test@example.invalid\n[init]\n\tdefaultBranch = main\n[maintenance]\n\tauto = false\n[gc]\n\tauto = 0\n[core]\n\tautocrlf = false\n[protocol "file"]\n\tallow = always\n');
const git = (cwd, ...args) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

let count = 0;
const place = (name) => path.join(root, `${name}-${count += 1}`);
/** Files under a folder: a text, or `{ leadsTo }`. */
async function put(folder, files) {
  for (const [name, what] of Object.entries(files)) {
    const file = path.join(folder, name);
    await mkdir(path.dirname(file), { recursive: true });
    await (what.leadsTo ? symlink(what.leadsTo, file) : writeFile(file, what));
  }
}
const commit = async (folder, files, message = 'one') => { await put(folder, files); git(folder, 'add', '-A'); git(folder, 'commit', '-q', '-m', message); };

/** A remote whose main branch has these files, and the clone of a person. */
async function group(files) {
  const [theirs, remote, project] = [place('theirs'), place('remote'), place('project')];
  await mkdir(theirs);
  git(theirs, 'init', '-q');
  await commit(theirs, { 'readme.md': 'x\n', ...files });
  git(root, 'clone', '-q', '--bare', theirs, remote);
  git(root, 'clone', '-q', remote, project);
  return { remote, project };
}
const inState = (name) => `${PRODUCT.folder}/${name}`;
const GOOD = json(RULES);
const MINE_ONLY = json({ ...RULES, members: [], approvers: { analysis: [{ provider: 'github', accountId: '666' }] } });
const described = createWorkbench({ env: ENV, platform: process.platform, home: HOME, files: disk, run });
const main = createMainBranchFile({ workbench: described });

test('the file is the one of the main branch of the remote, with the commit it is from', async () => {
  const { project } = await group({ [inState(TASKS)]: GOOD, [inState(TRACKER)]: MAP });
  const from = { state: 'read', branch: 'main', commit: git(project, 'rev-parse', 'origin/main'), folder: PRODUCT.folder, other: null };
  assert.deepEqual(await main.read(project, TASKS), { ...from, text: GOOD });
  assert.deepEqual(await main.read(project, TRACKER), { ...from, text: MAP });
  assert.deepEqual(taskRulesOf(await main.read(project, TASKS)).approvers, RULES.approvers.analysis);
  await assert.rejects(main.read(project, 'delivery.json'), /no such file/);
});

/** What the author of a task can do with a branch of their own, or on this computer without the remote's yes. */
const NOT_MAIN = {
  'a change in the working folder': (project) => put(project, { [inState(TASKS)]: MINE_ONLY }),
  'a commit on the main branch that was not sent': (project) => commit(project, { [inState(TASKS)]: MINE_ONLY }),
  'a branch of a task that is checked out, and sent': async (project) => { git(project, 'checkout', '-q', '-b', 'PRE-70'); await commit(project, { [inState(TASKS)]: MINE_ONLY }); git(project, 'push', '-q', '-u', 'origin', 'PRE-70'); git(project, 'fetch', '-q'); },
  'names that look like the one of the main branch': async (project) => {
    git(project, 'checkout', '-q', '-b', 'origin/main');
    await commit(project, { [inState(TASKS)]: MINE_ONLY });
    for (const name of ['origin/main', 'main', 'refs/remotes/origin/main']) git(project, 'tag', name);
  },
  'a branch of the remote that is called HEAD': async (project) => { git(project, 'checkout', '-q', '-b', 'task'); await commit(project, { [inState(TASKS)]: MINE_ONLY }); git(project, 'push', '-q', 'origin', 'task:refs/heads/HEAD'); git(project, 'fetch', '-q'); git(project, 'fetch', '-q'); },
  'a delivery file that names another main branch, and another folder of the state': (project) => put(project, { [inState('delivery.json')]: json({ schema: 'tenant.v1', forge: { defaultBranch: 'PRE-70' } }), [`${FORMER.folder}/config.json`]: '{}', [`${FORMER.folder}/${TASKS}`]: MINE_ONLY }),
  'attributes that name a filter': (project) => put(project, { '.gitattributes': '* text eol=crlf ident filter=x\n' }),
};

test('no branch, commit or name of the author of a task changes who may approve', async () => {
  for (const [what, act] of Object.entries(NOT_MAIN)) {
    const { project } = await group({ [inState(TASKS)]: GOOD });
    await act(project);
    const found = await main.read(project, TASKS);
    assert.deepEqual([found.state, found.text], ['read', GOOD], what);
  }
});

const without = (act) => async () => { const { project } = await group({ [inState(TASKS)]: GOOD }); return await act(project) ?? project; };
const withFiles = (files) => async () => (await group(files)).project;
/** What a program of a project would leave behind. */
const programs = [];
/** Each way of having no text has its own name, and none of them names an approver. */
const NOT_THERE = [
  ['no such file', 'absent', withFiles({ [inState('config.json')]: '{}' })],
  ['no folder for the state', 'absent', withFiles({})],
  ['a link in place of the file', 'link', withFiles({ 'mine.json': MINE_ONLY, [inState(TASKS)]: { leadsTo: '../mine.json' } })],
  ['a link out of the project', 'link', withFiles({ [inState(TASKS)]: { leadsTo: '/etc/hosts' } })],
  ['a link in place of the folder', 'link', withFiles({ [`else/${TASKS}`]: MINE_ONLY, [PRODUCT.folder]: { leadsTo: 'else' } })],
  ['a folder in place of the file', 'link', withFiles({ [`${inState(TASKS)}/a`]: 'x' })],
  ['too long', 'size', withFiles({ [inState(TASKS)]: 'x'.repeat(256 * 1024 + 1) })],
  ['not UTF-8', 'text', withFiles({ [inState(TASKS)]: Buffer.from([0x7b, 0xf0, 0x9f, 0x98, 0x7d]) })],
  ['a clone that does not know the main branch', 'no-main-branch', without((project) => { git(project, 'remote', 'set-head', 'origin', '--delete'); })],
  ['a main branch that was deleted', 'no-main-branch', without((project) => { git(project, 'update-ref', '-d', 'refs/remotes/origin/main'); })],
  ['a main branch that is one of this computer', 'no-main-branch', without((project) => { git(project, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/heads/main'); })],
  ['a project without a remote', 'no-main-branch', async () => { const project = place('alone'); await mkdir(project); git(project, 'init', '-q'); await commit(project, { [inState(TASKS)]: MINE_ONLY }); return project; }],
  ['a folder without git', 'no-repository', async () => { const project = place('plain'); await put(project, { [inState(TASKS)]: MINE_ONLY }); return project; }],
  ['an object that is not in this copy: nothing is asked for it', 'unreadable', without(async (project) => {
    const id = git(project, 'rev-parse', `origin/main:${inState(TASKS)}`);
    await rm(path.join(project, '.git', 'objects', id.slice(0, 2), id.slice(2)), { force: true });
    const [program, ran] = [path.join(project, 'program.sh'), path.join(project, 'ran')];
    await writeFile(program, `#!/bin/sh\necho ran >> '${ran}'\nexit 1\n`, { mode: 0o755 });
    for (const [key, value] of [['core.repositoryformatversion', '1'], ['extensions.partialClone', 'origin'], ['remote.origin.promisor', 'true'], ['remote.origin.uploadpack', program], ['core.fsmonitor', program]]) git(project, 'config', key, value);
    assert.throws(() => git(project, 'cat-file', 'blob', id));
    assert.ok(existsSync(ran), 'git alone starts the program that the project names');
    await rm(ran);
    programs.push(ran);
  })],
  ['a part of the project that looks like a repository of its own', 'unreadable', without(async (project) => {
    const planted = place('planted');
    git(root, 'clone', '-q', '--bare', project, planted);
    await cp(planted, path.join(project, 'part'), { recursive: true });
    assert.equal(git(path.join(project, 'part'), 'rev-parse', '--git-dir'), '.', 'git alone takes it for one');
    return path.join(project, 'part');
  })],
];

test('missing, a link, too long, damaged and no main branch are different answers, and nobody may approve', { skip: process.platform === 'win32' && 'links need a right there' }, async () => {
  for (const [what, state, make] of NOT_THERE) {
    const found = await main.read(await make(), TASKS);
    assert.deepEqual([found.state, found.text], [state, null], what);
    const { state: said, approvers, members } = taskRulesOf(found);
    assert.deepEqual([said, approvers, members], [state, [], null], what);
  }
  assert.deepEqual(programs.map((ran) => existsSync(ran)), [false], 'no program of the project was started');
});

test('a project that has the earlier folder is read there, and a second folder with the file is told', async () => {
  const { project } = await group({ [`${FORMER.folder}/config.json`]: '{}', [`${FORMER.folder}/${TASKS}`]: GOOD, [inState(TASKS)]: MINE_ONLY });
  const { text, folder, other } = await main.read(project, TASKS);
  assert.deepEqual([text, folder, other], [GOOD, FORMER.folder, PRODUCT.folder]);
});

test('a project that is a part of a repository has its own file', async () => {
  const { project } = await group({ [inState(TASKS)]: MINE_ONLY, [`part/${inState(TASKS)}`]: GOOD });
  assert.equal((await main.read(path.join(project, 'part'), TASKS)).text, GOOD);
});

test('the text is that of the objects as they were recorded', async () => {
  for (const what of ['', `:${PRODUCT.folder}`, `:${inState(TASKS)}`]) {
    const { project } = await group({ [inState(TASKS)]: GOOD });
    git(project, 'checkout', '-q', '-b', 'task');
    await commit(project, { [inState(TASKS)]: MINE_ONLY });
    git(project, 'replace', git(project, 'rev-parse', `origin/main${what}`), git(project, 'rev-parse', `task${what}`));
    assert.equal(git(project, 'show', `origin/main:${inState(TASKS)}`), MINE_ONLY.trim(), 'git alone gives the other one');
    assert.equal((await main.read(project, TASKS)).text, GOOD);
  }
});

test('git is started as the framework starts it, with nothing of the project and only to read', async () => {
  const { project } = await group({ [inState(TASKS)]: GOOD });
  const calls = [];
  const watching = createMainBranchFile({ workbench: { describe: async (given) => ({ ...await described.describe(given), run: (program, args, options) => { calls.push({ program, args, options }); return run(program, args, options); } }) } });
  assert.equal((await watching.read(project, TASKS)).text, GOOD);
  const safe = readFileSync(inKernel('lib/safe-git.mjs'), 'utf8');
  const [settings, variables] = [/const OVERRIDES = \[([\s\S]*?)\n\];/.exec(safe)[1].matchAll(/^ {2}'([^']+)'/gm), /const ENVIRONMENT = \{(.*)\};/.exec(safe)[1].matchAll(/(\w+): '([^']*)'/g)].map((all) => [...all].map((one) => one.slice(1)));
  assert.ok(settings.length >= 5 && variables.length >= 4 && calls.length >= 5);
  for (const { program, args, options: { env, cwd, timeoutMs } } of calls) {
    for (const [setting] of settings) assert.equal(args[args.indexOf(setting) - 1], '-c', setting);
    for (const [name, value] of [...variables, ['GIT_NO_REPLACE_OBJECTS', '1']]) assert.equal(env[name], value, name);
    assert.ok(path.isAbsolute(program) && cwd === HOME && timeoutMs > 0);
    assert.ok(['rev-parse', 'symbolic-ref', 'ls-tree', 'cat-file'].includes(args[args.indexOf(project) + 1]), args.join(' '));
  }
});

test('git that is not here, does not end or answers something else gives no text', async () => {
  const { project } = await group({ [inState(TASKS)]: GOOD });
  const having = (change) => createMainBranchFile({ workbench: { describe: async (given) => ({ ...await described.describe(given), ...change }) } }).read(project, TASKS);
  assert.equal((await having({ searchPath: '' })).state, 'no-git');
  const ended = { code: null, stdout: '', stderr: '', reason: 'timeout' };
  for (const at of ['rev-parse', 'symbolic-ref', 'ls-tree', 'cat-file']) assert.equal((await having({ run: (program, args, options) => (args.includes(at) ? ended : run(program, args, options)) })).state, 'unreadable', at);
  const other = async (program, args, options) => { const said = await run(program, args, options); return args.includes('blob') ? { ...said, stdout: said.stdout.replace('9919', '6666') } : said; };
  assert.equal((await having({ run: other })).state, 'unreadable', 'a text that is not the one with that id');
});

const NEW_MAP = MAP.replace('PRE', 'ORD');
/** A project of a person, and a writer whose dialog answers `yes` after it did `meanwhile`. `asked` is what it was given. */
async function writing(files, { yes = true, meanwhile = () => {}, ...hooks } = {}) {
  const [project, asked] = [place('written'), []];
  await mkdir(project);
  await put(project, files);
  const it = createProjectFileWriter({ askToConfirm: async (question) => { asked.push(question); await meanwhile({ project, it }); return yes; } }, hooks);
  return { project, asked, it, file: path.join(project, PRODUCT.folder, TRACKER), now: () => readFile(path.join(project, PRODUCT.folder, TRACKER), 'utf8') };
}
const say = (facts) => ({ title: ['confirm.x', facts], lines: [], button: ['confirm.x.write', {}] });
const MAPPED = { [inState(TRACKER)]: MAP };

test('what was shown is what is written, once, after a yes in the dialog that names the file', async () => {
  const { project, asked, it, file, now } = await writing(MAPPED);
  const { text: before, problem, folder, other } = await it.read(project, TRACKER);
  assert.deepEqual([before, problem, folder, other], [MAP, null, PRODUCT.folder, null]);
  const { id, ...shown } = await it.propose(project, TRACKER, { before, next: NEW_MAP });
  assert.deepEqual(shown, { outcome: 'shown', folder, other: null, ...changeOf(TRACKER, MAP, NEW_MAP).difference });
  assert.deepEqual([await now(), asked], [MAP, []], 'nothing is written or asked before');
  assert.deepEqual(await it.confirm(project, id, say), { outcome: 'written', code: null });
  assert.deepEqual([await now(), await readdir(path.dirname(file))], [NEW_MAP, [TRACKER]]);
  assert.deepEqual(asked, [say({ file, creates: false, added: 1, removed: 1 })]);
  assert.equal((await it.confirm(project, id, say)).outcome, 'not-shown', 'a second time it is not there any more');
});

test('a new file gets the folder of the state, and the one that the project has is used', async () => {
  const none = await writing({});
  const { id, creates } = await none.it.propose(none.project, TASKS, { before: null, next: GOOD });
  assert.deepEqual([creates, await none.it.confirm(none.project, id, say)], [true, { outcome: 'written', code: null }]);
  assert.equal(await readFile(path.join(none.project, inState(TASKS)), 'utf8'), GOOD);
  const earlier = await writing({ [`${FORMER.folder}/config.json`]: '{}', [inState(TRACKER)]: MAP });
  assert.deepEqual(await earlier.it.read(earlier.project, TRACKER), { text: null, problem: null, folder: FORMER.folder, other: PRODUCT.folder });
});

/** What is not written: how it is asked, what happens while the dialog is open or just before the end, and the answer. */
const LEFT = [
  ['a no', { yes: false }, 'cancelled', MAP],
  ['an answer that is not a yes', { yes: 'no' }, 'cancelled', MAP],
  ['the file changed while the dialog was open', { meanwhile: ({ project }) => put(project, { [inState(TRACKER)]: '{}' }) }, 'changed', '{}'],
  ['the file changed while the new one was written', { beforeReplacing: ({ file }) => writeFile(file, '{}') }, 'changed', '{}'],
  ['another folder keeps the state by now', { meanwhile: ({ project }) => put(project, { [`${FORMER.folder}/config.json`]: '{}' }) }, 'changed', MAP],
  ['another difference was asked for meanwhile', { meanwhile: ({ project, it }) => it.propose(project, TRACKER, { before: MAP, next: MAP.replace('PRE', 'OTHER') }) }, 'not-shown', MAP],
  ['the disk is full', { beforeReplacing: () => { throw Object.assign(new Error('no'), { code: 'ENOSPC' }); } }, 'failed', MAP, 'ENOSPC'],
  ['the system says no', { beforeReplacing: () => { throw Object.assign(new Error('no'), { code: 'EACCES' }); } }, 'no-right', MAP, 'EACCES'],
  ['another program holds it', { disk: { platform: 'win32', pause: () => {}, rename: () => { throw Object.assign(new Error('no'), { code: 'EBUSY' }); } } }, 'in-use', MAP],
];

test('nothing is written after a no, over a file that changed, or in part', async () => {
  for (const [what, how, outcome, after, code = null] of LEFT) {
    const { project, it, file, now } = await writing(MAPPED, how);
    const { id } = await it.propose(project, TRACKER, { before: MAP, next: NEW_MAP });
    assert.deepEqual(await it.confirm(project, id, say), { outcome, code }, what);
    assert.deepEqual([await now(), await readdir(path.dirname(file))], [after, [TRACKER]], what);
  }
});

test('without a difference that is still the last one shown, for this project, nobody is asked', async () => {
  const { project, asked, it, now } = await writing(MAPPED);
  assert.deepEqual(await it.propose(project, TRACKER, { before: '{}', next: NEW_MAP }), { outcome: 'changed' }, 'it was made from another text');
  assert.deepEqual(await it.propose(project, TRACKER, { before: MAP, next: MAP }), { outcome: 'nothing' });
  assert.deepEqual(await it.propose(project, TRACKER, { before: MAP, next: '[]\n' }), { outcome: 'wrong', problems: changeOf(TRACKER, MAP, '[]\n').problems });
  assert.equal((await it.propose(project, TRACKER, { before: MAP, next: json({ a: 'x'.repeat(256 * 1024) }) })).problems[0].code, 'size');
  for (const id of [undefined, null, 0, 1]) assert.equal((await it.confirm(project, id, say)).outcome, 'not-shown');
  const { id } = await it.propose(project, TRACKER, { before: MAP, next: NEW_MAP });
  assert.equal((await it.confirm(root, id, say)).outcome, 'not-shown');
  await put(project, { [inState(TRACKER)]: '{}' });
  assert.equal((await it.confirm(project, id, say)).outcome, 'changed', 'and a file that changed already needs no question');
  assert.deepEqual([asked, await now()], [[], '{}']);
  await assert.rejects(it.read(project, 'delivery.json'), /no such file/);
  await assert.rejects(it.propose(project, '../x', { before: null, next: MAP }), /no such file/);
});

test('a link is neither read nor written, and what cannot be read has a name', { skip: process.platform === 'win32' && 'links need a right there' }, async () => {
  const outside = place('outside');
  await put(outside, { [TRACKER]: MAP });
  for (const [what, files, problem] of [
    ['a link out of the project', { [inState(TRACKER)]: { leadsTo: path.join(outside, TRACKER) } }, 'link'],
    ['a link to nothing', { [inState(TRACKER)]: { leadsTo: path.join(outside, 'none') } }, 'link'],
    ['a folder that is a link', { [PRODUCT.folder]: { leadsTo: outside } }, 'link'],
    ['a folder with the name of the file', { [`${inState(TRACKER)}/x`]: '' }, 'link'],
    ['too long', { [inState(TRACKER)]: 'x'.repeat(256 * 1024 + 1) }, 'size'],
    ['not UTF-8', { [inState(TRACKER)]: Buffer.from([0xff]) }, 'text'],
  ]) {
    const { project, it } = await writing(files);
    assert.deepEqual([(await it.read(project, TRACKER)).text, (await it.read(project, TRACKER)).problem], [null, problem], what);
    for (const before of [null, MAP]) assert.deepEqual(await it.propose(project, TRACKER, { before, next: NEW_MAP }), { outcome: 'unreadable', problem }, what);
  }
  assert.deepEqual([await readdir(outside), await readFile(path.join(outside, TRACKER), 'utf8')], [[TRACKER], MAP]);
  const { it } = await writing({});
  assert.equal((await it.read(path.join(root, 'nothing'), TRACKER)).problem, 'gone');
  const swapped = await writing(MAPPED, { meanwhile: async ({ project }) => { await rm(path.join(project, PRODUCT.folder), { recursive: true }); await symlink(outside, path.join(project, PRODUCT.folder)); } });
  const { id } = await swapped.it.propose(swapped.project, TRACKER, { before: MAP, next: NEW_MAP });
  assert.equal((await swapped.it.confirm(swapped.project, id, say)).outcome, 'changed', 'a folder that became a link while the dialog was open');
  assert.equal(await readFile(path.join(outside, TRACKER), 'utf8'), MAP);
});
