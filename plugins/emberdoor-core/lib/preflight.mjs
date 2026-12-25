/**
 * The compatibility preflight (ROADMAP M95, REQ-ECCX-032, REQ-EXT-006): which protections this
 * project has switched on are really running on this Claude Code version.
 *
 * The rule behind every function here: a protection is reported as active only when the version
 * was read AND is at or above the floor. Anything else is said out loud as one of
 *   inactive  the version is below a traced or documented floor
 *   cnm       the version is unknown, or only one newer version was ever measured
 *   off       the project's own flag switches the protection off (nothing to be unsure about)
 * Callers: `emberdoor doctor` (doctorPreflightChecks), hooks/session-start.mjs
 * (sessionPreflightMessage) and the PreToolUse gates (gateRuntimeBlock, when the project sets
 * `runtime.unsupported` to "block").
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { compareVersions, parseVersion, detectClaudeCodeVersion } from './runtime-version.mjs';
import { policyOverride } from './emberdoor.mjs';
import { ledgerFile } from './read-ledger.mjs';
import { safeWrite } from './safe-write.mjs';
import { NEW_STATE_DIR, stateName } from './state-folders.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const RUNTIME_SUPPORT_FILE = path.join(HERE, '..', 'data', 'runtime-support.json');

/** The override id a person records in `.emberdoor/overrides.json` to accept the gap for a while. */
export const RUNTIME_GATE_ID = 'runtime-unsupported';

const EVIDENCE = ['traced', 'documented', 'measured'];

/**
 * The flag that switches a protection on. `enforcement: "warn"` is on: an enforcement level
 * never disables a gate whose own flag says it is on (fact-0009); only "off" does.
 */
export const ENABLED_BY = Object.freeze({
  enforcement: { on: (cfg) => cfg?.enforcement !== 'off', off: 'enforcement is "off"' },
});

/** The data file, validated. Throws with a message naming the file: never an empty list. */
export function loadRuntimeSupport(file = RUNTIME_SUPPORT_FILE) {
  const bad = (why) => new Error(`runtime-support data (${path.basename(file)}) ${why}`);
  let raw;
  try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (err) { throw bad(`cannot be read: ${err.code || err.message}`); }
  if (!raw || !Array.isArray(raw.protections) || !raw.protections.length) throw bad('lists no protections');
  if (!Array.isArray(raw.checked) || !raw.checked.length || !raw.checked.every((v) => parseVersion(v))) throw bad('has no valid "checked" version list');
  for (const p of raw.protections) {
    const id = typeof p?.id === 'string' ? p.id : '(no id)';
    if (!/^[a-z][a-z0-9-]+$/.test(id)) throw bad(`has a row without a valid id: ${JSON.stringify(p?.id)}`);
    if (!parseVersion(p.floor)) throw bad(`row "${id}" has no valid floor`);
    if (!EVIDENCE.includes(p.evidence)) throw bad(`row "${id}" has an unknown evidence kind ${JSON.stringify(p.evidence)}`);
    if (!ENABLED_BY[p.enabledBy]) throw bad(`row "${id}" names an unknown flag ${JSON.stringify(p.enabledBy)}`);
    for (const k of ['feature', 'title', 'plain', 'below', 'source']) if (typeof p[k] !== 'string' || !p[k]) throw bad(`row "${id}" has no "${k}"`);
  }
  return { reviewed: raw.reviewed, checked: [...raw.checked], protections: raw.protections.map((p) => ({ ...p })) };
}

/**
 * @param {{detection: {version: string|null, source: string|null, reason?: string|null}, cfg: object, data: object}} o
 * @returns {{version, source, reason, block, rows: Array, newestChecked: string, newer: boolean}}
 */
export function evaluatePreflight({ detection, cfg, data }) {
  const version = detection?.version && parseVersion(detection.version) ? detection.version : null;
  const rows = data.protections.map((p) => {
    const flag = ENABLED_BY[p.enabledBy];
    let state;
    if (!flag.on(cfg)) state = 'off';
    else if (!version) state = 'cnm';
    else if (compareVersions(version, p.floor) >= 0) state = 'active';
    else state = p.evidence === 'measured' ? 'cnm' : 'inactive';
    return { ...p, state, offBecause: state === 'off' ? flag.off : null };
  });
  const newestChecked = [...data.checked].sort(compareVersions).pop();
  return {
    version,
    source: version ? detection.source : null,
    reason: version ? null : (detection?.reason || 'no version source answered'),
    block: cfg?.runtime?.unsupported === 'block',
    rows,
    newestChecked,
    newer: Boolean(version) && compareVersions(version, newestChecked) > 0,
  };
}

const SOURCE_LABEL = {
  env: 'read from AI_AGENT, which Claude Code sets for the hooks and tools it starts',
  path: 'the `claude` on PATH; a session that is already running may be another version',
};
const UPGRADE = 'Upgrade Claude Code (`claude update`), restart the session, then run `emberdoor doctor` again';
const evidenceWord = (p) => (p.evidence === 'traced' ? 'traced in the binary' : 'per the hooks reference');

/** The `emberdoor doctor` lines: `{status: ok|fail|cnm|note, label, detail}` (lib/doctor-checks.mjs). */
export function doctorPreflightChecks(result) {
  if (result.error) {
    return [{ status: 'cnm', label: `Claude Code compatibility: could-not-measure — ${result.error}`, detail: 'no protection can be confirmed on this Claude Code version; reinstall or update the emberdoor-core plugin' }];
  }
  const out = [];
  const v = result.version;
  if (v) out.push({ status: 'ok', label: `Claude Code ${v} (${SOURCE_LABEL[result.source] || 'source unknown'})` });
  else {
    out.push({
      status: 'cnm',
      label: `Claude Code version: could-not-measure — ${result.reason}`,
      detail: 'no protection below can be confirmed; run `emberdoor doctor` from inside Claude Code, or from a terminal where `claude` is on PATH',
    });
  }
  for (const p of result.rows) {
    if (p.state === 'active') out.push({ status: 'ok', label: `protection active: ${p.title} — Claude Code ${p.floor} or later` });
    else if (p.state === 'off') out.push({ status: 'note', label: `protection off by configuration: ${p.title} (${p.offBecause})` });
    else if (p.state === 'inactive') {
      out.push({
        status: 'fail',
        label: `protection INACTIVE on Claude Code ${v}: ${p.title}`,
        detail: `needs Claude Code ${p.floor} or later (${evidenceWord(p)}): on ${v}, ${p.plain}.\n${UPGRADE}`,
      });
    } else if (v) {
      out.push({
        status: 'cnm',
        label: `protection could-not-measure on Claude Code ${v}: ${p.title}`,
        detail: `measured on ${p.floor} only: on ${v}, ${p.plain}.\n${UPGRADE}`,
      });
    } else {
      out.push({ status: 'cnm', label: `protection could-not-measure: ${p.title}`, detail: `needs Claude Code ${p.floor} or later, and the running version is unknown` });
    }
  }
  if (result.newer) {
    out.push({
      status: 'note',
      label: `Claude Code ${v} is newer than the newest version Emberdoor was checked on (${result.newestChecked}): the floors above are minimums, not a test of this version`,
    });
  }
  return out;
}

const DENIED = 'Because this project is set to block on an unsupported Claude Code version, Bash, PowerShell, file-write and MCP calls are denied until this is resolved.';

/**
 * What the user is told at session start, in plain words, or null when every protection the
 * project switched on is active (or none is switched on). Never says "active" for an unread
 * version.
 */
export function sessionPreflightMessage(result) {
  if (result.error) {
    return `Emberdoor preflight: the check could not run (${result.error}), so Emberdoor cannot confirm that this project's protections are working on this Claude Code version.\nWhat to do: run \`emberdoor doctor\`, and reinstall or update the emberdoor-core plugin if it reports the same.`;
  }
  const enabled = result.rows.filter((p) => p.state !== 'off');
  if (!enabled.length) return null;
  const lines = [];
  if (!result.version) {
    lines.push(`Emberdoor preflight: Emberdoor could not read the Claude Code version (${result.reason}), so it cannot confirm that these protections are working:`);
    for (const p of enabled) lines.push(`- ${p.title} (needs Claude Code ${p.floor} or later)`);
    lines.push('What to do: run `emberdoor doctor` from a terminal where `claude` is on PATH. Until then, treat them as unconfirmed.');
  } else {
    const inactive = enabled.filter((p) => p.state === 'inactive');
    const unmeasured = enabled.filter((p) => p.state === 'cnm');
    if (!inactive.length && !unmeasured.length) return null;
    const n = inactive.length;
    lines.push(n
      ? `Emberdoor preflight: Claude Code ${result.version} does not run ${n} protection${n === 1 ? '' : 's'} this project has switched on.`
      : `Emberdoor preflight: ${unmeasured.length} protection${unmeasured.length === 1 ? '' : 's'} this project has switched on ${unmeasured.length === 1 ? 'was' : 'were'} never measured on Claude Code ${result.version}.`);
    for (const p of inactive) lines.push(`- NOT ACTIVE: ${p.plain} (needs Claude Code ${p.floor} or later).`);
    for (const p of unmeasured) lines.push(`- NOT MEASURED on ${result.version}: ${p.plain} (measured on ${p.floor} only).`);
    lines.push('What to do: upgrade Claude Code (`claude update`), restart the session, then run `emberdoor doctor`.');
  }
  if (result.block && runtimeBlockReason(result)) lines.push(DENIED);
  return lines.join('\n');
}

/**
 * The denial reason for a gated call, or null. Only at `runtime.unsupported: "block"`, and only
 * for an inactive protection or an unread version (fail closed). A protection that is merely
 * unmeasured below one measurement does not block: it is reported, by doctor and at session
 * start. `enforcement: "warn"` does not soften this to a prompt (fact-0009). The reason names the
 * version, the gap and the upgrade; it never says which setting switches the block off.
 */
export function runtimeBlockReason(result, stateDir = NEW_STATE_DIR) {
  if (!result.block) return null;
  if (result.error) {
    return `Emberdoor preflight blocked this call: the check could not run (${result.error}), so Emberdoor cannot confirm that the protections this project has switched on are working, and this project blocks in that case. Reinstall or update the emberdoor-core plugin. Do not work around this denial.`;
  }
  const enabled = result.rows.filter((p) => p.state !== 'off');
  if (!enabled.length) return null;
  const tail = `A person who accepts the gap for a while can record a dated override for \`${RUNTIME_GATE_ID}\` in \`${stateDir}/overrides.json\`. Do not work around this denial.`;
  if (!result.version) {
    return `Emberdoor preflight blocked this call: Emberdoor could not read the Claude Code version (${result.reason}), so it cannot confirm that the protections this project has switched on are working, and this project blocks in that case. `
      + `Run \`emberdoor doctor\` from a terminal where \`claude\` is on PATH. ${tail}`;
  }
  const inactive = enabled.filter((p) => p.state === 'inactive');
  if (!inactive.length) return null;
  const floor = inactive.map((p) => p.floor).sort(compareVersions).pop();
  return `Emberdoor preflight blocked this call: Claude Code ${result.version} does not run ${inactive.length === 1 ? 'a protection' : `${inactive.length} protections`} this project has switched on, and this project blocks in that case. `
    + `${inactive.map((p) => `On ${result.version}, ${p.plain} (needs ${p.floor} or later).`).join(' ')} `
    + `Upgrade Claude Code to ${floor} or later and restart the session. ${tail}`;
}

/**
 * Detect, load and evaluate in one call. Never throws: an unreadable data file gives a result
 * with `error` set and no rows, which callers must report as could-not-measure. `root` is the
 * project, whose own `claude` is never started.
 */
export function runPreflight({ cfg, root, env = process.env, detect = detectClaudeCodeVersion, file = RUNTIME_SUPPORT_FILE } = {}) {
  let data;
  try { data = loadRuntimeSupport(file); } catch (err) {
    return { error: err.message, version: null, source: null, reason: err.message, block: cfg?.runtime?.unsupported === 'block', rows: [], newestChecked: null, newer: false };
  }
  let detection;
  try { detection = detect({ env, avoid: root }); } catch (err) { detection = { version: null, source: null, reason: `version detection failed (${err.message})` }; }
  return evaluatePreflight({ detection, cfg, data });
}

/**
 * For a PreToolUse gate: `{ reason }` when the call must be denied, else null. Does nothing at
 * all (no detection, no subprocess) unless the merged policy says "block". A dated override for
 * `runtime-unsupported` that every governing `.emberdoor/` carries lifts it (policyOverride);
 * `.emberdoor/overrides.json` is always asked on Write and Edit, so an agent cannot record one
 * unseen.
 */
export function gateRuntimeBlock(policy, { env = process.env, detect } = {}) {
  if (policy?.cfg?.runtime?.unsupported !== 'block') return null;
  const result = runPreflight({ cfg: policy.cfg, env, ...(detect && { detect }) });
  const reason = runtimeBlockReason(result, policy.root && stateName(policy.root));
  if (!reason) return null;
  if (policyOverride(policy, RUNTIME_GATE_ID)) return null;
  return { reason };
}

/**
 * True when the user has not yet been shown `text` in this session; records that they now have.
 * Keyed on the session and on the text, which names the version: another version, or another
 * set of gaps, is told again. No usable session id, or a marker that cannot be written: tell.
 */
export function tellOncePerSession(root, sessionId, text) {
  const ledger = ledgerFile(root, sessionId);
  if (!ledger) return true;
  const marker = path.join(path.dirname(ledger), `preflight-${crypto.createHash('sha256').update(text).digest('hex').slice(0, 16)}.told`);
  try {
    if (fs.existsSync(marker)) return false;
    safeWrite(root, marker, `${new Date().toISOString()}\n`);
  } catch { /* cannot record: telling twice is better than not telling */ }
  return true;
}
