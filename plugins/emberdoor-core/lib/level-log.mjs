/**
 * The trail of level changes (ADR-0005, ROADMAP M97): when the security level of a category is not what it was at the
 * last session start, one `security_level_changed` event goes to the local metrics log, with the old level, the new one
 * and the configuration layer that gives it. A person edits the configuration in an editor, where no hook runs, so a
 * change is seen by comparing, not by watching.
 *
 * What was last seen is a file beside the log. The first session of a project writes it and logs nothing: there is no
 * old level to name. Node standard library only.
 */
import path from 'node:path';
import { configLayers, gatePolicy, paths, recordMetric } from './emberdoor.mjs';
import { readGateLog } from './gates-report.mjs';
import { CATEGORY_IDS, LEVEL_ORDER, levelsUnder } from './level-setting.mjs';
import { readPlain, safeWrite } from './safe-write.mjs';

export const LEVEL_EVENT = 'security_level_changed';
const SEEN_FILE = 'security-levels.json';
const LAYERS = ['default', 'global', 'team', 'local', 'managed'];
const LEVELS = [...LEVEL_ORDER, 'off'];
const seenFile = (root) => path.join(paths(root).metrics, SEEN_FILE);

/** `{ <category>: { level, layer } }` as it is now, or null where no project governs. `off`: no level applies. */
export function levelsNow(root) {
  const policy = gatePolicy(root, { asNewSession: true });
  if (!policy) return null;
  const { cfg } = policy;
  const derived = levelsUnder(cfg.enforcement);
  const origin = new Map(configLayers(root, { asNewSession: true }).keys.map((k) => [k.key, k.origin]));
  return Object.fromEntries(CATEGORY_IDS.map((id) => {
    const own = cfg.enforcement !== 'off' && cfg.securityLevels?.[id];
    const from = origin.get(own ? `securityLevels.${id}` : 'enforcement');
    return [id, { level: own || derived[id] || 'off', layer: LAYERS.includes(from) ? from : 'default' }];
  }));
}

function lastSeen(root) {
  try {
    const seen = JSON.parse(readPlain(seenFile(root)));
    return CATEGORY_IDS.every((id) => LEVELS.includes(seen.levels?.[id])) ? seen.levels : null;
  } catch { return null; }
}

/** The changes since the last session start: `[{ category, from, to, layer }]`; null when nothing was seen before. */
export function levelChanges(root, now = levelsNow(root)) {
  const before = lastSeen(root);
  if (!before || !now) return null;
  return CATEGORY_IDS.filter((id) => before[id] !== now[id].level).map((id) => ({ category: id, from: before[id], to: now[id].level, layer: now[id].layer }));
}

/** Log the changes and remember the levels. Called at a session start; returns the changes. */
export function logLevelChanges(root) {
  const now = levelsNow(root);
  if (!now) return [];
  const changes = levelChanges(root, now);
  for (const change of changes ?? []) recordMetric(root, { kind: LEVEL_EVENT, ...change });
  if (!changes || changes.length) safeWrite(root, seenFile(root), `${JSON.stringify({ levels: Object.fromEntries(CATEGORY_IDS.map((id) => [id, now[id].level])) }, null, 2)}\n`);
  return changes ?? [];
}

/** The last change in the log, `{ ts, category, from, to, layer }`, or null. Only known words are taken from the log. */
function lastLogged(root) {
  const log = readGateLog(root);
  if (!log.ok) return null;
  for (const line of log.lines.toReversed()) {
    if (!line.includes(LEVEL_EVENT)) continue;
    try {
      const e = JSON.parse(line);
      if (e.kind === LEVEL_EVENT && CATEGORY_IDS.includes(e.category) && LEVELS.includes(e.from) && LEVELS.includes(e.to) && LAYERS.includes(e.layer) && !Number.isNaN(Date.parse(e.ts))) return e;
    } catch { /* not a line this wrote */ }
  }
  return null;
}

const said = ({ category, from, to, layer }) => `${category} went from ${from} to ${to} (${layer})`;
/** The sentence `emberdoor doctor` prints: the last change, and one that no session has logged yet. */
export function levelChangeLine(root) {
  const last = lastLogged(root);
  const waiting = levelChanges(root) ?? [];
  return [last ? `last change of a level: ${said(last)}, ${last.ts.slice(0, 10)}` : 'last change of a level: none in the log',
    ...(waiting.length ? [`changed since the last session, logged when the next one starts: ${waiting.map(said).join('; ')}`] : [])].join('\n');
}
