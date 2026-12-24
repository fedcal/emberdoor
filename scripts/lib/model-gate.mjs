// Model and effort declarations checked against the registry (ROADMAP M68).
// The accepted aliases and effort values come from plugins/emberdoor-core/data/models.json; none is a
// constant here. `inherit` is in the registry's alias table; any `claude-` id stays accepted, and
// is only WARNED about when the registry marks it deprecated or retired, or has no entry for it.
import { loadRegistry, acceptedModelAliases, resolveModel, statusOn, isoToday } from '../../plugins/emberdoor-core/lib/models.mjs';

/** Load the registry once. Returns { rules } or { error }. A stale registry is a warning, not a gate. */
export function loadModelRules(file, today = isoToday()) {
  const r = loadRegistry(file, '0000-00-00');
  if (r.error) return { error: r.error };
  const reg = r.registry;
  const stale = reg.expires < today ? `model registry expired on ${reg.expires}; re-read its sources (plugins/emberdoor-core/data/models.json)` : null;
  return { rules: { registry: reg, models: acceptedModelAliases(reg), efforts: reg.claudeCode.frontmatterEffort, today }, stale };
}

/** @returns {{errors: string[], warnings: string[]}} */
export function checkModelDeclaration(rules, model, effort) {
  const errors = []; const warnings = [];
  if (model !== undefined && model !== null) {
    if (!rules.models.includes(model) && !/^claude-/.test(model)) {
      errors.push(`model "${model}" is not a valid alias or model id`);
    } else if (/^claude-/.test(model)) {
      const res = resolveModel(rules.registry, model);
      if (res.kind === 'unknown') {
        warnings.push(`pinned model id "${model}" has no entry in plugins/emberdoor-core/data/models.json, so its status cannot be checked`);
      } else if (res.kind === 'pinned') {
        const st = statusOn(res.entry, rules.today);
        if (st === 'retired' || st === 'deprecated') {
          warnings.push(`pinned model id "${model}" is ${st}${res.entry.retires ? ` (retires ${res.entry.retires})` : ''}${res.entry.replacement ? `; replacement ${res.entry.replacement}` : ''}`);
        }
      }
    }
  }
  if (effort !== undefined && effort !== null && !rules.efforts.includes(effort)) {
    errors.push(`effort "${effort}" is not one of ${rules.efforts.join(', ')}`);
  }
  return { errors, warnings };
}
