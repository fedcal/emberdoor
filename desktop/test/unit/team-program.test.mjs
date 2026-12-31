/**
 * The caller of the program that says who a task needs (src/computer/engine/team-program.mjs), up to its answer. The
 * program is found inside the folder of the plugins, as on a real computer; what Claude Code says of it is written here.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as realFiles from '../../src/computer/files.mjs';
import { createTeamProgram } from '../../src/computer/engine/team-program.mjs';
import { PRODUCT } from '../../src/core/identity.mjs';

const PLUGINS = realpathSync(fileURLToPath(new URL('../../../plugins', import.meta.url)));
const PROGRAM = path.join(PLUGINS, PRODUCT.plugin, 'scripts', 'task-team.mjs');
const PROJECT = path.resolve('/work/orders');
const QUESTION = { ask: 'proposal', facts: { touches: {} }, choice: null };
const GOOD = { format: 1, proposal: { agents: [] }, change: null, check: {} };
const ended = (code, stdout) => ({ code, stdout, stderr: '', reason: null });

/** A computer with the plugins of this repository. `plugins` is the folder where Claude Code is said to keep them. */
function describeWith({ home = os.tmpdir(), plugins = PLUGINS } = {}) {
  const isClaude = (file) => /^claude(?:\.exe)?$/.test(path.basename(file));
  const list = [{ id: `${PRODUCT.plugin}@${PRODUCT.marketplace}`, version: '99.0.0', enabled: true, installPath: path.join(PLUGINS, PRODUCT.plugin) }];
  const machine = {
    env: { PATH: process.env.PATH, HOME: home, USERPROFILE: home, ...(process.env.SystemRoot && { SystemRoot: process.env.SystemRoot }) },
    searchPath: path.dirname(process.execPath), platform: process.platform, home, pluginsDirectory: plugins,
    files: { ...realFiles, isFile: async (file) => isClaude(file) || realFiles.isFile(file) },
    run: async (file, args) => ended(0, args[0] === 'plugin' ? JSON.stringify(list) : isClaude(file) ? '2.1.358' : process.version),
  };
  return async () => machine;
}

/** Asks once, with this end of the program, and gives how it was started too. */
async function askWith(end, question = QUESTION) {
  const starts = [];
  const ask = createTeamProgram({ describe: describeWith(), run: async (program, args, options) => { starts.push({ program, args, ...options }); return end; } });
  const answer = await ask(PROJECT, question).catch((error) => error.message);
  return { answer, starts };
}

test('the program of the plugin is started once, in the folder of the project, with the question on its input', async () => {
  const { answer, starts } = await askWith(ended(0, JSON.stringify(GOOD)));
  assert.deepEqual(answer, GOOD);
  assert.equal(starts.length, 1);
  const [{ program, args, cwd, input }] = starts;
  assert.equal(path.basename(program).startsWith('node'), true);
  assert.deepEqual(args, [PROGRAM]);
  assert.equal(cwd, PROJECT);
  assert.deepEqual(JSON.parse(input), QUESTION);
});

test('the end of the program counts: 1 is an answer of a team that is not ready, and 2 or no end is none, whatever was written', async () => {
  assert.deepEqual((await askWith(ended(1, JSON.stringify(GOOD)))).answer, GOOD);
  for (const code of [2, null]) assert.equal((await askWith(ended(code, JSON.stringify(GOOD)))).answer, 'team-no-answer', String(code));
});

test('what is no JSON, another format, or not the shape that was asked for is no answer', async () => {
  for (const [name, text] of [
    ['no JSON', 'Error: the disk is full'], ['nothing', ''], ['null', 'null'],
    ['another format', JSON.stringify({ ...GOOD, format: 2 })],
    ['a problem', JSON.stringify({ format: 1, problem: 'no rules' })],
    ['a list of agents', JSON.stringify({ format: 1, agents: [] })],
  ]) assert.equal((await askWith(ended(0, text))).answer, 'team-no-answer', name);
  const team = { ask: 'analysis-team', depth: 'full' };
  assert.deepEqual((await askWith(ended(0, JSON.stringify({ format: 1, agents: [] })), team)).answer, { format: 1, agents: [] });
  assert.equal((await askWith(ended(0, JSON.stringify(GOOD)), team)).answer, 'team-no-answer');
});

test('a program outside the folder of the plugins is never started', async () => {
  const ask = createTeamProgram({ describe: describeWith({ plugins: path.join(PLUGINS, 'emberdoor-dev') }), run: async () => assert.fail('it was started') });
  await assert.rejects(ask(PROJECT, QUESTION), { message: 'team-no-program' });
});

test('the real program answers both questions through this caller', async (t) => {
  const home = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'team-program-')));
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 5 }));
  const ask = createTeamProgram({ describe: describeWith({ home }) });
  const { proposal, check } = await ask(home, QUESTION);
  assert.ok(proposal.agents.length > 0);
  assert.equal(check.state, 'not-ready');
  assert.ok((await ask(home, { ask: 'analysis-team', depth: 'full' })).agents.length > 0);
});
