/**
 * Emberdoor core library — zero runtime dependencies, Node >= 22.
 *
 * Everything Emberdoor's hooks, MCP server and CLI need in one place:
 * project paths, the tiered memory store, the memory index, a compact
 * JSON Schema (2020-12 subset) validator, and token accounting.
 */

import { DISCIPLINES_RULE, withDefaults } from './discipline-setting.mjs';
import fs from 'node:fs';
import { endHook, hookEnded, settleHook, writeAll } from './hook-end.mjs';
import { validateTokenBudgets } from './token-budgets.mjs';
import path from 'node:path';
import { validConnectors } from './outward-tools.mjs';
import { KERNEL_KEYS, LOCKS_KEY, hasKey } from './config-keys.mjs';
import { LOCAL_FILE, parseLocks, resolveLayers } from './config-layers.mjs';
import { applyLayers as applyTo } from './layer-apply.mjs';
import { holdNote, rememberHolds, setLayerSession } from './layer-session.mjs';
import { envValue } from './names.mjs';
import { lockedLevels, readLevels } from './level-setting.mjs';
import { HOOK_STDIN_RULE, stdinLimitsOf } from './stdin-limits.mjs';
import { NEW_STATE_DIR, hasState, stateBase, stateFiles } from './state-folders.mjs';
import { OVERHEAD_BUDGET, strictest } from './strictest.mjs';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { safeWrite, safeAppend, safeMkdir, checkWritable, refusedWrites, readPlain, readInside, realInside } from './safe-write.mjs';
import { looksSecret, secretIn, secretsScanned, secretReason, shown, shownJson, textsOf } from './write-rules.mjs';

/* ------------------------------------------------------------------ paths */

/** Resolve the project root. Hook stdin `cwd` wins, because it follows worktrees. */
export function projectRoot(cwd) {
  const start = cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
  let dir = path.resolve(start);
  for (;;) {
    if (hasState(dir) || fs.existsSync(path.join(dir, '.git'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return path.resolve(start);
    dir = parent;
  }
}

/**
 * The project root of a process that has no hook payload: the CLI and the MCP server (issue #159).
 * One function, so one variable means one directory in both.
 *
 *  - EMBERDOOR_PROJECT_DIR is Emberdoor's own explicit override and PINS the root: the value is the
 *    answer, not the start of a search. An operator who names a package of a monorepo gets that
 *    package, not the checkout around it.
 *  - CLAUDE_PROJECT_DIR is set by the runtime on every session to the directory it was started
 *    in, so it is WALKED UP from, like a hook's `cwd`: a session opened in a subdirectory still
 *    finds the governing `.emberdoor/`. The plugin's .mcp.json passes this variable to the server.
 *  - With neither, the working directory is walked up from.
 *
 * The MCP server used to walk up from EMBERDOOR_PROJECT_DIR while the CLI pinned it, so the same
 * value could name two different directories.
 */
export function resolveProjectRoot({ env = process.env, cwd = process.cwd() } = {}) {
  const pinned = envValue(env, 'PROJECT_DIR');
  if (pinned) return path.resolve(pinned);
  return projectRoot(env.CLAUDE_PROJECT_DIR || cwd);
}

/**
 * The `.emberdoor/` directories that govern a gate at `cwd`, nearest first.
 *
 * projectRoot() stops at the first `.git`, so `mkdir x/.git && cd x` — or any submodule, or a
 * nested clone — used to resolve to a root with no `.emberdoor/` and switch every gate off (appsec
 * review of 0873b87, 2026-12-05). Gates therefore look further: every ancestor of `cwd` up to the
 * OUTERMOST one holding a `.git` (file or directory) that has a `.emberdoor/` takes part. With no
 * `.git` anywhere above, only the nearest `.emberdoor/` does, as before. Stopping at the outermost
 * repository keeps a stray `.emberdoor/` in a temp or home directory outside every repository from
 * arming unrelated projects.
 */
export function policyChain(cwd) {
  const start = path.resolve(cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd());
  const ancestors = [];
  for (let dir = start; ; dir = path.dirname(dir)) {
    ancestors.push(dir);
    if (path.dirname(dir) === dir) break;
  }
  let top = -1;
  ancestors.forEach((d, i) => { if (fs.existsSync(path.join(d, '.git'))) top = i; });
  if (top === -1) {
    const nearest = ancestors.find(hasState);
    return nearest ? [nearest] : [];
  }
  return ancestors.slice(0, top + 1).filter(hasState);
}

/** The settings every governing project level votes on; the others are the nearest level's own. */
const GATE_SETTINGS = ['enforcement', 'protectedPaths', 'rebuildablePaths', 'secretScan', 'readBeforeWrite', 'defaultBranchCommit', 'commitMessage', 'connectors', 'runtime', 'scale', 'securityLevels', 'secretPaths'];

/**
 * What a gate enforces at `cwd`: `{ root, top, chain, cfg }`, or null when no `.emberdoor/` governs
 * it (the project never ran `emberdoor init`, so the gate stays silent).
 *
 * One level may hold several state folders (lib/state-folders.mjs); teamConfig(), activeOverride() and
 * the approvals reader already answer for all of them, so a level has one vote here.
 *
 * THE INVARIANT: merging several `.emberdoor/` directories never weakens any gate. Anything below an
 * initialised project could have been planted there (`mkdir -p sub/.emberdoor`, a cloned repository,
 * a submodule), and an outer project must not weaken an inner one either. So every governing
 * `.emberdoor/` votes, and for each setting a gate reads, the STRICTEST vote wins:
 *  - `enforcement`: the strictest level (`gate` > `warn` > `off`); a `.emberdoor/` without a
 *    config.json votes the defaults, i.e. armed.
 *  - `secretScan`, `readBeforeWrite`, `connectors.gate`: on unless EVERY vote is off.
 *  - `protectedPaths`, `secretPaths`: the union.
 *  - `rebuildablePaths`: only what every layer lists.
 *  - `connectors.toolClasses`: `outward` and `irreversible` patterns are the union; `read` and
 *    `local` patterns (which exempt a tool from the gate) only when EVERY governing config lists
 *    the same pattern.
 *  - `scale`: the one value set, or, when two configs set different scales, an id no scale has,
 *    which lib/scales.mjs resolves to the strictest.
 *  - `defaultBranchCommit`: `deny` over `ask` over `off`; `commitMessage`: `deny` over `warn` over `off`.
 *  - `securityLevels`: the strictest level of each category that one of them sets (lib/level-setting.mjs).
 *  - `runtime.unsupported`: `block` when ANY vote is `block` (lib/preflight.mjs).
 *  - overrides and approvals: see policyOverride() and policyApproval(): an entry counts only when
 *    EVERY governing `.emberdoor/` has it active.
 * `root` (where metrics go) is the nearest `.emberdoor/` with a config.json; `top` is the outermost.
 * Hook STATE (the read ledger, session files) still lives under projectRoot(). A project that
 * never ran `emberdoor init` inside a repository that did is gated. The review of c50b36c found the
 * earlier merge read toolClasses and overrides from the nearest config alone, so a planted
 * `sub/.emberdoor/config.json` could exempt a Slack send or carry its own overrides.
 */
export function gatePolicy(cwd, opts = {}) {
  const chain = policyChain(cwd);
  if (!chain.length) return null;
  // The team files of every governing directory are joined strictest-wins (below); the personal
  // layers and the managed layer are then applied to that position, bounded by the team's locks
  // (applyLayers, ADR-0006 K5). A planted `.emberdoor/` can still only tighten: no local file but
  // the outermost directory's is read.
  const { root, merged } = teamPosition(chain);
  const applied = applyLayers(merged, chain, { root, ...opts });
  rememberHolds(applied.held);
  const policy = { root, top: chain[chain.length - 1], chain, cfg: applied.config };
  if (!applied.config.securityLevels) return policy;
  // R5 of ADR-0005: a flag a person wrote as `true` holds its gate. The default is `true` as well, so only the files can tell.
  const wrote = (set) => set?.readBeforeWrite === true;
  const pinned = chain.some((d) => teamFiles(d).some((t) => wrote(t.set))) || applied.layers.some((l) => wrote(l.values));
  return { ...policy, pinned: pinned ? ['readBeforeWrite'] : [], unread: chain.some((d) => teamFiles(d).some((t) => t.unreadable)) };
}

/** The team position of a chain of governing directories: `{ root, merged }` (fact-0026). */
function teamPosition(chain) {
  // stateBase() prefers a folder with a config.json, so paths(d).config exists when any does.
  const configured = chain.filter((d) => fs.existsSync(paths(d).config));
  const root = configured[0] || chain[0];
  const cfgs = chain.map((d) => teamConfig(d));
  return { root, merged: strictest(cfgs, cfgs[chain.indexOf(root)], GATE_SETTINGS) };
}

/**
 * The override for `gateId` that every governing `.emberdoor/` has active, or null. An override
 * only one of them carries does not count: a planted `sub/.emberdoor/overrides.json` used to switch
 * `rm-recursive-force` off on its own. Returns the nearest entry, for the metric.
 */
export function policyOverride(policy, gateId, today = null) {
  const entries = policy.chain.map((d) => activeOverride(d, gateId, today));
  return entries.every(Boolean) ? entries[0] : null;
}

/** The places of the project state, in the folder this project has (lib/state-folders.mjs). */
export function paths(root) {
  const base = stateBase(root);
  return {
    root,
    base,
    scratch: path.join(base, 'scratch'),
    memory: path.join(base, 'memory'),
    facts: path.join(base, 'memory', 'facts'),
    index: path.join(base, 'memory', 'INDEX.md'),
    runbooks: path.join(base, 'runbooks'),
    blackboard: path.join(base, 'blackboard'),
    metrics: path.join(base, 'metrics'),
    overrides: path.join(base, 'overrides.json'),
    config: path.join(base, 'config.json'),
    adr: path.join(root, 'docs', 'adr'),
  };
}

export function ensureDirs(root) {
  const p = paths(root);
  for (const d of [p.base, p.scratch, p.memory, p.facts, p.runbooks, p.blackboard, p.metrics]) {
    if (!fs.existsSync(d)) safeMkdir(root, d);
  }
  return p;
}

/**
 * Why Emberdoor's own writes under `.emberdoor/` would be refused, one line per link; [] when none
 * would. Reads only (lib/safe-write.mjs).
 */
export function refusedState(root) {
  const p = paths(root);
  const inFolder = [p.facts, p.scratch, p.runbooks, p.blackboard].map((d) => path.join(d, 'any'));
  return refusedWrites(root, [
    p.index, ...inFolder, path.join(p.metrics, 'events.jsonl'), path.join(p.base, 'audit', 'actions.jsonl'), p.config, p.overrides,
  ]);
}

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/**
 * Paths whose edit escalates to the user. Beyond CI, lockfiles and applied migrations, the lint,
 * formatter and coverage-threshold configs (ROADMAP M08): loosening a rule or lowering a threshold
 * is the cheapest way for an agent to make a failing check pass. Only dedicated config files are
 * listed — package.json and pyproject.toml also carry those settings, but gating every manifest
 * edit would teach people to click through. `globMatch` has no brace expansion: one form per line.
 */
export const DEFAULT_PROTECTED_PATHS = Object.freeze([
  '.github/workflows/**', '**/*.lock', 'package-lock.json', 'db/migrations/**',
  // Emberdoor's own switchboard: an edit here can turn every gate off. Listed for the reader of a new
  // config; the protection, under every name, is ALWAYS_PROTECTED in write-rules.mjs.
  ...['config.json', LOCAL_FILE, 'overrides.json', 'approvals.json'].map((file) => `**/${NEW_STATE_DIR}/${file}`),
  // lint
  '**/.eslintrc', '**/.eslintrc.*', '**/eslint.config.*', '**/.stylelintrc', '**/.stylelintrc.*',
  '**/stylelint.config.*', '**/ruff.toml', '**/.ruff.toml', '**/.flake8', '**/.pylintrc',
  '**/.golangci.yml', '**/.golangci.yaml', '**/.golangci.toml', '**/clippy.toml', '**/.clippy.toml',
  // formatter
  '**/.prettierrc', '**/.prettierrc.*', '**/prettier.config.*', '**/biome.json', '**/biome.jsonc',
  '**/.editorconfig', '**/rustfmt.toml', '**/.rustfmt.toml', '**/.clang-format',
  // coverage thresholds
  '**/.nycrc', '**/.nycrc.*', '**/.c8rc', '**/.c8rc.*', '**/.coveragerc', '**/codecov.yml',
  '**/.codecov.yml', '**/jest.config.*', '**/vitest.config.*', '**/karma.conf.*',
]);

export { OVERHEAD_BUDGET };

function configDefaults() {
  return {
    indexTokenBudget: 4000,
    handoffSummaryTokenBudget: 300,
    enforcement: 'gate', // 'gate' | 'warn' | 'off'
    protectedPaths: [...DEFAULT_PROTECTED_PATHS],
    secretPaths: [],
    rebuildablePaths: [],
    readBeforeWrite: true,
    secretScan: true,
    verifyOnStop: true,
    // REQ-CMP-004: a commit of the agent on the default branch. Asked by default (maintainer, 2026-12-31).
    defaultBranchCommit: 'ask', // 'off' | 'ask' | 'deny'
    // D75: is the subject of a commit in the form of Conventional Commits? On by default, as a note.
    commitMessage: 'warn', // 'off' | 'warn' | 'deny'
    memoryRetrieval: { maxFacts: 8, minScore: 1, promptMinScore: PROMPT_CONTEXT_MIN_SCORE },
    tokenBudgets: {},
    // M102 (D72): in how many distinct sessions the same correction must be given before it is
    // written as a fact with no review (lib/learning.mjs). 0 = never, the curator decides: the
    // default, because a fact is committed and here nobody is asked. A person turns it on.
    learning: { correctionSessions: 0 },
    overheadBudget: { ...OVERHEAD_BUDGET },
    // "Scan wide, strike narrow" (ROADMAP §4.1): the protocol is opt-in (decision D3) and its
    // trace check ships switched off. Neither may change without the M13 eval.
    lateral: { enabled: false },
    lateralStrike: 'off', // 'off' | 'warn' | 'block'
    // M95: what the gates do when the running Claude Code does not run a protection that is
    // switched on (lib/preflight.mjs). 'warn' tells the user at session start and in doctor;
    // 'block' also denies every gated call. The default is 'warn'.
    runtime: { unsupported: 'warn' }, // 'warn' | 'block'
    // M94: the completion gate. `gate` selects the receipt gate or the phrase gate it replaced;
    // `profiles` declares the project's verify commands and comes before any detection; `stacks`
    // adds a stack without touching a plugin file; `claims` says which command kinds
    // back which claim kind; `unrecognised` is what a turn that edited code means when its final
    // message matches no known claim; `refuse` is what the gate refuses beyond the floor of 0.3.5
    // (lib/refusal-rule.mjs); `warnings` shows what the receipt says (experimental); `subagents` covers SubagentStop.
    verify: { gate: 'receipt', profiles: {}, stacks: [], claims: {}, unrecognised: 'claim', refuse: 'phrases', warnings: false, subagents: true },
    // M94: test-order evidence. It warns and never blocks (maintainer decision, 2026-12-08).
    tdd: { level: 'warn', failFirst: true },
    disciplines: withDefaults(),
    // M100: write a `hook_timing` event (duration only, no command, no path) per hook run.
    hookTiming: true,
  };
}

/** The configuration `emberdoor init` writes, and what `install.mjs --dry-run` judges a profile against. */
export function initialConfig() {
  const { enforcement, indexTokenBudget, handoffSummaryTokenBudget, secretScan, verifyOnStop, protectedPaths } = configDefaults();
  return { enforcement, indexTokenBudget, handoffSummaryTokenBudget, secretScan, verifyOnStop, protectedPaths };
}

const VERIFY_KINDS = ['test', 'build', 'lint', 'typecheck'];
const CLAIM_KINDS = [...VERIFY_KINDS, 'done'];
const stringList = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string' && x.trim() !== '');
function validVerify(v) {
  if (!isPlainObject(v)) return false;
  const known = { stacks: (x) => Array.isArray(x) && x.every(validStack), gate: (x) => ['receipt', 'phrase'].includes(x), unrecognised: (x) => ['claim', 'silent'].includes(x), subagents: (x) => typeof x === 'boolean', warnings: (x) => typeof x === 'boolean',
    refuse: (x) => ['phrases', 'claims'].includes(x),
    profiles: (x) => isPlainObject(x) && Object.entries(x).every(([k, list]) => VERIFY_KINDS.includes(k) && stringList(list)),
    claims: (x) => isPlainObject(x) && Object.entries(x).every(([k, list]) => CLAIM_KINDS.includes(k) && stringList(list) && list.length > 0 && list.every((kind) => VERIFY_KINDS.includes(kind))) };
  return Object.entries(v).every(([k, x]) => known[k]?.(x) === true);
}
/** One entry of `verify.stacks`: the shape of an entry of data/stacks.json; `profile.<kind>` may be a plain command. */
function validStack(st) {
  const cmd = (e) => (typeof e === 'string' ? e.trim() !== '' : isPlainObject(e) && typeof e.cmd === 'string' && e.cmd.trim() !== '');
  const byKind = (o, ok) => o === undefined || (isPlainObject(o) && Object.entries(o).every(([k, x]) => VERIFY_KINDS.includes(k) && ok(x)));
  return isPlainObject(st) && typeof st.id === 'string' && /^[a-z][a-z0-9-]*$/.test(st.id)
    && stringList(st.markers) && st.markers.length > 0
    && byKind(st.recognise, (x) => Array.isArray(x) && x.every(cmd))
    && byKind(st.profile, (x) => cmd(x) || (Array.isArray(x) && x.every(cmd)));
}
function validTdd(v) {
  if (!isPlainObject(v)) return false;
  const known = { level: (x) => ['off', 'warn'].includes(x), failFirst: (x) => typeof x === 'boolean' };
  return Object.entries(v).every(([k, x]) => known[k]?.(x) === true);
}

const positiveNumber = { check: (v) => typeof v === 'number' && Number.isFinite(v) && v > 0, expected: 'a positive number' };
const bool = { check: (v) => typeof v === 'boolean', expected: 'true or false' };

/**
 * Every setting a gate reads, with the shape it must have.
 *
 * `config()` used to spread whatever JSON it found straight into the defaults, so
 * `"protectedPaths": "**\/*.lock"` — the singular reading of the key, and a plausible
 * hand-edit — reached `guard-write.mjs` as a string and threw `protectedGlobs.find is not
 * a function`. A PreToolUse hook that throws exits non-zero, which Claude Code treats as a
 * non-blocking hook error: the write proceeds. A protected-path gate must never be
 * disarmed by a typo, so a value of the wrong type is refused here and the default is used
 * instead, and `configIssues()` reports it so `emberdoor doctor` can say so out loud.
 */
const CONFIG_RULES = {
  indexTokenBudget: positiveNumber,
  handoffSummaryTokenBudget: positiveNumber,
  enforcement: { check: (v) => ['gate', 'warn', 'off'].includes(v), expected: 'one of "gate", "warn", "off"' },
  protectedPaths: {
    check: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string'),
    expected: 'an array of glob strings (note the plural: ["**/*.lock"], not "**/*.lock")',
  },
  secretPaths: { check: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string'), expected: 'an array of glob strings, such as ["**/secrets.yml"]' },
  rebuildablePaths: { check: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string'), expected: 'an array of glob strings, such as ["dist/**"]' },
  readBeforeWrite: bool,
  hookTiming: bool,
  hookStdin: HOOK_STDIN_RULE,
  securityLevels: { check: isPlainObject, expected: 'an object { "shell"|"git"|"network"|"fileWrites"|"secrets"|"connectors": "relaxed"|"standard"|"strict"|"locked" }' },
  secretScan: bool,
  verifyOnStop: bool,
  defaultBranchCommit: { check: (v) => ['off', 'ask', 'deny'].includes(v), expected: 'one of "off", "ask", "deny"' },
  commitMessage: { check: (v) => ['off', 'warn', 'deny'].includes(v), expected: 'one of "off", "warn", "deny"' },
  memoryRetrieval: { check: isPlainObject, expected: 'an object' },
  tokenBudgets: { check: isPlainObject, expected: 'an object' },
  learning: {
    // 1 is refused: a correction given once is not repeated, and it would reach memory unreviewed.
    check: (v) => isPlainObject(v) && Object.keys(v).every((k) => k === 'correctionSessions')
      && Number.isInteger(v.correctionSessions) && (v.correctionSessions === 0 || v.correctionSessions >= 2),
    expected: 'an object of the form { "correctionSessions": 3 } (a whole number of 2 or more, or 0 to switch it off)',
  },
  overheadBudget: {
    check: (v) => isPlainObject(v) && Object.entries(v).every(([k, n]) => k in OVERHEAD_BUDGET && positiveNumber.check(n)),
    expected: 'an object of the form { "eagerTokens": 5000, "recallTokens": 150 } with positive numbers',
  },
  // M16: the scale axis. Only the id's shape is checked here; whether it names a scale in
  // profiles/scales.json is doctor's job, and an unknown id fails closed to the strictest scale
  // (lib/scales.mjs). There is no default: an unset scale is reported, never invented.
  scale: { check: (v) => typeof v === 'string' && /^[a-z][a-z0-9-]*$/.test(v), expected: 'a scale id such as "solo", "sme" or "enterprise"' },
  lateral: {
    check: (v) => isPlainObject(v) && typeof v.enabled === 'boolean' && Object.keys(v).every((k) => k === 'enabled'),
    expected: 'an object of the form { "enabled": true } or { "enabled": false }',
  },
  lateralStrike: { check: (v) => ['off', 'warn', 'block'].includes(v), expected: 'one of "off", "warn", "block"' },
  // M17: the Tier 2 connector gate. Absent means on; only `gate: false` (or enforcement "off")
  // switches it off (fact-0009). toolClasses maps a class to expressions over full mcp__ names.
  connectors: { check: validConnectors, expected: 'an object { "gate": true|false, "toolClasses": { "local"|"read"|"outward"|"irreversible": ["<regex>", ...] }, "map": { "<connector id>": "<server name>" } }' },
  // M100: `emberdoor transcript`. `maxFieldChars` caps every excerpt it prints (and the whole of a
  // `slice` line); `export` is false until the person switches it on, and only then may a
  // diagnosis be written to a file. An unknown sub-key is refused, as for `lateral`.
  diagnose: {
    check: (v) => isPlainObject(v) && Object.keys(v).every((k) => k === 'maxFieldChars' || k === 'export')
      && (v.maxFieldChars === undefined || (Number.isInteger(v.maxFieldChars) && v.maxFieldChars >= 100 && v.maxFieldChars <= 2000))
      && (v.export === undefined || typeof v.export === 'boolean'),
    expected: 'an object of the form { "maxFieldChars": 500, "export": false } (maxFieldChars an integer from 100 to 2000)',
  },
  // M95: the compatibility preflight. An unknown sub-key is refused, as for `lateral`: a typo
  // beside `unsupported` must not look like a setting that is in force.
  runtime: {
    check: (v) => isPlainObject(v) && Object.keys(v).every((k) => k === 'unsupported') && ['warn', 'block'].includes(v.unsupported),
    expected: 'an object of the form { "unsupported": "warn" } or { "unsupported": "block" }',
  },
  // M94. A sub-key this list does not name is refused, as for `lateral`.
  verify: {
    check: validVerify,
    expected: 'an object { "gate": "receipt"|"phrase", "stacks": [{ "id": "<id>", "markers": ["<file>"], "profile": { "<kind>": "<command>" }, "recognise": { "<kind>": ["<command>"] } }], "profiles": { "test"|"build"|"lint"|"typecheck": ["<command>", ...] }, "claims": { "test"|"build"|"lint"|"typecheck"|"done": ["test"|"build"|"lint"|"typecheck", ...] }, "unrecognised": "claim"|"silent", "refuse": "phrases"|"claims", "warnings": true|false, "subagents": true|false }',
  },
  tdd: {
    check: validTdd,
    expected: 'an object { "level": "off"|"warn", "failFirst": true|false } ("gate" is not accepted: test-order evidence warns, it never blocks)',
  },
  // M93: habits that warn before a write (lib/discipline-setting.mjs).
  disciplines: DISCIPLINES_RULE,
  // M104: the stack packs this project chose. Absent means none: a pack that matches is proposed, never run.
  stacks: {
    check: (v) => isPlainObject(v) && Object.keys(v).every((k) => k === 'packs') && Array.isArray(v.packs)
      && v.packs.every((id) => typeof id === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(id)),
    expected: 'an object of the form { "packs": ["<pack id>", ...] }',
  },
};

/** The top-level settings the kernel owns. A plugin declaration cannot claim one (lib/plugin-config.mjs). */
export const KERNEL_CONFIG_KEYS = Object.freeze(Object.keys(CONFIG_RULES));

/**
 * The score a fact needs before the UserPromptSubmit hook injects it: the default of
 * `memoryRetrieval.promptMinScore`. Higher than `memoryRetrieval.minScore` (1), which filters the
 * `memory_search` tool, on purpose: the tool answers a question the model asked, the hook adds
 * context nobody asked for on every prompt. The hook has its own key rather than sharing
 * `minScore` because `emberdoor profile` writes the effective configuration back to disk, so most
 * config.json files already carry `"minScore": 1` without anyone having chosen it; reading that
 * key in the hook would have lowered its threshold from 3 to 1 in every such project (issue #163).
 */
export const PROMPT_CONTEXT_MIN_SCORE = 3;

const MEMORY_RETRIEVAL_RULES = {
  maxFacts: positiveNumber,
  minScore: { check: (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0, expected: 'a number >= 0' },
  promptMinScore: { check: (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0, expected: 'a number >= 0' },
};

/** The rule for a setting. A key such as `constructor`, which every object inherits, has none. */
const ownRule = (rules, key) => (Object.hasOwn(rules, key) ? rules[key] : undefined);
/** `key` as shown() gives it. The troubleshooting page is made from this line. */
const unknownSetting = (issues, key, label = 'config.json') => issues.push(`${label}: unknown setting "${key}" — Emberdoor reads none of it`);

/**
 * Can a team file that cannot be read have held a security level? A text that names the setting, one that was cut
 * short, or one nobody could open: yes, and then every category is held at `locked`. A whole text without it: no.
 */
export function levelsLost(text) {
  if (text === null) return true;
  if (/securityLevels/.test(text)) return true;
  try { JSON.parse(text); return false; } catch { /* cut short, or whole with a mistake in it */ }
  const count = (c) => text.split(c).length;
  return !/\}\s*$/.test(text) || count('{') !== count('}');
}

/**
 * The effective configuration plus every reason it differs from the file on disk.
 * Unknown keys are kept — dropping them would lose data on the next `emberdoor profile`
 * write — but they are reported, because a misspelled `protectedPath` is a gate that
 * quietly does nothing.
 *
 * `pluginIssues(key, value)` answers for the keys a plugin owns: null when no enabled plugin
 * declares `key` (it is then an unknown setting), otherwise the issues with its value. The gates
 * never pass it: it only changes what is REPORTED, so it stays off the hook path, and the kernel
 * knows no plugin's keys. `emberdoor doctor` builds it with loadPluginConfigKeys() (issue #164).
 */
export function readConfig(root, { pluginIssues = null, file = paths(root).config } = {}) {
  const defaults = configDefaults();
  const issues = [];
  let raw;
  let text = null;
  const lost = () => ({ config: levelsLost(text) ? { ...defaults, securityLevels: lockedLevels() } : defaults, issues, set: {}, locks: undefined, unreadable: true });
  try {
    text = readPlain(file);
    raw = JSON.parse(text);
  } catch (err) {
    if (err.code === 'ENOENT') return { config: defaults, issues, set: {}, locks: undefined };
    issues.push(err instanceof SyntaxError
      ? 'config.json is not valid JSON — every setting in it is being ignored'
      : `config.json cannot be read (${err.code}) — every setting in it is being ignored`);
    return lost();
  }
  if (!isPlainObject(raw)) {
    issues.push(`config.json must contain a JSON object, not ${jsonType(raw)} — every setting in it is being ignored`);
    return lost();
  }
  const checked = checkConfigObject(raw, { label: 'config.json', pluginIssues, team: true });
  const merged = { ...defaults };
  for (const key of Object.keys(raw)) {
    if (key === 'memoryRetrieval' || key === '__proto__') continue; // the first is below, sub-key by sub-key; the other would set the prototype
    // A `_` key is by convention a comment, as in overrides.json. The reserved `locks` key stays
    // in the object a writer puts back (`emberdoor profile` rewrites the team file and must never
    // drop a lock), but it is not a setting: no reader looks it up here. Its problems are reported
    // by configLayers(), which knows the plugins' keys too.
    if (key.startsWith('_') || key === LOCKS_KEY) merged[key] = raw[key];
    else if (Object.hasOwn(checked.set, key)) merged[key] = checked.set[key];
  }
  // A partial object keeps the defaults of the sub-keys it does not name.
  merged.verify = { ...defaults.verify, ...merged.verify };
  merged.tdd = { ...defaults.tdd, ...merged.tdd };
  merged.disciplines = withDefaults(merged.disciplines);
  merged.memoryRetrieval = { ...defaults.memoryRetrieval, ...(checked.set.memoryRetrieval || {}) };
  issues.push(...checked.issues);
  return { config: merged, issues, set: checked.set, locks: raw[LOCKS_KEY] };
}

/**
 * Type-check one layer's JSON object: `{ set, issues, rejected, unknown }`, the last two the names
 * of the top-level settings refused for their value and of those no rule covers. `set` holds only what the object sets and
 * Emberdoor accepts (an unknown key is kept, as it always was, and reported); nothing is merged
 * with the defaults here. The same rules apply to the team file and to a personal layer, so a
 * value of the wrong type is refused in every layer. `locks` is valid in the team file only.
 */
function checkConfigObject(raw, { label, pluginIssues = null, team = false }) {
  const issues = [];
  const set = {};
  const rejected = [];
  const unknown = [];
  for (const [key, value] of Object.entries(raw)) {
    if (key.startsWith('_')) continue; // a comment, and `__proto__`, which an assignment below would obey
    if (key === LOCKS_KEY) {
      if (!team) issues.push(`${label}: "${LOCKS_KEY}" is read from the team file only: a personal layer locks nothing`);
      continue;
    }
    if (key === 'memoryRetrieval') continue; // handled below, sub-key by sub-key
    if (key === 'tokenBudgets') {
      // Entry by entry: a budget with mode "stop" is rejected with a message, never accepted and ignored.
      const v = validateTokenBudgets(value);
      set.tokenBudgets = v.budgets;
      issues.push(...v.issues);
      if (v.issues.length) rejected.push(key);
      continue;
    }
    if (key === 'securityLevels') {
      // Never the default instead: a level that cannot be read is the strictest one (ADR-0005, R9).
      const levels = readLevels(value, shownJson);
      set.securityLevels = levels.value;
      issues.push(...levels.issues.map((issue) => `${label}: ${issue}`));
      continue;
    }
    const rule = ownRule(CONFIG_RULES, key);
    if (!rule) {
      set[key] = value;
      unknown.push(key);
      const owned = pluginIssues ? pluginIssues(key, value) : null;
      if (owned) issues.push(...owned);
      else unknownSetting(issues, shown(key), label);
      continue;
    }
    if (!rule.check(value)) {
      issues.push(`${label}: "${key}" must be ${rule.expected}, got ${shownJson(value)} — using the built-in default instead`);
      rejected.push(key);
      continue;
    }
    set[key] = value;
  }

  if ('memoryRetrieval' in raw) {
    if (!isPlainObject(raw.memoryRetrieval)) {
      issues.push(`${label}: "memoryRetrieval" must be an object, got ${shownJson(raw.memoryRetrieval)} — using the built-in default instead`);
    } else {
      set.memoryRetrieval = {};
      for (const [key, value] of Object.entries(raw.memoryRetrieval)) {
        if (key.startsWith('__')) continue;
        const rule = ownRule(MEMORY_RETRIEVAL_RULES, key);
        if (!rule) {
          set.memoryRetrieval[key] = value;
          issues.push(`${label}: unknown setting "memoryRetrieval.${shown(key)}" — Emberdoor reads none of it`);
          continue;
        }
        if (!rule.check(value)) {
          issues.push(`${label}: "memoryRetrieval.${key}" must be ${rule.expected}, got ${shownJson(value)} — using the built-in default instead`);
          continue;
        }
        set.memoryRetrieval[key] = value;
      }
    }
  }
  return { set, issues, rejected, unknown };
}

/**
 * The team layer of one directory, with the defaults: what `.emberdoor/config.json` says and
 * nothing else. With several state folders in `root`, the strictest vote for each kernel setting
 * (lib/strictest.mjs); what a file itself says is readConfig(). Every WRITER reads this and never
 * config(): `emberdoor profile` rewrites the team file from it, so a personal value must not be in
 * it (ADR-0006 R7).
 */
export function teamConfig(root) {
  const cfgs = teamFiles(root).map((team) => team.config);
  return cfgs.length < 2 ? cfgs[0] : strictest(cfgs, cfgs[0]);
}

/** readConfig() of the team file of each state folder of `root`: one answer when there is one folder, or none. */
const teamFiles = (root) => stateFiles(root, 'config.json').map((file) => ({ ...readConfig(root, { file }), file }));

/** Apply the personal and the managed layer to a team position: lib/layer-apply.mjs, with this module's readers. */
const applyLayers = (position, chain, opts) => applyTo(position, chain, { teamFiles, checkConfigObject, ...opts });

/**
 * Emberdoor configuration in effect for `root`: the defaults, then the global layer, then the team
 * file of `root` (teamConfig), then the local layer, with the team's locks applied and the managed
 * layer on top (lib/config-layers.mjs). A project with only its team file resolves exactly as it
 * always did.
 */
export function config(root, opts = {}) {
  return applyLayers(teamConfig(root), policyChain(root), { root, ...opts }).config;
}

/** Every setting in `.emberdoor/config.json` that is being ignored, and why; with several folders, in which. */
export function configIssues(root, opts = {}) {
  const files = stateFiles(root, 'config.json');
  if (files.length < 2) return readConfig(root, opts).issues;
  return files.flatMap((file) => readConfig(root, { ...opts, file }).issues.map((issue) => `${path.basename(path.dirname(file))}/${issue}`));
}

function fileState(file) {
  if (!fs.existsSync(file)) return 'absent';
  try {
    JSON.parse(readPlain(file));
    return 'ok';
  } catch {
    return 'unreadable';
  }
}

/**
 * Everything `emberdoor config show` and `emberdoor doctor` print about the layers: the layer files
 * and their state, the governing directories, and one row per key with its value, origin, lock
 * and what a personal layer did to it. The position is the one the gates enforce (gatePolicy).
 * @param {{registry?: object[], pluginIssues?: Function, layerOptions?: object}} [opts]
 */
export function configLayers(root, opts = {}) {
  const chain = policyChain(root);
  const position = chain.length ? teamPosition(chain).merged : teamConfig(root);
  const out = applyLayers(position, chain, { root, ...opts });
  const dirs = chain.length ? chain : [root];
  const teams = dirs.flatMap((dir) => teamFiles(dir).map((team) => ({ ...team, dir })));
  const registry = opts.registry ?? KERNEL_KEYS;
  const keys = out.keys ?? resolveLayers({ registry, team: position, teamSets: (key) => teams.some((t) => hasKey(t.set, key)) }).keys;
  const teamLayers = teams.map((t) => ({ layer: 'team', file: t.file, state: fileState(t.file), dir: t.dir }));
  const lockIssues = teams.flatMap((t) => parseLocks(t.locks, registry, 'config.json').issues);
  // What made Emberdoor hold the stricter side, for doctor, `config show` and session start.
  const uncertain = [
    ...out.layers.filter((l) => l.note).map((l) => l.note),
    ...teams.flatMap((t) => (t.unreadable ? [`${t.file} cannot be read: what the team set there is not in effect, the defaults hold in its place${t.config.securityLevels ? ', with every security level at "locked" because the file can hold one' : ''}, and no personal layer loosens a gate here`] : [])),
  ];
  return { config: out.config, keys, governing: chain, layers: [...out.layers, ...teamLayers], issues: out.issues, lockIssues, uncertain };
}

/**
 * "absent" | "ok" | "unreadable". config() falls back to defaults on both absent and
 * unreadable, which silently discarded a project's protectedPaths and secretScan while
 * doctor reported the file as healthy. With several state folders, one unreadable file is enough.
 */
export function configState(root) {
  const states = stateFiles(root, 'config.json').map(fileState);
  return ['unreadable', 'ok'].find((state) => states.includes(state)) ?? 'absent';
}

/* ------------------------------------------------------------- permissions */

/**
 * Claude Code's permission modes, ordered by how much can happen without the user saying so.
 * The names and their meanings are the runtime's own: `plan` executes nothing, `dontAsk`
 * denies anything not pre-approved, `default` prompts, `auto` lets a classifier answer the
 * prompt, `acceptEdits` auto-accepts file edits, `bypassPermissions` checks nothing.
 *
 * One deliberate divergence from the runtime's own table (2.1.250 ranks `dontAsk` equal to
 * `default`): here `dontAsk` is stricter, because moving a project from "auto-deny anything
 * that would prompt" to "prompt" lets things happen that could not happen before. Erring
 * strict only ever means a profile is refused, which is the direction this guard exists for.
 * Do not "correct" it to the runtime's numbers without re-reading that sentence.
 */
export const PERMISSION_MODE_RANK = { plan: 0, dontAsk: 1, default: 2, acceptEdits: 3, auto: 4, bypassPermissions: 5 };

/** `manual` is the runtime's accepted alias for `default` (settings schema, 2.1.250). */
export const canonicalMode = (mode) => (mode === 'manual' ? 'default' : mode);

/**
 * Union a profile's permission rules into the ones a project already has.
 *
 * Returns `{ permissions, notices }` and prints nothing: this module is imported by every
 * hook, whose stdout is a JSON protocol, so a stray console.log here is a corrupted hook
 * response. The caller decides how to show the notices.
 *
 * `defaultMode` is never loosened. Applying a profile is a one-command convenience, and it
 * used to overwrite the mode outright in either direction: a project whose settings said
 * `plan` came out of `emberdoor profile startup-mvp` saying `acceptEdits`, with no prompt and
 * no printed diff. Tightening is safe and still applies; relaxing needs the user to say so.
 * A mode this version cannot rank — on either side — is left alone rather than guessed at,
 * so a mode added to Claude Code after this release is never silently adopted or replaced.
 */
export function mergePermissions(current, add) {
  const out = { ...current };
  const notices = [];
  for (const key of ['allow', 'ask', 'deny']) {
    if (!add[key]) continue;
    const before = current[key] || [];
    out[key] = [...new Set([...before, ...add[key]])];
    for (const rule of out[key]) if (!before.includes(rule)) notices.push(`+ ${key}: ${rule}`);
  }

  const to = canonicalMode(add.defaultMode);
  const from = canonicalMode(current.defaultMode);
  const shown = current.defaultMode; // report the value as the user wrote it, alias included
  if (to && to !== from) {
    const known = (mode) => mode in PERMISSION_MODE_RANK;
    if (from !== undefined && !(known(from) && known(to))) {
      notices.push(`keeping defaultMode "${shown}" — the profile suggests "${add.defaultMode}", and this version of Emberdoor cannot rank one of the two.`);
      notices.push('  change it yourself in .claude/settings.json if you want it.');
    } else if (from !== undefined && PERMISSION_MODE_RANK[to] > PERMISSION_MODE_RANK[from]) {
      notices.push(`keeping defaultMode "${shown}" — the profile suggests "${add.defaultMode}", which is more permissive.`);
      notices.push('  set it yourself in .claude/settings.json if you want it.');
    } else {
      // An unset mode is not a choice the user made, so a profile may set it — but never
      // without saying so.
      out.defaultMode = to;
      notices.push(`+ defaultMode: ${shown ?? '(unset)'} -> ${to}`);
    }
  }
  return { permissions: out, notices };
}

/* ----------------------------------------------------------------- tokens */

/**
 * Token estimate. Deliberately cheap and deterministic: ~4 chars per token for
 * prose, which is close enough to enforce budgets without a tokenizer dependency.
 */
export function estimateTokens(text) {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

/* --------------------------------------------------------- frontmatter io */

export function parseFrontmatter(source) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(source);
  if (!m) return { data: {}, body: source };
  const data = {};
  let key = null;
  for (const line of m[1].split(/\r?\n/)) {
    if (/^\s*#/.test(line) || !line.trim()) continue;
    const kv = /^([A-Za-z0-9_.-]+):\s*(.*)$/.exec(line);
    if (kv) {
      key = kv[1];
      const raw = kv[2].trim();
      if (raw === '') data[key] = '';
      else data[key] = parseScalar(raw);
    } else if (key && /^\s*-\s+/.test(line)) {
      if (!Array.isArray(data[key])) data[key] = [];
      data[key].push(parseScalar(line.replace(/^\s*-\s+/, '').trim()));
    }
  }
  return { data, body: m[2] };
}

function parseScalar(raw) {
  if (/^\[.*\]$/.test(raw)) {
    return raw.slice(1, -1).split(',').map((s) => parseScalar(s.trim())).filter((s) => s !== '');
  }
  if (/^(['"]).*\1$/.test(raw)) return raw.slice(1, -1);
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  if (raw === 'null' || raw === '~') return null;
  if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);
  return raw;
}

export function stringifyFrontmatter(data, body) {
  const lines = [];
  // parseFrontmatter is last-wins, so a newline inside any value forges further keys:
  // a crafted title could overwrite id, schema or expires, or close the block early.
  const scalar = (v) => {
    const raw = String(v);
    return /[\r\n]/.test(raw) ? JSON.stringify(raw.replace(/[\r\n]+/g, ' ')) : raw;
  };
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) lines.push(`${k}: [${v.map(scalar).join(', ')}]`);
    else if (v === null) lines.push(`${k}: null`);
    else lines.push(`${k}: ${scalar(v)}`);
  }
  return `---\n${lines.join('\n')}\n---\n\n${body.trim()}\n`;
}

/* ----------------------------------------------------------------- memory */

export function listFacts(root) {
  const p = paths(root);
  if (!fs.existsSync(p.facts)) return [];
  return fs
    .readdirSync(p.facts)
    .filter((f) => f.endsWith('.md'))
    .map((f) => [f, readInside(root, path.join(p.facts, f))])
    .filter(([, source]) => source !== null)
    .map(([f, source]) => {
      const { data, body } = parseFrontmatter(source);
      return { file: path.join(p.facts, f), ...data, body: body.trim() };
    })
    .filter((f) => f.id);
}

export function activeFacts(root, today = null) {
  const now = today || new Date().toISOString().slice(0, 10);
  const all = listFacts(root);
  const superseded = new Set(all.map((f) => f.supersedes).filter(Boolean));
  return all.filter((f) => !superseded.has(f.id) && (!f.expires || f.expires >= now));
}

/**
 * The next free fact id. `floor` is a number the id must exceed whatever this root holds: the MCP
 * server passes the highest fact number found in the other checkouts of the same repository, so
 * a fact written here does not reuse an id another branch already gave away (issue #160).
 */
export function nextFactId(root, floor = 0) {
  const ids = listFacts(root)
    .map((f) => Number(String(f.id).replace('fact-', '')))
    .filter((n) => Number.isFinite(n));
  const next = Math.max(ids.length ? Math.max(...ids) : 0, Number.isFinite(floor) ? floor : 0) + 1;
  return `fact-${String(next).padStart(4, '0')}`;
}

export function factFingerprint(title, body) {
  return crypto.createHash('sha256').update(`${normalize(title)}::${normalize(body)}`).digest('hex').slice(0, 16);
}

function normalize(s) {
  return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Write a fact, deduplicating against what is already stored.
 * Returns { action: 'created'|'updated'|'unchanged', id, file }.
 */
/**
 * `writeFact` reads the whole fact set, decides create-or-update, then writes. Those three steps
 * are not atomic, and `memory_write` is the single entry point that concurrent subagents all use:
 * thirty simultaneous writes of the same title produced fifteen duplicate facts, because each
 * writer read the directory before any of the others had written. Duplicate titles then trip
 * Emberdoor's own `doctor` check and pollute the index.
 *
 * `mkdir` is atomic on every filesystem Node supports, so it is the lock. Held for the length of
 * one small write, so contention is microseconds; a lock older than STALE_MS belonged to a process
 * that died mid-write and is broken rather than waited on. Failing to acquire never blocks the
 * write — a serialised write is better than a lost one, but a lost one is better than a hang.
 */
const LOCK_STALE_MS = 10_000;
const LOCK_WAIT_MS = 5_000;

function sleepSync(ms) {
  // No dependency, no busy spin: park the thread on a futex that is never woken.
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function withFactLock(root, p, fn) {
  const lock = path.join(p.memory, '.write.lock');
  checkWritable(root, path.join(lock, 'any')); // an old lock is deleted below: only one of this project
  const deadline = Date.now() + LOCK_WAIT_MS;
  let held = false;
  while (Date.now() < deadline) {
    try {
      fs.mkdirSync(lock);
      held = true;
      break;
    } catch (err) {
      if (err.code !== 'EEXIST') break;
      try {
        if (Date.now() - fs.statSync(lock).mtimeMs > LOCK_STALE_MS) fs.rmSync(lock, { recursive: true, force: true });
      } catch { /* another writer removed it first, which is the outcome we wanted */ }
      sleepSync(15);
    }
  }
  try {
    return fn();
  } finally {
    if (held) { try { fs.rmSync(lock, { recursive: true, force: true }); } catch { /* already gone */ } }
  }
}

/** Whether the write gate looks for credentials in this project. */
export function scansSecrets(root) {
  const cfg = gatePolicy(root)?.cfg ?? config(root);
  return secretsScanned(cfg);
}

/**
 * Throw when `value` holds what looks like a credential, exactly as the write gate would refuse it
 * in a file. Every string in `value` and every name of a field is read (textsOf).
 * The message names the kind of credential, never the text.
 */
export function refuseSecret(root, tool, subject, value) {
  const secret = secretIn(gatePolicy(root)?.cfg ?? config(root), textsOf(value));
  if (!secret) return;
  recordMetric(root, { kind: 'gate_blocked', gate: `secret:${secret.id}`, tool });
  throw new Error(secretReason(secret, subject));
}

export function writeFact(root, fact, today = null, schemaDir = null, { idFloor = 0 } = {}) {
  refuseSecret(root, 'memory_write', 'this fact', fact);
  const p = ensureDirs(root);
  return withFactLock(root, p, () => writeFactLocked(root, fact, today, schemaDir, p, idFloor));
}

function writeFactLocked(root, fact, today, schemaDir, p, idFloor = 0) {
  const created = today || new Date().toISOString().slice(0, 10);
  const existing = activeFacts(root);
  const fp = factFingerprint(fact.title, fact.body);

  const identical = existing.find((f) => factFingerprint(f.title, f.body) === fp);
  if (identical) return { action: 'unchanged', id: identical.id, file: identical.file };

  const sameTitle = existing.find((f) => normalize(f.title) === normalize(fact.title));
  const id = sameTitle ? nextFactId(root, idFloor) : fact.id || nextFactId(root, idFloor);

  const data = {
    // A fact must validate against fact.v1 like any other artifact. Omitting these two
    // fields made the memory tier the one place in Emberdoor exempt from its own contracts.
    schema: 'fact.v1',
    producedBy: fact.producedBy || 'emberdoor',
    id,
    type: fact.type || 'domain',
    scope: fact.scope || 'project',
    title: fact.title,
    tags: fact.tags || [],
    confidence: fact.confidence || 'medium',
    source: fact.source || 'conversation',
    created,
    expires: fact.expires ?? null,
    supersedes: sameTitle ? sameTitle.id : (fact.supersedes ?? null),
  };
  // The tier that sells "every artifact validates against its contract" was the one
  // place that never checked. Stamping schema: fact.v1 is not the same as honouring it.
  const loaded = loadSchema('fact.v1', schemaDir);
  if (loaded) {
    const errors = validate(loaded.schema, { ...data, body: fact.body }, { schemaDir: loaded.dir });
    if (errors.length) {
      const err = new Error(`fact does not satisfy fact.v1:\n${errors.map((e) => `- ${e}`).join('\n')}`);
      err.validationErrors = errors;
      throw err;
    }
  }

  // Concurrent writers read the same directory, pick the same next id and the second
  // silently overwrote the first. "wx" turns that collision into a retry.
  //
  // The update branch cannot use "wx" — it is meant to replace an existing file — but it must not
  // use a plain in-place write either: two subagents updating the same fact through memory_write
  // interleave inside one writeFileSync and leave a torn file that no longer parses, losing the
  // fact entirely rather than losing one of the two edits. Writing a temporary file and renaming
  // it is atomic on the same filesystem, so a reader sees the old fact or the new one, never half
  // of each. Last write still wins, which is the intended semantics for an update.
  let file = path.join(p.facts, `${data.id}.md`);
  if (sameTitle) {
    safeWrite(root, file, stringifyFrontmatter(data, fact.body));
  } else {
    for (let attempt = 0; ; attempt += 1) {
      try {
        // Serialise inside the loop: on a collision the id changes, and writing
        // content built from the previous id would store a file whose frontmatter
        // id no longer matches its own filename.
        safeWrite(root, file, stringifyFrontmatter(data, fact.body), { exclusive: true });
        break;
      } catch (err) {
        if (err.code !== 'EEXIST' || attempt >= 50) throw err;
        data.id = nextFactId(root, idFloor);
        file = path.join(p.facts, `${data.id}.md`);
      }
    }
  }
  return { action: sameTitle ? 'updated' : 'created', id: data.id, file, supersedes: data.supersedes };
}

/** True when `term` occurs in `text` at the start of a word: "test" finds "tests" but not "latest". */
function startsAWord(text, term) {
  for (let i = text.indexOf(term); i !== -1; i = text.indexOf(term, i + 1)) {
    if (i === 0 || !/[a-z0-9à-ÿ]/.test(text[i - 1])) return true;
  }
  return false;
}

/** Up to this many facts no term is common: in a young memory most facts are on one subject. */
const YOUNG_MEMORY_FACTS = 10;
/** From this many facts on, a common term is discounted in full. */
const GROWN_MEMORY_FACTS = 40;

/**
 * What a term found in `holders` of `facts` facts is worth, from 1 down to almost 0 (found in all of
 * them). A term keeps its full weight when all its holders fit in the answer (`limit`), because then there
 * is nothing to choose between. Above that the discount grows with the memory. It has a price: a
 * question with one telling word, found in title and body, passes the default threshold while at most 15
 * of 18 facts hold it, 9 of 20, and 5 from 25 facts on. A sixth fact on the subject then silences it.
 * Discounting less there (rarity counted from `limit`) put the recall figure over its ceiling of 150.
 */
function termWeight(holders, facts, limit) {
  if (holders <= limit) return 1;
  const rarity = Math.log((facts + 1) / holders) / Math.log(facts + 1);
  const grown = (facts - YOUNG_MEMORY_FACTS) / (GROWN_MEMORY_FACTS - YOUNG_MEMORY_FACTS);
  return 1 - Math.min(1, Math.max(0, grown)) * (1 - rarity);
}

/**
 * Keyword retrieval. No embeddings: deterministic, offline, and good enough on <2k facts.
 *
 * `strict` is for text nobody asked a question with (every prompt a user types): a term counts only
 * at the start of a word, and `termWeight` makes a term count less when many facts contain it.
 */
export function searchFacts(root, query, { limit = 8, type = null, minScore = 1, strict = false } = {}) {
  const terms = String(query || '')
    .toLowerCase()
    .split(/[^a-z0-9à-ÿ_.-]+/)
    .filter((t) => t.length > 2);
  if (!terms.length) return [];
  const found = strict ? startsAWord : (text, term) => text.includes(term);
  const facts = activeFacts(root).filter((f) => !type || f.type === type).map((f) => ({
    fact: f,
    title: String(f.title || '').toLowerCase(),
    tags: (Array.isArray(f.tags) ? f.tags : []).join(' ').toLowerCase(),
    body: String(f.body || '').toLowerCase(),
  }));
  const holders = (t) => facts.filter((f) => found(f.title, t) || found(f.tags, t) || found(f.body, t)).length;
  const worth = new Map(terms.map((t) => [t, strict ? termWeight(holders(t), facts.length, limit) : 1]));
  const weight = { high: 1.15, medium: 1, low: 0.8 };
  return facts
    .map(({ fact, title, tags, body }) => {
      let score = 0;
      for (const t of terms) {
        const hits = (found(title, t) ? 3 : 0) + (found(tags, t) ? 2 : 0) + (found(body, t) ? 1 : 0);
        score += hits * worth.get(t);
      }
      if (fact.type === 'decision' || fact.type === 'constraint') score *= 1.2;
      return { fact, score: score * (weight[fact.confidence] ?? 1) };
    })
    .filter((r) => r.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((r) => ({ ...r.fact, score: Number(r.score.toFixed(2)) }));
}

function truncationFooter(dropped, max) {
  return `> ${dropped} entries omitted to stay inside the ${max}-token index budget. Consolidate or expire facts: \`emberdoor memory prune\`.`;
}

/**
 * Rebuild INDEX.md. Enforces the token budget by truncating lowest-value entries. With
 * `write: false` nothing is written or created: the result carries the text as `content`.
 */
export function buildIndex(root, { budget, write = true } = {}) {
  const p = write ? ensureDirs(root) : paths(root);
  const cfg = config(root);
  const max = budget ?? cfg.indexTokenBudget;
  const facts = activeFacts(root);
  const order = { decision: 0, constraint: 1, convention: 2, risk: 3, domain: 4, metric: 5, glossary: 6 };
  facts.sort((a, b) => (order[a.type] ?? 9) - (order[b.type] ?? 9) || String(a.id).localeCompare(String(b.id)));

  const header = [
    '# Emberdoor memory index',
    '',
    '<!-- Generated by emberdoor. Do not edit by hand: run `emberdoor memory index`. -->',
    'Retrieval: ask the `emberdoor` MCP server (`memory_search`) for the full text of any entry.',
    '',
  ];

  const all = facts.map((f) => {
    const tags = Array.isArray(f.tags) && f.tags.length ? ` \`${f.tags.slice(0, 4).join('` `')}\`` : '';
    return `- **${f.id}** · ${f.type} · ${f.title}${tags}`;
  });

  // The budget is a promise about the finished file, so it is measured on the finished file.
  // Estimating line costs and adding the truncation footer afterwards produced an index that
  // announced it had stayed inside a budget it had just exceeded.
  const assemble = (lines, dropped) => {
    const body = dropped ? [...lines, '', truncationFooter(dropped, max)] : lines;
    return `${header.join('\n')}${body.join('\n')}\n`;
  };

  let listed = all.length;
  let content = assemble(all, 0);
  while (listed > 0 && estimateTokens(content) > max) {
    listed -= 1;
    content = assemble(all.slice(0, listed), all.length - listed);
  }

  const dropped = all.length - listed;
  if (write) safeWrite(root, p.index, content);
  // The footer and `emberdoor doctor` both send the operator to `emberdoor memory prune`, which
  // knew only about expired, superseded and malformed facts — none of which shrink a healthy
  // index — so the remediation loop never closed. Naming the facts that fell outside the
  // budget is what makes the advice actionable.
  return {
    path: p.index,
    content,
    facts: facts.length,
    listed,
    dropped,
    tokens: estimateTokens(content),
    omitted: facts.slice(listed).map((f) => ({ id: f.id, type: f.type, title: f.title })),
  };
}

/**
 * The index as text, for a session. INDEX.md is read only when it is a regular file inside the
 * project: a link could bring any file of the person into the session. Otherwise the text is computed, and stored when
 * nothing is there and the place is safe.
 */
export function indexText(root) {
  const p = paths(root);
  let now = null;
  try { now = fs.lstatSync(p.index); } catch { /* not there */ }
  const stored = now?.isFile() ? readInside(root, p.index) : null;
  if (stored !== null) return stored;
  const { content } = buildIndex(root, { write: false });
  if (!now) { try { safeWrite(root, p.index, content); } catch { /* the session still gets the text */ } }
  return content;
}

/* -------------------------------------------------------------- runbooks */

export function listRunbooks(root) {
  const p = paths(root);
  if (!fs.existsSync(p.runbooks)) return [];
  return fs
    .readdirSync(p.runbooks)
    .filter((f) => f.endsWith('.md'))
    .map((f) => [f, readInside(root, path.join(p.runbooks, f))])
    .filter(([, source]) => source !== null)
    .map(([f, source]) => {
      const { data } = parseFrontmatter(source);
      return { slug: f.replace(/\.md$/, ''), title: data.title || f, trigger: data.trigger || '', file: path.join(p.runbooks, f) };
    });
}

/* ------------------------------------------------------------- telemetry */

/**
 * The event log is appended to on every blackboard write, every memory search, every gate
 * decision and every session end, and nothing ever removed a line: the one part of Emberdoor
 * with no budget. One generation is rolled aside at 5 MB, which is far beyond anything a
 * normal project reaches — this repository's own log is 36 lines and 5 KB after building the
 * whole stack — so the cap only bounds the pathological case, where `countEvents()` would
 * otherwise read an ever-growing file into one string on every token report.
 */
const METRICS_MAX_BYTES = 5 * 1024 * 1024;

/** The event log and the one rolled generation kept beside it, newest first. */
export function metricsFiles(root) {
  const p = paths(root);
  return [path.join(p.metrics, 'events.jsonl'), path.join(p.metrics, 'events.1.jsonl')]
    .filter((f) => realInside(root, f)); // names in it can reach a session
}

/* ------------------------------------------------------------ M100 event context */

/**
 * The join keys of the hook run in progress, set when the payload is read. A gate event carries
 * them so it can be joined to a transcript line without guessing from timestamps. Strings only,
 * bounded: a payload field is third-party text. Never a prompt, never a command.
 */
let eventContext = { session: '', agentType: '', toolUseId: '', hookEvent: '', tool: '', cwd: '' };
let lastMetricsRoot = '';
/**
 * What a name in the metrics log may look like. A value is kept whole or stored as `other`. Removing
 * characters would keep the letters of whatever it held (re-review N5) and invent names such as
 * `claude-x-11m` for `claude-x-1[1m]`, in a log that cannot be corrected (third review B3).
 *
 * Two rules, because only a model name needs `/`, `@` or `[1m]`, and those are also what e-mail
 * addresses and paths are made of (B4, CWE-359):
 *  - NAME (tool, agent, hook, skill, plugin, session, tool-use id, wave, workflow): `/` and `@` only
 *    as `@scope/name`. A leading `-` or `C--` is refused: that is how Claude Code names a project folder.
 *  - MODEL (model, from, to): `/` only after `anthropic`, `@` only before a date, `default` or `latest`.
 * No pattern sees an address or a folder already rewritten with allowed characters (`anna.rossi`).
 * emberdoor-growth's guard-claims.mjs holds a copy of NAME; its test compares the two.
 */
const NAME = /^(?:@[a-z0-9][a-z0-9._-]{0,63}\/)?(?!-|[A-Za-z]--)[A-Za-z0-9_][A-Za-z0-9._:-]{0,127}$/;
const MODEL = /^(?:(?!-|[A-Za-z]--)[A-Za-z0-9][A-Za-z0-9._:-]{0,127}|(?:anthropic\/)?claude-[a-z0-9.-]{1,80}(?:@(?:[0-9]{8}|default|latest))?)(?:\[[0-9]{1,4}[km]\])?$/;
export const isName = (v) => typeof v === 'string' && NAME.test(v) && !looksSecret(v);
export const isModelName = (v) => typeof v === 'string' && MODEL.test(v) && !looksSecret(v);
const ctxText = (v) => (typeof v !== 'string' || v === '' ? '' : isName(v) ? v : 'other');

export function setEventContext(input) {
  if (!isPlainObject(input)) return;
  eventContext = {
    session: ctxText(input.session_id),
    agentType: ctxText(input.agent_type),
    toolUseId: ctxText(input.tool_use_id),
    hookEvent: ctxText(input.hook_event_name),
    tool: ctxText(input.tool_name),
    cwd: typeof input.cwd === 'string' ? input.cwd : '',
  };
}

let rulesetVersionCache = '';
/** `emberdoor-core@<manifest version>`: gate events across a release are not comparable otherwise. */
export function rulesetVersion() {
  if (rulesetVersionCache) return rulesetVersionCache;
  try {
    const manifest = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.claude-plugin', 'plugin.json');
    rulesetVersionCache = `emberdoor-core@${JSON.parse(fs.readFileSync(manifest, 'utf8')).version}`;
  } catch {
    rulesetVersionCache = 'emberdoor-core@unknown';
  }
  return rulesetVersionCache;
}

/** The five join keys of REQ-BENCH-E-001, each non-empty. `none` means the payload had no value. */
function joinKeys(root) {
  let enforcement = 'unknown';
  try { enforcement = config(root).enforcement; } catch { /* keep unknown */ }
  return {
    session: eventContext.session || 'none',
    agentType: eventContext.agentType || 'main',
    toolUseId: eventContext.toolUseId || 'none',
    rulesetVersion: rulesetVersion(),
    enforcement,
  };
}

// M100 review F15: `hook_timing` lines go to their own file, so a busy session's timings never
// roll gate events out of `events.jsonl`. Both files keep one rolled generation.
const TIMINGS_FILE = 'timings.jsonl';
const NAME_FIELDS = ['tool', 'agentType', 'agent', 'hook', 'session', 'skill', 'plugin', 'toolUseId', 'wave', 'workflow'];
const MODEL_FIELDS = ['model', 'from', 'to'];
const shortHash = (s) => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 16);
/** A name field as it is stored: a name whole, `other` for anything else, `none` when empty. */
export const idText = (v) => (v === '' ? 'none' : isName(v) ? v : 'other');
export const modelText = (v) => (v === '' ? 'none' : isModelName(v) ? v : 'other');

/**
 * Counts and ids only (M100 review F4): a name field is a name or `other`, also when the payload sent an object; on a gate event a
 * path becomes `fileHash`, and an override reason becomes its length and hash.
 */
function sanitiseEvent(event) {
  const out = { ...event };
  for (const k of NAME_FIELDS) if (out[k] !== undefined && out[k] !== null) out[k] = idText(out[k]);
  for (const k of MODEL_FIELDS) if (out[k] !== undefined && out[k] !== null) out[k] = modelText(out[k]);
  if (typeof out.kind === 'string' && out.kind.startsWith('gate_')) {
    if (typeof out.file === 'string') { out.fileHash = shortHash(out.file); delete out.file; }
    if (typeof out.reason === 'string') { out.reasonLength = out.reason.length; out.reasonHash = shortHash(out.reason); delete out.reason; }
  }
  return out;
}

export function recordMetric(root, event) {
  try {
    lastMetricsRoot = root;
    const keys = typeof event.kind === 'string' && event.kind.startsWith('gate_') ? joinKeys(root) : {};
    const line = JSON.stringify(sanitiseEvent({ ts: new Date().toISOString(), ...keys, ...event }));
    // safeAppend follows no link below the state folder, never waits on a pipe and writes only to a
    // plain file (M100 review F7, N6). What it refuses is lost: the hook never waits.
    const name = event.kind === 'hook_timing' ? TIMINGS_FILE : 'events.jsonl';
    safeAppend(root, path.join(paths(root).metrics, name), `${line}\n`, { maxBytes: METRICS_MAX_BYTES, rolled: name.replace(/\.jsonl$/, '.1.jsonl') });
  } catch {
    /* telemetry must never break a session */
  }
}

/**
 * Hook runtime cost (M100): every hook script that imports this module times itself, from
 * process start (Node start-up included, which is what a tool call pays) to exit, and writes one
 * `hook_timing` event: `{ hook, event, tool, exit, duration_ms }`. The event holds a hook name
 * (the script's file name) and a tool NAME; it never holds a command, a path or text. Silent
 * before `emberdoor init` and when `hookTiming` is false.
 */
function installHookTimer() {
  const script = process.argv[1];
  if (!script || path.basename(path.dirname(script)) !== 'hooks') return;
  // A hook of another plugin that asks this kernel for the level times itself, or does not.
  try {
    const own = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'hooks');
    if (fs.realpathSync.native(path.dirname(script)) !== fs.realpathSync.native(own)) return;
  } catch { return; }
  const hook = path.basename(script).replace(/\.mjs$/, '');
  process.once('exit', (code) => {
    try {
      const duration = Math.round(performance.now() * 10) / 10;
      const root = lastMetricsRoot || projectRoot(eventContext.cwd || undefined);
      if (!emberdoorInitialised(root) || config(root).hookTiming === false) return;
      recordMetric(root, {
        kind: 'hook_timing', hook, event: eventContext.hookEvent || 'unknown', tool: eventContext.tool || 'none',
        exit: typeof code === 'number' ? code : 0, duration_ms: duration,
      });
    } catch { /* telemetry must never break a session */ }
  });
}
installHookTimer();

/* ------------------------------------------------------ schema validation */

const FORMATS = {
  date: (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)),
  'date-time': (v) => !Number.isNaN(Date.parse(v)),
  uri: (v) => /^[a-z][a-z0-9+.-]*:/i.test(v),
};

const SUPPORTED_KEYWORDS = [
  '$ref', 'type', 'const', 'enum', 'required', 'properties', 'additionalProperties',
  'items', 'minItems', 'maxItems', 'minLength', 'maxLength', 'pattern', 'format',
  'minimum', 'maximum',
];
const SUPPORTED = new Set(SUPPORTED_KEYWORDS);

/** Carries no assertion, so it costs nothing to ignore. */
const ANNOTATIONS = new Set([
  '$schema', '$id', '$anchor', '$comment', '$defs', 'title', 'description', 'default', 'examples',
  'deprecated', 'readOnly', 'writeOnly',
]);

/**
 * Refuse a schema this validator cannot evaluate.
 *
 * Ignoring an unimplemented keyword *is* silently passing something invalid: `oneOf`,
 * `allOf`, `not`, `uniqueItems` and friends returned no errors on data that violates them,
 * so the first contract to reach for one would validate everything, forever, while the
 * PostToolUse gate reported success. A breaking change to a contract ships as
 * a new `*.vN+1` file, so that day is a matter of time. Failing here instead makes the
 * mistake unmissable the first time the author exercises the contract.
 */
function auditSchema(schema, pointer, audited) {
  if (!isPlainObject(schema)) return [`${pointer}: schema must be an object`];
  if (audited.has(schema)) return [];
  audited.add(schema);

  const problems = [];
  for (const key of Object.keys(schema)) {
    if (SUPPORTED.has(key) || ANNOTATIONS.has(key)) continue;
    problems.push(`${pointer}: unsupported schema keyword "${key}" — ignoring it would let this schema validate anything`);
  }
  if ('additionalProperties' in schema && schema.additionalProperties !== false) {
    problems.push(`${pointer}: only "additionalProperties": false is implemented, not a subschema`);
  }
  if (Array.isArray(schema.items)) {
    problems.push(`${pointer}: "items" must be a single schema — the tuple form is not implemented`);
  }
  if (isPlainObject(schema.properties)) {
    for (const [key, sub] of Object.entries(schema.properties)) {
      problems.push(...auditSchema(sub, `${pointer}/${key}`, audited));
    }
  }
  if (schema.items && !Array.isArray(schema.items)) {
    problems.push(...auditSchema(schema.items, `${pointer}/items`, audited));
  }
  return problems;
}

/**
 * Compact JSON Schema 2020-12 validator covering the keywords Emberdoor contracts use.
 * A schema that uses anything outside that subset is rejected outright, because ignoring
 * a keyword would report a document as valid against a rule that was never checked.
 * See `concepts/contracts.md` for the supported subset.
 */
export function validate(schema, data, { schemaDir = null, pointer = '#', seen = new Map(), resolving = new Set(), audited = null } = {}) {
  const errors = [];
  const fail = (msg) => errors.push(`${pointer}: ${msg}`);

  // A schema we cannot evaluate is reported as such, on its own: a cascade of data errors
  // underneath it would suggest the document is the thing that needs fixing.
  const audit = audited || new Set();
  const unusable = auditSchema(schema, pointer, audit);
  if (unusable.length) {
    return [...unusable, `${pointer}: this validator implements only ${SUPPORTED_KEYWORDS.join(', ')} — rewrite the contract inside that subset`];
  }

  if (schema.$ref) {
    // `seen` is a parse cache, not a cycle guard: on a repeat visit it hands back the same
    // schema object and validate() re-enters resolveRef with the same $ref. A self- or
    // mutually-referential contract recursed until the stack blew, and a RangeError out of
    // a PostToolUse hook is a crashed gate, not a validation result. The chain is tracked
    // separately from the cache, and only along a $ref chain: descending into a property
    // consumes data, so a schema that legitimately recurses over nested data terminates.
    if (resolving.has(schema.$ref)) return [`${pointer}: circular $ref ${schema.$ref}`];
    const resolved = resolveRef(schema.$ref, schemaDir, seen);
    if (!resolved) return [`${pointer}: cannot resolve $ref ${schema.$ref}`];
    return validate(resolved, data, { schemaDir, pointer, seen, resolving: new Set([...resolving, schema.$ref]), audited: audit });
  }

  if (schema.const !== undefined && !deepEqual(data, schema.const)) {
    fail(`must equal ${JSON.stringify(schema.const)}`);
  }
  if (schema.enum && !schema.enum.some((v) => deepEqual(v, data))) {
    fail(`must be one of ${JSON.stringify(schema.enum)}`);
  }
  if (schema.type && !typeMatches(schema.type, data)) {
    fail(`expected ${Array.isArray(schema.type) ? schema.type.join('|') : schema.type}, got ${jsonType(data)}`);
    return errors;
  }

  if (typeof data === 'string') {
    if (schema.maxLength !== undefined && data.length > schema.maxLength) fail(`longer than ${schema.maxLength} characters`);
    if (schema.minLength !== undefined && data.length < schema.minLength) fail(`shorter than ${schema.minLength} characters`);
    if (schema.pattern && !safePattern(schema.pattern).test(data)) fail(`does not match ${schema.pattern}`);
    if (schema.format && FORMATS[schema.format] && !FORMATS[schema.format](data)) fail(`is not a valid ${schema.format}`);
  }

  if (typeof data === 'number') {
    if (schema.minimum !== undefined && data < schema.minimum) fail(`below minimum ${schema.minimum}`);
    if (schema.maximum !== undefined && data > schema.maximum) fail(`above maximum ${schema.maximum}`);
  }

  if (Array.isArray(data)) {
    if (schema.minItems !== undefined && data.length < schema.minItems) fail(`needs at least ${schema.minItems} items`);
    if (schema.maxItems !== undefined && data.length > schema.maxItems) fail(`allows at most ${schema.maxItems} items`);
    if (schema.items) {
      data.forEach((item, i) => errors.push(...validate(schema.items, item, { schemaDir, pointer: `${pointer}/${i}`, seen, audited: audit })));
    }
  }

  if (data && typeof data === 'object' && !Array.isArray(data)) {
    for (const req of schema.required || []) {
      if (!Object.hasOwn(data, req)) fail(`missing required property "${req}"`);
    }
    if (schema.properties) {
      for (const [key, sub] of Object.entries(schema.properties)) {
        if (Object.hasOwn(data, key)) errors.push(...validate(sub, data[key], { schemaDir, pointer: `${pointer}/${key}`, seen, audited: audit }));
      }
    }
    if (schema.additionalProperties === false && schema.properties) {
      for (const key of Object.keys(data)) {
        if (!Object.hasOwn(schema.properties, key)) fail(`unexpected property "${shown(key)}"`);
      }
    }
  }

  return errors;
}

/**
 * The sibling contract file a `$ref` names, or null.
 *
 * Only a whole-document reference to another `<name>.vN.schema.json` in the same directory
 * resolves. A local pointer — `"#/$defs/evidenceItem"`, the idiomatic 2020-12 way to factor
 * out a repeated shape — has the pathname "/", whose basename is the empty string: the old
 * code joined that onto the schema directory, found the directory exists, and read it,
 * throwing EISDIR out of the validator and out of the PostToolUse hook that calls it. A ref
 * with a fragment is refused rather than quietly validated against the whole file it names.
 */
function refFileName(ref) {
  if (typeof ref !== 'string' || !ref) return null;
  const hash = ref.indexOf('#');
  if (hash !== -1 && ref.slice(hash + 1) !== '') return null;
  let pathname;
  try {
    pathname = new URL(ref, 'https://x/').pathname;
  } catch {
    return null;
  }
  const name = path.basename(pathname);
  return /^[a-z][a-z0-9-]*\.v\d+\.schema\.json$/.test(name) ? name : null;
}

function resolveRef(ref, schemaDir, seen) {
  if (seen.has(ref)) return seen.get(ref);
  if (!schemaDir) return null;
  const name = refFileName(ref);
  if (!name) return null;
  const file = path.join(schemaDir, name);
  let parsed;
  try {
    if (!fs.statSync(file).isFile()) return null;
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    // Unreadable or unparseable: "cannot resolve $ref" is a validation error the caller can
    // report, where a raw ENOENT or SyntaxError would take the gate down with it.
    return null;
  }
  seen.set(ref, parsed);
  return parsed;
}

function jsonType(v) {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (Number.isInteger(v)) return 'integer';
  return typeof v;
}

function typeMatches(type, v) {
  const types = Array.isArray(type) ? type : [type];
  return types.some((t) => {
    if (t === 'integer') return Number.isInteger(v);
    if (t === 'number') return typeof v === 'number';
    if (t === 'array') return Array.isArray(v);
    if (t === 'null') return v === null;
    if (t === 'object') return v !== null && typeof v === 'object' && !Array.isArray(v);
    return typeof v === t;
  });
}

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Load an Emberdoor contract schema by id, e.g. "finding.v1". */
/** An invalid `pattern` in a schema must fail that schema, not crash the validator. */
function safePattern(pattern) {
  try {
    return new RegExp(pattern);
  } catch {
    return { test: () => false };
  }
}

export function loadSchema(id, schemaDir) {
  // A contract id is a flat name like "finding.v1". Anything else — a separator,
  // a "..", an absolute path — would load an arbitrary *.schema.json from disk
  // and let a caller validate against a schema of their own choosing.
  if (typeof id !== 'string' || !/^[a-z][a-z0-9-]*\.v\d+$/.test(id)) return null;
  const dir = schemaDir || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'schemas');
  const file = path.join(dir, `${id}.schema.json`);
  if (!fs.existsSync(file)) return null;
  return { schema: JSON.parse(fs.readFileSync(file, 'utf8')), dir };
}

/* ------------------------------------------------------------ hook plumbing */

/**
 * The limits of the running hook, found by the script's file name: what data/hook-registry.json declares, with the
 * project's `hookStdin` applied inside two ceilings (lib/stdin-limits.mjs). The payload is not read yet, so the project
 * is the one Claude Code started the hook in. No environment variable moves a limit.
 */
export function stdinLimits(script = process.argv[1]) {
  return stdinLimitsOf(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), path.basename(String(script)), hookStdinHere);
}

/** `hookStdin` as the configuration layers give it where this process runs; undefined when nothing sets it. */
export const hookStdinHere = () => gatePolicy(process.env.CLAUDE_PROJECT_DIR || process.cwd())?.cfg.hookStdin;

/**
 * Read stdin to its end, inside the hook's limits. Rejects with `code: "STDIN_IDLE"` when no
 * byte arrives for `idleMs` and the pipe is still open, and with `code: "STDIN_TOO_LARGE"` on the
 * first byte past `maxBytes`; in both cases stdin is destroyed, so a hook that simply returns
 * afterwards is not kept alive by the open pipe. The message of a limit error is safe to show:
 * it holds numbers only, never payload text.
 */
function readStdinText({ idleMs, maxBytes } = stdinLimits()) {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    const chunks = [];
    let size = 0;
    let settled = false;
    let timer = null;
    const settle = (err, text) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (!err) { resolve(text); return; }
      try { stdin.destroy(); } catch { /* already closed */ }
      reject(err);
    };
    const limit = (code, message) => Object.assign(new Error(message), { code });
    timer = setTimeout(() => settle(limit('STDIN_IDLE', `stdin was not closed within ${idleMs} ms`)), idleMs);
    stdin.on('data', (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > maxBytes) { settle(limit('STDIN_TOO_LARGE', `stdin is larger than the ${maxBytes}-byte limit this hook reads`)); return; }
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
      timer.refresh();
    });
    stdin.on('end', () => settle(null, Buffer.concat(chunks).toString('utf8').trim()));
    stdin.on('error', (err) => settle(err));
  });
}

/**
 * The payload for a hook that must never block: context injection, ledgers and telemetry (a
 * stop gate uses readStopGateInput() below). Anything unreadable becomes `{}` and the hook degrades to no opinion; so does
 * a pipe that is never closed and a payload over the hook's cap (stdinLimits above).
 * A GATE must not use this — see readGateInput().
 */
export async function readHookInput() {
  let raw;
  try {
    raw = await readStdinText();
  } catch {
    return {};
  }
  if (!raw) return {};
  try {
    // `null`, an array or a scalar parse fine and then crash the first `input.cwd`: exit 1 with
    // a stack trace on stderr. A non-object is as unreadable as invalid JSON.
    const parsed = JSON.parse(raw);
    setEventContext(parsed);
    setLayerSession(parsed?.session_id);
    return isPlainObject(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * The payload for a stop gate (Stop, SubagentStop): `{ input, problem, atLimit }`. Unlike
 * readHookInput() it says when the payload could not be read, so lib/stop-gate.mjs can block once
 * instead of passing unseen; `atLimit` separates the stdin limits (stdinLimits above), which
 * follow the hook's declared `stdin.onLimit`.
 */
export async function readStopGateInput() {
  let raw;
  try {
    raw = await readStdinText();
  } catch (err) {
    const atLimit = Boolean(err && (err.code === 'STDIN_IDLE' || err.code === 'STDIN_TOO_LARGE'));
    return { input: {}, problem: atLimit ? 'stdin reached a limit' : 'stdin could not be read', atLimit };
  }
  if (!raw) return { input: {}, problem: 'stdin was empty', atLimit: false };
  let parsed = null;
  try { parsed = JSON.parse(raw); } catch { /* reported below */ }
  if (!isPlainObject(parsed)) return { input: {}, problem: 'stdin is not a JSON object', atLimit: false };
  // The payload was read: a failure from here on is a crash of the gate and is reported as one.
  try { setEventContext(parsed); } catch { /* the join keys of the metrics stay empty */ }
  setLayerSession(parsed.session_id);
  return { input: parsed, problem: null, atLimit: false };
}

/**
 * The payload for a gate: `{ input, problem }`. `problem` is null when stdin held a JSON
 * object, otherwise a short description of why it could not be read; `input` is then `{}`
 * so field access cannot throw. The gate decides what a problem means — every PreToolUse gate
 * fails closed on one (failClosed below), because readHookInput()'s `{}` turned an
 * unreadable or foreign-shaped payload (another harness importing .claude/ hooks) into
 * "nothing to block": every gate allowed everything while appearing installed.
 */
export async function readGateInput() {
  let raw;
  try {
    raw = await readStdinText();
  } catch (err) {
    // A pipe nobody closed, or a payload past the cap (M95): the gate did not see the call.
    const atLimit = err && (err.code === 'STDIN_IDLE' || err.code === 'STDIN_TOO_LARGE');
    return { input: {}, problem: atLimit ? err.message : 'stdin could not be read', tooLarge: err?.code === 'STDIN_TOO_LARGE' };
  }
  if (!raw) return { input: {}, problem: 'stdin was empty' };
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { input: {}, problem: 'stdin is not valid JSON' };
  }
  if (!isPlainObject(parsed)) {
    const kind = parsed === null ? 'null' : Array.isArray(parsed) ? 'an array' : `a ${typeof parsed}`;
    return { input: {}, problem: `stdin is JSON ${kind}, not an object` };
  }
  setEventContext(parsed);
  setLayerSession(parsed.session_id);
  return { input: parsed, problem: null };
}

/** `cwd` from a gate payload, only when it is a usable string. */
export function payloadCwd(input) {
  return isPlainObject(input) && typeof input.cwd === 'string' && input.cwd ? input.cwd : undefined;
}

/** `tool_input` when it is an object, else null. */
export function toolInputOf(input) {
  return isPlainObject(input) && isPlainObject(input.tool_input) ? input.tool_input : null;
}

const KEY_SHOWN_MAX = 40;
/**
 * Where a person, not the model, reads how to handle an unreadable-input denial. The reason does
 * not tell the model how to switch the gates off: it could do that itself (appsec review of
 * 0873b87), so .emberdoor/config.json is also protected (DEFAULT_PROTECTED_PATHS, guard-bash rule
 * `emberdoor-config-write`).
 */
export const GATE_DOCS_URL = 'https://emberdoor.federicocalo.dev/en/reference/hooks/';
const KEYS_SHOWN_MAX = 12;

/**
 * The reason a gate gives when it cannot read the call it is gating. It names the gate, the
 * problem and — to help diagnose a foreign payload — at most twelve top-level field NAMES,
 * each cut to a safe alphabet. Never a value: tool_input is third-party text and must not
 * reach the model through a gate's reason (connector-gate contract item 7).
 */
export function unreadableReason(gate, problem, input) {
  const keys = isPlainObject(input)
    ? Object.keys(input).map((k) => k.replace(/[^\w.-]/g, '').slice(0, KEY_SHOWN_MAX)).filter(Boolean).slice(0, KEYS_SHOWN_MAX)
    : [];
  return `Emberdoor gate \`${gate}\` denied this tool call because its hook input was unreadable: ${problem}.\n` +
    'A gate that cannot see what it is gating fails closed instead of letting the call through.\n' +
    (keys.length ? `Top-level fields received: ${keys.join(', ')}.\n` : '') +
    'Claude Code sends a JSON object carrying every field this gate reads. If this session runs in another tool that imports .claude/ hooks ' +
    '(its payload is not the Claude Code shape), Emberdoor\'s gates do not support that tool yet. ' +
    `Tell the person running this session; what they can do is described at ${GATE_DOCS_URL}.`;
}

let crashCwd;

/** Tell the crash handler which `cwd` the payload named, once it is known. */
export function setGateCwd(cwd) {
  crashCwd = cwd;
}

/**
 * A gate that throws exits 1, and hooks.json marks every gate entry `onFailure: "block"` (hooks
 * reference, "Block the action when a hook fails"), so a crash would block the call even in a
 * project that never ran `emberdoor init`. This handler decides instead: no governing `.emberdoor/`
 * or `enforcement: "off"` gives no opinion, anything else is an exit-2 deny that says the gate
 * failed. Only the error's NAME is quoted; its message can carry payload text. Install it before
 * the gate reads stdin.
 */
export function failClosedOnCrash(gate) {
  const handler = (err) => {
    // Every ending passes here, as the marker endHook throws.
    if (hookEnded()) return;
    let armed;
    try {
      const policy = gatePolicy(crashCwd);
      armed = Boolean(policy) && policy.cfg.enforcement !== 'off';
    } catch {
      armed = true;
    }
    // Stdin may still be open here, and an open stdin would keep the process from ending.
    if (!armed) { settleHook(0); process.stdin.destroy(); return; }
    const name = String((err && err.name) || 'Error').replace(/[^\w]/g, '').slice(0, 40);
    writeReason(`Emberdoor gate \`${gate}\` failed (${name}) while checking this call, so it denied it instead of letting it through.\n` +
      `This is a defect in the gate. Tell the person running this session; see ${GATE_DOCS_URL}.`);
    settleHook(2);
    process.stdin.destroy();
  };
  process.on('uncaughtException', handler);
  process.on('unhandledRejection', handler);
}

/** What a person is asked about a call larger than a hook may read. */
export const tooLargeReason = (gate, what) => `Emberdoor gate \`${gate}\` could not read this ${what}: the call is larger than a hook may read, so nothing shows what it holds or that it leaves the Emberdoor configuration files alone. Confirm it only if you know what it writes.`;

/**
 * Record and deny an unreadable call. Call only after the gate's own off-switches. A call that is only `tooLarge` can be
 * honest work, a large data file for one, so it is asked about; the shell gate refuses it, as it does a command too long.
 */
export function failClosed(root, gate, problem, input, { tooLarge = false, what = 'call' } = {}) {
  if (tooLarge) {
    recordMetric(root, { kind: 'gate_escalated', gate: 'unreadable-input', hook: gate });
    decide('PreToolUse', 'ask', tooLargeReason(gate, what));
  }
  recordMetric(root, { kind: 'gate_blocked', gate: 'unreadable-input', hook: gate });
  decide('PreToolUse', 'deny', unreadableReason(gate, problem, input));
}

const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

/**
 * `text` without the characters that move a cursor, colour, or turn the reading direction. Titles,
 * names and settings come from the project: they may be shown, not obeyed. Lines and tabs stay.
 */
export const printable = (text) => String(text).replace(CONTROL, '');

/** As printable, on one line: for a name placed inside a sentence of Emberdoor's. */
export const oneLine = (text) => printable(text).replace(/\s+/g, ' ').trim();

export function emit(payload) {
  writeAll(1, JSON.stringify(payload, (_key, v) => (typeof v === 'string' ? printable(v) : v)));
  endHook(0);
}

export function noOpinion() {
  endHook(0);
}

/**
 * True once a project has opted in by running `emberdoor init`.
 * The blocking gates must stay silent before that: config() falls back to
 * enforcement "gate", which otherwise armed every gate on every project on the
 * machine the moment emberdoor-core was installed — with no overrides.json to
 * appeal to, since init is what creates it.
 */
export function emberdoorInitialised(root) {
  return fs.existsSync(paths(root).base);
}

/**
 * Emit a blocking decision on the channel the event actually accepts.
 * PreToolUse reads hookSpecificOutput.permissionDecision (allow|deny|ask|defer —
 * "escalate" is rejected by the schema and fails open). Stop and SubagentStop
 * read a top-level {decision:"block", reason}; sending them permissionDecision
 * produces output nothing interprets, so the gate silently never fires.
 */
const BLOCK_VIA_DECISION = new Set(['Stop', 'SubagentStop']);

/**
 * Deny on PreToolUse (and PreSkillShellCommand, which reads the same format): exit 2 with the
 * reason on stderr and nothing on stdout. Claude Code hooks reference
 * (https://code.claude.com/docs/en/hooks, "Exit code 2" and "PreToolUse decision control",
 * read 2026-12-05): "A hook that blocks by exiting 2 routes the same way as \"deny\": Claude
 * sees the stderr message as the denial reason", and on PreToolUse an exit-2 call "stays
 * blocked" whatever stdout says; "PreSkillShellCommand decision control" lists exit 2 as a
 * block too. Exit 2 with the reason on stderr is also the deny channel Codex, Gemini CLI, Qwen
 * Code, Copilot and Devin document, where the JSON permissionDecision is not understood by all
 * of them (research 2026-12-05, Hazard H1b). JSON is not sent alongside: Gemini parses stdout
 * only on exit 0 and Qwen ignores it on exit 2, and the Claude docs say to pick one channel.
 * `ask` has no exit-code form, so it stays exit 0 with hookSpecificOutput.
 */
function denyByExit2(reason) {
  writeReason(reason);
  endHook(2);
}

const writeReason = (reason) => writeAll(2, `${printable(reason)}\n`);

export function decide(hookEventName, permissionDecision, reasonText, extra = {}) {
  const permissionDecisionReason = permissionDecision === 'allow' || typeof reasonText !== 'string' ? reasonText : reasonText + holdNote();
  if (!BLOCK_VIA_DECISION.has(hookEventName) && permissionDecision === 'deny') {
    denyByExit2(permissionDecisionReason);
    return;
  }
  if (BLOCK_VIA_DECISION.has(hookEventName)) {
    if (permissionDecision === 'deny') {
      emit({ decision: 'block', reason: permissionDecisionReason, ...extra });
      return;
    }
    emit({ ...extra });
    return;
  }
  emit({ hookSpecificOutput: { hookEventName, permissionDecision, permissionDecisionReason, ...extra } });
}

export function addContext(hookEventName, additionalContext) {
  emit({ hookSpecificOutput: { hookEventName, additionalContext } });
}

/** A `YYYY-MM-DD` date that exists. */
export function isCalendarDate(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const at = Date.parse(v); // 31 February parses, as 3 March
  return !Number.isNaN(at) && new Date(at).toISOString().startsWith(v);
}

/**
 * Active, non-expired override for a given gate id. With several state folders it is active only
 * when every folder has it active; otherwise the state is that of the first folder that does not.
 */
export function overrideStatus(root, gateId, today = null) {
  const found = stateFiles(root, 'overrides.json').map((file) => overrideIn(file, gateId, today));
  return found.find((o) => o.state !== 'active') ?? found[0];
}

function overrideIn(file, gateId, today) {
  const now = today || new Date().toISOString().slice(0, 10);
  try {
    const all = JSON.parse(readPlain(file));
    const entry = (all.overrides || []).find((o) => o.gate === gateId);
    if (!entry) return { state: 'none', entry: null };
    // An override with no expiry never expired, which is exactly the case SECURITY.md
    // puts out of scope on the grounds that overrides are "explicit, recorded and expiring".
    // Nor did one whose expiry was no date ("never", true): the comparison below is on text.
    if (!isCalendarDate(entry.expires)) return { state: 'invalid', entry };
    if (entry.expires < now) return { state: 'expired', entry };
    return { state: 'active', entry };
  } catch {
    return { state: 'none', entry: null };
  }
}

/**
 * The override in force for a gate, or null.
 *
 * Returns null for an expired override. That is the whole point: an earlier version returned
 * the expired entry as a truthy object, and a caller that wrote `if (activeOverride(...))`
 * kept honouring an override that had lapsed. A gate that fails open is worse than no gate,
 * so the unsafe reading is no longer expressible. Use `overrideStatus` to tell "expired"
 * from "never existed".
 */
export function activeOverride(root, gateId, today = null) {
  const { state, entry } = overrideStatus(root, gateId, today);
  return state === 'active' ? entry : null;
}
