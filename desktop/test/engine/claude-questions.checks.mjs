/** The questions of a run: src/computer/engine/claude/questions.mjs with its tool, its way to the app and its texts. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { createEngine } from '../../src/core/engine/port.mjs';
import { readQuestion } from '../../src/core/engine/events.mjs';
import { decisionOf, readAsked } from '../../src/computer/engine/claude/about.mjs';
import { createQuestions } from '../../src/computer/engine/claude/questions.mjs';
import { createBench, isThere, later, result, until } from './claude-bench.mjs';
import { ORDER, print } from './stand-in.mjs';

const call = (id, name, input) => ({ say: { type: 'assistant', parent_tool_use_id: null, message: { content: [{ type: 'tool_use', id, name, input }] } } });
const asks = (name, input, id = 'c1') => ({ tool: { tool_name: name, input, tool_use_id: id } });
const BASH = asks('Bash', { command: 'npm test\nrm -rf build', description: 'Tests' });
const CHOICE = { questions: [{ question: 'Which one?', header: 'Way', multiSelect: false, options: [{ label: 'Left', description: 'The old way' }, { label: 'Right', description: '' }] }, { question: 'And what else?', header: 'More', multiSelect: true, options: [{ label: 'A', description: '' }, { label: 'B', description: '' }] }] };

/** A bench with the question tool in place. */
async function askingBench(t, given = {}) {
  const notes = [];
  const questions = createQuestions({ node: async () => process.execPath, note: (name) => notes.push(name), ...given.tool });
  const bench = await createBench(t, { questions, ...given });
  const question = async () => { await until(() => bench.said.some(({ news }) => news?.kind === 'question')); return bench.said.find(({ news }) => news?.kind === 'question'); };
  const answers = async () => (await bench.seen()).filter((line) => line.tool).map(({ tool }) => JSON.parse(tool.answer.content[0].text));
  const config = async () => { const [{ args }] = await bench.seen(); return args[args.indexOf('--mcp-config') + 1]; };
  return { ...bench, bench, notes, question, answers, config };
}

test('a permission arrives with every line in its order, and a yes sends no input back', async (t) => {
  const bench = await askingBench(t, { work: [call('c1', 'Bash', {}), BASH, result(), { leave: true }] });
  assert.deepEqual(await bench.start(), { state: 'started' });
  const { news, about } = await bench.question();
  assert.deepEqual([news.tool, news.question.about, news.worker], ['Bash', 'permission', undefined]);
  assert.deepEqual(about, { about: 'permission', tool: 'Bash', lines: [{ name: 'command', text: 'npm test' }, { name: 'command', text: 'rm -rf build' }, { name: 'description', text: 'Tests' }], whole: true });
  assert.equal(await bench.program.answer(news.question.id, { allow: true, shown: 'x' }), 'taken');
  assert.equal(await bench.program.answer(news.question.id, { allow: true, shown: 'x' }), 'too-late');
  await bench.over();
  assert.deepEqual([await bench.answers(), bench.ended()], [[{ behavior: 'allow' }], ['finished']]);
});

test('a no is a no with a reason, and two that wait each get their own answer', async (t) => {
  const bench = await askingBench(t, { work: [BASH, asks('Write', { file_path: '/x' }, 'c2'), result(), { leave: true }] });
  await bench.start();
  const { news } = await bench.question();
  assert.equal(await bench.program.answer(news.question.id, { allow: false }), 'taken');
  await until(() => bench.said.filter(({ news: one }) => one?.kind === 'question').length === 2);
  const second = bench.said.filter(({ news: one }) => one?.kind === 'question')[1].news;
  assert.notEqual(second.question.id, news.question.id);
  await bench.program.answer(second.question.id, { allow: true, shown: 'x' });
  await bench.over();
  const [no, yes] = await bench.answers();
  assert.deepEqual([no.behavior, typeof no.message, yes], ['deny', 'string', { behavior: 'allow' }]);
});

test('a choice goes back under the text of what was asked, with the labels', () => {
  const read = readAsked({ tool_name: 'AskUserQuestion', input: CHOICE });
  assert.equal(readQuestion({ kind: 'question', question: { id: 'q-1', about: 'choice' } }, read.about).whole, true);
  assert.deepEqual(read.about.asks.map(({ key, several, options }) => [key, several, options.map((one) => one.key)]), [['ask-0', false, ['option-0', 'option-1']], ['ask-1', true, ['option-0', 'option-1']]]);
  const decision = decisionOf({ asked: { input: CHOICE }, about: read.about }, { choices: { 'ask-0': ['option-1'], 'ask-1': ['option-0', 'option-1'] } });
  assert.deepEqual(decision, { behavior: 'allow', updatedInput: { ...CHOICE, answers: { 'Which one?': 'Right', 'And what else?': ['A', 'B'] } } });
  const twice = { questions: [CHOICE.questions[0], CHOICE.questions[0]] };
  assert.equal(readAsked({ tool_name: 'AskUserQuestion', input: twice }).about.whole, false);
});

test('a tool without an input has one line, and what nobody can read can only be refused', () => {
  const linesOf = (asked) => readAsked(asked).about;
  assert.deepEqual(linesOf({ tool_name: 'ExitPlanMode', input: {} }), { about: 'permission', tool: 'ExitPlanMode', lines: [{ name: 'input', text: 'This tool takes no input.' }], whole: true });
  assert.deepEqual(linesOf({ tool_name: 'Edit', input: { all: true, edits: [1] } }).lines, [{ name: 'all', text: 'true' }, { name: 'edits', text: '[1]' }]);
  for (const asked of [undefined, null, 'x', {}, { tool_name: 'Bash' }, { tool: 'Bash', input: {} }, { tool_name: 'x'.repeat(101), input: {} }, { tool_name: 'rm -rf /', input: {} }, { tool_name: 'Bash', input: 'ls' }]) assert.equal(readAsked(asked).about.whole, false, JSON.stringify(asked));
  // A field that nobody has documented is on the screen, so nothing is allowed unseen.
  assert.deepEqual(linesOf({ tool_name: 'Bash', input: { command: 'ls' }, elsewhere: 'host' }).lines, [{ name: 'command', text: 'ls' }, { name: 'elsewhere', text: 'host' }]);
  assert.equal(readAsked({ tool_name: 'mcp__emberdoor-app__ask', input: {} }), null);
});

test('the mark is in a file that only this person can read, on no command line, and good for one connection', async (t) => {
  const bench = await askingBench(t, { work: [BASH, result(), { leave: true }] });
  await bench.start();
  const { news } = await bench.question();
  const file = await bench.config();
  const { ASK_AT: at, ASK_MARK: mark } = JSON.parse(await readFile(file, 'utf8')).mcpServers['emberdoor-app'].env;
  if (process.platform !== 'win32') for (const [one, mode] of [[file, 0o600], [path.dirname(file), 0o700]]) assert.equal((await stat(one)).mode & 0o777, mode);
  assert.equal(JSON.stringify(await bench.seen()).includes(mark), false);
  const before = bench.said.length;
  const knock = (hello) => new Promise((resolve) => { const socket = net.connect(at); let heard = ''; socket.on('data', (part) => { heard += part; }); socket.on('error', () => {}); socket.on('close', () => resolve(heard)); socket.write(`${hello}\n{"id":1,"asked":{"tool_name":"Bash","input":{}}}\n`); });
  for (const hello of [JSON.stringify({ mark }), JSON.stringify({ mark: `${mark.slice(1)}0` }), '{}', 'no json']) assert.equal(await knock(hello), '');
  assert.deepEqual([bench.notes, bench.said.length], [['mark-used', 'mark-wrong', 'mark-wrong', 'mark-wrong'], before]);
  await bench.program.answer(news.question.id, { allow: true, shown: 'x' });
  await bench.over();
  await assert.rejects(stat(path.dirname(file)), { code: 'ENOENT' });
});

test('while the person thinks, the tool gives a sign of life', async (t) => {
  const bench = await askingBench(t, { tool: { everyMs: 20 }, work: [BASH, result(), { leave: true }] });
  await bench.start();
  const { news } = await bench.question();
  await later(200);
  await bench.program.answer(news.question.id, { allow: true, shown: 'x' });
  await bench.over();
  const [{ tool }] = (await bench.seen()).filter((line) => line.tool);
  assert.ok(tool.progress >= 2, String(tool.progress));
  assert.deepEqual(tool.names, ['ask']);
});

test('a stop with an open question ends all of it, and an answer is then too late', async (t) => {
  const bench = await askingBench(t, { work: [BASH] });
  await bench.start();
  const { news } = await bench.question();
  const file = await bench.config();
  await bench.program.stop(bench.runId, 'now');
  assert.deepEqual([bench.ended(), await bench.program.answer(news.question.id, { allow: true, shown: 'x' }), isThere(bench.pids[0])], [['stopped'], 'too-late', false]);
  await assert.rejects(stat(path.dirname(file)), { code: 'ENOENT' });
});

test('without Node.js the run does not start, because its agents could not ask', async (t) => {
  const bench = await askingBench(t, { tool: { node: async () => null } });
  await assert.rejects(bench.start(), /Node\.js/);
  assert.deepEqual([bench.started, bench.said], [[], []]);
});

test('through the port: the yes of a person, given with the print of what they read, reaches the program', async (t) => {
  const { program, runId, folder, answers } = await askingBench(t, { work: [BASH, result(), { leave: true }] });
  const told = [];
  const engine = createEngine({
    program, clock: { now: Date.now, after: (ms, act) => { const timer = setTimeout(act, ms); return () => clearTimeout(timer); } }, newId: () => runId, print,
    approved: async () => true, resultsNow: async () => 'none', delivered: async () => 'passed', branchNow: async () => 'one', note: (name) => told.push(name),
  });
  const events = [];
  const over = new Promise((resolve) => { engine.subscribe((event) => { events.push(event); if (event.kind === 'run-ended') resolve(); }); });
  await engine.start({ ...ORDER, folder });
  await until(() => events.some(({ kind }) => kind === 'question'));
  const { question: { id } } = events.find(({ kind }) => kind === 'question');
  const read = await engine.question(id);
  assert.deepEqual([read.whole, read.lines.length], [true, 3]);
  assert.equal(await engine.answer(id, { allow: true, shown: read.print }), 'taken');
  await over;
  assert.deepEqual([events.filter(({ kind }) => kind === 'phase-ended').map(({ status, cause }) => [status, cause]), await answers(), told], [[['completed', undefined]], [{ behavior: 'allow' }], []]);
});
