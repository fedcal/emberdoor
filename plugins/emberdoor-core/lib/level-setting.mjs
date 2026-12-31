/**
 * The setting `securityLevels` (ADR-0005, ROADMAP M97): one level per category.
 *
 *   { "securityLevels": { "git": "strict", "secrets": "locked" } }
 *
 * It fails strict (rule R9): a word that is no level reads as `locked`, and so does every category when the setting is
 * not an object, because the person meant to ask for something. An unknown category changes nothing. Both are reported.
 * No imports: lib/emberdoor.mjs, lib/config-keys.mjs and lib/strictest.mjs read it.
 */
export const LEVEL_ORDER = Object.freeze(['relaxed', 'standard', 'strict', 'locked']);
export const CATEGORY_IDS = Object.freeze(['shell', 'git', 'network', 'fileWrites', 'secrets', 'connectors']);
/** What `enforcement` gives each category that sets no level (R1). The same words are in data/security-levels.json. */
const SOFTENED_BY_WARN = Object.freeze(['shell', 'git', 'network']);

/** The level a written value stands for. */
export const levelOf = (value) => (LEVEL_ORDER.includes(value) ? value : 'locked');

/** `{ value, issues }`: the setting as it is read, and what is wrong with it as it was written. */
export function readLevels(raw, shown = JSON.stringify) {
  const names = LEVEL_ORDER.map((l) => `"${l}"`).join(', ');
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { value: lockedLevels(), issues: [`"securityLevels" must be an object such as { "git": "strict" }, got ${shown(raw)}: every category is "locked" until it is corrected`] };
  }
  const issues = [];
  const value = {};
  for (const [id, level] of Object.entries(raw)) {
    if (id.startsWith('_')) continue;
    if (!CATEGORY_IDS.includes(id)) { issues.push(`"securityLevels" names ${shown(id)}, which is no category: it changes nothing. The categories are ${CATEGORY_IDS.join(', ')}`); continue; }
    if (!LEVEL_ORDER.includes(level)) issues.push(`"securityLevels.${id}" must be one of ${names}, got ${shown(level)}: it reads as "locked"`);
    value[id] = levelOf(level);
  }
  return { value, issues };
}

/** The level of `id` in one configuration that sets none: null under `enforcement: "off"`, where no level applies. */
const derived = (cfg, id) => (cfg.enforcement === 'off' ? null : cfg.enforcement === 'warn' && SOFTENED_BY_WARN.includes(id) ? 'relaxed' : 'standard');

/** Every category at the strictest level, for a file that may have set one and cannot be read. */
export const lockedLevels = () => Object.fromEntries(CATEGORY_IDS.map((id) => [id, 'locked']));

/** Several folders that govern one place: the strictest level of each category, where one of them sets it. */
export function strictestLevels(cfgs) {
  const out = {};
  for (const id of CATEGORY_IDS) {
    if (cfgs.every((c) => c.securityLevels?.[id] === undefined)) continue;
    const votes = cfgs.map((c) => c.securityLevels?.[id] ?? derived(c, id)).filter((v) => v !== null);
    out[id] = votes.reduce((a, b) => (LEVEL_ORDER.indexOf(b) > LEVEL_ORDER.indexOf(a) ? b : a));
  }
  return Object.keys(out).length ? out : undefined;
}

/** The least level each category may have under a lock on `enforcement` at this value (ADR-0005, DEC-9). */
export const levelsUnder = (enforcement) => Object.fromEntries(CATEGORY_IDS.map((id) => [id, derived({ enforcement }, id)]).filter(([, v]) => v !== null));
