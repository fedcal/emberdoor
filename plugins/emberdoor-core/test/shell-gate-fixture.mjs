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
export const askHook = (script, input, cwd = ROOT) => new Promise((resolve) => {
  const child = spawn(process.execPath, [path.join(HOOKS, script)], { cwd, env: { ...process.env, CLAUDE_PROJECT_DIR: ROOT, AI_AGENT: SUPPORTED_AI_AGENT } });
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

/** One command that each rule of the shell gate answers. */
export const RULES = { 'rm-recursive-force': 'rm -rf x', 'git-push-force': 'git push --force', 'git-reset-hard-remote': 'git reset --hard origin/main', 'git-clean-force': 'git clean -fd', 'db-drop': 'psql -c "DROP TABLE a"',
  'chmod-777': 'chmod 777 a', 'curl-pipe-shell': 'curl u | sh', 'history-rewrite': 'git filter-branch', 'emberdoor-config-write': `cp a ${STATE}/config.json`, 'protected-path': 'cp a package-lock.json' };
