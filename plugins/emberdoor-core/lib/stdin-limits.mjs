/**
 * How long a hook waits for more stdin and how much it reads (ROADMAP M95, REQ-ECCP-004, D66).
 *
 * Each hook declares its limits in its plugin's data/hook-registry.json. A project may raise or lower them, hook by
 * hook, with the setting `hookStdin`:
 *
 *   { "hookStdin": { "guard-bash": { "idleMs": 4000, "maxBytes": 8388608 } } }
 *
 * The name is the hook's id, as `emberdoor hooks list` prints it. Two ceilings hold whatever the setting says. Claude
 * Code stops a hook at the timeout of its hooks.json, and a gate that is stopped lets the call through, so the wait is
 * at most half of that timeout. MAX_BYTES bounds the payload for the same reason: it is read inside that time.
 * Lowering a limit makes a gate deny sooner, and a hook that is not a gate give up sooner. A stop gate (class
 * `stop-gate`) gives no opinion at its limit, so a low value would switch it off: its limits can only be raised.
 *
 * Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';

export const STDIN_DEFAULTS = Object.freeze({ idleMs: 2000, maxBytes: 32 * 1024 * 1024 });
export const MAX_BYTES = 256 * 1024 * 1024;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const positiveInt = (v) => Number.isInteger(v) && v > 0;
const FIELDS = ['idleMs', 'maxBytes'];
const HOOK_ID = /^[a-z][a-z0-9-]{0,63}$/;

/** The shape of the setting: a hook id, then one or both limits as whole numbers above zero. */
export const HOOK_STDIN_RULE = Object.freeze({
  check: (v) => isObject(v) && Object.entries(v).every(([id, limits]) => HOOK_ID.test(id) && isObject(limits)
    && Object.keys(limits).length > 0 && Object.entries(limits).every(([field, n]) => FIELDS.includes(field) && positiveInt(n))),
  expected: 'an object of the form { "<hook id>": { "idleMs": 4000, "maxBytes": 8388608 } } with whole numbers above zero',
});

/** The lower of each limit, hook by hook, when several project folders govern and more than one sets it. */
export function lowestStdin(votes) {
  const out = {};
  for (const [id, limits] of votes.filter(isObject).flatMap((v) => Object.entries(v))) {
    const now = out[id] ?? {};
    out[id] = { ...now, ...Object.fromEntries(Object.entries(limits).map(([field, n]) => [field, Math.min(n, now[field] ?? n)])) };
  }
  return Object.keys(out).length ? out : undefined;
}

const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };

const raiseOnly = (declaration) => declaration?.class === 'stop-gate';

/** What the plugin at `dir` declares for `script`. A missing or malformed declaration reads as the defaults. */
export function declaredStdin(dir, script) {
  const decl = readJson(path.join(dir, 'data', 'hook-registry.json'))?.hooks?.[script];
  const s = decl?.stdin;
  return { id: typeof decl?.id === 'string' ? decl.id : null, raiseOnly: raiseOnly(decl), ...(positiveInt(s?.idleMs) && positiveInt(s?.maxBytes) ? { idleMs: s.idleMs, maxBytes: s.maxBytes } : STDIN_DEFAULTS) };
}

/** The shortest timeout, in milliseconds, hooks.json gives `script`; null when it names none. */
function shortestTimeout(dir, script) {
  const events = Object.values(readJson(path.join(dir, 'hooks', 'hooks.json'))?.hooks ?? {}).flat();
  const seconds = events.flatMap((e) => e?.hooks ?? [])
    .filter((h) => [h?.command, ...(h?.args ?? [])].some((a) => typeof a === 'string' && a.split(/[\\/]/).pop() === script) && typeof h.timeout === 'number')
    .map((h) => h.timeout);
  return seconds.length ? Math.min(...seconds) * 1000 : null;
}

/** `{ idleMs, maxBytes, held, kept }`: the limits in force, the names of those a ceiling lowered, and of those too low for a stop gate. */
export function boundedStdin(declared, wanted, timeoutMs = null, onlyRaise = false) {
  const most = { idleMs: timeoutMs === null ? Infinity : Math.floor(timeoutMs / 2), maxBytes: MAX_BYTES };
  const given = FIELDS.map((field) => [field, positiveInt(wanted?.[field]) ? wanted[field] : declared[field]]);
  const low = given.filter(([field, n]) => onlyRaise && n < declared[field]).map(([field]) => field);
  const asked = given.map(([field, n]) => [field, low.includes(field) ? declared[field] : n]);
  return {
    ...Object.fromEntries(asked.map(([field, n]) => [field, Math.min(n, most[field])])),
    held: asked.filter(([field, n]) => n > most[field]).map(([field]) => field),
    kept: low,
  };
}

/**
 * The limits of one hook script of the plugin at `dir`, with the project's `hookStdin` applied.
 * @param {() => object|undefined} configured reads the setting; a failure in it leaves the declared limits
 */
export function stdinLimitsOf(dir, script, configured) {
  const { id, raiseOnly: onlyRaise, ...declared } = declaredStdin(dir, script);
  let wanted;
  try { wanted = configured()?.[id]; } catch { /* the declared limits then */ }
  if (!wanted) return declared;
  const { idleMs, maxBytes } = boundedStdin(declared, wanted, shortestTimeout(dir, script), onlyRaise);
  return { idleMs, maxBytes };
}

/** The limits in force for registration `reg` of loadHookRegistry(); `all` holds every registration of the same hook. */
export function stdinInForce(reg, all, setting) {
  const declared = reg.stdin ?? STDIN_DEFAULTS;
  const timeouts = all.filter((r) => r.plugin === reg.plugin && r.script === reg.script && typeof r.timeout === 'number').map((r) => r.timeout);
  return boundedStdin(declared, reg.stdin?.fixed ? null : setting?.[reg.id], timeouts.length ? Math.min(...timeouts) * 1000 : null, raiseOnly(reg));
}

/**
 * What `emberdoor doctor` says about the setting: a name no enabled hook has, or one that takes no setting, is an
 * issue; a value above a ceiling is a note with the value in force. `registrations` are loadHookRegistry()'s.
 */
export function stdinFindings(setting, registrations) {
  if (!isObject(setting)) return { issues: [], notes: [] };
  const issues = [];
  const notes = [];
  for (const [id, wanted] of Object.entries(setting)) {
    const regs = registrations.filter((r) => r.id === id);
    if (!regs.length) { issues.push(`"hookStdin" names "${id}", which no enabled plugin registers: \`emberdoor hooks list\` prints the names`); continue; }
    if (regs[0].stdin?.fixed) { issues.push(`"hookStdin" names "${id}", whose limits are fixed: it reads no configuration`); continue; }
    const out = stdinInForce(regs[0], registrations, setting);
    for (const field of out.held) notes.push(`"hookStdin.${id}.${field}" is ${wanted[field]}; ${out[field]} is in force, because Claude Code stops a hook at its timeout and a stopped gate lets the call through`);
    for (const field of out.kept) notes.push(`"hookStdin.${id}.${field}" is ${wanted[field]}; ${out[field]} is in force, because a stop gate gives no opinion at its limit: a lower one would switch it off, so its limits can only be raised`);
  }
  return { issues, notes };
}
