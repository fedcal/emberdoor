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
 * The secret and protected-path rules themselves live in lib/write-rules.mjs, which guard-bash
 * applies to shell writes too (ROADMAP M82): one rule list, two gates. Read-before-write is
 * applied here only.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  readGateInput, failClosedOnCrash, setGateCwd, toolInputOf, payloadCwd, failClosed, gatePolicy, projectRoot, policyOverride, decide, noOpinion, recordMetric,
} from '../lib/foundry.mjs';
import { gateRuntimeBlock } from '../lib/preflight.mjs';
import { isKnown, sessionDirName } from '../lib/read-ledger.mjs';
import {
  SWITCHBOARD, writeNames, secretExempt, findSecret, secretReason, protectedGlob, protectedReason, switchboardReason, layerReason,
} from '../lib/write-rules.mjs';
import { expandHome, hardLinkedSwitchboard, personalLayerHit } from '../lib/config-layers.mjs';

failClosedOnCrash('guard-write');
const { input, problem, tooLarge } = await readGateInput();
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

// Fail closed (Hazard H1, 2026-12-05), after the off-switches: see guard-bash.mjs. The policy
// root, not projectRoot(): a nested `.git` must not switch the gate off (gatePolicy). The read
// ledger stays where track-read.mjs writes it, under projectRoot().
const stateRoot = projectRoot(payloadCwd(input));
const policy = gatePolicy(payloadCwd(input));
// M95 (D34): the configuration layers. A personal layer may switch gates off, so a write to a
// layer file is the one thing judged AHEAD of the two off-switches below, and only for a call
// this gate could read:
//  - the global, the managed and the local file are asked in every session, also in a project
//    that never ran `foundry init` (nothing is recorded there: recording would create .foundry/);
//  - every switchboard file stays asked under `enforcement: "off"`, whichever layer set it.
// No override and no approval is consulted. Everything else keeps the off-switches.
const layerCwd = payloadCwd(input) || stateRoot;
// A payload over the read cap names a file nobody saw (issue #229): asked ahead of the off-switches too.
if (tooLarge && (!policy || policy.cfg.enforcement === 'off')) {
  decide('PreToolUse', 'ask', 'Foundry gate `guard-write` could not read this write: the call is larger than a hook may read, so nothing shows that it leaves the Foundry configuration files alone.');
}
const chain = policy ? policy.chain : [];
const targets = !unreadable && file ? [...new Set([file, expandHome(file)])].map((f) => path.resolve(layerCwd, f)) : [];
const personalLayer = targets.map((t) => personalLayerHit(t, undefined, chain)).find(Boolean) ?? null;
// A hard link to a team file is that file under another name.
const linked = targets.map((t) => hardLinkedSwitchboard(t, chain)).find(Boolean) ?? null;
if (!policy) {
  if (personalLayer) decide('PreToolUse', 'ask', layerReason(personalLayer));
  noOpinion();
}
const { root, cfg } = policy;
if (cfg.enforcement === 'off') {
  if (!unreadable && file) {
    const off = writeNames({ policy, stateRoot, cwd: layerCwd, file });
    if (personalLayer || linked || off.names.some((n) => SWITCHBOARD.test(n)) || SWITCHBOARD.test(file)) {
      recordMetric(root, { kind: 'gate_escalated', gate: 'foundry-config', file: off.rel });
      decide('PreToolUse', 'ask', personalLayer ? layerReason(personalLayer) : switchboardReason(linked ?? off.rel));
    }
  }
  noOpinion();
}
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
// (lib/write-rules.mjs, writeNames).
const sessionCwd = typeof input.cwd === 'string' && input.cwd ? input.cwd : stateRoot;
const where = writeNames({ policy, stateRoot, cwd: sessionCwd, file });
const { rel, names } = where;

// `.example`, `.sample` and `.template` files hold placeholders: secretExempt() skips them, and
// nothing else (no directory is exempt, issue #180).
if (cfg.secretScan && content && !secretExempt(where)) {
  const secret = findSecret(content);
  if (secret) {
    recordMetric(root, { kind: 'gate_blocked', gate: `secret:${secret.id}`, file: rel });
    decide('PreToolUse', 'deny', secretReason(secret));
  }
}

// Foundry's switchboard: config.json decides whether every gate is on, overrides.json switches a
// rule off, approvals.json satisfies the two-person rule. Each is in DEFAULT_PROTECTED_PATHS, but a
// project's own protectedPaths replaces that list and an override for `protected-path` would
// silence it, so they are checked here on their own: always asked, never overridable.
if (personalLayer || linked || names.some((n) => SWITCHBOARD.test(n)) || SWITCHBOARD.test(file)) {
  recordMetric(root, { kind: 'gate_escalated', gate: 'foundry-config', file: rel });
  decide('PreToolUse', 'ask', personalLayer ? layerReason(personalLayer) : switchboardReason(linked ?? rel));
}

const hit = protectedGlob(cfg.protectedPaths, names);
if (hit && !policyOverride(policy, 'protected-path')) {
  recordMetric(root, { kind: 'gate_escalated', gate: 'protected-path', file: rel });
  decide('PreToolUse', 'ask', protectedReason({ ...where, hit }));
}

if (cfg.readBeforeWrite !== false && sessionDirName(input.session_id)) {
  // Relative to the session's working directory, as track-read.mjs resolves it.
  const target = path.resolve(sessionCwd, file);
  let exists = false;
  try { exists = fs.statSync(target).isFile(); } catch { /* a new file is never gated */ }
  if (exists && !isKnown(stateRoot, input.session_id, target) && !policyOverride(policy, 'read-before-write')) {
    recordMetric(root, { kind: 'gate_escalated', gate: 'read-before-write', file: rel });
    decide('PreToolUse', 'ask',
      `\`${rel}\` already exists and has not been read in this session, so this write would replace content that was never seen.\n` +
      `Read the file first, or confirm the overwrite. To switch this check off for a while, add an expiring override for the gate \`read-before-write\` in .foundry/overrides.json.`);
  }
}
noOpinion();
