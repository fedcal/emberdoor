/**
 * The key registry: every setting the kernel reads from the configuration, as a dotted leaf, with
 * its kind and what "stricter" means for it (ROADMAP M95, ADR-0006 K3 and K4).
 *
 * The kind does not change precedence. It decides two things only: what a team lock means for the
 * key, and whether a personal value that differs from the team's is called "loosened".
 *
 *   kind "gate"        the key switches or shapes a protection. `order` says which value is
 *                      stricter, so a lock is a floor: a personal layer may be stricter, never
 *                      looser.
 *   kind "preference"  no order. A lock fixes the value.
 *
 * `order` is one of:
 *   an array            the values from loosest to strictest; an absent value counts as `absent`, when named
 *   "true"              true is stricter than false; an absent value counts as `absent`
 *   "smaller"           a smaller number is stricter
 *   "scale"             later in the scale order is stricter; an unknown id ranks strictest
 *   "more-entries"      a restricting list: more entries is stricter
 *   "fewer-entries"     an exempting list: fewer entries is stricter
 *
 * A plugin's keys are declared in its own data/config-keys.json (lib/plugin-config.mjs); the
 * commands that print the configuration add them with pluginKeyEntries(). The hooks do not load
 * them: a key outside this registry still follows the layer precedence, and a lock fixes it.
 */
import { CATEGORY_IDS, LEVEL_ORDER } from './level-setting.mjs';

const gate = (key, order, extra = {}) => Object.freeze({ key, kind: 'gate', order, ...extra });
const preference = (key, extra = {}) => Object.freeze({ key, kind: 'preference', order: null, ...extra });
/** What counts as proof of a claim is the project's, so the team file alone says it: a personal value is reported as not applied. */
const PROOF = Object.freeze({ teamOnly: true, teamOnlyReason: 'what proves a claim is set by the team file only' });

export const KERNEL_KEYS = Object.freeze([
  gate('enforcement', Object.freeze(['off', 'warn', 'gate'])),
  gate('lateralStrike', Object.freeze(['off', 'warn', 'block'])),
  gate('secretScan', 'true'),
  gate('readBeforeWrite', 'true'),
  gate('verifyOnStop', 'true'),
  // Absent means on: only `gate: false` switches the connector gate off (fact-0009).
  gate('connectors.gate', 'true', { absent: true }),
  gate('lateral.enabled', 'true'),
  gate('defaultBranchCommit', Object.freeze(['off', 'ask', 'deny'])),
  gate('commitMessage', Object.freeze(['off', 'warn', 'deny'])),
  // A lesson written with no review: 0 is never, then the more sessions it takes the stricter.
  gate('learning.correctionSessions', 'zero-then-more'),
  gate('runtime.unsupported', Object.freeze(['warn', 'block'])),
  gate('verify.gate', Object.freeze(['phrase', 'receipt'])),
  gate('verify.unrecognised', Object.freeze(['silent', 'claim'])),
  gate('verify.refuse', Object.freeze(['phrases', 'claims'])),
  gate('verify.emptyRun', Object.freeze(['record', 'warn', 'deny'])),
  gate('verify.subagents', 'true', { absent: true }),
  gate('tdd.level', Object.freeze(['off', 'warn'])),
  gate('tdd.failFirst', 'true', { absent: true }),
  gate('disciplines.design', Object.freeze(['off', 'warn'])),
  gate('disciplines.debug', Object.freeze(['off', 'warn'])),
  gate('disciplines.failedFixes', 'smaller'),
  gate('disciplines.fixRounds', 'smaller'),
  gate('disciplines.escalateRound', 'smaller'),
  gate('disciplines.smallChange.files', 'smaller'),
  gate('disciplines.smallChange.lines', 'smaller'),
  gate('handoffSummaryTokenBudget', 'smaller'),
  gate('overheadBudget.eagerTokens', 'smaller'),
  gate('overheadBudget.recallTokens', 'smaller'),
  gate('scale', 'scale'),
  // ADR-0005: a category with no level of its own has the one `enforcement` gives it, never above `standard`.
  ...CATEGORY_IDS.map((id) => gate(`securityLevels.${id}`, LEVEL_ORDER, { absent: 'standard' })),
  gate('protectedPaths', 'more-entries'),
  gate('secretPaths', 'more-entries'),
  gate('rebuildablePaths', 'fewer-entries'),
  gate('connectors.toolClasses.outward', 'more-entries'),
  gate('connectors.toolClasses.irreversible', 'more-entries'),
  gate('connectors.toolClasses.read', 'fewer-entries'),
  gate('connectors.toolClasses.local', 'fewer-entries'),
  preference('verify.profiles', PROOF),
  preference('verify.stacks', PROOF),
  preference('verify.claims', PROOF),
  preference('stacks.packs', PROOF),
  preference('verify.warnings'),
  preference('disciplines.routing'),
  preference('hookTiming'),
  preference('hookStdin'),
  preference('diagnose.maxFieldChars'),
  preference('diagnose.export'),
  preference('indexTokenBudget'),
  preference('memoryRetrieval.maxFacts'),
  preference('memoryRetrieval.minScore'),
  preference('memoryRetrieval.promptMinScore'),
  preference('tokenBudgets'),
]);

/** The one reserved key of the team file: it maps a dotted key to a lock (ADR-0006 K3). */
export const LOCKS_KEY = 'locks';

/** The top-level settings the registry covers: `connectors.gate` is under `connectors`. */
export const registryTopLevelKeys = (registry = KERNEL_KEYS) => [...new Set(registry.map((e) => e.key.split('.')[0]))];

/**
 * Registry entries for the keys enabled plugins declare: `namespace.key`. A boolean key is a gate
 * whose strict value is true (`growth.claimGuard`, `business.actionLedger`: false switches a
 * protection off); every other type is a preference. `teamOnly`: the plugins read these keys from
 * the team file alone, so a personal or a managed value for one is reported as not applied.
 * @param {Array<{namespace: string, keys: Record<string, {types: string[]}>}>} declarations  from loadPluginConfigKeys()
 */
export function pluginKeyEntries(declarations = []) {
  const out = [];
  for (const decl of declarations) {
    if (!decl || typeof decl.namespace !== 'string' || !decl.keys || typeof decl.keys !== 'object') continue;
    for (const [name, spec] of Object.entries(decl.keys)) {
      const key = `${decl.namespace}.${name}`;
      const owner = { plugin: decl.namespace, teamOnly: true };
      out.push(spec && Array.isArray(spec.types) && spec.types.includes('boolean') ? gate(key, 'true', { absent: true, ...owner }) : Object.freeze({ ...preference(key), ...owner }));
    }
  }
  return out;
}

/** The value at a dotted key, or undefined. Never follows the prototype chain. */
export function getKey(obj, dotted) {
  let cur = obj;
  for (const part of dotted.split('.')) {
    if (cur === null || typeof cur !== 'object' || Array.isArray(cur) || !Object.hasOwn(cur, part)) return undefined;
    cur = cur[part];
  }
  return cur;
}

/** Does the object set the dotted key at all? */
export const hasKey = (obj, dotted) => getKey(obj, dotted) !== undefined;

/** A copy of `obj` with the dotted key set. The input is not changed. */
export function withKey(obj, dotted, value) {
  const [head, ...rest] = dotted.split('.');
  const base = obj !== null && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
  if (!rest.length) return { ...base, [head]: value };
  return { ...base, [head]: withKey(Object.hasOwn(base, head) ? base[head] : {}, rest.join('.'), value) };
}

const asList = (v) => (Array.isArray(v) ? v : []);

/**
 * Compare two values of one key by strictness: 1 when `a` is stricter than `b`, -1 when looser,
 * 0 when equally strict, null when the key has no order (a preference) or the two lists are not
 * comparable (each holds an entry the other lacks; for a restricting list that still drops an
 * entry, which looser() reports).
 * @param {{scaleOrder?: string[]}} [ctx]
 */
export function compareStrictness(entry, a, b, ctx = {}) {
  if (!entry || entry.kind !== 'gate') return null;
  const { order } = entry;
  const sign = (x, y) => (x > y ? 1 : x < y ? -1 : 0);
  if (Array.isArray(order)) {
    // A value outside the list cannot be ranked: it counts as the strictest, so it never passes a floor unseen.
    const rank = (v) => (v === undefined && entry.absent ? order.indexOf(entry.absent) : order.includes(v) ? order.indexOf(v) : order.length);
    return sign(rank(a), rank(b));
  }
  if (order === 'true') {
    const on = (v) => (v === undefined ? (entry.absent ?? false) : v !== false);
    return sign(Number(on(a)), Number(on(b)));
  }
  if (order === 'smaller') return typeof a === 'number' && typeof b === 'number' ? sign(b, a) : 0;
  if (order === 'zero-then-more') {
    const rank = (v) => (typeof v !== 'number' || v === 0 ? Infinity : v);
    return sign(rank(a), rank(b));
  }
  if (order === 'scale') {
    const scales = Array.isArray(ctx.scaleOrder) ? ctx.scaleOrder : [];
    const rank = (v) => (v === undefined ? -1 : scales.includes(v) ? scales.indexOf(v) : scales.length);
    return sign(rank(a), rank(b));
  }
  if (order === 'more-entries' || order === 'fewer-entries') {
    const la = asList(a); const lb = asList(b);
    const aHasAll = lb.every((x) => la.includes(x)); const bHasAll = la.every((x) => lb.includes(x));
    if (aHasAll && bHasAll) return 0;
    if (!aHasAll && !bHasAll) return null;
    const aIsMore = aHasAll;
    return (order === 'more-entries') === aIsMore ? 1 : -1;
  }
  return null;
}

/** Is `candidate` less strict than `floor` for this key? A list that drops (or adds an exempting) entry is. */
export function looser(entry, candidate, floor, ctx = {}) {
  if (!entry || entry.kind !== 'gate') return false;
  if (entry.order === 'more-entries') return asList(floor).some((x) => !asList(candidate).includes(x));
  if (entry.order === 'fewer-entries') return asList(candidate).some((x) => !asList(floor).includes(x));
  return compareStrictness(entry, candidate, floor, ctx) === -1;
}
