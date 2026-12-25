/**
 * Trial X2: the adapter of the app with the real Claude Code, in a project made for it and thrown away by hand. A person
 * starts it, with their account and at their cost, and never a test or an agent. docs/engine.md says what it has to show.
 *
 *   node scripts/engine-trial.mjs                  says what each part does, and starts nothing
 *   node scripts/engine-trial.mjs first --start    a session that is given no work: no model is asked
 *   node scripts/engine-trial.mjs closed --start   the smallest phase, with the questions off as in the app today
 *   node scripts/engine-trial.mjs asks --start     the same, and each question comes to this terminal
 *   node scripts/engine-trial.mjs stop --start     the same as `closed`, and a stop after the first agent has begun
 *   … --resume <project> <run>                     goes on with an earlier run, in the project that it printed
 */
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, realpath, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createEngineCheck } from '../src/computer/engine/check.mjs';
import { argumentsOf, factsOf, ORDER_VARIABLE, orderText, skillOf } from '../src/computer/engine/claude/options.mjs';
import { readProject } from '../src/computer/engine/claude/project.mjs';
import * as files from '../src/computer/files.mjs';
import { locateClaude, locateEmberdoor } from '../src/computer/locate.mjs';
import { run, spawnAlone } from '../src/computer/run.mjs';
import { createWorkbench } from '../src/computer/workbench.mjs';
import { PRODUCT } from '../src/core/identity.mjs';
import { createPort } from '../src/main/engine.mjs';

export const PARTS = Object.freeze({
  first: 'a session that is given no work. No model is asked',
  closed: 'the smallest phase, with the questions off, as in the app today',
  asks: 'the same phase, and each question comes to this terminal. Say yes to one and no to another',
  stop: 'the same phase, stopped when the first agent has begun',
});
/** The most that one part may cost, by the program's own estimate. */
export const MOST_USD = 2;
const FIRST_MS = 20_000;
const [KEY, TEXT] = ['TRIAL-1', 'docs/tasks/TRIAL-1/text.md'];
const later = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** A repository with one task and its worktree, in a folder of its own that stays there to be looked at. */
export async function makeProject() {
  const home = await realpath(await mkdtemp(path.join(os.tmpdir(), 'engine-trial-')));
  const [main, folder] = [path.join(home, 'main'), path.join(home, 'work')];
  const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=Trial', '-c', 'user.email=trial@example.invalid', ...args], { cwd, stdio: 'ignore' });
  await mkdir(path.join(main, PRODUCT.folder), { recursive: true });
  await mkdir(path.join(main, path.dirname(TEXT)), { recursive: true });
  await writeFile(path.join(main, PRODUCT.folder, 'config.json'), '{}\n');
  await writeFile(path.join(main, '.gitignore'), `${PRODUCT.folder}/blackboard/\n${PRODUCT.folder}/metrics/\n${PRODUCT.folder}/scratch/\n`);
  await writeFile(path.join(main, TEXT), '# Say hello\n\nThe command `hello` prints a greeting with the name that it was given.\n');
  git(main, 'init', '-q', '-b', 'main');
  git(main, 'add', '-A');
  git(main, 'commit', '-q', '-m', 'start');
  git(main, 'worktree', 'add', '-q', '-b', KEY, folder);
  return home;
}
const orderIn = (home, resume = null) => ({ taskId: `local:#${KEY}`, phase: 'draft', folder: path.join(home, 'work'), team: [`${PRODUCT.plugin.replace('core', 'pmo')}:requirements-analyst`], materials: [{ what: TEXT, outside: true }], approval: null, resume, limitUsd: MOST_USD });

/** What the lines of the program show, for the questions that its documentation leaves open. Names and counts, no text. */
export function shownBy(text) {
  const lines = text.split('\n').flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } });
  const first = lines.find(({ type, subtype }) => type === 'system' && subtype === 'init');
  const tasks = lines.filter(({ type, subtype }) => type === 'system' && String(subtype).startsWith('task_'));
  const refused = lines.filter(({ type }) => type === 'result').flatMap(({ permission_denials: denials }) => denials ?? []).map(({ tool_name: tool }) => tool);
  return {
    version: first?.claude_code_version ?? null, mode: first?.permissionMode ?? null, listsSkill: Array.isArray(first?.slash_commands) ? first.slash_commands.includes(skillOf('draft')) : null,
    workers: tasks.filter(({ subtype }) => subtype === 'task_started').length,
    namesTheRunOfAWorker: tasks.length === 0 ? null : tasks.some((one) => one.run_id !== undefined), refused: [...new Set(refused)],
  };
}

/**
 * Starts the program and gives it nothing: whether the first message comes by itself. When it does not, it gets the line that
 * asks for nothing, and the same is looked at again. Then its input is closed.
 */
async function firstMessage({ describe, start, home, say, firstMs }) {
  const order = orderIn(home);
  const runId = randomUUID();
  const machine = await describe({ project: order.folder });
  const { program } = await locateClaude(machine);
  const child = start(program, argumentsOf({ runId, order, sources: 'all', config: null }), { cwd: order.folder, env: { ...machine.env, [ORDER_VARIABLE]: orderText({ runId, order }) } });
  let text = '';
  child.stdout.setEncoding('utf8').on('data', (more) => { text += more; });
  const gone = new Promise((resolve) => { child.once('exit', resolve); });
  const comes = async () => { for (const from = Date.now(); Date.now() - from < firstMs && shownBy(text).mode === null;) await later(50); return shownBy(text).mode !== null; };
  const withoutInput = await comes();
  if (!withoutInput) child.stdin.write(`${JSON.stringify(factsOf({ runId, order }))}\n`);
  say({ firstMessageWithoutInput: withoutInput, firstMessageAfterTheFacts: withoutInput ? null : await comes() });
  child.stdin.end();
  const late = setTimeout(() => child.kill('SIGTERM'), firstMs);
  await gone;
  clearTimeout(late);
}

/** One question to the person at the terminal. Only the word that is asked for is a yes. */
async function askHere({ port, ask, say }, { id, about }) {
  const question = await port.question(id);
  if (question === null) return;
  say({ question: about, whole: question.whole, tool: question.tool, lines: question.lines, asks: question.asks });
  if (!question.whole || about === 'choice') { say({ answer: 'no', because: 'this trial answers permissions only' }); await port.answer(id, { allow: false }); return; }
  const from = Date.now();
  const allow = (await ask('Allow this once? Type yes, or anything else for no: ')).trim() === 'yes';
  say({ answer: await port.answer(id, allow ? { allow: true, shown: question.print } : { allow: false }), allow, afterSeconds: Math.round((Date.now() - from) / 1000) });
}

async function phase({ part, describe, start, home, resume, ask, say }) {
  const read = async (folder) => readProject({ folder, main: path.join(home, 'main') });
  const { program, port } = createPort({ describe, directory: path.join(home, 'processes'), engineCheck: createEngineCheck({ describe }), sources: async () => 'all', read, approved: async () => false, asks: part === 'asks', start });
  const over = Promise.withResolvers();
  let asked = Promise.resolve();
  let stopping = false;
  port.subscribe((event) => {
    const { kind, runId, question, worker, status, cause, ended, handoff } = event;
    say({ event: kind, worker, status, cause, ended, handoff });
    if (kind === 'question') asked = asked.then(() => askHere({ port, ask, say }, question)).catch((error) => say({ question: 'failed', because: error.message }));
    if (part === 'stop' && kind === 'worker-started' && !stopping) {
      stopping = true;
      const from = Date.now();
      port.stop(runId, 'now').then((answer) => say({ stop: answer, afterMs: Date.now() - from }), (error) => say({ stop: 'failed', because: error.message }));
    }
    if (kind === 'run-ended') over.resolve();
  });
  const answer = await port.start(orderIn(home, resume));
  say({ start: answer });
  if (answer.state === 'started') await over.promise;
  await program.close();
}

/** The plugin that is installed has to have the skill and the reader of the handoffs. Null when it does, or what to do. */
async function lacking(describe, folder) {
  const machine = await describe({ project: folder });
  const { cli } = await locateEmberdoor(machine, await locateClaude(machine), folder);
  const has = cli && await files.resolveInside(machine.pluginsDirectory, path.join(path.dirname(cli), '..', 'skills', skillOf('draft').split(':')[1], 'SKILL.md'));
  return has ? null : `The plugin ${PRODUCT.plugin} that Claude Code uses here is not installed, or is older than this trial. Update it first.`;
}

/** `start`, `describe` and `ask` are given by a test, which never starts the real program. */
export async function trial({ part, resume = null, home: earlier = null, describe, ask, say, start = spawnAlone, firstMs = FIRST_MS }) {
  const home = earlier ?? await makeProject();
  const folder = path.join(home, 'work');
  const wanting = await lacking(describe, folder);
  if (wanting) { say({ stopped: wanting }); return null; }
  let text = '';
  const kept = path.join(home, `said-${part}-${Date.now()}.jsonl`);
  const file = createWriteStream(kept);
  const heard = (...given) => {
    const child = start(...given);
    child?.stdout.on('data', (more) => { text += more; file.write(more); });
    return child;
  };
  await (part === 'first' ? firstMessage : phase)({ part, describe, start: heard, home, resume, ask, say, firstMs });
  await new Promise((resolve) => { file.end(resolve); });
  say({ project: home, said: kept, ...shownBy(text) });
  return home;
}

async function main() {
  const { values, positionals: [part, home, before] } = parseArgs({ options: { start: { type: 'boolean', default: false }, resume: { type: 'boolean', default: false } }, allowPositionals: true });
  if (!values.start || !Object.hasOwn(PARTS, part ?? '')) {
    for (const [name, what] of Object.entries(PARTS)) console.log(`${name.padEnd(8)}${what}${name === 'first' ? '' : `, for ${MOST_USD} USD at most`}`);
    console.log('Nothing was started. Add --start after the name of a part. It uses your account.');
    return;
  }
  const { describe } = createWorkbench({ env: process.env, platform: process.platform, home: os.homedir(), files, run });
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try {
    await trial({ part, ...(values.resume ? { home, resume: before } : {}), describe, ask: (text) => terminal.question(text), say: (one) => console.log(JSON.stringify(one)) });
  } finally { terminal.close(); }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
