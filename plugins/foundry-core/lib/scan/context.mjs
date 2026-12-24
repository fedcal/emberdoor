/**
 * The state one scan accumulates: findings, what could not be measured, recognised defences and
 * notes. Collectors add to it; nothing here reads a file.
 */
import crypto from 'node:crypto';
import { safe, redact } from './safe-text.mjs';
import { LIMITS } from './limits.mjs';

export function fingerprint(ruleId, layer, file, evidence) {
  const normalised = redact(evidence).replace(/\s+/g, ' ').trim();
  return crypto.createHash('sha256').update([ruleId, layer, file, normalised].join('\0')).digest('hex').slice(0, 32);
}

export function createContext(options) {
  const found = new Map();
  const counts = new Map();
  const cnm = [];
  const defences = new Set();
  const notes = [];
  const layers = [];
  return {
    ...options,
    /** `at`: { layer, path, sourceKind }; `key` identifies the evidence, `detail` is shown. */
    add(ruleId, at, { line = null, key = '', detail = '' } = {}) {
      if (!options.rules.has(ruleId)) return;
      const layer = safe(at.layer);
      const file = safe(at.path, 300);
      const print = fingerprint(ruleId, layer, file, key);
      if (found.has(print)) return;
      const bucket = `${ruleId}\0${layer}\0${file}`;
      counts.set(bucket, (counts.get(bucket) || 0) + 1);
      if (counts.get(bucket) > LIMITS.matchesPerRule) return;
      found.set(print, { ruleId, layer, path: file, sourceKind: at.sourceKind, line, detail: safe(detail, 240), fingerprint: print });
    },
    cnm(at, reason, ruleId = null) {
      const entry = { layer: safe(at.layer), path: safe(at.path, 300), reason: safe(reason, 200), ...(ruleId ? { ruleId } : {}) };
      if (!cnm.some((c) => JSON.stringify(c) === JSON.stringify(entry))) cnm.push(entry);
    },
    defence(text) { defences.add(safe(text, 200)); },
    note(text) { notes.push(safe(text, 300)); },
    layer(name, file, status) { layers.push({ layer: safe(name), path: safe(file, 300), status }); },
    results: () => ({ findings: [...found.values()], couldNotMeasure: cnm, defences: [...defences].sort(), notes, layers }),
  };
}
