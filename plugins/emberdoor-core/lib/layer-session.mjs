/**
 * What a session found in the personal configuration layers when it started, and what that means
 * for a layer that has changed since (ROADMAP M95; security review of 2026-12-17, finding F3).
 *
 * The write gates read a command line, and a command line does not show everything: a script, an
 * archive or a `git checkout` can put a layer file in place. So a change that LOOSENS a gate is not
 * believed in the session in which it appears. Session start records the personal layers it finds;
 * afterwards every gate key has the stricter of two values: the one the layers give now, and the
 * one they gave when the session started. A tightening applies at once. A loosening applies from
 * the next session, whose start names it to the person (issue #249).
 *
 * No record means "started with no personal layer", so the team's position holds: a session older
 * than the plugin, a hook that did not run, an unusable session id, a record that cannot be read.
 * Session start writes a record only when a personal layer exists, so both cases are one. A record
 * is created once per session id, for a session that starts (STARTS below), and is never refreshed:
 * a resume or a compaction must not turn a change made meanwhile into the starting state.
 *
 * The records live outside every project (config-layers.mjs, sessionRecordsDir), where the write
 * gates cover them as they cover a layer file. This is not a boundary against arbitrary code: a
 * program running as the same user can write a layer and its record, start another session, or edit
 * the hooks themselves. It closes the way that needs no such program.
 *
 * Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { LOCAL_FILE, comparable, sessionRecordsDir } from './config-layers.mjs';
import { compareStrictness, looser, withKey } from './config-keys.mjs';
import { sessionDirName } from './read-ledger.mjs';

export const RECORD_FORMAT = 1;
/** SessionStart sources that begin a session. "resume" and "compact" continue one. */
const STARTS = new Set(['startup', 'clear', 'fork']);
const RECORDED = ['global', 'local'];
const KEEP_MS = 90 * 24 * 60 * 60 * 1000;
const MAX_PRUNED = 200;
const MAX_RECORD_BYTES = 1024 * 1024;

/* ------------------------------------------------------------------ which session is this */

let sessionId = null;
let holds = [];
/** Called by the functions that read a hook payload, before any configuration is resolved. */
export function setLayerSession(id) { sessionId = typeof id === 'string' ? id : null; }
export const layerSession = () => sessionId;
/** The holds of the last configuration resolved, for the note a decision carries. */
export function rememberHolds(list) { holds = list; }

const shown = (v) => { const s = JSON.stringify(v) ?? 'unset'; return s.length > 60 ? `${s.slice(0, 57)}...` : s; };
/** One sentence for the reason of a decision taken while a personal value is held back, or ''. */
export function holdNote() {
  if (!holds.length) return '';
  const keys = holds.slice(0, 3).map((h) => `\`${h.key}\``).join(', ') + (holds.length > 3 ? ` and ${holds.length - 3} more` : '');
  return `\nNote for the person: a personal Emberdoor configuration file changed after this session started, so ${keys} keep${holds.length === 1 ? 's' : ''} the stricter value until a new session starts.`;
}

/* ------------------------------------------------------------------ the record */

const recordFile = (id) => {
  const name = sessionDirName(id);
  return name ? path.join(sessionRecordsDir(), `${name}.json`) : null;
};

/** The record of session `id`: `[{ layer, file, digest, values }]`, or null when there is none to believe. */
export function readRecord(id) {
  const file = recordFile(id);
  if (!file) return null;
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.size > MAX_RECORD_BYTES) return null;
    const record = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (record?.format !== RECORD_FORMAT || !Array.isArray(record.layers)) return null;
    return record.layers.filter((l) => l && RECORDED.includes(l.layer) && typeof l.file === 'string' && typeof l.digest === 'string'
      && l.values !== null && typeof l.values === 'object' && !Array.isArray(l.values));
  } catch { return null; }
}

/**
 * Record the personal layers a starting session found. `layers` are the entries of
 * loadPersonalLayers() with the values each one sets. Returns "recorded", "kept" (this session
 * already has a record), "nothing" (no personal layer, or the session does not start here) or
 * "failed", which the caller tells the person: without a record no loosening applies.
 */
export function recordLayers(id, source, layers, now = Date.now()) {
  const found = layers.filter((l) => RECORDED.includes(l.layer) && l.state === 'ok' && l.digest);
  if (!found.length || !STARTS.has(source)) return 'nothing';
  const file = recordFile(id);
  if (!file) return 'failed';
  const body = { format: RECORD_FORMAT, startedAt: new Date(now).toISOString(), layers: found.map(({ layer, file: at, digest, values }) => ({ layer, file: at, digest, values })) };
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(file, `${JSON.stringify(body)}\n`, { flag: 'wx', mode: 0o600 });
  } catch (err) {
    return err.code === 'EEXIST' ? 'kept' : 'failed';
  }
  prune(path.dirname(file), now);
  return 'recorded';
}

function prune(dir, now) {
  try {
    for (const name of fs.readdirSync(dir).filter((n) => n.endsWith('.json')).slice(0, MAX_PRUNED)) {
      const file = path.join(dir, name);
      if (now - fs.lstatSync(file).mtimeMs > KEEP_MS) fs.rmSync(file, { force: true });
    }
  } catch { /* another session is pruning, or the directory cannot be read: the next start tries again */ }
}

/** Are the personal layers the ones the session started with, byte for byte? */
export function layersUnchanged(present, record) {
  const now = present.filter((l) => RECORDED.includes(l.layer));
  return now.length === record.length
    && now.every((l) => record.some((r) => r.layer === l.layer && r.digest === l.digest && comparable(r.file) === comparable(l.file)));
}

/* ------------------------------------------------------------------ the stricter value */

const asList = (v) => (Array.isArray(v) ? v : []);
/** The stricter of two values of a gate key. Two lists with different entries are joined strictly. */
export function strictest(entry, a, b, ctx = {}) {
  if (entry.order === 'more-entries') return looser(entry, a, b, ctx) ? [...new Set([...asList(a), ...asList(b)])] : a;
  if (entry.order === 'fewer-entries') return looser(entry, a, b, ctx) ? asList(a).filter((x) => asList(b).includes(x)) : a;
  return compareStrictness(entry, a, b, ctx) === -1 ? b : a;
}

/**
 * `now` with every gate key at the stricter of its value and the one in `started`: two results of
 * resolveLayers(), from the layers as they are and as the session found them. A row whose value
 * is held gets `held: { layer, value }`: the layer that gives, or no longer gives, the value asked for.
 */
export function holdStricter({ now, started, registry, ctx = {} }) {
  const gates = new Map(registry.filter((e) => e.kind === 'gate').map((e) => [e.key, e]));
  const before = new Map(started.keys.map((r) => [r.key, r]));
  let config = now.config;
  const held = [];
  const keys = now.keys.map((row) => {
    const entry = gates.get(row.key);
    const was = before.get(row.key);
    if (!entry || !was) return row;
    const value = strictest(entry, row.value, was.value, ctx);
    if (!looser(entry, row.value, value, ctx)) return row;
    config = withKey(config, row.key, value);
    const layer = RECORDED.includes(row.origin) ? row.origin : was.origin;
    held.push({ key: row.key, layer, value: row.value, inForce: value });
    return { ...row, value, origin: JSON.stringify(value) === JSON.stringify(was.value) ? was.origin : row.origin, loosened: looser(entry, value, row.team, ctx), held: { layer, value: row.value } };
  });
  return { config, keys, held };
}

/* ------------------------------------------------------------------ what session start says */

/** One line for each gate setting of a personal file that Emberdoor does not apply, and why. */
function refusedLines(report, fileOf) {
  const gates = new Map(report.keys.filter((k) => k.kind === 'gate').map((k) => [k.key.toLowerCase(), k.key]));
  const personal = (layer) => ['local', 'global'].includes(layer);
  return [
    ...report.keys.filter((k) => k.kind === 'gate').flatMap((k) => (k.refused ?? []).filter((r) => personal(r.layer)).map((r) => `- \`${k.key}\`: ${fileOf(r.layer)} asks for ${shown(r.value)} (${r.reason})`)),
    ...report.keys.filter((k) => k.unknown && personal(k.origin) && gates.has(k.key.toLowerCase())).map((k) => `- \`${k.key}\` in ${fileOf(k.origin)} is not a setting: the name is \`${gates.get(k.key.toLowerCase())}\``),
    ...(report.issues ?? []).filter((i) => personal(i.layer) && !/unknown setting/.test(i.message)).map((i) => `- ${i.message}`),
  ];
}

/**
 * The message for the person, or null when no personal or managed layer changes a gate. `report`
 * is configLayers() of the session's directory; `recorded` is what recordLayers() answered.
 */
export function layerNotice(report, recorded) {
  const fileOf = (layer) => report.layers.find((l) => l.layer === layer)?.file ?? `the ${layer} layer`;
  const loosened = report.keys.filter((k) => k.loosened);
  const held = report.keys.filter((k) => k.held);
  const problems = [...report.layers.filter((l) => l.layer !== 'team' && ['unreadable', 'ignored'].includes(l.state)).map((l) => `${l.file} ${l.reason}${l.layer === 'managed' ? '; the strictest gates hold' : '; it has no effect'}`), ...(report.uncertain ?? [])];
  const refused = refusedLines(report, fileOf);
  const overruled = report.keys.filter((k) => k.overruled !== undefined);
  if (!loosened.length && !held.length && !problems.length && !refused.length && !overruled.length) return null;
  const out = [];
  if (loosened.length) {
    out.push(`Emberdoor: ${loosened.length} gate setting${loosened.length === 1 ? ' is' : 's are'} looser here than the team's configuration.`);
    for (const k of loosened) out.push(`- \`${k.key}\` is ${shown(k.value)} (team: ${shown(k.team)}), set in ${fileOf(k.origin)}`);
    out.push('If you did not set this yourself, remove it from that file and start a new session.');
  }
  if (held.length) {
    out.push(`Emberdoor: ${held.length} personal setting${held.length === 1 ? ' is' : 's are'} not in force in this session, because the file changed after the session started${recorded === 'failed' ? ' or its starting state could not be recorded' : ' or the session has no record of it'}.`);
    for (const k of held) out.push(`- \`${k.key}\`: ${fileOf(k.held.layer)} asks for ${shown(k.held.value)}; ${shown(k.value)} holds until a new session starts`);
  }
  if (overruled.length) {
    out.push(`Emberdoor: this project is looser than your own settings for ${overruled.length} gate${overruled.length === 1 ? '' : 's'}, and the project's file holds here.`);
    for (const k of overruled) out.push(`- \`${k.key}\` is ${shown(k.value)} here; ${fileOf('global')} says ${shown(k.overruled)}`);
    out.push(`To keep yours in this project, set it in the project's ${LOCAL_FILE}.`);
  }
  if (problems.length) out.push('Emberdoor: a configuration file could not be used.', ...problems.map((p) => `- ${p}`));
  if (refused.length) out.push(`Emberdoor: ${refused.length} personal setting${refused.length === 1 ? ' does' : 's do'} not apply.`, ...refused);
  return out.join('\n');
}
