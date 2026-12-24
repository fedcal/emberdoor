/**
 * How a subagent ended, and whether its work was on disk by then (ROADMAP M101).
 *
 * The hook input of SubagentStop says that a subagent finished, not why (hooks reference,
 * "SubagentStop input", read 2026-12-24). Its own transcript, named by `agent_transcript_path`,
 * holds the rest, and this module reads four facts from it:
 *
 *   turns            how many replies the model gave: the distinct ids of its messages
 *   stopReason       completed   the last thing is its closing text, or its report through SubagentHandback
 *                    error       the last thing is an API error the runtime wrote down
 *                    turn-limit  it stopped in the middle of its work with all its turns used
 *                    unknown     it stopped in the middle of its work with turns left, or the turn
 *                                limit of the agent is not known. It is never counted as completed
 *   artifactWritten  a blackboard artifact was accepted, or a commit succeeded
 *   handoff          the status of the last handoff.v2 it wrote, `partial` when it left the rest to others
 *
 * Counts, ids and fixed words only: no text of the transcript leaves this module. Node standard
 * library only; it reads and never writes.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseFrontmatter } from './foundry.mjs';
import { defaultPluginsDir, pluginRoots } from './plugins.mjs';

export const STOP_REASONS = Object.freeze(['completed', 'turn-limit', 'error', 'unknown']);
/** The largest transcript measured on 2026-12-24 was 53 MB, the median of 282 was 1.8 MB. */
export const MAX_TRANSCRIPT_BYTES = 128 * 1024 * 1024;
const CHUNK = 1024 * 1024;
const SLUG = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const COMMITS = /\bgit\b[^\n;&|]*\bcommit\b/;
const HANDOFF_STATUS = new Set(['complete', 'partial', 'awaiting-reply', 'blocked', 'in-progress']);

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const blocksOf = (record) => (Array.isArray(record.message?.content) ? record.message.content.filter(isObject) : []);

/** Call `each` with every JSON object line of a file, without holding the file in memory. False when it cannot be read. */
function eachRecord(file, each) {
  let fd;
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > MAX_TRANSCRIPT_BYTES) return false;
    fd = fs.openSync(file, 'r');
  } catch { return false; }
  const take = (line) => { try { const r = JSON.parse(line); if (isObject(r)) each(r); } catch { /* a line still being written */ } };
  try {
    const buffer = Buffer.allocUnsafe(CHUNK);
    let rest = [];
    for (let got = fs.readSync(fd, buffer, 0, CHUNK, null); got > 0; got = fs.readSync(fd, buffer, 0, CHUNK, null)) {
      let from = 0;
      for (let nl = buffer.indexOf(10, 0); nl !== -1 && nl < got; nl = buffer.indexOf(10, from)) {
        take(Buffer.concat([...rest, buffer.subarray(from, nl)]).toString('utf8'));
        rest = [];
        from = nl + 1;
      }
      if (from < got) rest.push(Buffer.from(buffer.subarray(from, got)));
    }
    if (rest.length) take(Buffer.concat(rest).toString('utf8'));
    return true;
  } catch { return false; } finally { fs.closeSync(fd); }
}

/** The facts of one transcript, or null when it cannot be read. */
export function readRun(file) {
  const ids = new Set();
  const pending = new Map();
  const run = { turns: 0, end: 'none', artifactWritten: false, wave: null, handoff: null };
  const read = eachRecord(file, (record) => {
    if (record.type === 'assistant') {
      if (record.isApiErrorMessage) { run.end = 'error'; return; }
      if (record.message?.id) ids.add(record.message.id);
      for (const block of blocksOf(record)) {
        if (block.type === 'text' && String(block.text ?? '').trim()) run.end = 'text';
        else if (block.type === 'tool_use' || block.type === 'server_tool_use') {
          run.end = block.name === 'SubagentHandback' ? 'report' : 'work';
          pending.set(block.id, { name: String(block.name), input: isObject(block.input) ? block.input : {} });
        }
      }
    } else if (record.type === 'user') {
      for (const block of blocksOf(record)) {
        const call = block.type === 'tool_result' ? pending.get(block.tool_use_id) : null;
        if (!call) continue;
        pending.delete(block.tool_use_id);
        // Text beside a tool call is not a closing text: the result came after it.
        if (call.name !== 'SubagentHandback') run.end = 'work';
        else if (block.is_error) run.end = 'work';
        if (block.is_error) continue;
        if (/(?:^|__)blackboard_write$/.test(call.name)) {
          run.artifactWritten = true;
          if (SLUG.test(call.input.wave ?? '')) run.wave = call.input.wave;
          const status = call.input.schema === 'handoff.v2' ? call.input.data?.status : null;
          if (HANDOFF_STATUS.has(status)) run.handoff = status;
        } else if ((call.name === 'Bash' || call.name === 'PowerShell') && COMMITS.test(String(call.input.command ?? ''))) run.artifactWritten = true;
      }
    }
  });
  return read ? { ...run, turns: ids.size } : null;
}

/** The `maxTurns` an agent declares, or null when its file or the field is not found. */
export function declaredTurns(agentType, { root, home = os.homedir(), pluginsDir = defaultPluginsDir() } = {}) {
  const [name, plugin] = String(agentType ?? '').split(':').reverse();
  if (!SLUG.test(name ?? '')) return null;
  const files = plugin
    ? pluginRoots(pluginsDir).filter((p) => p.name === plugin).map((p) => path.join(p.root, 'agents', `${name}.md`))
    : [path.join(root ?? '.', '.claude', 'agents', `${name}.md`), path.join(home, '.claude', 'agents', `${name}.md`)];
  for (const file of files) {
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
    const cap = parseFrontmatter(text).data.maxTurns;
    return Number.isInteger(cap) && cap > 0 ? cap : null;
  }
  return null;
}

/** Why it stopped, from how its transcript ends, its turns and its limit. */
export function stopReasonOf(run, maxTurns) {
  if (run.end === 'error') return 'error';
  if (run.end === 'text' || run.end === 'report') return 'completed';
  return maxTurns !== null && run.turns >= maxTurns ? 'turn-limit' : 'unknown';
}

/** What joins the start of a subagent to its return: ids, whole or not at all. */
export const startIds = (input) => ({
  ...(SLUG.test(input.agent_id ?? '') && { agentId: input.agent_id }),
  ...(SLUG.test(input.session_id ?? '') && { session: input.session_id }),
});

/**
 * The fields `subagent_return` carries beside `agent` and `tokens`. Never throws: a hook that
 * records must not stop a session. Without a readable transcript the reason is `unknown`, and the
 * facts that could not be read are absent rather than false.
 */
export function describeStop(input, options = {}) {
  const ids = startIds(input);
  try {
    const maxTurns = declaredTurns(input.agent_type, options);
    const file = typeof input.agent_transcript_path === 'string' ? input.agent_transcript_path.replace(/^~(?=[\\/])/, options.home ?? os.homedir()) : '';
    const run = file ? readRun(file) : null;
    if (!run) return { ...ids, stopReason: 'unknown', maxTurns };
    return {
      ...ids, turns: run.turns, maxTurns, stopReason: stopReasonOf(run, maxTurns), artifactWritten: run.artifactWritten,
      ...(run.wave && { wave: run.wave }), ...(run.handoff && { handoff: run.handoff }),
    };
  } catch {
    return { ...ids, stopReason: 'unknown' };
  }
}
