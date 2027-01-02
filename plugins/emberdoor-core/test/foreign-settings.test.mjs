/**
 * Every way in which the settings of a repository can name a program, against everything of Emberdoor that runs by
 * itself: each hook that a plugin registers, and `emberdoor doctor`. And against the commands of `emberdoor delivery` that
 * read this clone; the ones that go to the remote are in git-settings.test.mjs of that plugin. A way that only one script
 * can meet names that script. Nothing may start one of those programs.
 *
 * The program only writes to the file that EMBERDOOR_TEST_MARK names, another one for each run, so the runs go side by
 * side and the answer says which of them started it. Plain git comes first as a control: where this git does not start
 * the program the row is skipped. A hook registered later is in the table by itself.
 *
 * Emberdoor gives up on a git that does not answer in time. Such a run started nothing, and says nothing about what git
 * would have done: it is not measured. It is tried once more with nothing beside it, and a row where git is late again
 * fails as "not measured", never as "started".
 */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn, spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { correctionKey } from '../lib/corrections.mjs';
import { LOADED, NOT_MEASURED } from './helpers/late-git.mjs';
import { SUPPORTED_AI_AGENT } from './runtime-fixture.mjs';
import { ANALYSIS_EN } from './task-playbook-fixtures.mjs';
import { tenant } from '../../emberdoor-delivery/test/fixtures/project.mjs';

const PLUGINS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const posix = (p) => p.replaceAll('\\', '/');
const BASE = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-foreign-')));
after(() => fs.rmSync(BASE, { recursive: true, force: true, maxRetries: 5 }));
const HOME = path.join(BASE, 'home');
const PROGRAM = posix(path.join(BASE, 'program.sh'));
const environment = (mark) => ({
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_|^CLAUDE_|^EMBERDOOR_/i.test(k))),
  HOME, USERPROFILE: HOME, XDG_CONFIG_HOME: HOME, AI_AGENT: SUPPORTED_AI_AGENT, EMBERDOOR_TEST_MARK: posix(mark),
});
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'maintenance.auto=false', '-c', 'gc.auto=0', ...args], { cwd, encoding: 'utf8', env: environment(path.join(BASE, 'unused')), stdio: ['ignore', 'pipe', 'ignore'] }).trim();

const SAID = 'From now on, always use pnpm instead of npm.';
const FACT = '.emberdoor/memory/facts/fact-0001.md';
const TEMPLATE = path.join(BASE, 'template');

/** A project with two commits, a submodule, another one where a fact would be, and a rule that was refused. */
function makeTemplate() {
  const at = (...p) => path.join(TEMPLATE, ...p);
  fs.mkdirSync(at('sub'), { recursive: true });
  fs.mkdirSync(at(FACT), { recursive: true });
  for (const dir of [TEMPLATE, at('sub'), at(FACT)]) git(dir, 'init', '-q', '-b', 'main');
  fs.writeFileSync(at('.gitattributes'), Buffer.from('a.txt filter=x diff=x merge=x\nb.txt filter=a\xffb merge=a\xffb\n', 'latin1'));
  fs.writeFileSync(at('.emberdoor', 'config.json'), '{}');
  fs.writeFileSync(at('.emberdoor', 'delivery.json'), JSON.stringify(tenant()));
  fs.writeFileSync(at('.emberdoor', 'memory', 'learned.jsonl'), `${JSON.stringify({ words: createHash('sha256').update(correctionKey(SAID)).digest('hex'), fact: 'fact-0001' })}\n`);
  for (const text of ['one\n', 'two\n']) {
    for (const f of ['a.txt', 'b.txt', 'sub/c.txt', `${FACT}/c.txt`]) fs.writeFileSync(at(f), text);
    for (const dir of [at('sub'), at(FACT)]) {
      fs.writeFileSync(path.join(dir, '.gitattributes'), 'c.txt filter=y diff=y\n');
      git(dir, 'add', '-A');
      git(dir, 'commit', '-q', '-m', text.trim());
    }
    git(TEMPLATE, 'add', '-A');
    git(TEMPLATE, 'commit', '-q', '-m', text.trim());
  }
  git(TEMPLATE, 'checkout', '-q', '-b', 'side', 'HEAD^');
  for (const f of ['a.txt', 'b.txt']) fs.writeFileSync(at(f), 'three\n');
  git(TEMPLATE, 'commit', '-q', '-a', '-m', 'side');
  git(TEMPLATE, 'checkout', '-q', 'main');
  // What the delivery commands take for the record: two commits that hold files only, the second changes what the first wrote.
  const folder = at('sub');
  const record = ['HEAD^', 'HEAD'].reduce((parent, commit) => git(folder, 'commit-tree', `${commit}^{tree}`, '-m', 'record', ...(parent ? ['-p', parent] : [])), null);
  git(TEMPLATE, 'fetch', '-q', '--no-tags', './sub', `+${record}:refs/emberdoor/delivery`);
}

const config = (dir, text) => fs.appendFileSync(path.join(dir, '.git', 'config'), Buffer.from(`\n${text}\n`, 'latin1'));
const filter = (name, key) => `[filter "${name}"]\n\t${key} = ${PROGRAM}\n\trequired = true`;
const hook = (name, event) => `[hook "${name}"]\n\tcommand = ${PROGRAM}\n\tevent = ${event}`;
const inSubmodule = (text) => (root) => { config(root, '[diff]\n\tsubmodule = diff'); config(path.join(root, FACT), text); };
const inHooks = (dir) => { fs.mkdirSync(dir, { recursive: true }); fs.copyFileSync(PROGRAM, path.join(dir, 'post-index-change')); };
function signed(root) {
  const [head, ...body] = git(root, 'cat-file', 'commit', 'HEAD').split('\n\n');
  const file = path.join(BASE, `${path.basename(root)}-commit`);
  fs.writeFileSync(file, `${head}\ngpgsig -----BEGIN PGP SIGNATURE-----\n \n x\n -----END PGP SIGNATURE-----\n\n${body.join('\n\n')}\n`);
  git(root, 'update-ref', 'HEAD', git(root, 'hash-object', '-t', 'commit', '-w', file));
  config(root, `[gpg]\n\tprogram = ${PROGRAM}`);
}
/** A partial clone where the last commit is missing: git asks the remote for it. */
function incomplete(root, remote) {
  const id = git(root, 'rev-parse', 'HEAD');
  const file = path.join(root, '.git', 'objects', id.slice(0, 2), id.slice(2));
  fs.chmodSync(file, 0o644);
  fs.rmSync(file);
  config(root, `[core]\n\trepositoryformatversion = 1\n[extensions]\n\tpartialClone = origin\n[remote "origin"]\n\tpromisor = true\n\t${remote}`);
}

/** The analysis of a task with a merge in its history, in which both sides changed it: three versions on the branch. */
function mergedAnalysis(root) {
  fs.mkdirSync(path.join(root, 'docs/tasks/PRE-70'), { recursive: true });
  fs.appendFileSync(path.join(root, '.gitattributes'), '*.md merge=x\n');
  const commit = (goal, ...parents) => {
    fs.writeFileSync(path.join(root, 'docs/tasks/PRE-70/analysis.md'), ANALYSIS_EN.replace('without calling the shop', goal));
    git(root, 'add', 'docs', '.gitattributes');
    return git(root, 'commit-tree', git(root, 'write-tree'), '-m', goal, ...parents.flatMap((id) => ['-p', id]));
  };
  const first = commit('by phone', git(root, 'rev-parse', 'HEAD'));
  const [ours, theirs] = [commit('on the page', first), commit('in the app', first)];
  git(root, 'update-ref', 'refs/heads/analysis/PRE-70', commit('on the page and in the app', ours, theirs));
  git(root, 'symbolic-ref', 'HEAD', 'refs/heads/analysis/PRE-70');
}

const PROOFS = { name: 'develop-task proofs', args: [path.join(PLUGINS, 'emberdoor-core', 'skills', 'develop-task', 'scripts', 'proofs.mjs'), 'PRE-70'] };

const STATUS = ['status', '--porcelain'];
const MERGE = ['merge-tree', '--write-tree', 'main', 'side'];
const HISTORY = ['log', '-p', '--no-ext-diff', '--no-textconv', '--', FACT];
/** name, the command of plain git that starts the program, what the repository holds, and for a script that is not in EVERYTHING: it, and what it says when it did ask git. */
const WAYS = [
  ['filter clean', STATUS, (r) => config(r, filter('x', 'clean'))],
  ['filter process', STATUS, (r) => config(r, filter('x', 'process'))],
  ['filter in capitals', STATUS, (r) => config(r, `[FILTER "x"]\n\tCLEAN = ${PROGRAM}`)],
  ['filter with a name that is not UTF-8', STATUS, (r) => config(r, filter('a\xffb', 'clean'))],
  ['filter process with a name that is not UTF-8', STATUS, (r) => config(r, filter('a\xffb', 'process'))],
  ['filter in an included file', STATUS, (r) => { fs.writeFileSync(path.join(r, 'more.cfg'), filter('x', 'clean')); config(r, '[include]\n\tpath = ../more.cfg'); }],
  ['filter included on a condition', STATUS, (r) => { fs.writeFileSync(path.join(r, 'more.cfg'), filter('x', 'clean')); config(r, '[includeIf "onbranch:main"]\n\tpath = ../more.cfg'); }],
  ['filter in config.worktree', STATUS, (r) => { config(r, '[extensions]\n\tworktreeConfig = true'); fs.writeFileSync(path.join(r, '.git', 'config.worktree'), filter('x', 'clean')); }],
  ['filter of a submodule', STATUS, (r) => config(path.join(r, 'sub'), filter('y', 'clean'))],
  ['hook in the settings', STATUS, (r) => config(r, hook('x', 'post-index-change'))],
  ['hook in the settings with a name that is not UTF-8', STATUS, (r) => config(r, hook('\xff', 'post-index-change'))],
  ['hook in the settings on a name that is written', ['update-ref', 'refs/heads/new', 'HEAD'], (r) => config(r, hook('x', 'reference-transaction'))],
  ['core.hooksPath', STATUS, (r) => { inHooks(path.join(r, 'tools')); config(r, '[core]\n\thooksPath = tools'); }],
  ['.git/hooks', STATUS, (r) => inHooks(path.join(r, '.git', 'hooks'))],
  ['core.fsmonitor', STATUS, (r) => config(r, `[core]\n\tfsmonitor = ${PROGRAM}`)],
  ['merge program', MERGE, (r) => config(r, `[merge "x"]\n\tdriver = ${PROGRAM}`)],
  ['merge program with a name that is not UTF-8', MERGE, (r) => config(r, `[merge "a\xffb"]\n\tdriver = ${PROGRAM}`)],
  ['diff textconv', ['log', '-p'], (r) => config(r, `[diff "x"]\n\ttextconv = ${PROGRAM}`)],
  ['diff command', ['diff', 'HEAD^'], (r) => config(r, `[diff "x"]\n\tcommand = ${PROGRAM}`)],
  ['diff.external', ['diff', 'HEAD^'], (r) => config(r, `[diff]\n\texternal = ${PROGRAM}`)],
  ['diff.external of a submodule', HISTORY, inSubmodule(`[diff]\n\texternal = ${PROGRAM}`)],
  ['diff command of a submodule', HISTORY, inSubmodule(`[diff "y"]\n\tcommand = ${PROGRAM}`)],
  ['diff textconv of a submodule', HISTORY, inSubmodule(`[diff "y"]\n\ttextconv = ${PROGRAM}`)],
  ['gpg.program, asked by log.showSignature', ['log', '-1'], (r) => { signed(r); config(r, '[log]\n\tshowSignature = true'); }],
  ['gpg.program, asked by format.pretty', ['log', '-1'], (r) => { signed(r); config(r, '[format]\n\tpretty = %G?'); }],
  ['remote of a partial clone', ['log', '-1'], (r) => incomplete(r, `url = ${posix(r)}\n\tuploadpack = ${PROGRAM}`)],
  ['core.sshCommand of a partial clone', ['log', '-1'], (r) => { incomplete(r, 'url = ssh://example.invalid/r'); config(r, `[core]\n\tsshCommand = ${PROGRAM}`); }],
  ['merge program, asked by log.diffMerges', ['log', '-m', '--first-parent', '--raw', '--format='], (r) => { mergedAnalysis(r); config(r, `[log]\n\tdiffMerges = remerge\n[merge "x"]\n\tdriver = ${PROGRAM}`); }, { only: PROOFS, says: /"version": 3\b/ }],
];

/** One line of a transcript, and a turn that edited a file and then only said so. */
const line = (role, content) => JSON.stringify({ type: role, timestamp: '2026-12-08T10:00:00.000Z', message: { role, content } });
const turn = (root) => `${[
  line('user', 'Change the file'),
  line('assistant', [{ type: 'tool_use', id: 'tu-1', name: 'Edit', input: { file_path: path.join(root, 'a.txt') } }]),
  line('user', [{ type: 'tool_result', tool_use_id: 'tu-1', is_error: false, content: 'ok' }]),
].join('\n')}\n`;

/** Each hook that a plugin registers, once for each event; of a matcher the first tool it names. */
const HOOKS = fs.readdirSync(PLUGINS).filter((p) => fs.existsSync(path.join(PLUGINS, p, 'hooks', 'hooks.json'))).flatMap((plugin) => {
  const file = path.join(PLUGINS, plugin, 'hooks', 'hooks.json');
  const found = Object.entries(JSON.parse(fs.readFileSync(file, 'utf8')).hooks).flatMap(([event, entries]) => entries.flatMap(({ matcher = '', hooks }) => hooks.map((h) => {
    const script = /([\w-]+\.mjs)/.exec([...(h.args ?? []), h.command].join(' '))[1];
    return { name: `${event} ${script}`, event, tool: matcher.split('|')[0].replace('mcp__.*', 'mcp__mail__send'), args: [path.join(PLUGINS, plugin, 'hooks', script)] };
  })));
  return [...new Map(found.map((h) => [h.name, h])).values()];
});
const DOCTOR = { name: 'doctor', args: [path.join(PLUGINS, 'emberdoor-core', 'bin', 'emberdoor.mjs'), 'doctor'] };

const DELIVERY = [['status'], ['why', 'ORD-142'], ['verify-ledger'], ['check']].map((args) => ({ name: `delivery ${args[0]}`, args: [DOCTOR.args[0], 'delivery', ...args] }));
const EVERYTHING = [...HOOKS, DOCTOR, ...DELIVERY];

const inputOf = ({ event, tool, name }, root) => JSON.stringify({
  cwd: root, session_id: createHash('sha256').update(name).digest('hex').slice(0, 12), hook_event_name: event, source: 'startup', prompt: SAID, tool_name: tool,
  tool_input: { command: 'git status', file_path: path.join(root, 'a.txt'), content: 'text', old_string: 'two', new_string: 'text', prompt: 'x', subagent_type: 'x' },
  tool_response: { stdout: 'ok' }, agent_id: 'agent-1', agent_type: 'x', last_assistant_message: 'I changed the file.', agent_transcript_path: `${root}.jsonl`, transcript_path: `${root}.jsonl`,
});

function run(one, root) {
  const mark = `${root}-${createHash('sha256').update(one.name).digest('hex').slice(0, 12)}`;
  return new Promise((resolve, reject) => {
    fs.rmSync(`${mark}.late`, { force: true });
    const child = spawn(process.execPath, one.args, { cwd: root, env: { ...environment(mark), EMBERDOOR_TEST_LATE: `${mark}.late`, NODE_OPTIONS: LOADED }, stdio: ['pipe', 'pipe', 'pipe'] });
    const out = [];
    for (const s of [child.stdout, child.stderr]) s.on('data', (d) => out.push(d));
    child.stdin.on('error', () => {}); // a hook may end before it reads all
    child.on('error', reject);
    child.on('close', (code) => resolve({ name: one.name, code, out: Buffer.concat(out).toString('utf8'), started: fs.existsSync(mark), late: fs.existsSync(`${mark}.late`) }));
    child.stdin.end(one.event ? inputOf(one, root) : '');
  });
}

/** So many at once: other test files run beside this one, and each git here has to answer in time. */
const AT_ONCE = Math.max(2, Math.min(4, Math.floor(os.availableParallelism() / 2)));
async function runAll(list, root) {
  const waiting = [...list];
  const answers = [];
  const worker = async () => { for (let one = waiting.shift(); one; one = waiting.shift()) answers.push(await run(one, root)); };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  // Once more, alone. A program that the first run started has left its mark, which stays.
  for (const [i, { name, late }] of answers.entries()) if (late) answers[i] = await run(list.find((one) => one.name === name), root);
  return answers;
}
/** Two different answers: a program was started, and git was too late to say. */
function nothingStarted(answers) {
  const names = (kind) => answers.filter((a) => a[kind]).map((a) => a.name).sort();
  assert.deepEqual(names('started'), [], 'started a program that the repository names');
  assert.deepEqual(names('late'), [], NOT_MEASURED);
}

const receipts = (root) => {
  const dir = path.join(root, '.emberdoor', 'scratch', 'receipts');
  return fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))) : [];
};

describe('what runs by itself starts no program that the settings of a repository name', () => {
  before(() => {
    fs.mkdirSync(HOME);
    fs.writeFileSync(PROGRAM, '#!/bin/sh\necho ran >> "$EMBERDOOR_TEST_MARK"\nexit 1\n', { mode: 0o755 });
    makeTemplate();
  });
  const copy = (i) => {
    const root = path.join(BASE, `way-${i}`);
    fs.cpSync(TEMPLATE, root, { recursive: true });
    fs.writeFileSync(`${root}.jsonl`, turn(root));
    return root;
  };
  /** git reads a file again when its date differs from the one in the index. */
  const touch = (root) => { for (const f of ['a.txt', 'b.txt', 'sub/c.txt']) fs.utimesSync(path.join(root, f), new Date(1e12), new Date(1e12)); };

  test('the runs do reach git: a receipt at the end of a turn, and the history in doctor', async () => {
    const root = copy('none');
    fs.writeFileSync(path.join(root, 'a.txt'), 'changed\n');
    const answers = await runAll(EVERYTHING, root);
    assert.ok(HOOKS.length >= 20, `${HOOKS.length} hooks`);
    nothingStarted(answers);
    const head = git(root, 'rev-parse', 'HEAD');
    const made = receipts(root).map((r) => [r.git.commit, r.git.changedFiles.includes('a.txt')]);
    assert.deepEqual(made, [[head, true], [head, true]], 'of Stop and of SubagentStop, with what git status says');
    assert.match(answers.find((a) => a.name === 'doctor').out, /learned\.jsonl/, 'doctor looked for the refused rule');
    assert.match(answers.find((a) => a.name === 'delivery verify-ledger').out, /changed or removed after it was written, by commit/, 'the history of the record was read');
  });

  for (const [i, [name, control, prepare, { only, says } = {}]] of WAYS.entries()) {
    test(name, async (t) => {
      const [plain, root] = [copy(`${i}-plain`), copy(i)];
      for (const one of [plain, root]) { prepare(one); touch(one); }
      const mark = `${plain}-mark`;
      spawnSync('git', control, { cwd: plain, env: environment(mark), stdio: 'ignore' });
      if (!fs.existsSync(mark)) return t.skip('this git does not start it');
      const answers = await runAll(only ? [only] : EVERYTHING, root);
      nothingStarted(answers);
      if (says) assert.match(answers[0].out, says);
    });
  }
});
