/**
 * How several configurations that govern the same place become one: per setting, the strictest
 * vote wins (fact-0026). Used for the state folders of nested projects (gatePolicy) and for several
 * state folders at one level (config). Pure; every input is a validated configuration
 * (readConfig), never a raw file.
 *
 * `STRICTEST` has one entry per kernel setting. A setting without one would silently take the value
 * of a single folder, so `test/state-folders.test.mjs` fails when the kernel gains a setting and
 * this table does not. Each entry is associative: merging a level first and the levels after gives
 * the same result as merging everything at once.
 */
import { strictestDisciplines } from './discipline-setting.mjs';
import { strictestLevels } from './level-setting.mjs';
import { lowestStdin } from './stdin-limits.mjs';

/** M88: the ceilings of `emberdoor tokens --budget`. 5,000 eager tokens is decision D57; 150 is the pre-registered recall figure. */
export const OVERHEAD_BUDGET = Object.freeze({ eagerTokens: 5000, recallTokens: 150 });

/** A scale id no scale has: lib/scales.mjs resolves an unknown id to the strictest scale. */
const CONFLICTING = 'conflicting-scales';

const lowest = (key) => (cfgs) => Math.min(...cfgs.map((c) => c[key]));

/** The last of `order` any vote names; a value `order` does not know counts as the strictest. */
const highest = (key, order) => (cfgs) => {
  const rank = (v) => (order.includes(v) ? order.indexOf(v) : order.length - 1);
  return cfgs.map((c) => c[key]).reduce((a, b) => (rank(a) >= rank(b) ? a : b));
};

/** On unless every vote is off. */
const onSomewhere = (get) => (cfgs) => cfgs.some((c) => get(c) !== false);

const listOf = (v) => (Array.isArray(v) ? v : []);

/** Classes that gate a tool are the union; those that exempt it hold only when every vote has them. */
function connectors(cfgs) {
  const of = (c, cls) => listOf(c.connectors?.toolClasses?.[cls]);
  const union = (cls) => [...new Set(cfgs.flatMap((c) => of(c, cls)))];
  const everywhere = (cls) => of(cfgs[0], cls).filter((p) => cfgs.every((c) => of(c, cls).includes(p)));
  const maps = cfgs.map((c) => c.connectors?.map).filter(Boolean);
  return {
    ...(maps.length ? { map: Object.assign({}, ...[...maps].reverse()) } : {}),
    gate: cfgs.some((c) => c.connectors?.gate !== false),
    toolClasses: { outward: union('outward'), irreversible: union('irreversible'), read: everywhere('read'), local: everywhere('local') },
  };
}

function memoryRetrieval(cfgs) {
  const all = (key) => cfgs.map((c) => c.memoryRetrieval[key]);
  return {
    ...cfgs[0].memoryRetrieval,
    maxFacts: Math.min(...all('maxFacts')),
    minScore: Math.max(...all('minScore')),
    promptMinScore: Math.max(...all('promptMinScore')),
  };
}

function tokenBudgets(cfgs) {
  const out = new Map();
  for (const [name, budget] of cfgs.flatMap((c) => Object.entries(c.tokenBudgets))) {
    if (!out.has(name) || budget.tokens < out.get(name).tokens) out.set(name, budget);
  }
  return Object.fromEntries(out);
}

/** The lower ceiling of each figure; a vote that names none keeps the built-in one. */
function overheadBudget(cfgs) {
  return Object.fromEntries(Object.entries(OVERHEAD_BUDGET)
    .map(([k, built]) => [k, Math.min(...cfgs.map((c) => c.overheadBudget?.[k] ?? built))]));
}

/** The shortest excerpt any vote allows, and an export only when every vote switched it on. */
function diagnose(cfgs) {
  const limits = cfgs.map((c) => c.diagnose?.maxFieldChars).filter(Number.isInteger);
  if (cfgs.every((c) => c.diagnose === undefined)) return undefined;
  return {
    ...(limits.length && { maxFieldChars: Math.min(...limits) }),
    export: cfgs.every((c) => c.diagnose?.export === true),
  };
}

/** The one value set; two different ones become an id no scale has. Unset is the least strict scale. */
function scale(cfgs) {
  const set = [...new Set(cfgs.map((c) => c.scale).filter((v) => typeof v === 'string'))];
  return set.length > 1 ? CONFLICTING : set[0];
}

/** The kinds of command that back a claim when no vote says otherwise (lib/claims.mjs). */
const backedBy = (kind) => [kind === 'done' ? 'test' : kind];
/** What every vote accepts as backing for a claim of this kind; the default where they have nothing in common. */
function backing(cfgs, kind) {
  const of = (c) => c.verify?.claims?.[kind] ?? backedBy(kind);
  const common = of(cfgs[0]).filter((k) => cfgs.every((c) => of(c).includes(k)));
  return common.length ? common : backedBy(kind);
}

/** The completion gate. What declares a check proves claims, so a command or a stack counts only when every vote has it. */
function verify(cfgs) {
  const votes = cfgs.map((c) => c.verify ?? {});
  const everywhere = (get) => listOf(get(votes[0])).filter((x) => votes.every((v) => listOf(get(v)).some((y) => JSON.stringify(y) === JSON.stringify(x))));
  const profiles = Object.keys(votes[0].profiles ?? {}).map((kind) => [kind, everywhere((v) => v.profiles?.[kind])]).filter(([, list]) => list.length);
  return {
    gate: highest('gate', ['phrase', 'receipt'])(votes),
    profiles: Object.fromEntries(profiles),
    stacks: everywhere((v) => v.stacks),
    claims: Object.fromEntries([...new Set(votes.flatMap((v) => Object.keys(v.claims ?? {})))].map((kind) => [kind, backing(cfgs, kind)])),
    unrecognised: highest('unrecognised', ['silent', 'claim'])(votes),
    refuse: highest('refuse', ['phrases', 'claims'])(votes),
    warnings: votes.some((v) => v.warnings === true),
    subagents: votes.some((v) => v.subagents !== false),
  };
}

/** A stack pack runs the project's own tools, so one is chosen only when every vote names it. */
function stacks(cfgs) {
  const packs = listOf(cfgs[0].stacks?.packs).filter((id) => cfgs.every((c) => listOf(c.stacks?.packs).includes(id)));
  return packs.length ? { packs } : undefined;
}

export const STRICTEST = Object.freeze({
  indexTokenBudget: lowest('indexTokenBudget'),
  handoffSummaryTokenBudget: lowest('handoffSummaryTokenBudget'),
  enforcement: highest('enforcement', ['off', 'warn', 'gate']),
  secretPaths: (cfgs) => [...new Set(cfgs.flatMap((c) => listOf(c.secretPaths)))],
  rebuildablePaths: (cfgs) => listOf(cfgs[0].rebuildablePaths).filter((x) => cfgs.every((c) => listOf(c.rebuildablePaths).includes(x))),
  protectedPaths: (cfgs) => [...new Set(cfgs.flatMap((c) => listOf(c.protectedPaths)))],
  readBeforeWrite: onSomewhere((c) => c.readBeforeWrite),
  secretScan: onSomewhere((c) => c.secretScan),
  verifyOnStop: onSomewhere((c) => c.verifyOnStop),
  defaultBranchCommit: highest('defaultBranchCommit', ['off', 'ask', 'deny']),
  commitMessage: highest('commitMessage', ['off', 'warn', 'deny']),
  verify,
  tdd: (cfgs) => ({ level: cfgs.some((c) => c.tdd?.level !== 'off') ? 'warn' : 'off', failFirst: cfgs.some((c) => c.tdd?.failFirst !== false) }),
  disciplines: strictestDisciplines,
  memoryRetrieval,
  tokenBudgets,
  overheadBudget,
  // A lesson written with no review: never, if any vote says so; else after the most sessions asked.
  learning: (cfgs) => {
    const n = cfgs.map((c) => c.learning.correctionSessions);
    return { correctionSessions: n.includes(0) ? 0 : Math.max(...n) };
  },
  scale,
  securityLevels: strictestLevels,
  lateral: (cfgs) => ({ enabled: cfgs.some((c) => c.lateral?.enabled === true) }),
  lateralStrike: highest('lateralStrike', ['off', 'warn', 'block']),
  connectors,
  // What is recorded or printed: the vote that records and prints less wins.
  hookStdin: (cfgs) => lowestStdin(cfgs.map((c) => c.hookStdin)),
  hookTiming: (cfgs) => (cfgs.some((c) => c.hookTiming === false) ? false : cfgs[0].hookTiming),
  diagnose,
  runtime: (cfgs) => ({ unsupported: cfgs.some((c) => c.runtime?.unsupported === 'block') ? 'block' : 'warn' }),
  stacks,
});

/** `own` with each setting of `keys` replaced by the strictest vote of `cfgs`. An unset result is left out. */
export function strictest(cfgs, own, keys = Object.keys(STRICTEST)) {
  const merged = keys.map((key) => [key, STRICTEST[key](cfgs)]);
  const kept = Object.entries(own).filter(([key]) => !keys.includes(key));
  return Object.fromEntries([...kept, ...merged.filter(([, value]) => value !== undefined)]);
}
