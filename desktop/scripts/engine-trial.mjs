/**
 * Trial X2: the adapter of the app with the real Claude Code, in a project made for it and thrown away by hand. A person
 * starts it, with their account and at their cost, and never a test or an agent. docs/engine.md says what it has to show.
 *
 *   node scripts/engine-trial.mjs                  says what each part does, and starts nothing
 *   node scripts/engine-trial.mjs first --start    a session that is given no work
 *   node scripts/engine-trial.mjs closed --start   the smallest phase, with the questions off as in the app today
 *   node scripts/engine-trial.mjs asks --start     the same, and each question comes to this terminal
 *   node scripts/engine-trial.mjs stop --start     the same as `closed`, and a stop after the first agent has begun
 *   … --resume <project> <run>                     goes on with an earlier run, in the project that it printed
 *
 * Ctrl-C ends the trial and the program that it started, and says when nothing of it is left.
 */
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, readFile, realpath, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createEngineCheck } from '../src/computer/engine/check.mjs';
import { argumentsOf, factsOf, isSession, ORDER_VARIABLE, orderText, skillOf } from '../src/computer/engine/claude/options.mjs';
import { launch } from '../src/computer/engine/claude/program.mjs';
import * as files from '../src/computer/files.mjs';
import { askForPlugins, locateClaude } from '../src/computer/locate.mjs';
import { run, spawnAlone } from '../src/computer/run.mjs';
import { createWorkbench } from '../src/computer/workbench.mjs';
import { PRODUCT } from '../src/core/identity.mjs';
import { createPort } from '../src/main/engine.mjs';

export const PARTS = Object.freeze({
  first: 'a session that is given no work. By the documentation no model is asked. Nobody has tried it',
  closed: 'the smallest phase, with the questions off, as in the app today',
  asks: 'the same phase, and each question comes to this terminal. Say yes to one and no to another',
  stop: 'the same phase, stopped when the first agent has begun',
});
/** The most that one part may cost, by the program's own estimate. */
export const MOST_USD = 2;
const LEAST_USD = 0.01;
const FIRST_MS = 20_000;
const [KEY, TEXT] = ['TRIAL-1', 'docs/tasks/TRIAL-1/text.md'];
const later = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
/** In a project of the trial: the ids of its conversations. Only these can be gone on with. */
const RUNS = 'runs.json';
const runsIn = async (home) => { const list = await files.readJson(path.join(home, RUNS)); return Array.isArray(list) ? list : []; };
const HOW_TO_RESUME = 'To go on with a run: the name of a part other than first, --start, --resume, the full path of its project and the run, both as the trial printed them.';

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

const GONE = 'Nothing of it is left.';
const notGone = (why) => `Something of it may still be there (${why}). Look with: ps -axo pid,command`;
/** Ends what `end` ends when the person ends the trial, and tells them whether it is gone. Gives back what waits for that. */
function endWith(signal, end, say) {
  let ending = Promise.resolve();
  const act = () => { say({ ending: 'You ended the trial. The program is being ended: this can take ten seconds.' }); ending = end().then((left) => say({ ended: left ?? GONE }), (error) => say({ ended: notGone(error.message) })); };
  if (signal.aborted) act(); else signal.addEventListener('abort', act, { once: true });
  return async () => { signal.removeEventListener('abort', act); await ending; };
}

/**
 * Starts the program and gives it nothing: whether the first message comes by itself. When it does not, it gets the line that
 * asks for nothing, and the same is looked at again. Then its input is closed.
 */
async function firstMessage({ describe, start, home, say, firstMs, signal, textSoFar }) {
  const order = orderIn(home);
  const runId = randomUUID();
  const machine = await describe({ project: order.folder });
  const { program } = await locateClaude(machine);
  const args = argumentsOf({ runId, order: { ...order, limitUsd: LEAST_USD }, config: null });
  const child = launch({ program, args, cwd: order.folder, env: { ...machine.env, [ORDER_VARIABLE]: orderText({ runId, order }) }, runId, onLine: () => {}, start });
  if (child === null) { say({ stopped: ['Claude Code could not be started.'] }); return; }
  const ended = endWith(signal, () => child.end(), say);
  const hasCome = () => shownBy(textSoFar()).mode !== null;
  const comes = async () => { for (const from = Date.now(); Date.now() - from < firstMs && !hasCome() && !child.hasEnded();) await later(50); return hasCome(); };
  const withoutInput = await comes();
  if (!withoutInput) child.write(factsOf({ runId, order }));
  const afterTheFacts = withoutInput ? null : await comes();
  if (!signal.aborted) say({ firstMessageWithoutInput: withoutInput, firstMessageAfterTheFacts: afterTheFacts });
  await child.leave();
  const isGone = await Promise.race([child.gone.then(() => true), later(firstMs).then(() => false)]);
  if (!isGone) await child.end().catch((error) => say({ ended: notGone(error.message) }));
  await ended();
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

async function phase({ part, describe, start, home, resume, ask, say, signal }) {
  const { program, port } = createPort({ describe, directory: path.join(home, 'processes'), engineCheck: createEngineCheck({ describe }), approved: async () => false, asks: part === 'asks', start });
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
  /** A start that is still being looked at is held too, so it has an id. */
  const ended = endWith(signal, async () => {
    const answers = await Promise.all(port.holds().map(({ runId }) => port.stop(runId, 'now')));
    await program.close();
    over.resolve();
    return answers.every((one) => one === 'stopped' || one === 'over') ? null : notGone('it did not end in time');
  }, say);
  const answer = await port.start(orderIn(home, resume));
  say({ start: answer });
  if (answer.state === 'started') {
    if (resume === null) await files.writeJson(path.join(home, RUNS), [...await runsIn(home), answer.runId]);
    await over.promise;
  }
  await ended();
  await program.close();
}

/** The files of the plugin that a phase needs, with a text that has to be in one. */
const NEEDED = Object.freeze([[['skills', skillOf('draft').split(':')[1], 'SKILL.md']], [['scripts', 'task-trace.mjs']], [['.mcp.json'], ORDER_VARIABLE]]);
/** With the settings of the person only, a plugin that is on for one project does not load. */
const LOADS = Object.freeze(['user', 'managed']);

/** What is not there for this trial, before anything is spent: a sentence for each. */
async function lacking(describe, folder) {
  const machine = await describe({ project: folder });
  const { program } = await locateClaude(machine);
  const { list } = program ? await askForPlugins(machine, program, folder) : { list: null };
  if (!list) return ['Claude Code was not found, or did not say which plugins it has.'];
  const isOn = (name) => list.find((one) => String(one?.id).split('@')[0] === name && one.enabled === true && LOADS.includes(one.scope));
  const names = [PRODUCT.plugin, PRODUCT.plugin.replace('core', 'pmo')];
  const missing = names.filter((name) => !isOn(name)).map((name) => `The plugin ${name} is not installed and switched on for you in every project (scope user).`);
  const core = isOn(names[0]);
  for (const [parts, text] of core ? NEEDED : []) {
    const file = await files.resolveInside(machine.pluginsDirectory, path.join(core.installPath, ...parts));
    if (!file || (text && !(await readFile(file, 'utf8')).includes(text))) missing.push(`The plugin ${names[0]} is older than this trial: ${parts.join('/')} is missing or old. Update it first.`);
  }
  return missing;
}

/** Why the trial cannot go on with this run, or null. It never starts a new one instead: that would cost without being asked for. */
async function notToResume({ part, home, resume }) {
  if (part === 'first' || typeof home !== 'string' || !isSession(resume)) return HOW_TO_RESUME;
  return (await runsIn(home)).includes(resume) ? null : `The project ${home} has no run ${resume} that this trial has started.`;
}

/** `start`, `describe` and `ask` are given by a test, which never starts the real program. `signal` ends it. */
export async function trial({ part, resume = null, home: earlier = null, describe, ask, say, start = spawnAlone, firstMs = FIRST_MS, signal = new AbortController().signal }) {
  const problem = resume === null && earlier === null ? null : await notToResume({ part, home: earlier, resume });
  if (problem !== null) { say({ stopped: [problem] }); return null; }
  const home = earlier ?? await makeProject();
  const folder = path.join(home, 'work');
  const wanting = await lacking(describe, folder);
  if (signal.aborted) wanting.push('You ended the trial before anything was started.');
  if (wanting.length > 0) { say({ stopped: wanting }); return null; }
  if (resume !== null) say({ resumes: `${resume}, with ${MOST_USD} USD of its own: what it has cost before is not in it` });
  let text = '';
  const kept = path.join(home, `said-${part}-${Date.now()}.jsonl`);
  const file = createWriteStream(kept);
  const heard = (...given) => {
    const child = start(...given);
    child?.stdout.on('data', (more) => { text += more; file.write(more); });
    return child;
  };
  await (part === 'first' ? firstMessage : phase)({ part, describe, start: heard, home, resume, ask, say, firstMs, signal, textSoFar: () => text });
  await new Promise((resolve) => { file.end(resolve); });
  say({ project: home, said: kept, ...shownBy(text) });
  return home;
}

/** What was asked for: `{ part, home, resume }`, both null for a new project, `{}` when nothing is to be started, or `{ problem }`. */
export function readArguments(args) {
  let given;
  try { given = parseArgs({ args, options: { start: { type: 'boolean', default: false }, resume: { type: 'boolean', default: false } }, allowPositionals: true }); } catch (error) { return { problem: error.message }; }
  const { values, positionals: [part, ...rest] } = given;
  if (!values.start || !Object.hasOwn(PARTS, part ?? '')) return {};
  if (!values.resume) return rest.length === 0 ? { part, home: null, resume: null } : { problem: `Nobody knows what "${rest[0]}" is for. ${HOW_TO_RESUME}` };
  const [home, resume] = rest;
  return part !== 'first' && rest.length === 2 && path.isAbsolute(home) && isSession(resume) ? { part, home, resume } : { problem: HOW_TO_RESUME };
}

/**
 * Every way in which the person ends the script: Ctrl-C, which a terminal gives to whoever reads its lines and not as a signal,
 * the signals, and a window that is closed. Without a terminal nobody can answer a question, so that ends the part `asks`.
 */
export function askedToEnd({ part, process: own, terminal }) {
  const ends = new AbortController();
  for (const name of ['SIGINT', 'SIGTERM', 'SIGHUP']) own.on(name, () => ends.abort());
  terminal.on('SIGINT', () => ends.abort());
  if (part === 'asks') terminal.on('close', () => ends.abort());
  return ends.signal;
}

async function main() {
  const { problem = null, part, home, resume } = readArguments(process.argv.slice(2));
  if (part === undefined) {
    if (problem !== null) console.log(problem);
    for (const [name, what] of Object.entries(PARTS)) console.log(`${name.padEnd(8)}${what}${name === 'first' ? '' : `, for ${MOST_USD} USD at most`}`);
    console.log('Nothing was started. Add --start after the name of a part. It uses your account.');
    return;
  }
  const { describe } = createWorkbench({ env: process.env, platform: process.platform, home: os.homedir(), files, run });
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  // A window that is closed takes the output away, and the program has to be ended all the same.
  process.stdout.on('error', () => {});
  const signal = askedToEnd({ part, process, terminal });
  try {
    await trial({ part, home, resume, describe, ask: (text) => terminal.question(text), say: (one) => console.log(JSON.stringify(one)), signal });
  } finally { terminal.close(); }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
