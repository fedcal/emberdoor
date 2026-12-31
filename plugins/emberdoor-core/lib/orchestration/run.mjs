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
 * BACKGROUND WORK. An agent can close its turn while a command or a subagent it sent to the background
 * still runs, and the runtime wakes it when that ends: seen 134 times in 150 local runs (2026-12-31).
 * `open` holds the ids of the background work whose end was not reported.
 *
 * COMMITS. `commits` holds the ids git named in the results of commands, `shell` when the commands ran. Whether a
 * commit is the agent's is decided in work.mjs, never from the words of a command.
 *
 * WHAT IS KEPT: counts, ids, times and fixed words. No other text of the transcript leaves this module.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseFrontmatter } from '../emberdoor.mjs';
import { defaultPluginsDir, pluginRoots } from '../plugins.mjs';
import { handoffFile } from './checkpoint.mjs';

const CHUNK = 1024 * 1024;
/** Never read more than this in one go; the largest local transcript was 53 MB. */
export const MAX_TRANSCRIPT_BYTES = 128 * 1024 * 1024;
/** A line longer than this is a pasted file or a picture; it is skipped unread. */
const MAX_LINE = 8 * 1024 * 1024;
export const SLUG = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const HANDOFF_STATUS = new Set(['complete', 'partial', 'awaiting-reply', 'blocked', 'in-progress']);
const KEEP_IDS = 8;
export const KEEP_COMMITS = 64;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const blocksOf = (r) => (Array.isArray(r.message?.content) ? r.message.content.filter(isObject) : []);
const count = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

/**
 * Call `each` with every JSON object written after byte `offset`, and with where it is: `{ line, from, bytes }`, lines
 * counted from `offset`. `counted` gets the number of whole lines. Returns the offset after the last
 * whole line, or null when the file cannot be read, is not a plain file, shrank, or grew by more than `most` bytes.
 */
export function readSince(file, offset, each, counted = () => {}, most = MAX_TRANSCRIPT_BYTES) {
  let fd;
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size < offset || stat.size - offset > most) return null;
    fd = fs.openSync(file, 'r');
  } catch { return null; }
  let line = 0;
  const take = (buf, from) => {
    let record;
    try { record = JSON.parse(buf.toString('utf8')); } catch { return; /* not a record */ }
    if (isObject(record)) each(record, { line, from, bytes: buf.length });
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
        line += 1;
        if (size + nl - from <= MAX_LINE) take(Buffer.concat([...parts, buffer.subarray(from, nl)]), done);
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
    counted(line);
    return done;
  } catch { return null; } finally { fs.closeSync(fd); }
}

/** Changes when a stored run would be missing something: it is then read again from the start. */
export const RUN_FORMAT = 5;
export const newRun = () => ({
  format: RUN_FORMAT, offset: 0, turns: 0, ids: [], end: 'none', artifactWritten: false, wave: null, handoff: null,
  contextTokens: 0, handoffTokens: 0, handoffs: 0, starts: 0, pending: {},
  open: {}, commits: [], shell: [], artifacts: [], lastAt: null,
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
  if (block.name === 'TaskStop' || block.name === 'KillShell') return { what: 'stop', task: String(input.task_id ?? input.shell_id ?? '').slice(0, 64) };
  if (/(?:^|__)blackboard_write$/.test(String(block.name))) {
    const status = input.schema === 'handoff.v2' ? input.data?.status : null;
    const named = SLUG.test(input.wave ?? '') && SLUG.test(input.agent ?? '');
    return { what: 'artifact', ...(named && { artifact: `${input.wave}/${input.agent}` }), ...(SLUG.test(input.wave ?? '') && { wave: input.wave }), ...(HANDOFF_STATUS.has(status) && { handoff: status }) };
  }
  const file = block.name === 'Write' ? handoffFile(input) : null;
  if (file && HANDOFF_STATUS.has(file.data.status)) return { what: 'artifact', artifact: `${file.wave}/${file.agent}`, wave: file.wave, handoff: file.data.status };
  const shell = block.name === 'Bash' || block.name === 'PowerShell';
  return { what: 'other', ...(shell && { shell }) };
}

const momentOf = (r) => { const t = Date.parse(r.timestamp ?? ''); return Number.isFinite(t) ? t : null; };
/** When commands ran, `[from, to]`; null: not known, or still running. Many are joined, which only widens them. */
const KEEP_SPANS = 400;
function addSpan(spans, span) {
  const all = [...spans, span];
  return all.length <= KEEP_SPANS ? all : [[all[0][0], all[0][1] === null || all[1][1] === null ? null : Math.max(all[0][1], all[1][1])], ...all.slice(2)];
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
      run.pending[b.id] = { ...describeCall(b), at: momentOf(r) };
    }
  }
}

const TASK_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const resultText = (b) => (typeof b.content === 'string' ? b.content : Array.isArray(b.content) ? b.content.map((x) => (typeof x?.text === 'string' ? x.text : '')).join('\n') : '');
/** The runtime's own sentence, at the start of a line of a shell result, where the record has no field for the id. */
const SENT_TO_BACKGROUND = /^Command (?:running in background with ID: |[^\n]{0,160}\bbackground \(ID: )([A-Za-z0-9]{2,40})\b/m;

/** The id of the work this result says goes on in the background, or null. */
function backgroundOf(call, b, r) {
  const u = r.toolUseResult;
  const known = isObject(u) ? u.backgroundTaskId ?? (u.isAsync || u.status === 'async_launched' ? u.agentId : null) : null;
  const id = known ?? (call.shell && !isObject(u) ? SENT_TO_BACKGROUND.exec(resultText(b))?.[1] : null);
  return TASK_ID.test(id ?? '') ? id : null;
}

/** What `git commit` prints: `[branch 1a2b3c4] subject`. Nothing with `--quiet`. */
const COMMITTED = /^\[[^\]\n]{1,200} ([0-9a-f]{7,64})\]/gm;

const ENDED = new Set(['completed', 'failed', 'stopped', 'killed', 'cancelled']);
/** A notice of the runtime: background work that ended is closed, and one that comes as a message wakes the agent. */
function takeNotice(run, r) {
  const text = JSON.stringify(r.message?.content ?? r.attachment?.prompt ?? '');
  const id = /<task-id>([A-Za-z0-9._-]{1,64})<\/task-id>/.exec(text)?.[1];
  const origin = r.origin ?? r.attachment.origin;
  if (id && (ENDED.has(/<status>([a-z]{1,20})<\/status>/.exec(text)?.[1]) || origin.turnLimit || origin.failure)) delete run.open[id];
  if (r.type === 'user' && ['text', 'report'].includes(run.end)) run.end = 'work';
}

function takeResults(run, r) {
  for (const b of blocksOf(r)) {
    const call = b.type === 'tool_result' ? run.pending[b.tool_use_id] : undefined;
    if (!call) continue;
    delete run.pending[b.tool_use_id];
    // A text beside a tool call is not a closing text: the result came after it.
    if (call.what !== 'report' || b.is_error) run.end = 'work';
    const sent = b.is_error ? null : backgroundOf(call, b, r);
    if (call.shell) {
      // A command that failed may have committed before it did.
      run.shell = addSpan(run.shell, [call.at ?? null, sent ? null : momentOf(r)]);
      run.commits = [...new Set([...run.commits, ...[...resultText(b).matchAll(COMMITTED)].map((m) => m[1])])].slice(-KEEP_COMMITS);
    }
    if (b.is_error) continue;
    if (sent) run.open[sent] = true;
    if (call.what === 'stop') delete run.open[call.task];
    if (call.artifact) run.artifacts = [...new Set([...run.artifacts, call.artifact])].slice(-KEEP_IDS);
    if (call.what === 'artifact') run.artifactWritten = true;
    if (call.wave) run.wave = call.wave;
    if (call.handoff) { Object.assign(run, { handoff: call.handoff, handoffTokens: run.contextTokens, handoffs: run.handoffs + 1 }); }
  }
}

function take(run, r) {
  if (typeof r.timestamp === 'string' && Number.isFinite(Date.parse(r.timestamp))) run.lastAt = r.timestamp;
  if ((r.origin ?? r.attachment?.origin)?.kind === 'task-notification') takeNotice(run, r);
  if (startsRun(r)) Object.assign(run, { turns: 0, ids: [], end: 'none', starts: run.starts + 1 });
  else if (r.isCompactSummary) Object.assign(run, { contextTokens: 0, handoffTokens: 0 });
  else if (r.type === 'assistant') takeReply(run, r);
  else if (r.type === 'user') takeResults(run, r);
}

/** `run` with what `file` holds after `run.offset`, or null when it cannot be read. `run` is not changed. */
export function advance(file, run = newRun()) {
  const next = { ...run, ids: [...run.ids], pending: { ...run.pending }, open: { ...run.open } };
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
