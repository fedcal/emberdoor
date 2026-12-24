/** The rule catalogue (data/scan-rules.json) and the set in force after scan.json. */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { safe } from './safe-text.mjs';

export const RULES_FILE = fileURLToPath(new URL('../../data/scan-rules.json', import.meta.url));

export function loadCatalogue() {
  return JSON.parse(fs.readFileSync(RULES_FILE, 'utf8')).rules;
}

const inPreset = {
  baseline: (r) => !r.heuristic,
  strict: () => true,
  minimal: (r) => r.severity === 'critical',
};

export const PRESETS = Object.keys(inPreset);

/** { rules: Map, disabled, regraded } for a preset and a validated scan.json. */
export function effectiveRules(preset, config, today) {
  const disabled = [];
  const regraded = [];
  const notes = [];
  const off = new Map();
  for (const d of config.disable ?? []) {
    if (d.expires < today) notes.push(`scan.json: the disable of ${d.rule} expired on ${d.expires}; the rule runs`);
    else off.set(d.rule, d);
  }
  const rules = new Map();
  for (const rule of loadCatalogue().filter(inPreset[preset])) {
    if (off.has(rule.id)) {
      const { reason, expires } = off.get(rule.id);
      disabled.push({ rule: rule.id, reason: safe(reason), expires });
      continue;
    }
    const wanted = config.severity?.[rule.id];
    const change = wanted?.expires < today ? undefined : wanted;
    if (wanted && !change) notes.push(`scan.json: the severity of ${rule.id} expired on ${wanted.expires}; the rule keeps its own`);
    const severity = typeof change === 'string' ? change : change?.level;
    if (severity && severity !== rule.severity) regraded.push({ rule: rule.id, from: rule.severity, to: severity, reason: change?.reason ? safe(change.reason) : null });
    rules.set(rule.id, severity ? { ...rule, severity } : rule);
  }
  return { rules, disabled, regraded, notes };
}
