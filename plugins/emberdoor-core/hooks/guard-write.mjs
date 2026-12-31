#!/usr/bin/env node
/**
 * PreToolUse(Write|Edit|NotebookEdit) — three gates:
 *  1. hard deny on credentials being written into tracked files;
 *  2. escalate to the user on protected paths (CI workflows, lockfiles, applied migrations,
 *     lint, formatter and coverage-threshold configs);
 *  3. read-before-write: escalate the first write to an existing file this session never read
 *     (track-read.mjs keeps the ledger). Governed by `readBeforeWrite`, overridable as
 *     `read-before-write`; a new file is never gated, and without a session id it stays silent.
 *
 * With no sign that a person is there (ROADMAP M136) it also asks, where `askWhenNobodyPresent` is on, about a statement only a professional may make, and
 * in a run with a name it refuses what the run sheet does not cover (lib/unattended/in-gates.mjs).
 *
 * The secret and protected-path rules themselves live in lib/write-rules.mjs, which guard-bash
 * applies to shell writes too (ROADMAP M82): one rule list, two gates. Read-before-write is
 * applied here only.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  readGateInput, addContext, failClosedOnCrash, setGateCwd, toolInputOf, payloadCwd, failClosed, gatePolicy, projectRoot, policyOverride, decide, noOpinion, recordMetric,
} from '../lib/emberdoor.mjs';
import { gateRuntimeBlock } from '../lib/preflight.mjs';
import { isKnownAnywhere, ledgerFile, sessionDirName } from '../lib/read-ledger.mjs';
import { refusedWrites } from '../lib/safe-write.mjs';
import { secondFolder, secondFolderReason } from '../lib/state-folder-rules.mjs';
import { stateName } from '../lib/state-folders.mjs';
import {
  isSwitchboardFile, toolWrite, unplainReason, secretExempt, secretIn, secretReason, protectedGlob, protectedReason, switchboardReason, isAlwaysAsked,
} from '../lib/write-rules.mjs';
import { hardLinkedSettings } from '../lib/settings-link.mjs';
import { HOOKS_OFF_WHY, afterTool, settingsHere, switchedOff, textOf } from '../lib/hooks-off.mjs';
import { UNWATCHED } from '../lib/shell-questions.mjs';
import { presenceOf } from '../lib/unattended/presence.mjs';

failClosedOnCrash('guard-write');
const { input, problem } = await readGateInput();
setGateCwd(payloadCwd(input));
const ti = toolInputOf(input);
const pathField = [ti?.file_path, ti?.notebook_path].find((v) => typeof v === 'string');

/**
 * Every text the call could put in the file, whatever the tool is called. An earlier version
 * read `content ?? new_string ?? new_source` — the first field present, regardless of the tool —
 * so an Edit carrying a stray `content` hid the secret in its `new_string`, and a foreign tool
 * whose text sat under `text` was never scanned (appsec review of 0873b87). Now every top-level
 * string field is scanned except the path fields and `old_string` (removing a secret must pass),
 * plus the new strings of an `edits` batch. Bounded: at most MAX_EDITS batch entries.
 */
const NOT_TEXT = new Set(['file_path', 'notebook_path', 'old_string']);
const MAX_EDITS = 1000;
const editEntries = Array.isArray(ti?.edits) ? ti.edits.slice(0, MAX_EDITS).filter((e) => e && typeof e === 'object') : null;
const texts = [
  ...Object.entries(ti || {}).filter(([k, v]) => !NOT_TEXT.has(k) && typeof v === 'string').map(([, v]) => v),
  ...(editEntries || []).flatMap((e) => Object.entries(e).filter(([k, v]) => k !== 'old_string' && typeof v === 'string').map(([, v]) => v)),
];
const tool = typeof input.tool_name === 'string' ? input.tool_name : '';
// What must be readable. Write and Edit name their text field; NotebookEdit may carry none (a
// cell delete). Any other or missing tool name with a path but no text at all is a write this
// gate cannot see into, so it is unreadable rather than "nothing to scan".
const textMissing = tool === 'Write' ? (typeof ti?.content !== 'string' ? 'tool_input.content is missing or not a string on a Write' : null)
  : tool === 'Edit' ? (typeof ti?.new_string !== 'string' && !editEntries ? 'tool_input.new_string is missing or not a string on an Edit' : null)
    : tool === 'NotebookEdit' ? null
      : (texts.length ? null : `no text field found for tool "${tool.replace(/[^\w.-]/g, '').slice(0, 40) || '(none)'}"`);
const unreadable = problem
  || (!ti ? 'tool_input is missing or not an object' : null)
  || (pathField === undefined ? 'tool_input.file_path (or notebook_path) is missing or not a string' : null)
  || textMissing;
const file = pathField || '';
const content = texts.join('\n');

// Nobody may be there (ROADMAP M136). In a run with a name this refuses, before every switch below.
const presence = presenceOf().state;
const run = presence === 'declared' ? (await import('../lib/unattended/in-gates.mjs')).enterRun(input, { problem }) : null;

// Fail closed (Hazard H1, 2026-12-05), after the off-switches: see guard-bash.mjs. The policy
// root, not projectRoot(): a nested `.git` must not switch the gate off (gatePolicy). The read
// ledger stays where track-read.mjs writes it, under projectRoot().
const stateRoot = projectRoot(payloadCwd(input));
const policy = gatePolicy(payloadCwd(input));
if (!policy) noOpinion();
const { root, cfg } = policy;
if (cfg.enforcement === 'off') noOpinion();
// M95: at `runtime.unsupported: "block"` a Claude Code version that does not run a protection
// this project switched on denies every gated call (lib/preflight.mjs). `enforcement: "warn"`
// does not soften it (fact-0009); at the default "warn" this line does nothing and starts nothing.
const runtimeBlock = gateRuntimeBlock(policy);
if (runtimeBlock) {
  recordMetric(root, { kind: 'gate_blocked', gate: 'runtime-unsupported', tool: String(input.tool_name || 'Write').slice(0, 200) });
  decide('PreToolUse', 'deny', runtimeBlock.reason);
}
if (unreadable) failClosed(root, 'guard-write', unreadable, input);
if (!file) noOpinion();
// Where the write lands, under every name a rule can match it by: relative to the session's
// working directory as the tool resolves it, to every governing root, and through symlinks
// (lib/write-rules.mjs, toolWrite).
const sessionCwd = typeof input.cwd === 'string' && input.cwd ? input.cwd : stateRoot;
const where = toolWrite({ policy, stateRoot, cwd: sessionCwd, file });
const { rel, names, targets } = where;

// `.example`, `.sample` and `.template` files hold placeholders: secretExempt() skips them, and
// nothing else (no directory is exempt, issue #180).
if (content && !secretExempt(where)) {
  const secret = secretIn(cfg, content);
  if (secret) {
    recordMetric(root, { kind: 'gate_blocked', gate: `secret:${secret.id}`, file: rel });
    decide('PreToolUse', 'deny', secretReason(secret));
  }
}

// A second state folder beside the project's own (lib/state-folder-rules.mjs).
const second = targets.map(secondFolder).find(Boolean);
if (second) {
  recordMetric(root, { kind: 'gate_blocked', gate: 'second-state-folder', file: rel });
  decide('PreToolUse', 'deny', secondFolderReason(second));
}

// Emberdoor's switchboard: config.json decides whether every gate is on, overrides.json switches a
// rule off, approvals.json satisfies the two-person rule. Each is in DEFAULT_PROTECTED_PATHS, but a
// project's own protectedPaths replaces that list and an override for `protected-path` would
// silence it, so they are checked here on their own: always asked, never overridable.
if (names.some(isSwitchboardFile) || isSwitchboardFile(file) || targets.some((t) => hardLinkedSettings(t, stateRoot))) {
  recordMetric(root, { kind: 'gate_escalated', gate: 'emberdoor-config', file: rel });
  decide('PreToolUse', 'ask', switchboardReason(rel));
}

// The settings of Claude Code can switch every hook off, and with them these gates (lib/hooks-off.mjs).
const watched = settingsHere({ cwd: sessionCwd });
const settings = targets.find((t) => watched(t) === 'file');
if (settings) {
  const before = textOf(settings);
  const after = afterTool(before, ti);
  // An Edit of a file nobody could read here: what it leaves is not known either.
  const off = after === null ? (before === null ? 'before' : null) : switchedOff(before, after);
  if (off) {
    recordMetric(root, { kind: 'gate_escalated', gate: 'hooks-off', file: rel });
    decide('PreToolUse', 'ask', `Emberdoor gate \`hooks-off\`: ${HOOKS_OFF_WHY[off](rel)}\n${UNWATCHED}`);
  }
}

if (!where.plain) {
  recordMetric(root, { kind: 'gate_escalated', gate: 'protected-path', file: rel });
  decide('PreToolUse', 'ask', `Emberdoor gate \`protected-path\`: ${unplainReason('This call writes')}`);
}

const hit = protectedGlob(cfg.protectedPaths, names);
if (hit && (isAlwaysAsked(hit) || !policyOverride(policy, 'protected-path'))) {
  recordMetric(root, { kind: 'gate_escalated', gate: 'protected-path', file: rel });
  decide('PreToolUse', 'ask', protectedReason({ ...where, hit }));
}

// No sign of a person, and a statement that only a professional may make: asked, never refused, where the project chose it.
const claimed = cfg.askWhenNobodyPresent === true && presence === 'unknown' && content ? (await import('../lib/unattended/in-gates.mjs')).whyAskText(content) : null;
if (claimed) {
  recordMetric(root, { kind: 'gate_escalated', gate: 'unattended', file: rel });
  decide('PreToolUse', 'ask', claimed);
}

if (cfg.readBeforeWrite !== false && sessionDirName(input.session_id)) {
  // Relative to the session's working directory, as track-read.mjs resolves it.
  const target = path.resolve(sessionCwd, file);
  let exists = false;
  try { exists = fs.statSync(target).isFile(); } catch { /* a new file is never gated */ }
  if (exists && !isKnownAnywhere(stateRoot, input.session_id, target) && !policyOverride(policy, 'read-before-write')) {
    // M100: an Edit replaces only an exact `old_string` the agent supplied, so content it never
    // saw cannot be overwritten by it; the question is worth asking only for a whole-file Write.
    // Such an Edit is a warning in the model's context, recorded as `gate_warned`, never an `ask`.
    // `replace_all` also changes places the agent did not see, and an empty `old_string` names no
    // text at all, so those two are asked about like a Write (third review F8).
    const namesItsText = (e) => typeof e?.old_string === 'string' && e.old_string !== '' && (e.replace_all === undefined || e.replace_all === false);
    if (tool === 'Edit' && (editEntries ?? [ti]).every(namesItsText)) {
      recordMetric(root, { kind: 'gate_warned', gate: 'read-before-write', file: rel });
      addContext('PreToolUse', `Emberdoor gate \`read-before-write\`: \`${rel}\` was not read in this session. This Edit replaces only the exact text it names, so it proceeds; read the file first if you are unsure of its content.`);
    }
    recordMetric(root, { kind: 'gate_escalated', gate: 'read-before-write', file: rel });
    // A linked ledger folder is never written, so reading the file would not help: say so.
    const [refused] = refusedWrites(stateRoot, [ledgerFile(stateRoot, input.session_id)]);
    decide('PreToolUse', 'ask',
      `\`${rel}\` already exists and has not been read in this session, so this write would replace content that was never seen.\n` +
      `Read the file first, or confirm the overwrite. To switch this check off for a while, add an expiring override for the gate \`read-before-write\` in ${stateName(root)}/overrides.json.${refused ? `\nEmberdoor cannot record what this session reads: ${refused}` : ''}`);
  }
}
noOpinion();
