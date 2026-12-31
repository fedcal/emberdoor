#!/usr/bin/env node
/**
 * PreToolUse(mcp__.*) — the Tier 2 connector gate (ROADMAP M17, section 4.10).
 *
 * Every MCP tool call whose name `data/outward-tools.json` classifies as `outward` or
 * `irreversible` gets `ask`: a person confirms it before it runs. A name the table does not know
 * is outward. `local` (Emberdoor's own server) and `read` names get no opinion. The ledger row for
 * a call that runs is written by emberdoor-business hooks/action-ledger.mjs on PostToolUse, never
 * here: a denied or declined call has no row, because nothing happened.
 *
 * Headless mode. Measured on Claude Code 2.1.337 (2026-12-05 spike): in `claude -p`, both the
 * `default` and the `dontAsk` permission modes turn this hook's `ask` into a denial; the reason
 * reaches the model in the tool result and the call is listed under `permission_denials`.
 * `bypassPermissions` was NOT measured. So the reason below is written to read correctly as a
 * denial too, and says how to proceed.
 *
 * Under `scale: enterprise` (profiles/scales.json, dimension tier2Actions) the call also needs an
 * approver distinct from the preparer. The hook payload carries no user identity, so the
 * approver is an ATTESTATION in `.emberdoor/approvals.json`, shaped like overrides.json:
 *   { "approvals": [{ "tool": "mcp__acme__send_invoice", "preparer": "alice", "approver": "bob",
 *                     "expires": "2026-12-31", "ref": "TICKET-42" }] }
 * (`tool` is an exact name or a prefix ending in `*`). Without an active attestation the call is
 * denied, not asked; with one it is still asked. An attestation records who said they approved;
 * it does not authenticate them.
 *
 * Switches (fact-0009: a level never disables a gate whose own flag says it is on):
 *  - silent until `.emberdoor/` exists (`emberdoor init`), like every blocking gate;
 *  - off under `enforcement: "off"` and under `connectors.gate: false`, and nothing else;
 *    `enforcement: "warn"` still asks — `ask` is already the soft form of this gate.
 *
 * A deny or ask rule of the person's own that names one of our tools under an earlier or later name
 * of the product is applied here (lib/renamed-rules.mjs), because Claude Code stops matching it.
 * That rule belongs to the person, not to this gate, so none of the switches above turns it off.
 *
 * Fail closed: if anything below throws once the call is known to be a connector call in an
 * initialised project, the gate asks. A PreToolUse hook that crashes lets the call through.
 *
 * VERIFIABLE BEHAVIOUR CONTRACT — each line is checkable by piping a payload into this file:
 *  1. A tool name without the `mcp__` prefix: exit 0, no stdout. An empty or unparseable payload,
 *     a non-object, or one without a string `tool_name`: exit 2, empty stdout, and a reason on
 *     stderr saying the hook input was unreadable (fail closed; Hazard H1, 2026-12-05).
 *  2. No `.emberdoor/`, `enforcement: "off"` or `connectors.gate: false`: exit 0, no stdout — even
 *     for an unreadable payload, since the gate is off.
 *  3. A `local` or `read` name: exit 0, no stdout.
 *  4. An `outward` or `irreversible` name: one `hookSpecificOutput` with `permissionDecision`
 *     `ask` and a reason naming the tool, its class and how to proceed in headless mode.
 *  5. Under `enterprise` without an active attestation: `deny` (exit 2, reason on stderr — the
 *     deny channel of lib/emberdoor.mjs decide()), the reason naming
 *     `.emberdoor/approvals.json` and the attestation's state; with one: `ask`, naming the approver.
 *  6. A missing or malformed outward-tools.json: every `mcp__` name is asked, Emberdoor's own too.
 *  7. A person's deny or ask rule that covers one of our tools only under another name of ours:
 *     `deny`, or `ask` unless this gate has a stricter answer; also without `.emberdoor/` and with
 *     the gate off. An allow rule is never read.
 *  8. No part of `tool_input` appears in the output or in any file this hook writes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  readGateInput, failClosedOnCrash, setGateCwd, payloadCwd, failClosed, gatePolicy, projectRoot, decide, noOpinion, recordMetric, oneLine,
} from '../lib/emberdoor.mjs';
import { isHookEnd } from '../lib/hook-end.mjs';
import { gateRuntimeBlock } from '../lib/preflight.mjs';
import { connectorLayerHit } from '../lib/connector-layer.mjs';
import { layerReason } from '../lib/write-rules.mjs';
import { levelFor, levelNote } from '../lib/security-levels.mjs';
import { loadOutwardTools, classifyTool, compileToolClasses, findApproval, readApprovals } from '../lib/outward-tools.mjs';
import { toolAliases } from '../lib/names.mjs';
import { stateFiles, stateName } from '../lib/state-folders.mjs';
import { matchRenamedRule, permissionRules, settingsFiles } from '../lib/renamed-rules.mjs';
import { profilesDirs } from '../lib/profiles-dir.mjs';
import { SCALES_FILENAME, loadScales, resolveScale, tier2Requirements, evaluateTier2Action } from '../lib/scales.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TABLE_FILE = path.join(HERE, '..', 'data', 'outward-tools.json');
const APPROVALS = 'approvals.json';

/**
 * The scale matrix the kernel ships, in the plugin's own profiles/
 * (lib/profiles-dir.mjs, the rule `emberdoor profile` follows too). This gate only decides in an
 * initialised project, so never EMBERDOOR_PROFILES_DIR and never the project's own profiles/: a
 * scales.json a caller chose, through the environment or by dropping it into the project, must
 * not be able to relax the two-person rule (issue #161).
 */
function scalesFile() {
  const dirs = profilesDirs({ initialised: true });
  const dir = dirs.find((d) => fs.existsSync(path.join(d, SCALES_FILENAME))) || dirs[dirs.length - 1];
  return path.join(dir, SCALES_FILENAME);
}

/**
 * What the scale demands. A readable matrix answers through tier2Requirements (an unknown scale
 * fails closed there). An unreadable one cannot be consulted: an unset scale keeps the pre-M16
 * behaviour (confirmation only), a set one is treated as the strictest and needs an approver.
 */
function requirements(cfg) {
  const sc = loadScales(scalesFile());
  if (sc.error) {
    const set = typeof cfg.scale === 'string';
    return { scales: null, scale: set ? cfg.scale : 'unset', distinctApprover: set, note: set ? 'the scale matrix could not be read, so the strictest rule applies' : '' };
  }
  const id = resolveScale(sc.scales, cfg.scale).id;
  return { scales: sc.scales, scale: id, distinctApprover: tier2Requirements(sc.scales, id).distinctApprover, note: '' };
}

const headless = (root) => 'In headless mode (claude -p) this confirmation cannot be shown, so the call is denied: '
  + 'run it in an interactive session, or, if this tool only reads, classify it under '
  + `connectors.toolClasses.read in ${stateName(root)}/config.json, a change reviewed in git.`;

/** The person's own rule on this tool under another of our names, or null. Throws nothing. */
function renamedRule(input) {
  if (!toolAliases(input.tool_name).length) return null;
  try {
    const files = settingsFiles({ cwd: payloadCwd(input) || process.cwd(), projectDir: process.env.CLAUDE_PROJECT_DIR || null });
    return matchRenamedRule(input.tool_name, input.tool_input, permissionRules(files));
  } catch (e) {
    return { decision: 'ask', rule: `(the permission rules could not be read: ${e && e.message})` };
  }
}

const renamedReason = (v, name) => `Emberdoor: your permission rule ${String(v.rule).slice(0, 200)} was written for this tool under another name of Emberdoor, `
  + `and Claude Code no longer matches it. It is applied here to ${name}. Run \`emberdoor migrate\` to see the rule to add under the present name.`;

/** Read verbs of the shipped table that cannot also save a file: `download_file` and `fetch` can. */
const ONLY_READS = new Set(['get', 'list', 'search', 'read', 'query', 'describe', 'show', 'find', 'lookup', 'view', 'count', 'inspect', 'preview']);
const onlyReads = (v) => v.class === 'read' && v.basis === 'read-word' && ONLY_READS.has(String(v.operation).split(/[_\-.]|(?=[A-Z])/)[0].toLowerCase());

/**
 * M95 (F10): the question about a connector call that writes an Emberdoor configuration file, or null. It is asked as a
 * Write to that file is, also where the switches below are off: in a project that never ran `emberdoor init` (the
 * personal files only) and under `enforcement: "off"`. Emberdoor's own server, and a tool whose name starts with a verb
 * that only reads (ONLY_READS), are not asked; the team's own classes are not consulted, since they live in the file at
 * stake. It adds to the answer of this gate and replaces none: a call the two-person rule refuses is still refused.
 */
function configurationQuestion(input, policy) {
  const shipped = classifyTool(input.tool_name, loadOutwardTools(TABLE_FILE).table || null, []);
  const reads = shipped && (shipped.basis === 'server' ? shipped.class === 'local' : onlyReads(shipped));
  const hit = reads ? null : connectorLayerHit(input.tool_input, { cwd: payloadCwd(input) || process.cwd(), governing: policy?.chain ?? [], scope: policy ? 'all' : 'personal' });
  if (!hit) return null;
  return hit.layer === 'command' || hit.layer === 'team'
    ? `Emberdoor connector gate: ${input.tool_name.slice(0, 200)} would write Emberdoor's own configuration (${hit.file}), which decides whether every Emberdoor gate is on, so a change to it is always confirmed by a person.\nConfirm only if you asked for this change.`
    : layerReason(hit);
}

/**
 * A call the classes let pass, under a level that watches more (ADR-0005, DEC-3): one that only its own name calls a read
 * is asked at `strict`, one the table or the project calls a read is recorded there, and both are asked at `locked`.
 */
function watchedRead(input, policy, v) {
  if (v?.class !== 'read') return;
  const at = levelFor(policy, 'connector', { class: v.basis === 'read-word' ? 'read-by-name' : 'read', always: true });
  const { root } = policy;
  const tool = input.tool_name.slice(0, 200);
  if (at?.decision === 'record') recordMetric(root, { kind: 'gate_recorded', gate: 'connector', tool, class: v.class });
  if (at?.decision !== 'ask') return;
  recordMetric(root, { kind: 'gate_escalated', gate: 'connector', tool, class: v.class });
  ask(`Emberdoor connector gate: ${tool} is taken to only read${v.basis === 'read-word' ? ', by its name alone' : ''}.\n${levelNote(at)}`);
}

function gate(input, policy) {
  const { root, cfg, chain } = policy;
  const name = input.tool_name;
  const table = loadOutwardTools(TABLE_FILE);
  const v = classifyTool(name, table.table || null, compileToolClasses(cfg.connectors?.toolClasses));
  if (!v || !v.gated) { watchedRead(input, policy, v); pass(); }

  const why = v.basis === 'no-table'
    ? `the connector table could not be read (${table.error}), so every connector call is treated as outward`
    : v.basis === 'default' ? 'no rule in data/outward-tools.json names it, and an unknown connector tool is outward'
      : v.basis === 'config' ? `connectors.toolClasses in ${stateName(root)}/config.json says so`
        : v.basis === 'action' ? `data/outward-tools.json lists its operation "${v.operation}"`
          : `its operation "${v.operation}" carries a ${v.class === 'irreversible' ? 'no-undo' : 'write or send'} verb`;
  const head = `Emberdoor connector gate (Tier 2): ${name} is classified ${v.class} — ${why}. `
    + 'A third party can observe this call. Confirm it only if you meant it; when it runs, emberdoor-business writes one action-ledger row (tool name and outcome, never its arguments).';

  const at = levelFor(policy, 'connector', { class: v.class });
  if (at?.decision === 'deny') {
    recordMetric(root, { kind: 'gate_blocked', gate: 'connector', tool: name.slice(0, 200), class: v.class });
    decide('PreToolUse', 'deny', `${head}\n${levelNote(at)}`);
  }

  const req = requirements(cfg);
  if (req.distinctApprover) {
    // Every governing .emberdoor/ must attest the approval, each state folder of a level included: one
    // planted in a nested or a second folder alone does not satisfy the two-person rule
    // (gatePolicy's invariant).
    const today = new Date().toISOString().slice(0, 10);
    const files = (chain || [root]).flatMap((d) => stateFiles(d, APPROVALS));
    const found = files.map((file) => findApproval(readApprovals(file), name, today));
    const shown = `${stateName(root)}/${APPROVALS}`;
    const ap = found.find((a) => a.state !== 'active') || found[0];
    const active = ap.state === 'active';
    const verdict = req.scales
      ? evaluateTier2Action(req.scales, req.scale, {
        preparer: ap.entry?.preparer, approver: active ? ap.entry.approver : undefined, confirmed: true, ledgerRow: true,
      })
      : { missing: active ? [] : ['distinct-approver'] };
    if (verdict.missing.includes('distinct-approver')) {
      recordMetric(root, { kind: 'gate_blocked', gate: 'connector-approver', tool: name.slice(0, 200) });
      decide('PreToolUse', 'deny',
        `${head}\nScale "${req.scale}" requires an approver distinct from the preparer (two-person rule)${req.note ? `; ${req.note}` : ''}. `
        + `No active attestation names this tool in ${shown} (state: ${ap.state}). `
        + 'Add { "tool", "preparer", "approver", "expires", "ref" } with an approver who is not the preparer and an expiry date, then retry; the call will still ask for confirmation.');
    }
    recordMetric(root, { kind: 'gate_escalated', gate: 'connector', tool: name.slice(0, 200), class: v.class });
    ask(
      `${head}\nApprover attested in ${shown}: ${oneLine(ap.entry.approver).slice(0, 80)} (preparer ${oneLine(ap.entry.preparer).slice(0, 80)}, expires ${ap.entry.expires}). ${headless(root)}`);
  }
  recordMetric(root, { kind: 'gate_escalated', gate: 'connector', tool: name.slice(0, 200), class: v.class });
  ask(`${head}\n${headless(root)}`);
}

failClosedOnCrash('connector-gate');
const { input, problem, tooLarge } = await readGateInput();
setGateCwd(payloadCwd(input));
const unreadable = problem || (typeof input.tool_name === 'string' ? null : 'tool_name is missing or not a string');
if (!unreadable && !input.tool_name.startsWith('mcp__')) noOpinion();
// Before every switch below: the rule is the person's own, and they did not switch it off.
const renamed = unreadable ? null : renamedRule(input);
if (renamed?.decision === 'deny') decide('PreToolUse', 'deny', renamedReason(renamed, input.tool_name));
// The policy root, not projectRoot(): a nested `.git` must not switch the gate off (gatePolicy).
let policy;
try { policy = gatePolicy(payloadCwd(input)); } catch { policy = { root: projectRoot(payloadCwd(input)), cfg: {} }; }
const configuration = unreadable ? null : configurationQuestion(input, policy);
/** Ask, with the question about the configuration first when there is one. */
function ask(reason = null) {
  const governed = policy?.root;
  if (configuration && governed) recordMetric(governed, { kind: 'gate_escalated', gate: 'emberdoor-config', tool: input.tool_name.slice(0, 200) });
  decide('PreToolUse', 'ask', [configuration, reason].filter(Boolean).join('\n\n'));
}
/** End without an answer of this gate: the person's own `ask`, when there is one, and the configuration still stand. */
function pass() {
  if (renamed || configuration) ask(renamed && renamedReason(renamed, input.tool_name));
  noOpinion();
}
if (!policy) pass();
const { root } = policy;
const cfg = policy.cfg || {};
if (cfg.enforcement === 'off') pass();
// M95: at `runtime.unsupported: "block"` a Claude Code version that does not run a protection
// this project switched on denies every gated call (lib/preflight.mjs). `enforcement: "warn"`
// does not soften it (fact-0009); at the default "warn" this line does nothing and starts nothing.
// Before the connector gate's own switch: `connectors.gate: false` switches that gate off, not this one.
const runtimeBlock = gateRuntimeBlock(policy);
if (runtimeBlock) {
  recordMetric(root, { kind: 'gate_blocked', gate: 'runtime-unsupported', tool: String(input.tool_name || 'mcp').slice(0, 200) });
  decide('PreToolUse', 'deny', runtimeBlock.reason);
}
// A level set for the category is the stricter of the two statements (ADR-0005, R6).
if (cfg.connectors && cfg.connectors.gate === false && cfg.securityLevels?.connectors === undefined) pass();
// Fail closed (Hazard H1, 2026-12-05): a call whose tool name cannot be read cannot be
// classified, and this hook only runs for mcp__ calls. Deny, not ask: an `ask` needs the JSON
// channel, which a harness sending a foreign payload may not read either.
if (unreadable) failClosed(root, 'connector-gate', unreadable, input, { tooLarge });
try {
  gate(input, { ...policy, cfg });
} catch (e) {
  if (isHookEnd(e)) throw e;
  ask(
    `Emberdoor connector gate (Tier 2): ${input.tool_name} could not be classified (${e && e.message}), so it is treated as outward. Confirm it only if you meant it. ${headless(root)}`);
}
