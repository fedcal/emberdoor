/** The program of the trial X2 (scripts/engine-trial.mjs), with the stand-in: that a person who starts it learns what they need. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { chmod, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as files from '../../src/computer/files.mjs';
import { spawnAlone } from '../../src/computer/run.mjs';
import { askedToEnd, MOST_USD, PARTS, readArguments, shownBy, trial } from '../../scripts/engine-trial.mjs';
import { HERE, inKernel } from '../repository.mjs';
import { first, isThere, result } from './claude-bench.mjs';

const KERNEL = path.resolve(fileURLToPath(inKernel('')));
const STAND_IN = fileURLToPath(new URL('./claude.mjs', import.meta.url));
const SCRIPT = fileURLToPath(new URL('../../scripts/engine-trial.mjs', import.meta.url));
const UNIX = process.platform === 'win32' && 'the program that stands for Claude Code is a script of a shell';
/** Node.js and Claude Code are asked with the same word here, so both answer with a version that is new enough for either. */
const VERSION = '24.1.358';
const agent = { say: { type: 'system', subtype: 'task_started', task_id: 't1', tool_use_id: 'c1', subagent_type: 'emberdoor-pmo:requirements-analyst', task_type: 'local_agent' } };

/** One part, with a computer on which the only `claude` is a script that says that somebody is signed in. */
async function play(t, part, work, { installPath = KERNEL, answers = [], scope = 'user', on = () => {}, opening = [], deaf, ...more } = {}) {
  const own = await realpath(await mkdtemp(path.join(os.tmpdir(), 'engine-play-')));
  const [bin, scenario] = [path.join(own, 'bin'), path.join(own, 'scenario.json')];
  await mkdir(bin);
  await writeFile(path.join(bin, 'claude'), '#!/bin/sh\n[ "$*" = "auth status" ]\n');
  await chmod(path.join(bin, 'claude'), 0o755);
  await writeFile(scenario, JSON.stringify({ seen: path.join(own, 'seen.jsonl'), deaf, first: [...opening, first({ claude_code_version: VERSION, slash_commands: [`${HERE.plugin}:analyse-task`] })], work }));
  const list = [HERE.plugin, 'emberdoor-pmo'].map((name) => ({ id: `${name}@${HERE.marketplace}`, version: '0.3.6', scope, enabled: true, installPath }));
  const describe = async () => ({
    env: { HOME: own, PATH: process.env.PATH }, home: own, platform: process.platform, searchPath: [bin, path.dirname(process.execPath), process.env.PATH].join(path.delimiter), pluginsDirectory: path.dirname(KERNEL),
    run: async (_program, args) => ({ code: 0, reason: null, stdout: args[0] === '--version' ? VERSION : JSON.stringify(list) }),
    files: { ...files, isFile: async (file) => (path.basename(file).startsWith('claude') ? file === path.join(bin, 'claude') : files.isFile(file)) },
  });
  const said = [];
  const [started, pids] = [[], []];
  const home = await trial({
    part, describe, firstMs: 2_000, ask: async () => answers.shift() ?? 'no', say: (one) => { said.push(JSON.parse(JSON.stringify(one))); on(one); }, ...more,
    start: (file, args, options) => { started.push(args); const child = spawnAlone(process.execPath, [STAND_IN, scenario, ...args], options); pids.push(child.pid); return child; },
  });
  t.after(() => Promise.all([own, home].filter(Boolean).map((folder) => rm(folder, { recursive: true, force: true, maxRetries: 5 }))));
  return { home, said, started, pids, last: said.at(-1), seen: async () => (await readFile(path.join(own, 'seen.jsonl'), 'utf8')).split('\n').filter(Boolean).map((line) => JSON.parse(line)) };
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

test('who ends the trial ends the program too, and is told whether it is gone', { skip: UNIX, timeout: 60_000 }, async (t) => {
  const NOT_YET = [{ wait: 60_000 }];
  for (const [part, opening, work, when] of [['closed', [], [agent, ...NOT_YET], ({ event }) => event === 'worker-started'], ['asks', [], [{ tool: { tool_name: 'Bash', input: { command: 'x' }, tool_use_id: 'c1' } }, ...NOT_YET], ({ question }) => question !== undefined], ['closed', NOT_YET, [], 'started'], ['first', NOT_YET, [], 'started']]) {
    const ends = new AbortController();
    const end = () => ends.abort();
    if (when === 'started') setTimeout(end, 1_500);
    const { pids, said } = await play(t, part, work, { opening, signal: ends.signal, firstMs: 20_000, on: (one) => { if (when !== 'started' && when(one)) end(); }, ask: () => new Promise(() => {}) });
    assert.deepEqual([pids.length, pids.map(isThere)], [1, [false]], part);
    assert.ok(said.some(({ ended }) => ended === 'Nothing of it is left.'), part);
  }
  const before = await play(t, 'closed', [], { signal: AbortSignal.abort() });
  assert.deepEqual([before.home, before.started], [null, []]);
});

test('a program that ignores the first signals in the part without work is ended by force', { skip: UNIX, timeout: 60_000 }, async (t) => {
  const { pids } = await play(t, 'first', [], { deaf: ['SIGINT', 'SIGTERM'], firstMs: 300 });
  assert.deepEqual(pids.map(isThere), [false]);
});

test('every way to end the script ends the trial, once, and a closed terminal only when it is asked something', () => {
  for (const [part, from, name, isEnd] of [['closed', 'process', 'SIGINT', true], ['closed', 'process', 'SIGTERM', true], ['closed', 'process', 'SIGHUP', true], ['closed', 'terminal', 'SIGINT', true], ['asks', 'terminal', 'close', true], ['closed', 'terminal', 'close', false]]) {
    const given = { process: new EventEmitter(), terminal: new EventEmitter() };
    const signal = askedToEnd({ part, ...given });
    assert.equal(signal.aborted, false);
    given[from].emit(name);
    given[from].emit(name);
    assert.equal(signal.aborted, isEnd, `${part} ${from} ${name}`);
  }
});

test('to go on with a run it needs one project and one run of it, and never starts a new one instead', { skip: UNIX }, async (t) => {
  const run = randomUUID();
  assert.deepEqual(readArguments(['asks', '--start', '--resume', '/x', run]), { part: 'asks', home: '/x', resume: run });
  assert.deepEqual(readArguments(['asks', '--start']), { part: 'asks', home: null, resume: null });
  for (const wrong of [['asks', '--start', '--resume'], ['asks', '--start', '--resume', '/x'], ['asks', '--start', '--resume', run], ['asks', '--start', '--resume', '/x', 'last'], ['asks', '--start', '--resume', '/x', run, run], ['first', '--start', '--resume', '/x', run], ['asks', '--start', '/x'], ['asks', '--start', 'closed'], ['asks', '--strat']]) {
    assert.equal(typeof readArguments(wrong).problem, 'string', wrong.join(' '));
  }
  const { home } = await play(t, 'closed', [result(), { leave: true }]);
  const [own] = JSON.parse(await readFile(path.join(home, 'runs.json'), 'utf8'));
  for (const given of [{ home, resume: run }, { home: undefined, resume: own }, { home: null, resume: own }, { home: path.join(home, 'work'), resume: own }]) {
    const it = await play(t, 'closed', [result(), { leave: true }], given);
    assert.deepEqual([it.home, it.started, typeof it.last.stopped[0]], [null, [], 'string']);
  }
  const again = await play(t, 'closed', [result(), { leave: true }], { home, resume: own });
  assert.equal(again.started[0][again.started[0].indexOf('--resume') + 1], own);
  assert.ok(again.said.some(({ resumes }) => /2 USD of its own/.test(resumes ?? '')));
});

test('lines that are no JSON or have nothing of it show nothing, and never something else', () => {
  assert.deepEqual(shownBy('x\n{}\n'), { version: null, mode: null, listsSkill: null, workers: 0, namesTheRunOfAWorker: null, refused: [] });
});
