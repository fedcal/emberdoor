/**
 * Read the end of a session transcript and turn it into ordered events (ROADMAP M94).
 *
 *   readTail(file)            the last TAIL_BYTES (64 KiB) of the file as complete lines. The whole file
 *                             used to be read to keep 400 lines of it (performance defect D6).
 *   turnEvents(lines, ctx)    the edits and verification runs of the turn that is ending, oldest
 *                             first, with what the transcript recorded about how each run ended.
 *
 * An exit code is read, not assumed. Claude Code records a failed shell call as a tool_result
 * with `is_error: true` whose text starts "Exit code N"; a result that is not an error is exit 0;
 * a call the user rejected or interrupted, and a call with no recorded result, have no exit code
 * (null), and null is never read as 0. Node standard library only.
 */
import fs from 'node:fs';
import { commandEvents, ignoredTarget, parseTestCounts, failedTestIds } from './stacks.mjs';

// Small on purpose: a claim that the window already backs is decided from it alone, and anything
// else is re-read from TAIL_BYTES_WIDE before it is judged (lib/receipt-build.mjs).
export const TAIL_BYTES = 64 * 1024;
export const TAIL_BYTES_WIDE = 4 * 1024 * 1024;
const EDIT_TOOLS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);
const SHELL_TOOLS = new Set(['Bash', 'PowerShell']);
// A file written through an MCP server: mcp__filesystem__write_file, …__edit_file, …__create_text_file.
const MCP_FILE_WRITE = /^mcp__[\w-]+__(?:(?:write|edit|create|append|patch|update|save|replace)_?(?:text_?)?(?:file|notebook)s?|str_replace\w*|apply_patch)$/i;
// A file name reaches a receipt, a refusal and the parent's context: one line, bounded.
// eslint-disable-next-line no-control-regex
const fileName = (f) => String(f).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').slice(0, 300);
const isEditTool = (name) => EDIT_TOOLS.has(name) || MCP_FILE_WRITE.test(name);

/**
 * @returns {{lines: string[], truncated: boolean, bytesRead: number, size: number}}
 * `truncated`: the file is longer than what was read; the partial first line is dropped.
 * Throws when the file cannot be opened: the caller decides what could-not-measure means.
 */
export function readTail(file, { maxBytes = TAIL_BYTES } = {}) {
  const fd = fs.openSync(file, 'r');
  try {
    const { size } = fs.fstatSync(fd);
    const start = Math.max(0, size - maxBytes);
    const buffer = Buffer.alloc(size - start);
    let bytesRead = 0;
    while (bytesRead < buffer.length) {
      const n = fs.readSync(fd, buffer, bytesRead, buffer.length - bytesRead, start + bytesRead);
      if (n === 0) break;
      bytesRead += n;
    }
    let text = buffer.toString('utf8', 0, bytesRead);
    if (start > 0) {
      const nl = text.indexOf('\n');
      text = nl < 0 ? '' : text.slice(nl + 1);
    }
    return { lines: text.split('\n').filter((l) => l.trim()), truncated: start > 0, bytesRead, size };
  } finally {
    fs.closeSync(fd);
  }
}

function textOf(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content.map((c) => (typeof c === 'string' ? c : typeof c?.text === 'string' ? c.text : '')).join('\n');
}

/** How a tool call ended, from its tool_result block. */
function outcome(result) {
  if (!result) return { ran: null, exitCode: null, output: '' };
  const output = textOf(result.content);
  if (result.is_error !== true) return { ran: true, exitCode: 0, output };
  const m = /^(?:Error: )?Exit code (\d+)/.exec(output);
  return m ? { ran: true, exitCode: Number(m[1]), output } : { ran: false, exitCode: null, output };
}

/**
 * The events of the turn that is ending, oldest first.
 *
 * The walk goes backwards from the end and stops at the user message that opened the turn: a
 * verification run in an earlier turn is not evidence about the claim being made now.
 *
 * @returns {{events: Array, reachedTurnStart: boolean, userText: string, finalText: string, parsed: number}}
 * finalText: the last assistant text of the turn, or the `message` of its SubagentHandback call.
 * events: `{type:'edit', tool, file, at}` and
 *         `{type:'run', kind, runner, command, exitCode, masked, at, tests, failed}`.
 */
export function turnEvents(lines, { data, profiles = null, checks = null, root = null } = {}) {
  const results = new Map();
  const calls = [];
  let reachedTurnStart = false;
  let userText = '';
  let finalText = null;
  let parsed = 0;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    let entry;
    try { entry = JSON.parse(lines[i]); } catch { continue; }
    if (entry === null || typeof entry !== 'object') continue;
    parsed += 1;
    // A transcript also holds records that wrap a message without being a turn of the
    // conversation (`api-request-blob` carries role "user" and the same tool results; observed in
    // Claude Code 2.1.339). Only user and assistant entries are read; one with no type is, too.
    if (typeof entry.type === 'string' && entry.type !== 'user' && entry.type !== 'assistant') continue;
    // A compaction summary is written in the middle of a turn; it is not the prompt that opened it.
    if (entry.isCompactSummary === true || entry.isVisibleInTranscriptOnly === true) continue;
    const role = entry.message?.role ?? entry.role;
    const content = entry.message?.content ?? entry.content ?? '';
    const blocks = Array.isArray(content) ? content : [];
    let carriesResult = false;
    for (const c of blocks) {
      if (c?.type === 'tool_result' && c.tool_use_id) { results.set(c.tool_use_id, c); carriesResult = true; }
    }
    const reminder = typeof content === 'string' && /^\s*<system-reminder[\s>]/.test(content);
    if (role === 'user' && !carriesResult && entry.isMeta !== true && !reminder) { reachedTurnStart = true; userText = textOf(content); break; }
    // What the turn ends on: its last text, or the report a subagent hands back through a tool.
    if (finalText === null && role === 'assistant') {
      for (let b = blocks.length - 1; b >= 0 && finalText === null; b -= 1) {
        const c = blocks[b];
        if (c?.type === 'text' && typeof c.text === 'string' && c.text.trim()) finalText = c.text;
        else if (c?.type === 'tool_use' && c.name === 'SubagentHandback' && typeof c.input?.message === 'string') finalText = c.input.message;
      }
      if (finalText === null && typeof content === 'string' && content.trim()) finalText = content;
    }
    for (let b = blocks.length - 1; b >= 0; b -= 1) {
      const c = blocks[b];
      if (c?.type === 'tool_use' && typeof c.name === 'string') calls.push({ call: c, at: typeof entry.timestamp === 'string' ? entry.timestamp : null, result: c.id ? results.get(c.id) : undefined });
    }
  }
  const events = [];
  for (const { call, at, result } of calls.reverse()) {
    const end = outcome(result);
    if (isEditTool(call.name)) {
      // A rejected or failed edit changed nothing. One with no recorded result is counted: the
      // conservative reading of a file that may have changed.
      if (result?.is_error === true) continue;
      const file = call.input?.file_path ?? call.input?.notebook_path ?? call.input?.path ?? call.input?.filePath ?? call.input?.filename ?? null;
      // A scratch file, a blackboard artifact or a file of another project is not this project's code.
      if (typeof file === 'string' && ignoredTarget(file, root, data)) continue;
      events.push({ type: 'edit', tool: call.name, file: typeof file === 'string' ? fileName(file) : null, at });
      continue;
    }
    if (!SHELL_TOOLS.has(call.name) || end.ran === false) continue;
    const parts = commandEvents(call.input?.command ?? '', { data, profiles, checks, root });
    // A command sent to the background — by the call, or by the runtime when it outlives the
    // limit — has only a launch notice for a result: not an error, and not an exit code either.
    const background = call.input?.run_in_background === true || /^\s*Command (?:running in background|was moved to the background)/.test(end.output);
    if (background) { end.exitCode = null; }
    // A shell call that neither verifies nor writes is still a fact the gate can use without
    // knowing the stack: something ran, and its result was or was not an error.
    if (!parts.length) events.push({ type: 'shell', exitCode: end.exitCode, at });
    for (const part of parts) {
      if (part.type === 'write') { events.push({ type: 'edit', tool: call.name, file: part.file === null ? null : fileName(part.file), at }); continue; }
      events.push({
        type: 'run', kind: part.kind, runner: part.runner, command: part.command, masked: part.masked || background, maskedBy: background ? 'background' : part.maskedBy ?? null, at,
        exitCode: part.masked || background ? null : end.exitCode,
        tests: parseTestCounts(part.runner, end.output, data),
        failed: failedTestIds(part.runner, end.output, data),
      });
    }
  }
  return { events, reachedTurnStart, userText, finalText: finalText ?? '', parsed };
}
