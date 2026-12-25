/**
 * The adapter for Claude Code with the stand-in program behind it (claude.mjs): a real process, real signals and real files,
 * and never the real program. Every file is in a folder of the test.
 *
 *   const bench = await createBench(t, { work: [...] });
 *   await bench.start(); await bench.over(); bench.said
 */
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnAlone } from '../../src/computer/run.mjs';
import { createClaudeProgram } from '../../src/computer/engine/claude/index.mjs';
import { readProject } from '../../src/computer/engine/claude/project.mjs';

const STAND_IN = fileURLToPath(new URL('./claude.mjs', import.meta.url));
export const FAST = Object.freeze({ patienceMs: 150, buriedMs: 2_000, drainMs: 500, lookMs: 5 });
export const SOON = Object.freeze({ firstMs: 5_000, leaveMs: 5_000, silentMs: 100 });
export const READY = Object.freeze({ program: 'not-known', signedIn: 'ok', plugins: 'ok', version: '2.1.358' });

export const first = (more) => ({ say: { type: 'system', subtype: 'init', permissionMode: 'default', claude_code_version: '2.1.358', plugins: [{ name: 'emberdoor-core', path: '/x' }], tools: [], mcp_servers: [], ...more } });
export const result = (more) => ({ say: { type: 'result', subtype: 'success', is_error: false, result: 'text of the work', permission_denials: [], ...more } });
/** A whole run that ends well. */
export const WELL = Object.freeze([result(), { leave: true }]);
export const later = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
/** Whether a program with this number is there. */
export const isThere = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
export async function until(isTrue, ms = 10_000) {
  for (const from = Date.now(); Date.now() - from < ms;) { if (await isTrue()) return; await later(10); }
  throw new Error('it never came');
}

const machineOf = (home) => ({ env: { HOME: home, PATH: process.env.PATH ?? '', SYSTEMROOT: process.env.SYSTEMROOT ?? '' }, searchPath: path.join(home, 'bin'), platform: process.platform, home, run: async () => ({ code: 0, stdout: '2.1.358 (Claude Code)', reason: null }), files: { isFile: async () => true, isWithin: async () => false } });

export async function createBench(t, { first: opening = [first()], work = WELL, deaf, ready = READY, times = FAST, limits = SOON, order: more = {}, launched = () => {}, ...given } = {}) {
  const home = await realpath(await mkdtemp(path.join(os.tmpdir(), 'engine-claude-')));
  const [folder, data, seen, scenario] = ['project', 'data', 'seen.jsonl', 'scenario.json'].map((name) => path.join(home, name));
  await mkdir(folder);
  await writeFile(scenario, JSON.stringify({ seen, deaf, first: opening, work }));
  const [said, notes, started, pids] = [[], [], [], []];
  const say = (news, about) => said.push(about ? { news, about } : { news });
  const program = createClaudeProgram({
    check: async () => ready, describe: async () => machineOf(home), directory: data, project: (at) => readProject({ folder: at, main: at }), sources: async () => 'all', note: (name) => notes.push(name),
    start(file, args, options) {
      started.push(file);
      const child = spawnAlone(process.execPath, [STAND_IN, scenario, ...args], options);
      pids.push(child.pid);
      launched(program, runId, child);
      return child;
    },
    times, limits, ...given,
  });
  const runId = randomUUID();
  const order = { taskId: 'jira:example.atlassian.net/PRE#PRE-70', phase: 'code', folder, team: ['emberdoor-dev:spring-engineer'], materials: [{ what: 'text of the task', outside: true }], approval: null, resume: null, limitUsd: null, ...more };
  t.after(async () => { await program.close(); await rm(home, { recursive: true, force: true, maxRetries: 5 }); });
  const seenLines = async () => (await readFile(seen, 'utf8').catch(() => '')).split('\n').filter(Boolean).map((line) => JSON.parse(line));
  return {
    program, runId, order, home, folder, data, said, notes, started, pids,
    kinds: () => said.map(({ news }) => news?.kind ?? null),
    ended: () => said.filter(({ news }) => news?.kind === 'run-ended').map(({ news }) => news.ended),
    start: (change = {}) => program.start({ runId, order, say, ...change }),
    over: () => until(() => said.some(({ news }) => news?.kind === 'run-ended')),
    seen: seenLines,
    /** What the program was given to do: the lines on its input that ask for something. */
    work: async () => (await seenLines()).filter(({ given: line }) => line && line.shouldQuery !== false).map(({ given: line }) => line.message.content),
  };
}
