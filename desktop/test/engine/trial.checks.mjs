/** The program of the trial X2 (scripts/engine-trial.mjs), with the stand-in: that a person who starts it learns what they need. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as files from '../../src/computer/files.mjs';
import { spawnAlone } from '../../src/computer/run.mjs';
import { MOST_USD, PARTS, shownBy, trial } from '../../scripts/engine-trial.mjs';
import { HERE, inKernel } from '../repository.mjs';
import { first, result } from './claude-bench.mjs';

const KERNEL = path.resolve(fileURLToPath(inKernel('')));
const STAND_IN = fileURLToPath(new URL('./claude.mjs', import.meta.url));
const SCRIPT = fileURLToPath(new URL('../../scripts/engine-trial.mjs', import.meta.url));
const UNIX = process.platform === 'win32' && 'the program that stands for Claude Code is a script of a shell';
const agent = { say: { type: 'system', subtype: 'task_started', task_id: 't1', tool_use_id: 'c1', subagent_type: 'emberdoor-pmo:requirements-analyst', task_type: 'local_agent' } };

/** One part, with a computer on which the only `claude` is a script that says that somebody is signed in. */
async function play(t, part, work, { installPath = KERNEL, answers = [], scope = 'user' } = {}) {
  const own = await realpath(await mkdtemp(path.join(os.tmpdir(), 'engine-play-')));
  const [bin, scenario] = [path.join(own, 'bin'), path.join(own, 'scenario.json')];
  await mkdir(bin);
  await writeFile(path.join(bin, 'claude'), '#!/bin/sh\n[ "$*" = "auth status" ]\n');
  await chmod(path.join(bin, 'claude'), 0o755);
  await writeFile(scenario, JSON.stringify({ seen: path.join(own, 'seen.jsonl'), first: [first({ slash_commands: [`${HERE.plugin}:analyse-task`] })], work }));
  const list = [HERE.plugin, 'emberdoor-pmo'].map((name) => ({ id: `${name}@${HERE.marketplace}`, version: '0.3.6', scope, enabled: true, installPath }));
  const describe = async () => ({
    env: { HOME: own, PATH: process.env.PATH }, home: own, platform: process.platform, searchPath: [bin, path.dirname(process.execPath), process.env.PATH].join(path.delimiter), pluginsDirectory: path.dirname(KERNEL),
    run: async (_program, args) => ({ code: 0, reason: null, stdout: args[0] === '--version' ? '24.1.358' : JSON.stringify(list) }),
    files: { ...files, isFile: async (file) => (path.basename(file).startsWith('claude') ? file === path.join(bin, 'claude') : files.isFile(file)) },
  });
  const said = [];
  const started = [];
  const home = await trial({ part, describe, firstMs: 2_000, ask: async () => answers.shift() ?? 'no', say: (one) => said.push(JSON.parse(JSON.stringify(one))), start: (file, args, options) => { started.push(args); return spawnAlone(process.execPath, [STAND_IN, scenario, ...args], options); } });
  t.after(() => Promise.all([own, home].filter(Boolean).map((folder) => rm(folder, { recursive: true, force: true, maxRetries: 5 }))));
  return { home, said, started, last: said.at(-1), seen: async () => (await readFile(path.join(own, 'seen.jsonl'), 'utf8')).split('\n').filter(Boolean).map((line) => JSON.parse(line)) };
}

test('by itself the trial starts nothing, and says what each part may cost', () => {
  for (const args of [[], ['asks'], ['nothing', '--start']]) {
    const text = execFileSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
    for (const part of Object.keys(PARTS)) assert.match(text, new RegExp(`^${part}`, 'm'));
    assert.match(text, /Nothing was started/);
    assert.match(text, new RegExp(`${MOST_USD} USD at most`));
  }
});

test('the first part gives the program no work at all', { skip: UNIX }, async (t) => {
  const { said, last, seen } = await play(t, 'first', []);
  assert.deepEqual([said[0], last.mode, last.listsSkill], [{ firstMessageWithoutInput: true, firstMessageAfterTheFacts: null }, 'default', true]);
  assert.equal((await seen()).some(({ given }) => given), false);
});

test('a phase with the questions off names what was refused, has a limit of cost, and says where the lines are kept', { skip: UNIX }, async (t) => {
  const { last, started, said, seen } = await play(t, 'closed', [agent, result({ permission_denials: [{ tool_name: 'Bash' }, { tool_name: 'Bash' }, { tool_name: 'Write' }] }), { leave: true }]);
  assert.deepEqual([last.refused, last.workers, last.namesTheRunOfAWorker], [['Bash', 'Write'], 1, false]);
  assert.deepEqual([started[0].includes('--permission-prompts'), started[0][started[0].indexOf('--max-budget-usd') + 1]], [true, String(MOST_USD)]);
  assert.ok(said.some(({ event }) => event === 'run-ended'));
  assert.match(await readFile(last.said, 'utf8'), /"init"/);
  assert.ok((await seen()).some(({ given }) => given?.message.content === `/${HERE.plugin}:analyse-task draft`));
});

test('a question comes to the person: one yes goes back, and one no', { skip: UNIX }, async (t) => {
  const ask = (id, command) => ({ tool: { tool_name: 'Bash', input: { command }, tool_use_id: id } });
  const { said, started } = await play(t, 'asks', [ask('c1', 'node begin.mjs'), ask('c2', 'rm all'), result(), { leave: true }], { answers: ['yes', 'no'] });
  assert.deepEqual(said.filter(({ question }) => question).map(({ whole, tool, lines }) => [whole, tool, lines[0].text]), [[true, 'Bash', 'node begin.mjs'], [true, 'Bash', 'rm all']]);
  assert.deepEqual(said.filter(({ answer }) => answer).map(({ answer, allow }) => [answer, allow]), [['taken', true], ['taken', false]]);
  assert.ok(started[0].includes('--permission-prompt-tool'));
});

test('a stop says how long it took, and a plugin without the skill starts nothing', { skip: UNIX }, async (t) => {
  const { said } = await play(t, 'stop', [agent, { wait: 60_000 }]);
  const stop = said.find((one) => one.stop);
  assert.deepEqual([stop.stop, stop.afterMs < 9_000], ['stopped', true]);
  const old = await play(t, 'closed', [], { installPath: path.join(KERNEL, 'lib') });
  assert.deepEqual([old.home, old.started, /Update it first/.test(old.last.stopped.join())], [null, [], true]);
  const elsewhere = await play(t, 'closed', [], { scope: 'local' });
  assert.deepEqual([elsewhere.home, elsewhere.started, elsewhere.last.stopped.length], [null, [], 2]);
});

test('lines that are no JSON or have nothing of it show nothing, and never something else', () => {
  assert.deepEqual(shownBy('x\n{}\n'), { version: null, mode: null, listsSkill: null, workers: 0, namesTheRunOfAWorker: null, refused: [] });
});
