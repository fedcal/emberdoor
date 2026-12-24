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
 * (null), and null is never read as 0. The structured result of the entry (`toolUseResult`) is
 * read before the text (review finding H1): `backgroundTaskId` marks a run that went to the
 * background — by the call, by the user, or because it outlived its time limit — and such a run
 * has no exit code, whatever its text says; `interrupted`, `timedOutAfterMs`,
 * `returnCodeInterpretation` (a non-zero status the runtime did not call an error) and
 * `hiddenRunFailure` take the credit away too. An empty result is never evidence of a pass.
 *
 * Every entry carries the directory the session was in (`cwd`): a command and a relative path are
 * read from there. Node standard library only.
 */
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { commandEvents, ignoredTarget, failedTestIds } from './stacks.mjs';
import { outputVerdict, NO_OUTPUT, summaryIn } from './run-output.mjs';
import { showsNoTest, speaksOfFailure } from './test-reach.mjs';
import { hiddenVerdict, showsFailure, printedCode } from './hidden-exit.mjs';
import { hasStarted } from './shell-flow.mjs';
import { projectPlaces } from './project-paths.mjs';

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
// Any other MCP tool whose name says it writes and whose input names a path (review finding N9);
// a tool that also names an owner or a repository writes somewhere else (an issue, a pull request).
const MCP_WRITE_VERB = /^mcp__[\w-]+__(?:[a-z]+_)*(?:write|edit|create|append|patch|update|save|replace|insert|move|rename|delete|remove)(?:_[a-z]+)*$/i;
const PATH_KEYS = ['file_path', 'notebook_path', 'path', 'filePath', 'filename', 'relative_path', 'pathInProject', 'destination', 'file']; // not `source`: what a note or a copy comes from
const pathOf = (input) => PATH_KEYS.map((k) => input?.[k]).find((v) => typeof v === 'string' && v) ?? null;
const isEditTool = (name, input) => EDIT_TOOLS.has(name) || MCP_FILE_WRITE.test(name)
  || (MCP_WRITE_VERB.test(name) && pathOf(input) !== null && !['owner', 'repo', 'repository'].some((k) => k in (input ?? {})));
const scratch = (file, data) => data.scratchPrefixes.some((p) => String(file).replace(/\\/g, '/').startsWith(p));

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

/** The notices of Claude Code for a command that went to the background (2.1.339 to 2.1.352), anywhere in the text. */
const BACKGROUND = /^Command (?:running in background|was manually backgrounded|was moved to the background|did not complete within its [^\n]{0,40}timeout)/m;
/** An error result of a call that ran and was cut short: by the user, or by its time limit. */
const CUT_SHORT = /^\s*(?:\[Request interrupted by user|Command timed out after )/;
const MAX_OUTPUT = 256 * 1024;
/** Tools that hand the work to another agent. */
const SUBAGENT = /^(?:Agent|Task)$/;

/**
 * How a tool call ended, from its tool_result block and the entry's structured result.
 * unproved: why an exit status of 0 is not evidence ('background', 'interrupted', 'nonzero',
 * 'failure', 'empty'); null when it is.
 */
function outcome(result, structured, input, ended) {
  if (!result) return { ran: null, exitCode: null, output: '', unproved: null };
  const output = textOf(result.content).slice(-MAX_OUTPUT);
  const s = structured !== null && typeof structured === 'object' ? structured : {};
  let unproved = null;
  if (typeof s.backgroundTaskId === 'string' || s.backgroundedByUser === true || Number.isFinite(s.timedOutAfterMs) || input?.run_in_background === true || BACKGROUND.test(output)) unproved = 'background';
  else if (s.interrupted === true) unproved = 'interrupted';
  else if (typeof s.hiddenRunFailure === 'string' && s.hiddenRunFailure) unproved = 'failure';
  else if (typeof s.returnCodeInterpretation === 'string' && s.returnCodeInterpretation) unproved = 'nonzero';
  // It ended after the call returned: its exit code is known, and what it printed went to a file.
  if (unproved === 'background' && ended !== undefined) return { ran: true, exitCode: ended, output: '', unproved: null, unseen: true };
  if (result.is_error !== true) {
    if (!unproved && output.trim() === '') unproved = 'empty';
    return { ran: true, exitCode: unproved ? null : 0, output, unproved, silent: NO_OUTPUT.test(output) };
  }
  const m = /^(?:Error: )?Exit code (\d+)/.exec(output);
  if (m) return { ran: true, exitCode: Number(m[1]), output, unproved: null };
  // An error with no exit code was refused before it ran; one that was interrupted or timed out ran, and may have written.
  if (!unproved && CUT_SHORT.test(output)) unproved = 'interrupted';
  return unproved ? { ran: true, exitCode: null, output, unproved } : { ran: false, exitCode: null, output, unproved: null };
}

/** Reasons of the line under which the command still ran, so how the call ended is the better reason. */
const CAN_RUN = new Set(['list', 'construct', 'unplaced']);

/**
 * How a background command ended, from the notice the runtime writes when it does: an attachment in
 * the middle of a turn, or the user entry that opens the next one. Only an entry the runtime marks
 * as its own notification is read, and it names the call it is about.
 */
function backgroundEnd(entry) {
  const a = entry.type === 'attachment' ? entry.attachment : null;
  if ((a ?? entry).origin?.kind !== 'task-notification') return null;
  const text = a ? textOf(a.prompt) : textOf(entry.message?.content ?? '');
  const id = /<tool-use-id>([\w-]{1,100})<\/tool-use-id>/.exec(text)?.[1];
  const code = /<status>(?:completed|failed)<\/status>\s*<summary>Background command [^\n]*(?:completed \(exit code |failed with exit code )(\d{1,3})\b[^"\n]*<\/summary>/.exec(text.slice(0, 20000))?.[1];
  return id && code !== undefined ? { id, exitCode: Number(code) } : null;
}

/** Hook feedback of this gate, written by the runtime (not by the agent) when it refused a stop. */
const OWN_REFUSAL = /^Stop hook feedback:[\s\S]{0,400}?Foundry gate `verify-before-claiming`/;
const isNotification = (entry, content) => entry.origin?.kind === 'task-notification' || (typeof content === 'string' && /^\s*<task-notification>/.test(content));
/** Did the entry end a turn (the assistant stopped and waited)? */
const endsTurn = (entry) => (entry?.message?.role ?? entry?.role) === 'assistant' && entry?.message?.stop_reason === 'end_turn';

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
export function turnEvents(lines, { data, profiles = null, checks = null, root = null, cwd = null } = {}) {
  const results = new Map();
  const ends = new Map(); // background calls, by id, with the exit code they ended with
  const calls = [];
  let reachedTurnStart = false;
  let userText = '';
  let finalText = null;
  let parsed = 0;
  let refusals = 0;
  let turnKey = null;
  const places = root ? projectPlaces(root) : null;
  const entryAt = (i) => { try { const e = JSON.parse(lines[i]); return e !== null && typeof e === 'object' ? e : null; } catch { return null; } };
  /** The entry before `i` that is a turn of the conversation. */
  const before = (i) => {
    for (let j = i - 1; j >= 0 && j >= i - 50; j -= 1) {
      const e = entryAt(j);
      if (e && (typeof e.type !== 'string' || e.type === 'user' || e.type === 'assistant') && e.isMeta !== true) return e;
    }
    return null;
  };
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const entry = entryAt(i);
    if (entry === null) continue;
    parsed += 1;
    const ended = backgroundEnd(entry);
    if (ended && !ends.has(ended.id)) ends.set(ended.id, ended.exitCode);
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
    const own = blocks.filter((c) => c?.type === 'tool_result' && c.tool_use_id);
    // The structured result belongs to the one tool result of its entry; with several it is nobody's.
    for (const c of own) { results.set(c.tool_use_id, { block: c, structured: own.length === 1 ? entry.toolUseResult ?? null : null }); carriesResult = true; }
    const reminder = typeof content === 'string' && /^\s*<system-reminder[\s>]/.test(content);
    if (role === 'user' && entry.isMeta === true && typeof content === 'string' && OWN_REFUSAL.test(content)) refusals += 1;
    // A task notification opens a turn only when the turn before it had ended; one that arrives while the
    // agent works is not the prompt of the turn, and the walk goes on.
    if (role === 'user' && !carriesResult && entry.isMeta !== true && !reminder && (!isNotification(entry, content) || endsTurn(before(i)))) {
      reachedTurnStart = true;
      userText = textOf(content);
      turnKey = typeof entry.uuid === 'string' ? entry.uuid.slice(0, 100) : createHash('sha256').update(`${entry.timestamp ?? ''}\n${userText.slice(0, 4000)}`).digest('hex').slice(0, 32);
      break;
    }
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
      if (c?.type === 'tool_use' && typeof c.name === 'string') calls.push({ call: c, at: typeof entry.timestamp === 'string' ? entry.timestamp : null, cwd: typeof entry.cwd === 'string' ? entry.cwd : cwd, result: c.id ? results.get(c.id) : undefined });
    }
  }
  const events = [];
  let outside = 0;
  for (const { call, at, cwd: dir, result } of calls.reverse()) {
    const end = outcome(result?.block, result?.structured, call.input, ends.get(call.id));
    if (isEditTool(call.name, call.input)) {
      // A rejected or failed edit changed nothing. One with no recorded result is counted: the
      // conservative reading of a file that may have changed.
      if (result?.block?.is_error === true) continue;
      const file = pathOf(call.input);
      // A scratch file, a blackboard artifact or a file of another project is not this project's code.
      if (typeof file === 'string' && ignoredTarget(file, root, data, { places, cwd: dir })) {
        if (places && !places.place(file, dir).inside && !scratch(file, data)) outside += 1;
        continue;
      }
      const where = typeof file === 'string' ? places?.place(file, dir) : null;
      events.push({ type: 'edit', tool: call.name, file: typeof file === 'string' ? fileName(file) : null, at, checkout: where?.checkout ?? '', rel: where?.rel ?? null });
      continue;
    }
    // A call refused before it ran wrote nothing; one that was interrupted or timed out may have.
    if (SUBAGENT.test(call.name) && result?.block?.is_error !== true) { events.push({ type: 'change', command: null, at, checkout: null }); continue; } // what it edits is not in this transcript
    if (!SHELL_TOOLS.has(call.name) || end.ran === false) continue;
    const parts = commandEvents(call.input?.command ?? '', { data, profiles, checks, root, places, cwd: dir, shell: call.name === 'PowerShell' ? 'powershell' : 'bash' });
    // A shell call that neither verifies nor writes is still a fact the gate can use without
    // knowing the stack: something ran, and its result was or was not an error.
    if (!parts.some((p) => p.type === 'verify')) {
      const writes = parts.filter((p) => p.type === 'write');
      if (!writes.length) events.push({ type: 'shell', exitCode: end.exitCode, at });
    }
    for (const line of parts) {
      if (line.type === 'change') { events.push({ type: 'change', command: line.command, at, checkout: line.checkout }); continue; }
      const part = end.unseen && line.type === 'verify' ? { ...line, ownOutput: false, shown: null } : line;
      if (part.type === 'write') { events.push({ type: 'edit', tool: call.name, file: part.file === null ? null : fileName(part.file), at, checkout: part.checkout ?? null, rel: part.rel ?? null, ...(part.soft ? { soft: true } : {}), ...(part.placeless ? { placeless: true } : {}) }); continue; }
      // The exit code of the line is not the test run's, but the summary its runner printed is (review of 2026-12-24, B3).
      // `… | grep x` as the last command ends with 1 when nothing matched: that status is about the filter.
      const noMatch = part.masked && part.endsInMatch && (end.exitCode === 1 || end.unproved === 'nonzero');
      const cutShort = noMatch && end.unproved === 'nonzero' ? null : end.unproved;
      const exitCode = noMatch ? 0 : end.exitCode;
      const ended = end.ran === true && !cutShort;
      // An exit code the line printed is the run's own, and outranks what its output looks like.
      const code = part.maskedBy === 'list' && ended && part.codes?.length ? printedCode(part.codes, end.output) : null;
      const mine = code === 0 || (Number.isInteger(code) && part.onlyOne) ? code : null;
      const hidden = part.shown && part.maskedBy === 'list' && ended && code === null ? hiddenVerdict(part, end.output, exitCode, data) : null;
      const verdict = hidden ? { tests: hidden.tests, problem: null } : mine === 0 ? outputVerdict({ ...part, ownOutput: true }, end.output, data) : part.masked || end.exitCode !== 0 ? { tests: null, problem: null } : outputVerdict(part, end.output, data);
      // How the call ended speaks before how the line hides it: a run in the background has no result yet, filter or not.
      const byLine = mine !== 0 && part.masked && !(cutShort && CAN_RUN.has(part.maskedBy)) ? part.maskedBy : null;
      const unproved = hidden?.verdict === 'passed' ? null : byLine ?? cutShort ?? (verdict.problem ? 'contradicted' : null);
      // Exit code 0, and nothing says that a test ran: `npm test` runs whatever the script is.
      const unshown = part.kind === 'test' && unproved === null && !hidden && exitCode === 0 && showsNoTest(part, end.output, { positive: verdict.positive === true, unseen: end.unseen === true }, data);
      const reason = unshown ? 'unshown' : unproved;
      events.push({
        type: 'run', kind: part.kind, runner: part.runner, command: part.command, masked: reason !== null, maskedBy: reason, at,
        exitCode: part.masked || end.unproved || verdict.unknown ? null : end.exitCode,
        contradiction: verdict.problem,
        ...(hidden?.verdict === 'passed' || (mine === 0 && reason === null) ? { provedBy: 'output' } : {}),
        ...(mine ? { printedCode: mine } : {}),
        ...(mine || hidden?.verdict === 'failed' || verdict.counts?.failed > 0 || unproved === 'failure' ? { failedOutput: true } : {}),
        ...(part.masked && ended ? { started: hidden?.seen === true || code !== null || (part.kind === 'test' && summaryIn(end.output, data)) || hasStarted(part.started, noMatch ? 1 : end.exitCode), showsFailure: (Number.isInteger(code) && code !== 0) || showsFailure(end.output, exitCode, part.alone === true, data) } : {}),
        ...(unshown ? { started: true, showsFailure: false, failureWord: speaksOfFailure(end.output) } : {}),
        dir: part.dir ?? '',
        checkout: part.checkout === undefined ? '' : part.checkout,
        env: part.env ?? [],
        tests: part.runner ? verdict.tests ?? null : null,
        failed: failedTestIds(part.runner, end.output, data),
      });
    }
  }
  return { events, reachedTurnStart, userText, finalText: finalText ?? '', parsed, refusals, turnKey, outside };
}
