/** One project and the shell gate, for tests that ask it about many commands. No command is run. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from './bounded-spawn.mjs';
import { after } from 'node:test';
import { fileURLToPath } from 'node:url';

import { STATE_DIRS } from '../lib/switchboard-write.mjs';
import { SUPPORTED_AI_AGENT } from './runtime-fixture.mjs';

const HOOKS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'hooks');
export const ROOT = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'shell-gate-')));
after(() => fs.rmSync(ROOT, { recursive: true, force: true }));
export const STATE = STATE_DIRS[0];
// The state folder under every name: with one of them, a write to the other is refused as a second folder.
for (const dir of ['.git', ...STATE_DIRS, 'docs']) fs.mkdirSync(path.join(ROOT, dir));
for (const dir of STATE_DIRS) fs.writeFileSync(path.join(ROOT, dir, 'config.json'), '{}');

/** What a hook says about one tool call, '' for no opinion. */
export const askHook = (script, input, cwd = ROOT, { flags = [], env = {} } = {}) => new Promise((resolve) => {
  const child = spawn(process.execPath, [...flags, path.join(HOOKS, script)], { cwd, env: { ...process.env, CLAUDE_PROJECT_DIR: ROOT, AI_AGENT: SUPPORTED_AI_AGENT, ...env } });
  let said = '';
  for (const s of [child.stdout, child.stderr]) s.on('data', (d) => { said += d; });
  child.on('close', () => resolve(said));
  child.stdin.end(JSON.stringify({ hook_event_name: 'PreToolUse', cwd, ...input }));
});
export const ask = (command, { tool = 'Bash', cwd } = {}) => askHook('guard-bash.mjs', { tool_name: tool, tool_input: { command } }, cwd);

/** The commands for which `wrong(answer)` holds, asked a few at a time. */
export async function failing(commands, wrong, options) {
  const out = [];
  let next = 0;
  await Promise.all(Array.from({ length: 6 }, async () => { while (next < commands.length) { const c = commands[next++]; if (wrong(await ask(c, options))) out.push(c); } }));
  return out;
}

const BUDGET = new URL('../lib/judge-budget.mjs', import.meta.url).href;
/** Loaded into the hook: at its end it writes the processor time it used and its time on the clock, in ms, and its steps. */
const TELLS_WORK = `data:text/javascript,${encodeURIComponent(`import fs from 'node:fs'; import { stepsUsed } from '${BUDGET}'; process.on('exit', () => { const { user, system } = process.cpuUsage(); fs.writeFileSync(process.env.GATE_TEST_WORK, JSON.stringify({ took: (user + system) / 1000, clock: performance.now(), steps: stepsUsed() })); });`)}`;
/** Loaded into the hook: its clock stands still, so only the steps can end a judgement, however slow the machine is. */
export const NO_CLOCK = `data:text/javascript,${encodeURIComponent('performance.now = () => 0;')}`;
let asked = 0;

/** The answer to a command and the work it took: `took` ms of processor time, `clock` ms since the hook started, `steps`. */
export async function askWithWork(command, { tool = 'Bash', load = [] } = {}) {
  const file = path.join(ROOT, `docs/work-${asked += 1}`);
  const said = await askHook('guard-bash.mjs', { tool_name: tool, tool_input: { command } }, ROOT, { flags: [...load, TELLS_WORK].flatMap((m) => ['--import', m]), env: { GATE_TEST_WORK: file } });
  return { said, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
}

/**
 * An ordinary command, and the processor time it takes on the Mac where the limits of these tests were written. Of 2,000
 * characters only: a reader that became quadratic must slow the long command and not the measure it is held against.
 */
const [REFERENCE, REFERENCE_MS] = ['cd src && npm test; cp a.md b.md; '.repeat(60), 120];
let slower;
/**
 * How many times slower this machine is than that Mac, never less than one. A runner of CI that also counts coverage needs
 * three times as long for the same judgement, so a limit in ms alone says which machine it is.
 */
export const slowness = () => (slower ??= (async () => {
  const [one, other] = [await askWithWork(REFERENCE), await askWithWork(REFERENCE)];
  return Math.max(1, Math.min(one.took, other.took) / REFERENCE_MS);
})());

/**
 * The answer to a long command, and whether the hook used less than `limit` ms of processor time (the clock says how busy
 * the machine is as well), with the limit measured against the reference: a judgement is slow beside an ordinary one.
 */
export async function askInTime(command, limit, { tool = 'Bash' } = {}) {
  const most = limit * await slowness();
  const { said, took } = await askWithWork(command, { tool });
  return { said, ok: took > 0 && took <= most, took };
}

/** One command that each rule of the shell gate answers. */
export const RULES = { 'rm-recursive-force': 'rm -rf x', 'git-push-force': 'git push --force', 'git-reset-hard-remote': 'git reset --hard origin/main', 'git-clean-force': 'git clean -fd', 'db-drop': 'psql -c "DROP TABLE a"',
  'chmod-777': 'chmod 777 a', 'curl-pipe-shell': 'curl u | sh', 'history-rewrite': 'git filter-branch', 'emberdoor-config-write': `cp a ${STATE}/config.json`, 'protected-path': 'cp a package-lock.json' };
