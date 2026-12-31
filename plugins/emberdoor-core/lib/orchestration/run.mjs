/**
 * What a subagent's own transcript says about its run (ROADMAP M101). Read a piece at a time: the
 * state returned can be stored and handed back, and only what was written since is read again.
 *
 * TURNS. Claude Code counts a turn per reply of the model and starts from zero again when the agent
 * is started or sent a message. Measured on 2026-12-31 on the 61 local runs whose transcript is still
 * there and that the runtime itself marked as stopped at a limit (2.1.337 to 2.1.358): replies since
 * the last start or message were equal to that limit in 60; the other one, with retried requests,
 * gave one more. Counting replies over the
 * whole transcript is wrong, because a resumed agent carries the ones before.
 *
 * WHAT IS KEPT: counts, ids and fixed words. No text of the transcript leaves this module.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseFrontmatter } from '../emberdoor.mjs';
import { defaultPluginsDir, pluginRoots } from '../plugins.mjs';

const CHUNK = 1024 * 1024;
/** Never read more than this in one go; the largest local transcript was 53 MB. */
export const MAX_TRANSCRIPT_BYTES = 128 * 1024 * 1024;
/** A line longer than this is a pasted file or a picture; it is skipped unread. */
const MAX_LINE = 8 * 1024 * 1024;
export const SLUG = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const COMMITS = /\bgit\b[^\n;&|]*\bcommit\b/;
const HANDOFF_STATUS = new Set(['complete', 'partial', 'awaiting-reply', 'blocked', 'in-progress']);
const KEEP_IDS = 8;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const blocksOf = (r) => (Array.isArray(r.message?.content) ? r.message.content.filter(isObject) : []);
const count = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

/**
 * Call `each` with every JSON object written after byte `offset`. Returns the offset after the last
 * whole line, or null when the file cannot be read, is not a plain file or shrank.
 */
export function readSince(file, offset, each) {
  let fd;
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size < offset || stat.size - offset > MAX_TRANSCRIPT_BYTES) return null;
    fd = fs.openSync(file, 'r');
  } catch { return null; }
  const take = (buf) => {
    let record;
    try { record = JSON.parse(buf.toString('utf8')); } catch { return; /* not a record */ }
    if (isObject(record)) each(record);
  };
  try {
    const buffer = Buffer.allocUnsafe(CHUNK);
    let at = offset;
    let done = offset;
    let parts = [];
    let size = 0;
    for (let got = fs.readSync(fd, buffer, 0, CHUNK, at); got > 0; got = fs.readSync(fd, buffer, 0, CHUNK, at)) {
      let from = 0;
      for (let nl = buffer.indexOf(10); nl !== -1 && nl < got; nl = buffer.indexOf(10, from)) {
        if (size + nl - from <= MAX_LINE) take(Buffer.concat([...parts, buffer.subarray(from, nl)]));
        parts = [];
        size = 0;
        from = nl + 1;
        done = at + from;
      }
      size += got - from;
      if (size > MAX_LINE) parts = [];
      else if (from < got) parts.push(Buffer.from(buffer.subarray(from, got)));
      at += got;
    }
    return done;
  } catch { return null; } finally { fs.closeSync(fd); }
}

export const newRun = () => ({
  offset: 0, turns: 0, ids: [], end: 'none', artifactWritten: false, wave: null, handoff: null,
  contextTokens: 0, handoffTokens: 0, handoffs: 0, starts: 0, pending: {},
});

const SENDERS = new Set(['coordinator', 'peer', 'human']);
/**
 * Is this the message that starts, or starts again, the run? Tool results, notes of the runtime and
 * summaries are not. A message sent to a stopped agent is marked `isMeta` and says who sent it.
 */
const startsRun = (r) => r.type === 'user' && !r.isCompactSummary && (!r.isMeta || SENDERS.has(r.origin?.kind))
  && !blocksOf(r).some((b) => b.type === 'tool_result');

/** The one thing worth remembering of a call until its result comes: never its text. */
function describeCall(block) {
  const input = isObject(block.input) ? block.input : {};
  if (block.name === 'SubagentHandback') return { what: 'report' };
  if (/(?:^|__)blackboard_write$/.test(String(block.name))) {
    const status = input.schema === 'handoff.v2' ? input.data?.status : null;
    return { what: 'artifact', ...(SLUG.test(input.wave ?? '') && { wave: input.wave }), ...(HANDOFF_STATUS.has(status) && { handoff: status }) };
  }
  if ((block.name === 'Bash' || block.name === 'PowerShell') && COMMITS.test(String(input.command ?? ''))) return { what: 'commit' };
  return { what: 'other' };
}

function takeReply(run, r) {
  if (r.isApiErrorMessage) { run.end = 'error'; return; }
  const id = r.message?.id;
  if (typeof id === 'string' && !run.ids.includes(id)) { run.turns += 1; run.ids = [...run.ids, id].slice(-KEEP_IDS); }
  const u = r.message?.usage;
  if (isObject(u)) run.contextTokens = count(u.input_tokens) + count(u.cache_read_input_tokens) + count(u.cache_creation_input_tokens) + count(u.output_tokens);
  for (const b of blocksOf(r)) {
    if (b.type === 'text' && String(b.text ?? '').trim()) run.end = 'text';
    else if (b.type === 'tool_use') {
      run.end = b.name === 'SubagentHandback' ? 'report' : 'work';
      run.pending[b.id] = describeCall(b);
    }
  }
}

function takeResults(run, r) {
  for (const b of blocksOf(r)) {
    const call = b.type === 'tool_result' ? run.pending[b.tool_use_id] : undefined;
    if (!call) continue;
    delete run.pending[b.tool_use_id];
    // A text beside a tool call is not a closing text: the result came after it.
    if (call.what !== 'report' || b.is_error) run.end = 'work';
    if (b.is_error) continue;
    if (call.what === 'commit' || call.what === 'artifact') run.artifactWritten = true;
    if (call.wave) run.wave = call.wave;
    if (call.handoff) { Object.assign(run, { handoff: call.handoff, handoffTokens: run.contextTokens, handoffs: run.handoffs + 1 }); }
  }
}

function take(run, r) {
  if (startsRun(r)) Object.assign(run, { turns: 0, ids: [], end: 'none', starts: run.starts + 1 });
  else if (r.isCompactSummary) Object.assign(run, { contextTokens: 0, handoffTokens: 0 });
  else if (r.type === 'assistant') takeReply(run, r);
  else if (r.type === 'user') takeResults(run, r);
}

/** `run` with what `file` holds after `run.offset`, or null when it cannot be read. `run` is not changed. */
export function advance(file, run = newRun()) {
  const next = { ...run, ids: [...run.ids], pending: { ...run.pending } };
  const offset = readSince(file, run.offset, (r) => take(next, r));
  return offset === null ? null : { ...next, offset };
}

export const expandHome = (file) => file.replace(/^~(?=[\\/])/, os.homedir());

/** The transcript of the subagent `agentId`, beside the one of its parent, or null. */
export function transcriptOf(parentTranscript, agentId) {
  if (typeof parentTranscript !== 'string' || !parentTranscript.endsWith('.jsonl') || !SLUG.test(agentId ?? '')) return null;
  const parent = expandHome(parentTranscript);
  // Inside a subagent a hook may be given the subagent's own file.
  if (path.basename(parent) === `agent-${agentId}.jsonl`) return parent;
  return path.join(path.dirname(parent), path.basename(parent, '.jsonl'), 'subagents', `agent-${agentId}.jsonl`);
}

/** The `maxTurns` an agent declares, or null when its file or the field is not found. */
export function declaredTurns(agentType, { root = '.', home = os.homedir(), pluginsDir = defaultPluginsDir() } = {}) {
  const [name, plugin] = String(agentType ?? '').split(':').reverse();
  if (!SLUG.test(name ?? '')) return null;
  const files = plugin
    ? pluginRoots(pluginsDir).filter((p) => p.name === plugin).map((p) => path.join(p.root, 'agents', `${name}.md`))
    : [path.join(root, '.claude', 'agents', `${name}.md`), path.join(home, '.claude', 'agents', `${name}.md`)];
  for (const file of files) {
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
    const cap = Number(parseFrontmatter(text).data.maxTurns);
    return Number.isInteger(cap) && cap > 0 ? cap : null;
  }
  return null;
}
