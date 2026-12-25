/**
 * The personal and the managed configuration layer applied to a team position (ROADMAP M95): the
 * step between reading the layer files (lib/config-layers.mjs) and the configuration every hook
 * gets from lib/emberdoor.mjs, which passes in its own readers for the team file and the type checks.
 * Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { KERNEL_KEYS, hasKey } from './config-keys.mjs';
import { loadPersonalLayers, lockEveryGate, parseLocks, resolveLayers, strictestValues } from './config-layers.mjs';
import { holdStricter, layerSession, layersUnchanged, readRecord } from './layer-session.mjs';
import { shippedProfilesDirs } from './profiles-dir.mjs';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The scale order of the shipped profiles, read only when a key needs it; null when it cannot be read. */
function shippedScaleOrder() {
  for (const dir of shippedProfilesDirs()) {
    try {
      const order = JSON.parse(fs.readFileSync(path.join(dir, 'scales.json'), 'utf8')).order;
      if (Array.isArray(order)) return order;
    } catch { /* the next directory */ }
  }
  return null;
}

/**
 * The values the managed layer imposes. An administrator's file that cannot be read,
 * or that holds a setting Emberdoor does not know, imposes the strictest value of every gate key; a
 * value of the wrong type, the strictest value of that setting. An unknown object is only reported:
 * it may be a plugin's.
 */
function managedValues(layer, checked, registry, position) {
  if (layer.state === 'unreadable') return strictestValues(registry, position);
  if (!checked) return null;
  const misspelt = checked.unknown.some((key) => !isObject(layer.raw[key]));
  const strict = misspelt ? strictestValues(registry, position) : checked.rejected.length ? strictestValues(registry, position, checked.rejected) : {};
  return { ...strict, ...checked.set };
}

/**
 * Apply the personal and the managed layer to a team position (ADR-0006 K5, steps 2 to 4, with
 * the managed layer on top). `chain` is the governing directories, nearest first: their team
 * files say which keys the team sets and which it locks; the one local file read is the OUTERMOST
 * directory's, because anything below an initialised project could have been planted.
 *
 * A gate key a personal layer loosens since the session started keeps the stricter value
 * (lib/layer-session.mjs), reported in `held`. `asNewSession` answers for the next session
 * instead: `emberdoor config show` and `emberdoor doctor` pass it, no hook does.
 * @returns {{ config, keys, layers, issues, held }}
 */
export function applyLayers(position, chain, { teamFiles, checkConfigObject, root, registry = KERNEL_KEYS, pluginIssues = null, layerOptions = {}, asNewSession = false } = {}) {
  const dirs = chain.length ? chain : [root];
  const personal = loadPersonalLayers({ projectDir: dirs[dirs.length - 1], ...layerOptions });
  const present = personal.filter((l) => l.state === 'ok' || (l.layer === 'managed' && l.state === 'unreadable'));
  const record = asNewSession ? null : readRecord(layerSession()) ?? [];
  // The fast path, and the single-file guarantee (K11): with no personal or managed file, now or
  // when the session started, the position is returned as it is and no lock is even parsed.
  if (!present.length && !record?.length) return { config: position, keys: null, layers: personal, issues: [], held: [] };
  const teams = dirs.flatMap((d) => teamFiles(d)); // more than one for a directory with several state folders
  const issues = [];
  const locks = teams.flatMap((t) => (t.unreadable ? lockEveryGate(registry) : parseLocks(t.locks, registry, 'config.json').locks));
  const values = {};
  for (const layer of present) {
    const checked = layer.state === 'ok' ? checkConfigObject(layer.raw, { label: layer.label, pluginIssues }) : null;
    values[layer.layer] = layer.layer === 'managed' ? managedValues(layer, checked, registry, position) : checked.set;
    issues.push(...(checked?.issues ?? []).map((message) => ({ layer: layer.layer, message })));
  }
  const started = {};
  for (const l of record ?? []) if (personal.some((p) => p.layer === l.layer && p.file === l.file)) started[l.layer] = checkConfigObject(l.values, { label: l.layer }).set;
  const needsScales = locks.some((l) => l.key === 'scale') || [...Object.values(values), ...Object.values(started)].some((v) => hasKey(v, 'scale'));
  const ctx = { scaleOrder: needsScales ? shippedScaleOrder() : null };
  const resolve = ({ global = null, local = null }) => resolveLayers({
    registry, team: position, teamSets: (key) => teams.some((t) => hasKey(t.set, key)), locks, global, local, managed: values.managed ?? null, ctx,
  });
  const now = resolve(values);
  const out = record === null || layersUnchanged(present, record) ? { ...now, held: [] } : holdStricter({ now, started: resolve(started), registry, ctx });
  return { ...out, layers: personal.map((l) => (l.state === 'ok' ? { ...l, values: values[l.layer] } : l)), issues };
}
