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
 * applied here only. A write that goes on may carry the advice of the disciplines (lib/disciplines.mjs, M93).
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  readGateInput, addContext, failClosedOnCrash, setGateCwd, toolInputOf, payloadCwd, failClosed, tooLargeReason, gatePolicy, projectRoot, policyOverride, decide, noOpinion, recordMetric,
} from '../lib/emberdoor.mjs';
import { gateRuntimeBlock } from '../lib/preflight.mjs';
import { isKnownAnywhere, ledgerFile, sessionDirName } from '../lib/read-ledger.mjs';
import { refusedWrites } from '../lib/safe-write.mjs';
import { secondFolder, secondFolderReason } from '../lib/state-folder-rules.mjs';
import { stateName } from '../lib/state-folders.mjs';
import {
  isSwitchboardFile, writeNames, secretExempt, secretIn, secretReason, protectedGlob, protectedReason, switchboardReason, layerReason, isAlwaysAsked,
} from '../lib/write-rules.mjs';
import { hardLinkedSettings } from '../lib/settings-link.mjs';
import { levelFor, levelNote } from '../lib/security-levels.mjs';
import { HOOKS_OFF_WHY, afterTool, settingsHere, switchedOff, textOf } from '../lib/hooks-off.mjs';
import { UNWATCHED } from '../lib/shell-questions.mjs';
import { isRecordFile, recordStateReason, strangeState } from '../lib/record-states.mjs';
import { expandHome, hardLinkedSwitchboard, personalLayerHit } from '../lib/config-layers.mjs';

import { applyUserRules } from '../lib/user-rules-gate.mjs';
import { disciplineAdvice } from '../lib/disciplines.mjs';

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
//    that never ran `emberdoor init` (nothing is recorded there: recording would create .emberdoor/);
//  - every switchboard file stays asked under `enforcement: "off"`, whichever layer set it.
// No override and no approval is consulted. Everything else keeps the off-switches.
const sessionCwd = payloadCwd(input) || stateRoot;
const chain = policy ? policy.chain : [];
const targets = !unreadable && file ? [...new Set([file, expandHome(file)])].map((f) => path.resolve(sessionCwd, f)) : [];
const personalLayer = targets.map((t) => personalLayerHit(t, undefined, chain)).find(Boolean) ?? null;
// A hard link to a team file is that file under another name.
const linked = targets.map((t) => hardLinkedSwitchboard(t, chain)).find(Boolean) ?? null;
/** Is it one of the files that decide which gates are on? `at` from writeNames(). */
const isConfiguration = (at) => Boolean(personalLayer || linked) || at.names.some(isSwitchboardFile) || isSwitchboardFile(file) || hardLinkedSettings(at.target, stateRoot);
const configurationReason = (at) => (personalLayer ? layerReason(personalLayer) : switchboardReason(linked ?? at.rel));
if (!policy || policy.cfg.enforcement === 'off') {
  // A payload over the read cap names a file nobody saw (issue #229): asked here too.
  if (tooLarge) decide('PreToolUse', 'ask', tooLargeReason('guard-write', 'write'));
  if (!policy && personalLayer) decide('PreToolUse', 'ask', layerReason(personalLayer));
  if (policy && targets.length) {
    const at = writeNames({ policy, stateRoot, cwd: sessionCwd, file });
    if (isConfiguration(at)) {
      const governed = policy.root;
      recordMetric(governed, { kind: 'gate_escalated', gate: 'emberdoor-config', file: at.rel });
      decide('PreToolUse', 'ask', configurationReason(at));
    }
  }
  noOpinion();
}
const { root, cfg } = policy;
// M95: at `runtime.unsupported: "block"` a Claude Code version that does not run a protection
// this project switched on denies every gated call (lib/preflight.mjs). `enforcement: "warn"`
// does not soften it (fact-0009); at the default "warn" this line does nothing and starts nothing.
const runtimeBlock = gateRuntimeBlock(policy);
if (runtimeBlock) {
  recordMetric(root, { kind: 'gate_blocked', gate: 'runtime-unsupported', tool: String(input.tool_name || 'Write').slice(0, 200) });
  decide('PreToolUse', 'deny', runtimeBlock.reason);
}
if (unreadable) failClosed(root, 'guard-write', unreadable, input, { tooLarge, what: 'write' });
if (!file) noOpinion();
// Where the write lands, under every name a rule can match it by: relative to the session's
// working directory as the tool resolves it, to every governing root, and through symlinks
// (lib/write-rules.mjs, writeNames).
const where = writeNames({ policy, stateRoot, cwd: sessionCwd, file });
const { rel, names } = where;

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
const second = secondFolder(where.target);
if (second) {
  recordMetric(root, { kind: 'gate_blocked', gate: 'second-state-folder', file: rel });
  decide('PreToolUse', 'deny', secondFolderReason(second));
}

// The state of a record under `industry/` is one of a closed list, with no verdict in it (lib/record-states.mjs).
// Asked last of the questions, so that no yes to it carries a write that another rule stops.
const strange = isRecordFile(where.target) ? await strangeState(afterTool(textOf(where.target), ti) ?? content) : null;

// M98: the project's own rules (lib/user-rules-gate.mjs), read before each question below: a person's yes to it must
// not carry a write that the project blocks. Text taken out is read only from the field the tool uses.
let own = null;
const ownRules = () => (own ??= applyUserRules(policy, {
  tool: tool || 'Write',
  configuration: isConfiguration(where),
  read: () => ({ writes: [{ ...where, added: content, replaced: (tool === 'Write' ? [] : [tool === 'Edit' ? ti.old_string : '', ...(editEntries || []).map((e) => e.old_string)]).filter((v) => typeof v === 'string').join('\n') }] }),
}));

// Emberdoor's switchboard: config.json decides whether every gate is on, overrides.json switches a
// rule off, approvals.json satisfies the two-person rule. Each is in DEFAULT_PROTECTED_PATHS, but a
// project's own protectedPaths replaces that list and an override for `protected-path` would
// silence it, so they are checked here on their own: always asked, never overridable.
if (isConfiguration(where)) {
  ownRules();
  recordMetric(root, { kind: 'gate_escalated', gate: 'emberdoor-config', file: rel });
  decide('PreToolUse', 'ask', configurationReason(where));
}

// The settings of Claude Code can switch every hook off, and with them these gates (lib/hooks-off.mjs).
if (settingsHere({ cwd: sessionCwd })(where.target) === 'file') {
  const before = textOf(where.target);
  const after = afterTool(before, ti);
  // An Edit of a file nobody could read here: what it leaves is not known either.
  const off = after === null ? (before === null ? 'before' : null) : switchedOff(before, after);
  if (off) {
    const at = levelFor(policy, 'hooks-off');
    if (at?.decision === 'deny') {
      recordMetric(root, { kind: 'gate_blocked', gate: 'hooks-off', file: rel });
      decide('PreToolUse', 'deny', `Emberdoor gate \`hooks-off\` blocked this write.\n${HOOKS_OFF_WHY[off](rel)}\n${levelNote(at)}`);
    }
    ownRules();
    recordMetric(root, { kind: 'gate_escalated', gate: 'hooks-off', file: rel });
    decide('PreToolUse', 'ask', `Emberdoor gate \`hooks-off\`: ${HOOKS_OFF_WHY[off](rel)}\n${UNWATCHED}`);
  }
}

const hit = protectedGlob(cfg.protectedPaths, names);
const pathLevel = hit ? levelFor(policy, 'protected-path') : null;
if (pathLevel?.decision === 'deny') {
  recordMetric(root, { kind: 'gate_blocked', gate: 'protected-path', file: rel });
  decide('PreToolUse', 'deny', `${protectedReason({ ...where, hit })}\n${levelNote(pathLevel)}`);
}
if (hit && (isAlwaysAsked(hit) || !policyOverride(policy, 'protected-path'))) {
  ownRules();
  recordMetric(root, { kind: 'gate_escalated', gate: 'protected-path', file: rel });
  decide('PreToolUse', 'ask', protectedReason({ ...where, hit }));
}

if (strange) {
  ownRules();
  recordMetric(root, { kind: 'gate_escalated', gate: 'record-state', file: rel });
  decide('PreToolUse', 'ask', `Emberdoor gate \`record-state\`: ${recordStateReason(strange, rel)}`);
}

const goesOn = async (...said) => {
  const { design, debug, failedFixes, smallChange: { files, lines } } = cfg.disciplines;
  const set = { design, debug, failedFixes, small: { files, lines } };
  const all = [...said, ...ownRules().finish(), ...await disciplineAdvice({ root: stateRoot, set, scale: cfg.scale, input, ti, file: path.resolve(sessionCwd, file), rel })];
  if (all.length) addContext('PreToolUse', all.join('\n'));
  noOpinion();
};

// A level set for the category answers instead of the flag (ADR-0005, R5 and R6).
const unreadLevel = levelFor(policy, 'read-before-write');
if ((unreadLevel || cfg.readBeforeWrite !== false) && sessionDirName(input.session_id)) {
  // Relative to the session's working directory, as track-read.mjs resolves it.
  const target = path.resolve(sessionCwd, file);
  let exists = false;
  try { exists = fs.statSync(target).isFile(); } catch { /* a new file is never gated */ }
  if (exists && !isKnownAnywhere(stateRoot, input.session_id, target) && (unreadLevel?.override === false || !policyOverride(policy, 'read-before-write'))) {
    if (unreadLevel?.decision === 'record') {
      recordMetric(root, { kind: 'gate_recorded', gate: 'read-before-write', file: rel });
      await goesOn();
    }
    if (unreadLevel?.decision === 'deny') {
      recordMetric(root, { kind: 'gate_blocked', gate: 'read-before-write', file: rel });
      decide('PreToolUse', 'deny', `\`${rel}\` already exists and has not been read in this session. Read it first: the write is then allowed.\n${levelNote(unreadLevel)}`);
    }
    // M100: an Edit replaces only an exact `old_string` the agent supplied, so content it never
    // saw cannot be overwritten by it; the question is worth asking only for a whole-file Write.
    // Such an Edit is a warning in the model's context, recorded as `gate_warned`, never an `ask`.
    // `replace_all` also changes places the agent did not see, and an empty `old_string` names no
    // text at all, so those two are asked about like a Write (third review F8).
    const namesItsText = (e) => typeof e?.old_string === 'string' && e.old_string !== '' && (e.replace_all === undefined || e.replace_all === false);
    if (tool === 'Edit' && (editEntries ?? [ti]).every(namesItsText)) {
      recordMetric(root, { kind: 'gate_warned', gate: 'read-before-write', file: rel });
      await goesOn(`Emberdoor gate \`read-before-write\`: \`${rel}\` was not read in this session. This Edit replaces only the exact text it names, so it proceeds; read the file first if you are unsure of its content.`);
    }
    ownRules();
    recordMetric(root, { kind: 'gate_escalated', gate: 'read-before-write', file: rel });
    // A linked ledger folder is never written, so reading the file would not help: say so.
    const [refused] = refusedWrites(stateRoot, [ledgerFile(stateRoot, input.session_id)]);
    decide('PreToolUse', 'ask',
      `\`${rel}\` already exists and has not been read in this session, so this write would replace content that was never seen.\n` +
      `Read the file first, or confirm the overwrite. To switch this check off for a while, add an expiring override for the gate \`read-before-write\` in ${stateName(root)}/overrides.json.${refused ? `\nEmberdoor cannot record what this session reads: ${refused}` : ''}`);
  }
}
await goesOn();
