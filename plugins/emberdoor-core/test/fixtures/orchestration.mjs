/** Projects, sessions and transcripts for the M101 tests, in the shape Claude Code 2.1.358 writes. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { spawnSync } from '../bounded-spawn.mjs';
import { hookResult } from '../hook-wire.mjs';

export const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const PRIVATE = 'the-text-of-a-session';
const made = [];
export const cleanUp = () => { for (const d of made.splice(0)) fs.rmSync(d, { recursive: true, force: true }); };
export const temp = (name) => { const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `emberdoor-m101-${name}-`))); made.push(d); return d; };

export function project({ init = true, config, at = temp('project') } = {}) {
  fs.mkdirSync(path.join(at, '.git'), { recursive: true });
  fs.mkdirSync(path.join(at, '.claude', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(at, '.claude', 'agents', 'scout.md'), '---\nname: scout\ndescription: x\nmaxTurns: 10\n---\nbody\n');
  if (init) fs.mkdirSync(path.join(at, '.emberdoor', 'metrics'), { recursive: true });
  if (config) fs.writeFileSync(path.join(at, '.emberdoor', 'config.json'), JSON.stringify(config));
  return at;
}

let serial = 0;
const next = (p) => `${p}-${serial += 1}`;
export const prompt = (extra = {}) => ({ type: 'user', message: { role: 'user', content: PRIVATE }, ...extra });
export const resumed = () => prompt({ isMeta: true, origin: { kind: 'coordinator' } });
export const compacted = () => prompt({ isCompactSummary: true });
export const reply = (block, usage) => ({ type: 'assistant', message: { id: next('msg'), content: [block], ...(usage && { usage }) } });
export const says = () => reply({ type: 'text', text: PRIVATE });
export const uses = (name, input = {}, { failed = false, tokens = 0 } = {}) => {
  const id = next('tool');
  return [reply({ type: 'tool_use', id, name, input }, tokens ? { input_tokens: 1, cache_read_input_tokens: tokens - 1 } : undefined),
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: failed, content: PRIVATE }] } }];
};
export const handoff = (status, tokens) => uses('mcp__plugin_emberdoor-core_emberdoor__blackboard_write', { wave: 'w7', agent: 'scout', schema: 'handoff.v2', data: { status } }, { tokens });
export const notice = (agentId, about) => ({ type: 'user', timestamp: new Date().toISOString(), origin: { kind: 'task-notification', ...about }, message: { role: 'user', content: `<task-id>${agentId}</task-id>` } });
/** A command, or a subagent (`agent`), sent to the background: its id is in a field of the result, or only in its text. */
export const background = (id, { field = true, agent = false } = {}) => {
  const [call, result] = uses(agent ? 'Agent' : 'Bash', { run_in_background: true });
  const content = agent ? 'launched' : `Command running in background with ID: ${id}. Output is being written to: x`;
  const toolUseResult = agent ? { isAsync: true, status: 'async_launched', agentId: id } : { backgroundTaskId: id, backgroundOutputPath: 'x' };
  return [call, { ...result, message: { content: [{ ...result.message.content[0], content }] }, ...(field && { toolUseResult }) }];
};
/** The runtime says how it goes: in the message that wakes the agent, or (`attached`) beside the work it is doing. */
export const backgroundEnd = (id, { attached = false, status = 'completed' } = {}) => {
  const text = `<task-notification><task-id>${id}</task-id><status>${status}</status></task-notification>`;
  const origin = { kind: 'task-notification' };
  return attached ? { type: 'attachment', attachment: { type: 'queued_command', prompt: text, origin } } : { type: 'user', origin, message: { role: 'user', content: text } };
};
export const lines = (records) => `${records.flat(3).map((r) => JSON.stringify(r)).join('\n')}\n`;

/** A session of the runtime: the parent's transcript, and `agent(id, call, records)` for a subagent beside it. */
export function session(parent = [prompt()]) {
  const dir = temp('session');
  const file = path.join(dir, 'session-1.jsonl');
  const subagents = path.join(dir, 'session-1', 'subagents');
  fs.mkdirSync(subagents, { recursive: true });
  fs.writeFileSync(file, lines(parent));
  return {
    file,
    add: (...records) => fs.appendFileSync(file, lines(records)),
    agent: (id, call, records, type = 'scout', meta = {}) => {
      const own = path.join(subagents, `agent-${id}.jsonl`);
      fs.writeFileSync(own, lines(records));
      fs.writeFileSync(path.join(subagents, `agent-${id}.meta.json`), JSON.stringify({ agentType: type, toolUseId: call, ...meta }));
      return own;
    },
  };
}

const spawnArgs = (script, cwd, input) => [process.execPath, [path.join(PLUGIN, 'hooks', script)], JSON.stringify({ cwd, session_id: 'session-1', ...input })];
export function hook(script, cwd, input) {
  const [node, args, text] = spawnArgs(script, cwd, input);
  return hookResult(spawnSync(node, args, { cwd, encoding: 'utf8', input: text }), script);
}
/** The same hook without waiting: `{ child, done }`, `done` with `{ code, stderr }`. */
export function hookStarted(script, cwd, input) {
  const [node, args, text] = spawnArgs(script, cwd, input);
  const child = spawn(node, args, { cwd, stdio: ['pipe', 'ignore', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (d) => { stderr += d; });
  child.stdin.on('error', () => {});
  child.stdin.end(text);
  return { child, done: new Promise((resolve) => { child.on('close', (code) => resolve({ code, stderr })); }) };
}

export function events(root, kind) {
  const f = path.join(root, '.emberdoor', 'metrics', 'events.jsonl');
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.kind === kind) : [];
}
export const contextOf = (out) => out?.hookSpecificOutput?.additionalContext ?? null;
export const denialOf = (out) => (out?.hookSpecificOutput?.permissionDecision === 'deny' ? out.hookSpecificOutput.permissionDecisionReason : null);
