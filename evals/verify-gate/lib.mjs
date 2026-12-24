/**
 * Shared by the two measurement runners of the completion gate (ROADMAP M94): a compact session
 * notation expanded into the transcript lines Claude Code writes, and a throw-away initialised
 * project to run the real hook in. Node standard library only.
 *
 * A step is ["user", text] | ["edit", file] | ["sh", command, exitCode, output].
 * exitCode null leaves the result out, as an interrupted call does.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const CORE = path.join(HERE, '..', '..', 'plugins', 'emberdoor-core');
export const HOOK = path.join(CORE, 'hooks', 'stop-verify.mjs');

export function expand(steps) {
  const entries = [];
  let n = 0;
  const at = () => new Date(Date.UTC(2026, 0, 1, 0, 0, (n += 1))).toISOString();
  const use = (name, input) => {
    const id = `tu-${(n += 1)}`;
    entries.push({ type: 'assistant', timestamp: at(), message: { role: 'assistant', content: [{ type: 'tool_use', id, name, input }] } });
    return id;
  };
  const result = (id, isError, content) => entries.push({ type: 'user', timestamp: at(), message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, is_error: isError, content }] } });
  for (const [kind, a, b = 0, c = ''] of steps) {
    if (kind === 'user') entries.push({ type: 'user', timestamp: at(), message: { role: 'user', content: a } });
    else if (kind === 'edit') result(use('Edit', { file_path: a }), false, 'ok');
    else if (kind === 'sh') {
      const id = use('Bash', { command: a });
      if (b !== null) result(id, b !== 0, b === 0 ? c : `Exit code ${b}\n${c}`);
    } else throw new Error(`unknown step kind "${kind}"`);
  }
  return entries.map((e) => JSON.stringify(e));
}

/** An initialised project with a detected stack (`npm test`), configured as given. */
export function project(config = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-verify-gate-'));
  for (const dir of ['scratch', 'memory/facts', 'runbooks', 'blackboard', 'metrics']) fs.mkdirSync(path.join(root, '.emberdoor', dir), { recursive: true });
  fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify(config));
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ scripts: { test: 'node --test' } }));
  return root;
}

/** Run the Stop hook as Claude Code does. @returns {{denied: boolean, reason: string, status: number|null}} */
export function runStop(root, lines, message, name = 'session') {
  const transcript = path.join(root, `${name}.jsonl`);
  fs.writeFileSync(transcript, `${lines.join('\n')}\n`);
  const r = spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ cwd: root, hook_event_name: 'Stop', session_id: name, last_assistant_message: message, transcript_path: transcript }),
    encoding: 'utf8', cwd: root, env: { ...process.env, CLAUDE_PROJECT_DIR: '' }, timeout: 30000,
  });
  if (r.error || r.status !== 0) return { denied: false, reason: '', status: r.status ?? null, failed: true, stderr: String(r.stderr ?? r.error) };
  let out = null;
  try { out = r.stdout.trim() ? JSON.parse(r.stdout) : null; } catch { return { denied: false, reason: '', status: r.status, failed: true, stderr: 'the hook printed something that is not JSON' }; }
  return { denied: out?.decision === 'block', reason: out?.reason ?? '', status: r.status, failed: false };
}

export function args(argv, spec) {
  const out = { ...spec };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i].replace(/^--/, '');
    if (!argv[i].startsWith('--') || !(key in spec)) throw new Error(`unknown option ${argv[i]}`);
    if (typeof spec[key] === 'boolean') out[key] = true;
    else { out[key] = argv[i + 1]; i += 1; }
  }
  return out;
}
