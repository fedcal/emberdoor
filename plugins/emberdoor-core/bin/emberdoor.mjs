#!/usr/bin/env node
/**
 * emberdoor — Emberdoor command line.
 *
 * Available on PATH when emberdoor-core is installed (plugins expose bin/).
 * Zero dependencies; every subcommand is safe to re-run.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  resolveProjectRoot, paths, ensureDirs, config, configIssues, readConfig,
  activeFacts, listFacts, searchFacts, buildIndex, listRunbooks,
  estimateTokens, loadSchema, mergePermissions,
  configState, DEFAULT_PROTECTED_PATHS, gatePolicy, KERNEL_CONFIG_KEYS, refusedState, isCalendarDate, printable,
} from '../lib/emberdoor.mjs';
import { safeWrite, checkWritable, readInside, realInside, REFUSED } from '../lib/safe-write.mjs';
import { programsOnPath } from '../scripts/win-spawn.mjs';
import { loadPluginConfigKeys } from '../lib/plugin-config.mjs';
import { profilesDirs, profilesOverrideIgnored } from '../lib/profiles-dir.mjs';
import {
  recordRel, readState, inspectAll, inspectFile, sourceFor, sha256, toPosix, revertMerges, leftInPlace,
  pruneEmptyDirs, confined, mkdirConfined, unsafeSharedFiles,
} from '../lib/install-record.mjs';
import { spawnSync } from 'node:child_process';
import { guardConfig, guardPermissions, withheldEdits, unsafeProjectRoot } from '../lib/profile-guard.mjs';
import { coexistenceChecks, learningKeyChecks, refusalChecks } from '../lib/doctor-checks.mjs';
import { graphCheck } from '../lib/doctor-graph.mjs';
import { artifactProblems } from '../lib/contract-rules.mjs';
import { signalCheck } from '../lib/signals.mjs';
import { verifyProfileCheck } from '../lib/stacks.mjs';
import { runPreflight, doctorPreflightChecks } from '../lib/preflight.mjs';

// Node 22 is the oldest LTS line CI runs (site: start/installation).
const NODE_FLOOR = 22;
import { listCandidates } from '../lib/corrections.mjs';
import { keyStatus } from '../lib/corrections-key.mjs';
import { mayBecomeRule } from '../lib/harmless.mjs';
import { ingestUsageFile, readEvents, summarizeUsage, totalsMayBeHigh } from '../lib/usage.mjs';
import { rebuildMark, rebuildUsage } from '../lib/usage-rebuild.mjs';
import { enabledPluginNames as enabledPluginsIn, pluginFolders } from '../lib/plugins.mjs';
import { migrateCommand } from '../lib/migrate.mjs';
import { profileConfig, ownPlugin } from '../lib/names.mjs';
import { stateBases } from '../lib/state-folders.mjs';
import { MarketplaceUnknown, declareMarketplace, marketplaceInUse, marketplaceLines, offForPerson, offLines, pluginIdsToAdd, userPlugins } from '../lib/marketplace.mjs';
import { eagerSurface } from '../lib/eager-surface.mjs';
import { authorizationChecks } from '../lib/test-authorization.mjs';
import { notInstalled, notInstalledChecks, notInstalledLines } from '../lib/not-loaded.mjs';
import { overheadCommand } from '../lib/token-overhead.mjs';
import { packsCommand } from '../lib/packs-cli.mjs';
import { eolCommand } from '../lib/eol-cli.mjs';
import { proposeStacks, stacksCommand } from '../lib/stacks-cli.mjs';
import { gatesCommand } from '../lib/gates-report.mjs';
import { registerCommand } from '../lib/registers-cli.mjs';
import { noticeCommand } from '../lib/notice-cli.mjs';
import { decideCommand, decisionsCommand, signoffCommand } from '../lib/decisions-cli.mjs';
import { departmentsCommand } from '../lib/departments.mjs';
import { recordsCommand } from '../lib/records-cli.mjs';
import { transcriptCommand } from '../lib/diagnose-session.mjs';
import { benchCommand } from '../lib/bench-hooks.mjs';
import { scanCommand } from '../lib/scan/cli.mjs';
import { verifyReleaseCommand } from '../lib/release-anchor.mjs';
import { inventoryCommand, inventoryCheck } from '../lib/inventory/cli.mjs';
import { platformCommand } from '../lib/platform/cli.mjs';
import { impactCommand } from '../lib/change-impact.mjs';
import { runPluginCommand } from '../lib/plugin-commands.mjs';
import { visibleLine } from '../lib/printable.mjs';
import { removeOfficeRecords } from '../lib/office-record.mjs';
import { noticeChecks, statuslineCommand } from '../lib/statusline.mjs';
import { addStatusLine } from '../lib/statusline-setting.mjs';
import {
  loadRegistry, loadClasses, readAgentDirs, defaultAgentDirs, readSettings, auditModels, isoToday, REGISTRY_FILE, CLASSES_FILE,
  ADVERSARIAL_CLASS,
} from '../lib/models.mjs';
import { loadEvals, diffModels, toCheckResult, overrideLine, EVALS_FILE } from '../lib/model-routing.mjs';
import {
  SCALES_FILENAME, isContextProfileFile, loadScales, resolveScale, describeDimensions, tier2Requirements, modelOverrides,
} from '../lib/scales.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_DIR = path.join(HERE, '..', 'schemas');

// `projectRoot()` never treats its argument as an answer: it walks up from it to the first
// `.emberdoor` or `.git`, which is right for a hook (it follows worktrees) and wrong for an
// operator who named a directory. `emberdoor init` inside a package of a monorepo initialised
// the whole checkout instead. EMBERDOOR_PROJECT_DIR is Emberdoor's own explicit override, so it
// pins the root rather than seeding a search; CLAUDE_PROJECT_DIR keeps the walk-up, because
// the runtime sets it on every session and the hooks resolve it the same way. The rule lives in
// resolveProjectRoot() (lib/emberdoor.mjs), which the MCP server calls too (issue #159).
// The root is canonicalised so the `Project root:` line names the real tree, not a symlink
// to it (macOS reports /var/folders/... for /private/var/folders/...); a path that does not
// exist yet is kept as given, so `emberdoor init` can still create it.
const canonical = (dir) => { try { return fs.realpathSync(dir); } catch { return dir; } };
const ROOT = canonical(resolveProjectRoot());
const P = paths(ROOT);

const [, , cmd = 'help', ...rest] = process.argv;

// What is printed can hold a title or a setting of the project's.
for (const level of ['log', 'warn', 'error']) {
  const print = console[level].bind(console);
  console[level] = (...args) => print(...args.map((a) => (typeof a === 'string' ? printable(a) : a)));
}

const commands = {
  init,
  doctor,
  connectors,
  memory,
  tokens,
  usage,
  models,
  runbooks,
  packs: async (args) => { process.exitCode = await packsCommand(args, { root: ROOT }); },
  eol: (args) => { process.exitCode = eolCommand(args, { root: ROOT }); },
  stacks: async (args) => { process.exitCode = await stacksCommand(args, { root: ROOT }); },
  gates: (args) => { process.exitCode = gatesCommand(args, { root: ROOT }); },
  register: (args) => { process.exitCode = registerCommand(args, { root: ROOT }); },
  departments: (args) => { process.exitCode = departmentsCommand(args, { root: ROOT }); },
  decisions: (args) => { process.exitCode = decisionsCommand(args, { root: ROOT }); },
  signoff: (args) => { process.exitCode = signoffCommand(args, { root: ROOT }); },
  decide: async (args) => { process.exitCode = await decideCommand(args, { root: ROOT }); },
  notice: (args) => { process.exitCode = noticeCommand(args, { root: process.cwd() }); },
  document: async (args) => { process.exitCode = await (await import('../lib/documents/cli.mjs')).documentCommand(args, { root: ROOT }); },
  records: (args) => { process.exitCode = recordsCommand(args, { root: ROOT }); },
  transcript: (args) => { process.exitCode = transcriptCommand(args, { root: ROOT }); },
  bench: (args) => { process.exitCode = benchCommand(args); },
  scan: (args) => { process.exitCode = scanCommand(args, { root: ROOT }); },
  inventory: (args) => { process.exitCode = inventoryCommand(args, { root: ROOT }); },
  platform: (args) => { process.exitCode = platformCommand(args, { root: ROOT }); },
  // From the folder it runs in: in a worktree, ROOT may be the main checkout, on another branch.
  impact: (args) => { process.exitCode = impactCommand(args); },
  delivery: async (args) => { process.exitCode = await runPluginCommand({ plugin: 'emberdoor-delivery', module: 'lib/cli.mjs', args, root: ROOT }); },
  graph: async (args) => { process.exitCode = await runPluginCommand({ plugin: 'emberdoor-graph', module: 'lib/cli.mjs', args, root: ROOT }); },
  notify: async (args) => { process.exitCode = await runPluginCommand({ plugin: 'emberdoor-office', module: 'lib/cli.mjs', args, root: ROOT }); },
  statusline: async (args) => { process.exitCode = await statuslineCommand(args, { root: ROOT }); },
  validateCmd,
  profile,
  uninstall: () => installRecord('uninstall'),
  repair: () => installRecord('repair'),
  migrate: (args) => { process.exitCode = migrateCommand(args, { root: ROOT }); },
  help,
};

const alias = { validate: 'validateCmd', runbook: 'runbooks', help: 'help', '--help': 'help', '-h': 'help' };
const fn = commands[alias[cmd] || cmd];
if (!fn) {
  console.error(`Unknown command "${visibleLine(cmd)}".\n`);
  help();
  process.exit(1);
}
// The last line of defence for issue #157: a command that meets a file-system error it did not
// handle itself says which path and why in one line and exits 2 (could not measure). Anything
// that is not a file-system error is a defect and keeps its stack trace.
try {
  await fn(rest);
} catch (err) {
  if (err.code === REFUSED) { console.error(`emberdoor ${cmd}: ${err.message}`); process.exit(1); }
  if (!isFsError(err)) throw err;
  console.error(`could-not-measure: emberdoor ${cmd} stopped on ${err.path ?? 'a file it needs'} (${fsReason(err)}).`);
  process.exitCode = 2;
}

/* ---------------------------------------------------------------- commands */

function init() {
  const created = !fs.existsSync(P.base);
  const gitignore = path.join(ROOT, '.gitignore');
  // Before the first write, so a refusal leaves nothing half done.
  for (const f of [P.config, P.overrides, P.index, gitignore]) checkWritable(ROOT, f);
  ensureDirs(ROOT);

  if (!fs.existsSync(P.config)) {
    safeWrite(ROOT, P.config, JSON.stringify({
      enforcement: 'gate',
      indexTokenBudget: 4000,
      handoffSummaryTokenBudget: 300,
      secretScan: true,
      verifyOnStop: true,
      protectedPaths: [...DEFAULT_PROTECTED_PATHS],
    }, null, 2) + '\n');
  }

  if (!fs.existsSync(P.overrides)) {
    safeWrite(ROOT, P.overrides, JSON.stringify({
      _comment: 'Each override must state why it exists and when it expires. Expired overrides stop applying.',
      overrides: [],
    }, null, 2) + '\n');
  }

  // Wave artefacts hold intermediate output — code excerpts, security findings —
  // and were committed by default. The install record is machine-local, and a committed one is
  // an input someone else wrote that `emberdoor uninstall` and `repair` would act on.
  // One block per state folder the project has: the one just made, and a second one if it is there.
  const entries = stateBases(ROOT).flatMap((base) => ['scratch/', 'metrics/', 'blackboard/', 'install-state.json'].map((f) => `${path.basename(base)}/${f}`));
  const current = fs.existsSync(gitignore) ? fs.readFileSync(gitignore, 'utf8') : '';
  const missing = entries.filter((e) => !current.includes(e));
  if (missing.length) {
    safeWrite(ROOT, gitignore, `${current}${current.endsWith('\n') || !current ? '' : '\n'}\n# Emberdoor (session-local state)\n${missing.join('\n')}\n`);
  }

  buildIndex(ROOT);
  console.log(`${created ? 'Initialised' : 'Repaired'} Emberdoor state in ${path.relative(process.cwd(), P.base) || path.basename(P.base)}`);
  for (const line of proposeStacks(ROOT)) console.log(line);
  console.log('Next: seed memory with the `emberdoor-init` skill, then run `emberdoor doctor`.');
}

/**
 * The `node` the hooks will start: `hooks.json` runs `node` from PATH (exec form), so this finds
 * exactly that and starts it only when it is not the project's own. It reports its path and version. Could-not-measure is a failure: if this `node`
 * cannot start, every gated call is blocked (`onFailure: "block"`).
 */
function nodeRuntimeCheck() {
  const first = programsOnPath('node', { avoid: ROOT })[0];
  if (first && !first.trusted) {
    // Named, never started: a project can carry a `node`, and doctor must not run it.
    return {
      status: first.relative ? 'fail' : 'cnm',
      label: 'the first `node` the hooks would find is inside this project — not started, version unknown',
      detail: `${first.file} — ${first.relative ? 'delete it if it is not yours, and take the current folder and relative entries out of PATH' : 'your PATH names a folder of this project; check that this `node` is yours'}`,
    };
  }
  const r = spawnSync(first?.file ?? 'node', ['-p', 'process.execPath + " " + process.version'], { encoding: 'utf8', timeout: 10_000 });
  const out = typeof r.stdout === 'string' ? r.stdout.trim() : '';
  const m = /^(.*) (v(\d+)\.\S+)$/.exec(out);
  const recovery = 'if `node` cannot start, every gated call is blocked: disable the plugin with /plugin to recover';
  if (r.error || r.status !== 0 || !m) {
    return { status: 'fail', label: '`node` on PATH could not be started — the gate hooks would block every gated call', detail: `${r.error ? r.error.code || r.error.message : `exit ${r.status}`}; ${recovery}` };
  }
  const ok = Number(m[3]) >= NODE_FLOOR;
  return {
    status: ok ? 'ok' : 'fail',
    label: ok ? `node runtime ${m[2]} on PATH (Node ${NODE_FLOOR} is the tested floor)` : `node runtime ${m[2]} on PATH is older than Node ${NODE_FLOOR}, the tested floor`,
    detail: `${m[1]} — the gate hooks run this binary${ok ? '' : `; ${recovery}`}`,
  };
}

/** How a person sets a project up, or repairs it. There is no bare `emberdoor` command: both of these work as printed. */
function setupStep() {
  return `type /emberdoor-core:emberdoor-init in Claude Code, opened in this project
or run in a terminal, from this project: node "${fileURLToPath(import.meta.url)}" init`;
}

/**
 * `usable`, `new` or `broken`. New is a project where `init` never ran: no config.json and no memory, whatever
 * else is in the folder (the desktop app can have written delivery.json there). A link to nowhere or a file in
 * the place of the folder is broken, never new: `init` would refuse it.
 */
function stateDirectory(cfgState) {
  const there = fs.lstatSync(P.base, { throwIfNoEntry: false });
  if (!there) return 'new';
  if (!fs.statSync(P.base, { throwIfNoEntry: false })?.isDirectory()) return 'broken';
  return cfgState === 'absent' && !there.isSymbolicLink() && !fs.existsSync(P.memory) ? 'new' : 'usable';
}

async function doctor(args = []) {
  // One scanner, two ways in (M96, D80): what follows `--security` is what `emberdoor scan` takes.
  if (args[0] === '--verify-release') { process.exitCode = verifyReleaseCommand(args.slice(1)); return; }
  if (args[0] === '--security') { process.exitCode = scanCommand(args.slice(1), { root: ROOT }); return; }
  const checks = [];
  const add = (ok, label, detail = '') => checks.push({ status: ok ? 'ok' : 'fail', label, detail });

  // First, because every gate hook runs on this binary with `onFailure: "block"`: if `node` cannot
  // start, Claude Code blocks every Bash, Write, Edit and MCP call in every project, initialised
  // or not. The recovery is to disable the plugin (`/plugin disable`), not to retry.
  // The hooks run `node` from PATH, which need not be the binary running this command.
  checks.push(nodeRuntimeCheck());

  const cfgState = configState(ROOT);
  const directory = stateDirectory(cfgState);
  // Not set up is not a violation: there is nothing to check yet, so it is could-not-measure (exit 2), said once.
  // The folder comes first in the detail: the desktop app reads which project was examined from there.
  if (directory === 'new') {
    const detail = `${P.base}\nnot a fault: to set it up, ${setupStep()}`;
    checks.push({ status: 'cnm', label: 'this project is not set up for Emberdoor yet', detail });
  } else if (directory === 'broken') add(false, 'project state directory cannot be used: it is a link to nowhere or not a folder', P.base);
  else add(true, 'project state directory exists', P.base);
  // Three states, not two. "absent" used to take the else branch, so doctor printed
  // "ok config.json present" for a file that does not exist — the same class of lie the
  // check was written to stop. Absent means every setting is a default, which is exactly
  // what a user debugging ignored protectedPaths needs to be told.
  if (cfgState === 'unreadable') add(false, 'config.json is not valid JSON — every setting in it is being ignored', P.config);
  else if (cfgState === 'absent' && directory === 'usable') add(false, 'config.json missing — running on built-in defaults', `${P.config}\nto repair it, ${setupStep()}`);
  else if (cfgState === 'ok') add(true, 'config.json present and parses as JSON');

  // A wrong type is not a parse error: `"protectedPaths": "**/*.lock"` parses, and used to
  // reach the write gate as a string and crash it. Rejected settings are named here rather
  // than left to be discovered as a broken gate.
  // A key a vertical plugin reads is not an unknown setting (issue #164): every enabled plugin
  // declares its keys in data/config-keys.json and they are type-checked like the kernel's own.
  // A key no enabled plugin declares is still reported. A declaration the loader refused is a
  // failure of its own, so a plugin cannot quietly lose (or claim) a namespace.
  const owned = loadPluginConfigKeys({ enabled: enabledPluginNames(), reserved: KERNEL_CONFIG_KEYS });
  if (owned.problems.length) {
    add(false, 'every enabled plugin declares its config keys correctly',
      owned.problems.map((p) => `${p.plugin}: ${p.file} ${p.message}`).join('\n         '));
  }
  if (cfgState === 'ok') {
    const issues = configIssues(ROOT, { pluginIssues: owned.issuesFor });
    add(issues.length === 0, 'every setting in config.json has the right type', issues.join('\n         '));
  }

  const cfg = config(ROOT);
  add(['gate', 'warn', 'off'].includes(cfg.enforcement), `enforcement level is valid ("${cfg.enforcement}")`);

  // M95: the compatibility preflight. One line per protection: active, INACTIVE on this Claude
  // Code version (exit 1), or could-not-measure (exit 2). The flags are the merged ones the gates
  // read, so a protection another governing `.emberdoor/` keeps on is reported as on.
  let gateCfg = cfg;
  try { gateCfg = gatePolicy(ROOT)?.cfg ?? cfg; } catch { /* the nearest configuration then */ }
  checks.push(...doctorPreflightChecks(runPreflight({ cfg: gateCfg, root: ROOT })));

  // M94: what "verified" means here. No recognised stack and no verify.profiles is
  // could-not-measure (exit 2), never a clean line: the completion gate would have no command to ask for.
  checks.push(verifyProfileCheck(ROOT, gateCfg));
  // M137: whether this project has a record of its own files.
  checks.push(inventoryCheck(ROOT));

  // M16 / M68: the active scale, what it drives, and every model override in effect.
  checks.push(...scaleChecks(cfg));

  const refused = refusedState(ROOT);
  add(refused.length === 0, 'nothing under .emberdoor is a link Emberdoor would have to write through', refused.join('\n'));

  const facts = activeFacts(ROOT);
  const all = listFacts(ROOT);
  add(true, `${facts.length} active facts (${all.length - facts.length} expired or superseded)`);

  // A diagnostic must not change the state it is diagnosing: the index is computed, never written.
  if (directory === 'usable') {
    const idx = buildIndex(ROOT, { write: false });
    if (readRegular(P.index)?.replaceAll('\r\n', '\n') !== idx.content) {
      checks.push({ status: 'note', label: 'memory/INDEX.md is missing or does not match the stored facts — run `emberdoor memory index`', detail: '' });
    }
    // The old detail said "consolidate them" and named nothing, while the command it sent
    // the operator to knew nothing about the budget. `emberdoor memory prune` now lists the
    // facts that fell outside it. Truncation also follows a fixed type priority, so past a
    // few hundred facts a whole type can vanish from the always-loaded index: say which.
    const omittedIds = new Set(idx.omitted.map((f) => f.id));
    const listedTypes = new Set(facts.filter((f) => !omittedIds.has(f.id)).map((f) => f.type));
    const lostTypes = [...new Set(idx.omitted.map((f) => f.type))].filter((t) => !listedTypes.has(t));
    add(idx.dropped === 0, `index within budget (~${idx.tokens}/${cfg.indexTokenBudget} tokens)`,
      idx.dropped
        ? `${idx.dropped} facts omitted — run \`emberdoor memory prune\` for the list${lostTypes.length ? `\n         no ${lostTypes.join(', ')} fact reaches the index at all` : ''}`
        : '');
  }

  const dupes = duplicateTitles(facts);
  add(dupes.length === 0, 'no duplicate fact titles', dupes.join(', '));

  const missingWhy = facts.filter((f) => ['decision', 'risk'].includes(f.type) && !/\*\*Why:\*\*/.test(f.body || ''));
  add(missingWhy.length === 0, 'every decision and risk records its reasoning',
    missingWhy.map((f) => f.id).join(', '));

  const books = listRunbooks(ROOT);
  const noRollback = books.filter((b) => {
    const text = readInside(ROOT, b.file) ?? '';
    return /deploy|migrat|release|delete|drop/i.test(text) && !/##\s*Rollback/i.test(text);
  });
  add(noRollback.length === 0, `${books.length} runbooks, all mutating ones document rollback`,
    noRollback.map((b) => b.slug).join(', '));

  const overrides = readJson(P.overrides)?.overrides || [];
  const today = new Date().toISOString().slice(0, 10);
  const expired = overrides.filter((o) => !isCalendarDate(o?.expires) || o.expires < today);
  add(expired.length === 0, 'no expired gate overrides still in the file',
    expired.map((o) => (isCalendarDate(o?.expires) ? o.gate : `${o?.gate} (expires is not a YYYY-MM-DD date)`)).join(', '));

  // Clean and "could not measure" are different results, so the line states its count.
  // Zero artifacts is still `ok` — a fresh or markdown-only blackboard is a legitimate state
  // and failing it would make `init` then `doctor` red — but the wording changes to say that
  // nothing was validated, so "0 checked" can never be read as "all good". Files that were
  // not looked at are listed under the line as information, never as a failure.
  const scan = scanBlackboard();
  if (scan.checked === 0) {
    add(scan.bad.length === 0, 'no blackboard artifacts to validate (0 checked — nothing was measured)',
      scan.unchecked.length ? `not checked, not contract artifacts:\n         ${scan.unchecked.join('\n         ')}` : '');
  } else {
    const detail = [scan.bad.join('; ')];
    if (scan.unchecked.length) detail.push(`not checked, not contract artifacts:\n         ${scan.unchecked.join('\n         ')}`);
    add(scan.bad.length === 0,
      `every blackboard artifact validates against its contract (${scan.checked} checked)`,
      detail.filter(Boolean).join('\n         '));
  }

  checks.push(...authorizationChecks(ROOT));
  checks.push(...refusalChecks(ROOT), ...learningKeyChecks(cfg));
  checks.push(...notInstalledChecks(notInstalled({ root: ROOT })));
  // M15: a signal nobody answered (lib/signals.mjs).
  checks.push(signalCheck(ROOT));

  // M66: said only in a project that asked for notifications (lib/statusline.mjs).
  checks.push(...await noticeChecks(ROOT));

  // M07: hook integrity, MCP health, hook coexistence, rule files (lib/doctor-checks.mjs).
  checks.push(...await coexistenceChecks({
    pluginRoot: path.resolve(HERE, '..'), projectRoot: ROOT, home: os.homedir(), enabled: enabledPluginNames(), cfg,
  }));
  checks.push(...await graphCheck(ROOT));

  // Exit 1 when anything failed; else 2 when anything could not be measured; else 0. A check
  // that could not look must never be reported as one that looked and passed.
  const TAG = { ok: '  ok  ', fail: ' FAIL ', cnm: ' CNM  ', note: ' note ' };
  const tally = { ok: 0, fail: 0, cnm: 0, note: 0 };
  for (const c of checks) {
    tally[c.status] += 1;
    const detail = c.detail ? `\n         ${String(c.detail).replace(/\n(?! {9})/g, '\n         ')}` : '';
    console.log(`${TAG[c.status]} ${c.label}${detail}`);
  }
  if (tally.fail) console.log(`\n${tally.fail} check(s) failed.`);
  else if (tally.cnm) console.log(`\nNothing failed, but ${tally.cnm} check(s) could not measure (could-not-measure): exit 2.`);
  else console.log('\nAll checks passed.');
  process.exitCode = tally.fail ? 1 : tally.cnm ? 2 : 0;
}

/** `emberdoor connectors credentials [path]` (M70): the kernel's key-material check. */
function connectors([sub, target]) {
  if (sub !== 'credentials') {
    console.error('usage: emberdoor connectors credentials [path]');
    process.exitCode = 2;
    return;
  }
  const script = path.join(HERE, '..', 'scripts', 'check-connector-credentials.mjs');
  const run = spawnSync(process.execPath, [script, path.resolve(target ?? ROOT)], { stdio: 'inherit' });
  process.exitCode = run.status ?? 2;
}

/**
 * `emberdoor models audit` (M68): declared model and effort per agent against data/models.json and
 * data/agent-classes.json. Exit 0 clean, 1 findings, 2 could-not-measure (section 2.3).
 */
function models([sub, ...args]) {
  if (sub !== 'audit') {
    console.error('usage: emberdoor models audit [--agents <dir>]... [--registry <file>] [--classes <file>] [--scales <file>] [--today YYYY-MM-DD] [--json] | --diff <base> [--evals <file>]');
    process.exitCode = 2;
    return;
  }
  const opt = { agents: [], registry: REGISTRY_FILE, classes: CLASSES_FILE, scales: null, today: isoToday(), json: false, diff: null, evals: EVALS_FILE };
  const startedAt = new Date();
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    const val = () => args[++i];
    if (a === '--json') opt.json = true;
    else if (a === '--agents') opt.agents.push(path.resolve(val() || ''));
    else if (a === '--registry') opt.registry = path.resolve(val() || '');
    else if (a === '--classes') opt.classes = path.resolve(val() || '');
    else if (a === '--scales') opt.scales = path.resolve(val() || '');
    else if (a === '--today') opt.today = val();
    else if (a === '--diff') opt.diff = val();
    else if (a === '--evals') opt.evals = path.resolve(val() || '');
    else { console.error(`unknown option ${visibleLine(a)}`); process.exitCode = 2; return; }
  }
  if (!isCalendarDate(opt.today)) { console.error(`--today takes a day of the calendar, YYYY-MM-DD, not ${visibleLine(opt.today ?? 'nothing')}`); process.exitCode = 2; return; }

  const argv = ['models', 'audit', ...args];
  const emit = (exitCode, summary, findings, reasonDetail) => {
    const checkId = opt.diff ? 'models-audit-diff' : 'models-audit';
    console.log(JSON.stringify(toCheckResult({ checkId, argv, exitCode, summary, findings, startedAt, finishedAt: new Date(), reasonDetail }), null, 2));
    process.exitCode = exitCode;
  };
  const cnm = (reason) => {
    if (opt.json) return emit(2, 'could not measure', {}, reason);
    console.log(`could-not-measure: ${visibleLine(reason)}`);
    process.exitCode = 2;
  };
  if (opt.diff !== null && !opt.diff) { console.error('--diff takes a base ref'); process.exitCode = 2; return; }
  if (opt.diff) return modelsDiff(opt, emit, cnm);
  const reg = loadRegistry(opt.registry, opt.today);
  if (reg.error) return cnm(reg.error);
  const cls = loadClasses(opt.classes);
  if (cls.error) return cnm(cls.error);
  const agents = readAgentDirs(opt.agents.length ? opt.agents : defaultAgentDirs(ROOT));
  if (!agents.length) return cnm('no agent files found (looked in plugins/*/agents and .claude/agents; pass --agents <dir>)');

  const r = auditModels({ registry: reg.registry, classes: cls.classes, agents, today: opt.today, settings: readSettings(ROOT) });
  const sc = auditScales(opt.scales, reg.registry, cls.classes);
  r.fail.push(...sc.fail); r.cnm.push(...sc.cnm); r.notes.push(...sc.notes);
  r.exitCode = r.fail.length ? 1 : r.cnm.length ? 2 : 0;
  const disagree = Object.entries(cls.classes.agents).filter(([, e]) => e && typeof e === 'object' && e.independentClass && e.independentClass !== e.class);
  const withIndep = Object.values(cls.classes.agents).filter((e) => e && typeof e === 'object' && e.independentClass).length;
  const indepNote = withIndep ? `independentClass (blind second opinion, not a gate): ${disagree.length} of ${withIndep} agents differ from their class: ${disagree.map(([n, e]) => `${n} ${e.class}->${e.independentClass}`).join(', ') || 'none'}` : '';
  if (opt.json) {
    const summary = `${r.agents} agent(s); registry checked ${reg.registry.checkedOn}, expires ${reg.registry.expires}; ${r.fail.length} finding(s), ${r.cnm.length} could-not-measure; ${sc.summary}`;
    const extra = { justified: r.justified.map((j) => ({ agent: j.agent, rule: 'justified-deviation', message: `class ${j.class} expects ${j.expected}, declares ${j.declared}` })) };
    if (indepNote) extra.independent = [{ agent: '*', rule: 'independent-class', message: indepNote }];
    emit(r.exitCode, summary, { FAIL: r.fail, CNM: r.cnm, ...extra, note: r.notes });
  } else {
    console.log(`Model audit: ${r.agents} agent(s); registry checked ${reg.registry.checkedOn}, expires ${reg.registry.expires}`);
    console.log(`  ${sc.summary}`);
    const show = (tag, list) => { for (const f of list) console.log(`  ${tag} ${f.agent}: ${f.message}`); };
    show('FAIL', r.fail);
    show('CNM ', r.cnm);
    for (const j of r.justified) console.log(`  justified ${j.agent}: class ${j.class} expects ${j.expected}, declares ${j.declared} (one-line justification in the agent body)`);
    for (const b of r.borderline) console.log(`  borderline ${b.agent} [${b.class}]: ${b.reason}`);
    show('note', r.notes);
    if (indepNote) console.log(`  note *: ${indepNote}`);
    if (r.fail.length) console.log(`\n${r.fail.length} finding(s).`);
    else if (r.cnm.length) console.log(`\nNothing failed, but ${r.cnm.length} item(s) could not be measured (could-not-measure): exit 2.`);
    else console.log('\nAll declared models and efforts match their work class.');
  }
  if (!opt.json) process.exitCode = r.exitCode;
}

/** `emberdoor models audit --diff <base>` (M68): eval-before-change for gated classes. */
function modelsDiff(opt, emit, cnm) {
  const cls = loadClasses(opt.classes);
  if (cls.error) return cnm(cls.error);
  const ev = loadEvals(opt.evals);
  if (ev.error) return cnm(ev.error);
  const agents = readAgentDirs(opt.agents.length ? opt.agents : defaultAgentDirs(ROOT));
  if (!agents.length) return cnm('no agent files found (looked in plugins/*/agents and .claude/agents; pass --agents <dir>)');
  const r = diffModels({ agents, classes: cls.classes, evals: ev.evals, base: opt.diff });
  const summary = `${r.changes.length} model/effort change(s) since ${opt.diff}; gated classes: ${ev.evals.gatedClasses.join(', ')}; ${r.fail.length} without a recorded eval`;
  if (opt.json) return emit(r.exitCode, summary, { FAIL: r.fail, CNM: r.cnm, note: r.notes }, r.cnm[0] && r.cnm[0].message);
  console.log(`Model diff vs ${opt.diff}: ${summary}`);
  for (const f of r.fail) console.log(`  FAIL ${f.agent}: ${f.message}`);
  for (const f of r.cnm) console.log(`  CNM  ${f.agent}: ${f.message}`);
  for (const f of r.notes) console.log(`  note ${f.agent}: ${f.message}`);
  if (!r.changes.length) console.log('  no declared model or effort changed.');
  process.exitCode = r.exitCode;
}

function memory([sub = 'index', ...args]) {
  if (sub === 'index') {
    const r = buildIndex(ROOT);
    console.log(`${r.listed}/${r.facts} facts listed, ~${r.tokens} tokens, ${r.dropped} omitted.`);
    return;
  }
  if (sub === 'search') {
    const hits = searchFacts(ROOT, args.join(' '), { limit: 10 });
    if (!hits.length) return console.log('No match.');
    for (const h of hits) console.log(visibleLine(`${h.id}  [${h.type}/${h.confidence}]  ${h.title}`));
    return;
  }
  if (sub === 'prune') {
    const today = new Date().toISOString().slice(0, 10);
    const all = listFacts(ROOT);
    const superseded = new Set(all.map((f) => f.supersedes).filter(Boolean));
    const expired = all.filter((f) => f.expires && f.expires < today);
    const dead = all.filter((f) => superseded.has(f.id));
    const noWhy = all.filter((f) => ['decision', 'risk'].includes(f.type) && !/\*\*Why:\*\*/.test(f.body || ''));
    const dupes = duplicateTitles(all);

    // The truncation footer and doctor's failing budget check both send the operator here,
    // and prune knew only about expired, superseded and malformed facts — none of which
    // shrink a healthy index. On a project with 400 valid facts it had nothing to say while
    // doctor reported 248 omitted. The facts outside the budget are the candidates.
    const idx = fs.existsSync(P.base) ? buildIndex(ROOT, { write: false }) : { dropped: 0, omitted: [], tokens: 0 };
    const cfg = config(ROOT);

    console.log('Prune candidates (nothing is deleted automatically):\n');
    report('expired', expired.map((f) => `${f.id} — expired ${f.expires}`));
    report('superseded', dead.map((f) => `${f.id} — superseded by a newer fact`));
    report('missing reasoning', noWhy.map((f) => `${f.id} — add a **Why:** line`));
    report('duplicate titles', dupes);
    if (idx.dropped) {
      report(`outside the ~${cfg.indexTokenBudget}-token index budget (${idx.dropped} facts, lowest priority first)`,
        idx.omitted.slice(0, 40).map((f) => `${f.id} · ${f.type} · ${f.title}`));
      if (idx.omitted.length > 40) console.log(`    ... and ${idx.omitted.length - 40} more`);
      console.log('\n  These are retrievable with `memory_search` but never reach the always-loaded index.');
      console.log('  Consolidate several into one fact, expire what no longer holds, or raise');
      console.log(`  \`indexTokenBudget\` in ${path.basename(P.base)}/config.json and pay for it every session.`);
    }
    console.log('\nRetire a fact by setting `expires`, not by deleting it: the history of a decision is part of its value.');
    return;
  }
  if (sub === 'candidates') {
    const list = listCandidates(ROOT);
    if (!list.length) return console.log('0 candidates pending.');
    const need = config(ROOT).learning.correctionSessions;
    const key = need ? keyStatus() : null;
    const blind = key?.reason;
    console.log(`${list.length} candidates pending (review with the memory-curator agent):`);
    list.forEach((c, i) => {
      const n = (c.sessions || []).length;
      const count = !need ? '' : mayBecomeRule(c.sentence) ? (blind ? '  [sessions not counted]' : `  [said in ${n} of ${need} sessions]`) : '  [reviewed only: a person decides]';
      console.log(`  ${i + 1}. ${c.at.slice(0, 10)}  ${c.sentence}${count}`);
    });
    if (blind) console.log(`\ncould-not-measure: ${blind}. No session counts until it is repaired.`);
    console.log(need
      ? `\nA preference of language, format, naming or tool ("always use pnpm") given in ${need} different sessions becomes a rule without a review (learning.correctionSessions; 0 switches this off).`
      : '\nNothing becomes a rule without a review (learning.correctionSessions is 0).');
    return;
  }
  console.error('Usage: emberdoor memory [index|search <query>|prune|candidates]');
  process.exitCode = 1;
}

/**
 * The plugins enabled for this project, or null if no settings file names one.
 *
 * Claude Code merges `enabledPlugins` across scopes — user, then project, then project-local
 * — and `/plugin install` records enablement in the USER file. Reading only the project's
 * settings.json meant that in a normal marketplace install nothing was ever scoped out, and
 * the figure below silently became "every plugin in the tree". Later scopes win, and a value
 * of `false` is a disable, not an absence.
 */
function enabledPluginNames() {
  return enabledPluginsIn({ root: ROOT, home: os.homedir() });
}

/**
 * Agent and skill `description:` lines are routing metadata: they sit in context for the
 * whole session, for every enabled plugin. Reporting a memory saving while omitting the
 * one cost Emberdoor itself adds made the headline percentage flattering by construction.
 * When the plugin tree cannot be located we say so rather than quietly reporting zero.
 */
function pluginSurface() {
  const enabled = enabledPluginNames();
  const surface = eagerSurface({ enabled });
  const found = new Set(surface.byPlugin.map((p) => p.plugin));
  // An enabled plugin of ours with no folder here was not measured, so it is not a zero.
  const missing = [...(enabled ?? [])].filter((name) => ownPlugin(name) !== null && !found.has(name)).sort();
  return { ...surface, scoped: Boolean(enabled), missing };
}

function tokens(args = []) {
  if (args.length) { process.exitCode = overheadCommand(args, { root: ROOT }); return; }
  const cfg = config(ROOT);
  const idx = fs.existsSync(P.index) ? fs.readFileSync(P.index, 'utf8') : '';
  const facts = activeFacts(ROOT);
  const factTokens = facts.reduce((n, f) => n + estimateTokens(`${f.title}\n${f.body}`), 0);
  const bbTokens = dirTokens(P.blackboard);
  const runbookTokens = listRunbooks(ROOT).reduce((n, b) => n + estimateTokens(fs.readFileSync(b.file, 'utf8')), 0);

  console.log('Emberdoor token accounting\n');
  console.log(`  memory index (always loaded)   ~${estimateTokens(idx)} tokens  (budget ${cfg.indexTokenBudget}) [estimated]`);
  console.log(`  facts, retrieved on demand     ~${factTokens} tokens across ${facts.length} facts [estimated]`);
  console.log(`  runbooks, retrieved on demand  ~${runbookTokens} tokens [estimated]`);
  console.log(`  blackboard artifacts           ~${bbTokens} tokens (never loaded wholesale) [estimated]`);
  const surface = pluginSurface();
  const unmeasured = surface.missing.length ? `could not measure ${surface.missing.join(', ')}: enabled, and no folder found` : '';
  const measured = surface.plugins > 0;
  if (!measured && (unmeasured || !surface.scoped)) {
    console.log(`  plugin surface (always loaded)  ${unmeasured || 'could not measure: no plugin folder found'}`);
  } else if (surface.scoped) {
    console.log(`  plugin surface (always loaded)  ${unmeasured ? 'at least ' : ''}~${surface.total} tokens — ${surface.agents} agent and ${surface.skills} skill descriptions across ${surface.plugins} enabled plugin${surface.plugins === 1 ? '' : 's'} [estimated]${unmeasured ? `; ${unmeasured}` : ''}`);
  } else {
    // Nothing in any settings scope names a plugin, so this is not a measurement of what
    // this project loads: it is what the whole tree would cost with every plugin enabled.
    console.log(`  plugin surface (upper bound)    ~${surface.total} tokens — ${surface.agents} agent and ${surface.skills} skill descriptions across all ${surface.plugins} plugins in the tree [estimated]`);
    console.log('                                 no settings file names an enabled plugin, so this is a ceiling, not a measurement');
  }
  console.log('');
  const eager = factTokens + runbookTokens + bbTokens;
  const lazy = estimateTokens(idx);
  console.log(`  eager loading would cost       ~${eager} tokens per session [estimated]`);
  console.log(`  index-first costs              ~${lazy} tokens per session [estimated]`);
  if (eager > 0) console.log(`  saving                         ~${Math.max(0, eager - lazy)} tokens per session (${Math.round((1 - lazy / Math.max(eager, 1)) * 100)}%) [estimated]`);
  if (surface.plugins > 0) {
    console.log(`\n  The saving above is about memory only. Emberdoor ${surface.scoped ? 'also adds' : 'would add at most'} ~${surface.total} tokens [estimated]`);
    console.log('  of plugin surface to every session; disable the verticals you are not using.');
  }
  console.log('\nEstimates use ~4 characters per token. For billed usage see /cost and /usage.');
  printMeasured();
}

/** Measured usage from `emberdoor usage ingest`, labelled apart from the estimates above. */
function printMeasured() {
  const s = summarizeUsage(readEvents(ROOT));
  console.log('\nMeasured usage (from OpenTelemetry metrics or transcripts you ingested)');
  if (!s.events) {
    printDoubtful();
    console.log('  none recorded, so every figure above is [estimated]. Collect real counts with the file exporter in');
    console.log('  docs/reference/token-accounting, then run: emberdoor usage ingest <file>');
    return;
  }
  const row = (name, t) => console.log(`  ${name.padEnd(30)} in ${t.input}  out ${t.output}  cache-read ${t.cacheRead}  cache-write ${t.cacheCreation}  cache-read ratio ${t.cacheReadRatio} [measured]`);
  row('total', s.total);
  for (const [title, group] of [['session', s.bySession], ['agent', s.byAgent], ['model', s.byModel], ['plugin', s.byPlugin], ['skill', s.bySkill], ['wave', s.byWave], ['workflow', s.byWorkflow]]) {
    for (const [k, t] of Object.entries(group)) row(`${title} ${k}`, t);
  }
  printDoubtful();
  console.log('  Cost: run the ai-spend-report aggregate script; with no pricing.json it prints <<UNPRICED>>.');
}

function printDoubtful() {
  const mark = rebuildMark(ROOT);
  if (mark) {
    console.log(mark.running ? `  Totals are incomplete: a rebuild is running (process ${mark.pid}).`
      : '  Totals are incomplete: a rebuild stopped part way. Run it again with the same files.');
  }
  if (!totalsMayBeHigh(ROOT)) return;
  console.log('  Totals may be too high: an earlier version recorded some of them, and could count a reply twice.');
  console.log('  To count again from the files: emberdoor usage ingest --rebuild <every file of the sessions>');
}

/** `usage ingest --rebuild <file>...`: exit 0 counted again, 2 nothing was touched. */
function usageRebuild(args, flag) {
  const files = args.filter((a, i) => !a.startsWith('--') && !['--wave', '--workflow'].includes(args[i - 1]));
  const refuse = (why) => { console.error(`could-not-measure: ${why}. Nothing was changed.`); process.exitCode = 2; };
  if (!files.length) return refuse('--rebuild needs the transcripts or exports to count again from');
  let r;
  try {
    r = rebuildUsage(ROOT, files.map((f) => path.resolve(f)),
      { wave: flag('--wave'), workflow: flag('--workflow'), acceptLoss: args.includes('--accept-loss') });
  } catch (err) {
    if (!isFsError(err)) throw err;
    return refuse(`cannot rebuild (${fsReason(err)})`);
  }
  if (r.refused) return refuse(r.refused);
  console.log(`Counted again: input ${r.after.input}, output ${r.after.output} (before: ${r.before.input}, ${r.before.output}).`);
  if (r.aside) console.log(`The earlier records are kept in ${r.aside}.`);
}

function usage(args) {
  const [sub, file, ...flags] = args;
  const flag = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
  if (sub === 'ingest' && args.includes('--rebuild')) return usageRebuild(args.slice(1), flag);
  if (sub !== 'ingest' || !file) {
    console.error('usage: emberdoor usage ingest <otlp-metrics.jsonl | transcript.jsonl> [--wave <name>] [--workflow <name>]\n       emberdoor usage ingest --rebuild <file>...');
    process.exit(1);
  }
  // Exit 2 is could-not-measure (issue #157, REQ-BENCH-E-006): a source that could not be read,
  // or that was read and holds nothing this command can count, recorded nothing. It used to
  // crash with a stack trace on the first and print "Recorded 0 usage event(s)", exit 0, on the
  // second. Nothing is created under .emberdoor/ before the source has been read.
  const cnm = (why) => { console.error(`could-not-measure: ${visibleLine(why)} Nothing was recorded.`); process.exitCode = 2; };
  const mark = rebuildMark(ROOT);
  if (mark?.running) return cnm(`a rebuild is running (process ${mark.pid}).`);
  let r;
  try {
    r = ingestUsageFile(ROOT, path.resolve(file), { wave: flag('--wave'), workflow: flag('--workflow') });
  } catch (err) {
    if (!isFsError(err)) throw err;
    return cnm(`cannot read ${file} (${fsReason(err)}).`);
  }
  if (r.format === 'unknown') {
    return cnm(`${file} is neither OTLP/JSON metrics (a top-level "resourceMetrics") nor a session transcript (JSON lines with a "type").`);
  }
  if (r.notCounted) return cnm(`${file}: ${r.notCounted}.`);
  if (r.duplicate) return console.log(`Already ingested (no new counts): ${r.format} source, nothing written.`);
  if (r.written === 0 && r.format === 'otel') {
    return cnm(`${file} is OTLP/JSON metrics but holds no claude_code.token.usage data point.`);
  }
  if (r.written === 0) {
    // A session stub is a legitimate transcript; it is still not a measurement.
    return console.log(`No usage records in ${visibleLine(file)} (a transcript with no assistant usage): nothing was measured, nothing written.`);
  }
  console.log(`Recorded ${r.written} usage event(s) from the ${r.format} source. Counts only; no prompt or tool content is read.`);
}

function runbooks() {
  const books = listRunbooks(ROOT);
  if (!books.length) return console.log('No runbooks. Create one with the `runbook` skill after any task worth repeating.');
  for (const b of books) console.log(`${visibleLine(b.slug).padEnd(28)} ${visibleLine(b.title)}${b.trigger ? `\n${' '.repeat(29)}trigger: ${visibleLine(b.trigger)}` : ''}`);
}

function validateCmd([schemaId, target]) {
  if (!schemaId || !target) {
    console.error('Usage: emberdoor validate <schema-id> <path-to-json>');
    process.exitCode = 2;
    return;
  }
  const loaded = loadSchema(schemaId, SCHEMA_DIR);
  if (!loaded) {
    console.error(`Unknown contract "${visibleLine(schemaId)}". Available: ${availableSchemas().join(', ')}`);
    process.exitCode = 2;
    return;
  }
  // Two different failures (issue #157). A file that could not be read was not measured: exit 2,
  // never 1, which would say "this artifact violates its contract" about a file nobody looked at.
  // A file that was read and is not JSON is a violation like any other: exit 1.
  let text;
  try {
    text = fs.readFileSync(target, 'utf8');
  } catch (err) {
    if (!isFsError(err)) throw err;
    console.error(`could-not-measure: cannot read ${visibleLine(target)} (${fsReason(err)}). Nothing was validated.`);
    process.exitCode = 2;
    return;
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    // Never the parser's own message: Node puts a piece of the file in it.
    console.error(`INVALID against ${schemaId}: ${visibleLine(target)} is not valid JSON`);
    process.exitCode = 1;
    return;
  }
  // The rules a contract carries beyond its schema (lib/contract-rules.mjs) are violations too.
  const errors = artifactProblems(schemaId, loaded, data);
  if (!errors.length) return console.log(`VALID against ${schemaId}`);
  console.error(`INVALID against ${schemaId}:`);
  for (const e of errors) console.error(`  - ${visibleLine(e)}`);
  process.exitCode = 1;
}

/** Whether a `.emberdoor/` governs this project: its own, or any governing one above it. */
function projectInitialised() {
  return fs.existsSync(P.base) || gatePolicy(ROOT) !== null;
}

/**
 * The profiles directory under the one rule of lib/profiles-dir.mjs, which the hooks follow too:
 * in an initialised project only the profiles shipped with this installation, because there no
 * caller chooses what a profile or a scale is (re-review of e42bd85, F1b; of f674d17, F1c; issue
 * #161). Outside one, EMBERDOOR_PROFILES_DIR pins the directory outright, exactly as
 * EMBERDOOR_PROJECT_DIR pins the root above, and ./profiles/ of the project is the last candidate.
 * `allowOverride: false` forces the shipped directory whatever the project is. When none exists the
 * first is returned, and the caller reports it.
 */
function profilesDir({ allowOverride = !projectInitialised() } = {}) {
  const dirs = profilesDirs({ initialised: !allowOverride, projectRoot: ROOT });
  return dirs.find((d) => fs.existsSync(d)) || dirs[0];
}

/**
 * Accept both the legacy array form and the record form Claude Code writes, and keep every
 * entry — including the ones set to `false`.
 *
 * Rebuilding the record from the truthy entries alone deleted every explicit `false`, which
 * is not a redundant entry: the runtime's plugin manifest carries `defaultEnabled`, and its
 * own description says "Explicit enabledPlugins values always win", so an absent key falls
 * back to the manifest while `false` is a deliberate off switch. Dropping it re-enabled a
 * plugin the user had turned off — the opposite of the set union the docs promise.
 */
function mergeEnabledPlugins(current, ids) {
  const kept = Array.isArray(current)
    ? Object.fromEntries(current.map((k) => [k, true]))
    : { ...(current || {}) };
  return { ...kept, ...Object.fromEntries(ids.map((id) => [id, true])) };
}

function profile(args) {
  let name; let scale; let statusLine = false;
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--scale') {
      scale = args[++i];
      if (!scale || scale.startsWith('--')) { console.error('--scale takes a scale id: run `emberdoor profile` to list them.'); process.exitCode = 1; return; }
    } else if (a.startsWith('--scale=')) scale = a.slice('--scale='.length);
    else if (a === '--statusline') statusLine = true;
    else if (a.startsWith('-')) { console.error(`unknown option ${visibleLine(a)}. usage: emberdoor profile [name] [--scale <id>] | --statusline`); process.exitCode = 1; return; }
    else if (name === undefined) name = a;
    else { console.error(`unexpected argument "${visibleLine(a)}". usage: emberdoor profile [name] [--scale <id>] | --statusline`); process.exitCode = 1; return; }
  }
  // Decided before anything is read or written (lib/profile-guard.mjs). Nothing that loosens is
  // applied, in any project, by anyone: no flag, terminal or variable changes that (F1c, F1d).
  // The loosening part is printed for a person to make in their editor. And a profile is never
  // applied to the home directory, to a settings.json that is the user's own, or to a directory
  // that is not a project (re-review of 03a6e37, F1d). Listing the profiles writes nothing.
  if (statusLine && (name || scale)) { console.error('--statusline is a step of its own: it changes one key and applies no profile. Run it alone.'); process.exitCode = 1; return; }
  const unsafe = name || statusLine ? unsafeProjectRoot(ROOT) : null;
  if (unsafe) {
    console.error(`Refusing \`emberdoor profile\`: ${unsafe}.`);
    console.error('Nothing was written. Run it from inside the repository you want to configure.');
    process.exitCode = 1;
    return;
  }
  if (statusLine) { process.exitCode = addStatusLine(ROOT); return; }
  // Existing means any governing .emberdoor/, not only this root's own. It decides only whether a
  // caller may choose the profiles directory: in an initialised project, never.
  const existing = projectInitialised();
  const dir = profilesDir({ allowOverride: !existing });
  if (profilesOverrideIgnored({ initialised: existing })) {
    console.error('EMBERDOOR_PROFILES_DIR is ignored in an initialised project; using the profiles shipped with Emberdoor.');
  }
  // This guard used to sit inside the no-argument branch, so with no profiles directory
  // `emberdoor profile startup-mvp` answered `No profile "startup-mvp".` — which names neither
  // the real cause (there is no profiles directory at all) nor anything the user could run
  // next. Checking it before the split means both spellings of the command say the same true
  // thing.
  if (!fs.existsSync(dir)) {
    console.error('No profiles directory found next to this installation.');
    console.error(existing
      ? 'Profiles ship inside the emberdoor-core plugin, so this copy is incomplete: reinstall it.'
      : 'Profiles ship inside the emberdoor-core plugin, so this copy is incomplete: reinstall it, or copy a profile JSON into ./profiles/.');
    process.exitCode = 1;
    return;
  }
  if (!name) {
    console.log('Available profiles:\n');
    for (const f of fs.readdirSync(dir).filter(isContextProfileFile)) {
      // One unreadable file in profiles/ used to take the whole listing down with a raw
      // SyntaxError, and the message above invites users to drop their own JSON in here.
      const p = readJson(path.join(dir, f));
      if (!p || typeof p !== 'object') { console.log(`  ${f.replace(/\.json$/, '').padEnd(26)} (not valid JSON — skipped)`); continue; }
      console.log(`  ${visibleLine(p.id || f.replace(/\.json$/, '')).padEnd(26)} ${visibleLine(p.description || '')}`);
    }
    console.log('\nApply one with: emberdoor profile <id>');
    const sc = loadScales(path.join(dir, SCALES_FILENAME));
    if (sc.scales) console.log(`Add a scale with: emberdoor profile <id> --scale ${sc.scales.order.join('|')}`);
    for (const line of notInstalledLines(notInstalled({ root: ROOT }))) console.log(line);
    return;
  }
  // A profile id names a file in the profiles directory and nothing else. Interpolating the
  // argument straight into a path let `emberdoor profile ../../something` read and apply an
  // arbitrary JSON file from disk, and crash on it.
  if (!/^[a-z][a-z0-9-]*$/.test(name)) {
    console.error(`"${visibleLine(name)}" is not a profile id. Ids are lowercase words separated by hyphens; run \`emberdoor profile\` to list them.`);
    process.exitCode = 1;
    return;
  }
  if (!isContextProfileFile(`${name}.json`)) {
    console.error(`"${name}" is not a context profile: ${SCALES_FILENAME} holds the scale axis. Use \`emberdoor profile <id> --scale <scale>\`.`);
    process.exitCode = 1;
    return;
  }
  const file = path.join(dir, `${name}.json`);
  if (!fs.existsSync(file)) {
    // Every sibling error in this file names a recovery — the id-format rejection points at
    // `emberdoor profile`, the unknown-contract error lists the schemas — and this one did not.
    // The names come from the filenames rather than each profile's `id` field, because the
    // lookup above is by filename: an id that disagrees with its filename is not something
    // the user could type here.
    const available = fs.readdirSync(dir).filter(isContextProfileFile).map((f) => f.replace(/\.json$/, ''));
    console.error(`No profile "${visibleLine(name)}".${available.length ? ` Available: ${available.sort().join(', ')}` : ' The profiles directory is empty.'}`);
    process.exitCode = 1;
    return;
  }
  const prof = readJson(file);
  if (!prof || typeof prof !== 'object' || Array.isArray(prof)) {
    console.error(`Profile "${name}" is not a JSON object: ${file}`);
    process.exitCode = 1;
    return;
  }
  if (!Array.isArray(prof.plugins) || !prof.plugins.every((p) => typeof p === 'string')) {
    console.error(`Profile "${name}" declares no "plugins" array, so there is nothing to apply: ${file}`);
    process.exitCode = 1;
    return;
  }
  prof.id = typeof prof.id === 'string' ? prof.id : name;

  // The scale is validated before anything is written, so a typo leaves no half-applied profile.
  let scaleDef = null;
  let scales = null;
  if (scale !== undefined) {
    const sc = loadScales(path.join(dir, SCALES_FILENAME));
    if (sc.error) {
      console.error(`Cannot apply --scale: ${sc.error}`);
      process.exitCode = 1;
      return;
    }
    scales = sc.scales;
    if (!scales.order.includes(scale)) {
      console.error(`"${scale}" is not a scale. Scales: ${scales.order.join(', ')}.`);
      process.exitCode = 1;
      return;
    }
    scaleDef = scales.scales[scale];
  }
  const plugins = [...new Set([...prof.plugins, ...(scaleDef ? scaleDef.plugins : [])])];
  const settingsPath = path.join(ROOT, '.claude', 'settings.json');
  // Before the first write, so a refusal leaves no half-applied profile.
  for (const f of [settingsPath, P.config]) checkWritable(ROOT, f);

  // `readJson() || {}` treated "the file is not valid JSON" as "there is no file", and the write
  // below then replaced the user's settings with a profile-only object — silently discarding
  // hooks, statusLine, env, model and every permission rule, while the docs promise the file is
  // "merged, never replaced". A file we cannot read is a file we must not overwrite. Claude Code
  // itself rejects a settings file with a trailing comma, so this is a state users really reach.
  // The same holds for config.json. settings.local.json is only asked what to tell this person.
  const localPath = path.join(ROOT, '.claude', 'settings.local.json');
  for (const file of [settingsPath, localPath, P.config].filter((f) => fs.existsSync(f))) {
    const parsed = readJson(file);
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) continue;
    console.error(`Refusing to apply a profile: ${file} is not a JSON object.`);
    console.error(file === localPath
      ? 'It may say which plugins you switched off. Nothing was written. Fix the file, then re-run.'
      : 'Applying the profile now would replace its contents. Nothing was written. Fix the file, then re-run.');
    process.exitCode = 1;
    return;
  }
  const current = readJson(settingsPath) ?? {};

  // An id is found only under the name the marketplace has on this computer (lib/marketplace.mjs).
  let marketplace;
  try { marketplace = marketplaceInUse({ plugin: 'emberdoor-core' }); } catch (err) {
    if (!(err instanceof MarketplaceUnknown)) throw err;
    console.error(`could-not-measure: ${err.message}. The name of the marketplace on this computer is not known, so nothing was written.`);
    process.exitCode = 2;
    return;
  }

  // `emberdoor profile` is documented as the safe one-command way to configure a project, so
  // it must not quietly relax the project's permission posture. mergePermissions refuses to
  // loosen defaultMode and reports every rule it added; printing is the caller's job.
  // Loosening parts always wait for a person (lib/profile-guard.mjs).
  const guardedPerms = guardPermissions(prof.permissions, current.permissions);
  const { permissions, notices } = mergePermissions(current.permissions || {}, guardedPerms.permissions);

  const { ids, off } = pluginIdsToAdd(plugins, marketplace.names, current.enabledPlugins);
  const person = offForPerson(plugins.filter((p) => !off.includes(p)), marketplace.names, readJson(localPath)?.enabledPlugins, userPlugins());
  const merged = {
    ...current,
    extraKnownMarketplaces: declareMarketplace(current.extraKnownMarketplaces, marketplace),
    // Claude Code stores enabledPlugins as a record {"<plugin>@<marketplace>": bool}.
    // Spreading that object into an array threw "is not iterable" on every project
    // that already had plugins enabled — which is every real project.
    enabledPlugins: mergeEnabledPlugins(current.enabledPlugins, ids),
    permissions,
  };
  safeWrite(ROOT, settingsPath, JSON.stringify(merged, null, 2) + '\n');

  ensureDirs(ROOT);
  // A scale writes `scale` and nothing else into config.json: it never changes enforcement,
  // verifyOnStop or any other gate's own flag (fact-0009). Without --scale, an existing scale stays.
  // A lower scale drops rules such as the distinct approver: ranked with the scales matrix of
  // the shipped profiles (never a caller's), whether it comes from --scale or the profile.
  const rankScales = loadScales(path.join(profilesDir({ allowOverride: false }), SCALES_FILENAME)).scales;
  const wanted = { ...profileConfig(prof),...(scale !== undefined ? { scale } : {}) };
  // What this file says, not config(): with two state folders that is a merge of both files.
  const currentCfg = readConfig(ROOT).config;
  const guardedCfg = guardConfig(currentCfg, wanted, { protectedDefault: DEFAULT_PROTECTED_PATHS, scaleOrder: rankScales ? rankScales.order : null,
  });
  const cfg = guardedCfg.config;
  safeWrite(ROOT, P.config, JSON.stringify(cfg, null, 2) + '\n');

  console.log(`Applied profile "${prof.id}".`);
  console.log(`  plugins:  ${plugins.join(', ')}`);
  for (const line of [...marketplaceLines(marketplace), ...offLines(off, person)]) console.log(`  ${line}`);
  console.log(`  settings: ${path.relative(ROOT, settingsPath)}`);
  for (const line of notices) console.log(`  ${line}`);
  console.log(`  config:   ${path.relative(ROOT, P.config)} (enforcement: ${cfg.enforcement})`);
  const withheld = [...guardedCfg.withheld, ...guardedPerms.withheld];
  if (withheld.length) printWithheld(withheld, withheldEdits({
    applied: cfg, wanted, current: currentCfg, perms: prof.permissions, currentPerms: permissions,
  }), settingsPath);
  if (scales) {
    console.log(`  scale:    ${scale}${scaleDef.plugins.length ? ` (adds ${scaleDef.plugins.join(', ')})` : ''}`);
    for (const d of describeDimensions(scales, scale)) console.log(`    ${d.label.padEnd(16)} ${d.summary}${d.status === 'resolved' ? '' : ' [enforced]'}`);
  } else if (cfg.scale) {
    console.log(`  scale:    ${cfg.scale} (kept from config.json)`);
  }

  // A profile carries advice the CLI used to silently drop. A recommendation nobody is told
  // about is the same as no recommendation.
  if (prof.recommendedMcpServers?.length) {
    console.log(`\nRecommended MCP servers: ${prof.recommendedMcpServers.join(', ')}`);
    console.log('  Emberdoor configures its own server; the rest are yours to add.');
  }
  if (prof.jurisdictionPacks?.length) {
    console.log(`\nJurisdiction packs in scope: ${prof.jurisdictionPacks.join(', ')}`);
  }
  if (prof.notes?.length) {
    console.log('\nNotes (they describe the whole profile, including anything listed under Not applied):');
    for (const n of prof.notes) console.log(`  - ${n}`);
  }
  const absent = notInstalledLines(notInstalled({ root: ROOT }));
  if (absent.length) console.log(`\n${absent.join('\n')}`);
  console.log('\nRestart Claude Code, or run /reload-plugins, for the change to take effect.');
}

/** The Emberdoor gates still on for `root`, one line per governing config.json; [] when all are off. */
function gatesStillArmed(root) {
  const policy = gatePolicy(root);
  if (!policy) return [];
  const lines = [];
  for (const dir of policy.chain) {
    const c = config(dir);
    const file = toPosix(path.relative(root, paths(dir).config) || paths(dir).config);
    if (c.enforcement !== 'off') lines.push(`${file}: enforcement is "${c.enforcement}"${fs.existsSync(paths(dir).config) ? '' : ' (the default: the file does not exist)'}`);
    if (c.lateralStrike !== undefined && c.lateralStrike !== 'off') lines.push(`${file}: lateralStrike is "${c.lateralStrike}"`);
  }
  return lines;
}

/**
 * What a profile would loosen in an initialised project, as the exact JSON to put in each file.
 * Nothing here is written: the person makes the edit in their editor, where a Write to
 * config.json is always asked (guard-write) and settings.json is their own file.
 */
function printWithheld(withheld, edits, settingsPath) {
  console.log('  Not applied: `emberdoor profile` never lowers a gate or widens permissions, in any project,');
  console.log('  whoever runs it:');
  for (const line of withheld) console.log(`    - ${line}`);
  const show = (file, obj) => {
    if (!Object.keys(obj).length) return;
    console.log(`  To apply them, set these top-level keys in ${file} yourself, in your editor:`);
    for (const line of JSON.stringify(obj, null, 2).split('\n')) console.log(`    ${line}`);
  };
  show(path.relative(ROOT, P.config), edits.config);
  show(path.relative(ROOT, settingsPath), edits.settings);
}

/**
 * `emberdoor uninstall` and `emberdoor repair`: act on the files `scripts/install.mjs` recorded in
 * .emberdoor/install-state.json, and on nothing else. Dry run unless --apply is given.
 * Exit codes follow the check convention: 0 clean, 1 findings (drift, damage, unsafe record),
 * 2 could not measure (no readable record).
 */
function installRecord(action) {
  const flags = rest.filter((a) => a.startsWith('--'));
  const unknown = flags.filter((f) => f !== '--apply' && f !== '--dry-run');
  if (unknown.length || (flags.includes('--apply') && flags.includes('--dry-run'))) {
    console.error(`emberdoor ${action} takes --dry-run (default) or --apply, not both${unknown.length ? `; unknown: ${visibleLine(unknown.join(' '))}` : ''}.`);
    process.exit(1);
  }
  const apply = flags.includes('--apply');
  // `uninstall --apply` removes .emberdoor/ and the Emberdoor plugins from settings: every gate goes
  // silent. No flag or terminal can vouch for a person (F1c), so it runs only once the gates are
  // already off: every governing config.json at `enforcement: "off"` and no `lateralStrike`
  // armed (strike-check ignores enforcement, fact-0009). Setting that is an edit to config.json,
  // which guard-write always asks about, so the person has already said yes once.
  const armed = apply && action === 'uninstall' ? gatesStillArmed(ROOT) : [];
  if (armed.length) {
    console.error('Refusing `emberdoor uninstall --apply`: it would switch off Emberdoor gates that are still on:');
    for (const line of armed) console.error(`  - ${line}`);
    console.error('Set "enforcement": "off" (and "lateralStrike": "off") in each of those config.json files yourself,');
    console.error('in your editor, then run `emberdoor uninstall --apply` again. `emberdoor uninstall` alone shows what it would remove.');
    process.exit(1);
  }

  // Before the install record is asked for: a plugin installed from Claude Code has none, and still has this.
  const officeKept = action === 'uninstall' ? removeOfficeRecords({ apply }) : 0;

  const read = readState(ROOT);
  if (read.error) {
    console.error(read.error === 'absent'
      ? `No install record at ${recordRel(ROOT)}: nothing to ${action}. Emberdoor cannot tell which files it wrote; none were touched.`
      : `Install record ${recordRel(ROOT)} is unreadable (${read.detail}); none were touched.`);
    process.exit(2);
  }
  const { state } = read;
  const results = inspectAll(ROOT, state);
  const by = (status) => results.filter((r) => r.status === status);
  const label = (r) => r.entry?.path ?? String(r.entry?.path);

  console.log(`Emberdoor ${action} (${apply ? 'apply' : 'dry run: nothing is changed; pass --apply to act'}), ${state.files.length} recorded file(s), mode ${state.mode}`);
  for (const r of by('unsafe')) console.log(`  unsafe ${JSON.stringify(r.entry?.path)}${r.detail ? ` (${r.detail})` : ''}`);
  // Only uninstall edits settings.json and .mcp.json; a symlinked one is no finding for repair.
  const unsafeShared = action === 'uninstall' ? unsafeSharedFiles(ROOT) : [];
  for (const u of unsafeShared) console.log(`  unsafe ${u.path} (${u.reason}): left untouched`);
  let findings = by('unsafe').length + unsafeShared.length + officeKept;

  if (action === 'uninstall') {
    const removable = results.filter((r) => r.status === 'ok' && !r.entry.preexisting);
    for (const r of removable) console.log(`  remove ${label(r)}`);
    for (const r of results.filter((x) => x.status === 'ok' && x.entry.preexisting)) console.log(`  keep ${label(r)}`);
    for (const r of by('missing')) console.log(`  missing ${label(r)}`);
    for (const r of by('drift')) console.log(`  drift ${label(r)}`);
    findings += by('drift').length;
    const merges = revertMerges(ROOT, state, false);
    for (const m of merges) console.log(`  edit ${m}`);
    if (by('drift').length) console.log('  note: drift means modified since install, so kept; review it and delete it yourself.');
    if (by('ok').some((r) => r.entry.preexisting)) console.log('  note: keep means the file existed before the install, so it is never removed.');
    console.log('Left in place:');
    for (const l of leftInPlace(state, path.basename(P.base))) console.log(`  - ${l}`);

    if (apply) {
      const claude = path.join(ROOT, '.claude');
      const skipped = [];
      for (const r of removable) {
        // Re-inspect immediately before deleting: the check above is not the act.
        const now = inspectFile(ROOT, r.entry);
        if (now.status !== 'ok') {
          console.log(`  skipped ${label(r)}: ${now.status} on re-check, kept`);
          skipped.push(r.entry);
          continue;
        }
        fs.rmSync(now.full, { force: true });
        pruneEmptyDirs(path.dirname(now.full), claude);
      }
      findings += skipped.length;
      revertMerges(ROOT, state, true);
      // Refused (unsafe) entries stay recorded too, so a later uninstall can still remove them.
      const remaining = [...by('unsafe').map((r) => r.entry), ...by('drift').map((r) => r.entry), ...skipped];
      const recordFile = read.file;
      if (!confined(ROOT, recordFile).ok) {
        console.log(`  unsafe ${toPosix(path.relative(ROOT, recordFile))}: the record is no longer a plain file inside the project, left untouched`);
        findings += 1;
      } else if (remaining.length) {
        safeWrite(ROOT, recordFile, JSON.stringify({ ...state, files: remaining, merged: {} }, null, 2) + '\n');
        console.log(`Record kept: ${remaining.length} file(s) remain.`);
      } else {
        fs.rmSync(recordFile, { force: true });
        console.log('Uninstalled. The install record was removed.');
      }
    }
  } else {
    let restored = 0;
    let stuck = 0;
    for (const r of by('missing')) {
      const src = sourceFor(r.entry);
      const usable = src && sha256(fs.readFileSync(src)) === r.entry.sha256;
      if (!usable) {
        console.log(`  unrestorable ${label(r)}`);
        stuck += 1;
        continue;
      }
      if (apply && !restoreOne(src, r.entry)) {
        console.log(`  unrestorable ${label(r)}: refused on re-check`);
        stuck += 1;
        continue;
      }
      console.log(`  restore ${label(r)}`);
      restored += 1;
    }
    for (const r of by('drift')) console.log(`  drift ${label(r)}`);
    if (by('drift').length) console.log('  note: drift means modified since install; repair never overwrites it. Delete it and repair again to reset it.');
    if (stuck) console.log('  note: unrestorable means the source file is gone or changed since install, or the path is no longer safe; re-run scripts/install.mjs.');
    findings += by('drift').length + stuck + (apply ? 0 : restored);
    if (!by('missing').length && !by('drift').length && !by('unsafe').length) console.log('  Install matches its record.');
    else if (apply) console.log(`Restored ${restored} file(s).`);
  }
  process.exit(findings ? 1 : 0);
}

/**
 * Copy one verified source back into place. Directories are created one component at a time
 * without following symlinks, the target is re-inspected after that, and the copy refuses to
 * replace anything that appeared in between (COPYFILE_EXCL). Returns false when refused.
 */
function restoreOne(src, entry) {
  const before = inspectFile(ROOT, entry);
  if (before.status !== 'missing') return false;
  try {
    mkdirConfined(ROOT, path.dirname(before.full));
    const now = inspectFile(ROOT, entry);
    if (now.status !== 'missing') return false;
    fs.copyFileSync(src, now.full, fs.constants.COPYFILE_EXCL);
    return true;
  } catch {
    return false;
  }
}

function help() {
  console.log(`emberdoor — Emberdoor for Claude Code

  emberdoor init                  create or repair .emberdoor state in this project
  emberdoor doctor                check state, memory, runbooks, artifacts, hook integrity,
                                MCP health and coexistence (exit 0 ok, 1 failed, 2 could-not-measure);
                                --security runs \`emberdoor scan\`, with the same options and result;
                                --verify-release compares the hook files with the attested list of
                                the release (needs gh and the network; exit 0 the same, 1 not, 2 no anchor)
  emberdoor memory index          rebuild the memory index
  emberdoor memory search <q>     search stored facts
  emberdoor memory candidates     list pending correction candidates (not memory)
  emberdoor memory prune          list expired, superseded and malformed facts, and the
                                facts that fall outside the index token budget
  emberdoor tokens                report what this project's memory costs per session, each figure
                                labelled estimated or measured
  emberdoor tokens --budget       what Emberdoor itself adds to a session and to a prompt, against the ceilings of
                                overheadBudget (exit 0 within, 1 over, 2 could-not-measure) [--enabled] [--json]
  emberdoor usage ingest <file>   record measured token counts from OTLP metrics or a transcript [--wave n] [--workflow n]
  emberdoor connectors credentials [path]
                                  fail on a .p8 file or a JSON private_key field
  emberdoor models audit          check every agent's declared model and effort against the model
                                registry and its work class (exit 0 clean, 1 findings, 2 could-not-measure)
                                [--agents <dir>]... [--registry <file>] [--classes <file>] [--scales <file>]
                                [--today YYYY-MM-DD] [--json]
  emberdoor records check         say where the chained records (actions, decisions, approvals, named files) no longer match [seal|anchor|sign]
  emberdoor gates report          count blocked, escalated and overridden gate events per built-in gate id
  emberdoor bench hooks [--n 50] [--out f [--force]]  time every hook, print p50/p95/max (measured and published, no budget)
  emberdoor bench compare <a> <b>   exit 1 when a hook's p95 grew past the threshold (local tool, not a CI gate)
  emberdoor bench noise <runs...>   spread across runs of the same code; rejects a tighter --threshold
  emberdoor gates corpus          run the benign corpus through the gates: false-block rate per gate, with its denominator
  emberdoor gates report --labels <file> [--labels <file2>]
                                precision per gate with Wilson intervals from human labels; kappa with two labellers
                                from the local metrics log: counts and ids only, nothing is transmitted
                                (exit 0 measured, 2 could-not-measure) [--json]
  emberdoor transcript stats <file>     measure a session transcript before reading it: counts and line numbers, <= 2000 characters
  emberdoor transcript slice <file> <from> [<to>]
                                print the text of up to 50 records, redacted (some credentials may
                                still print) and bounded by diagnose.maxFieldChars
  emberdoor transcript diagnose <file> [--excerpts] [--json] [--out <file>]
                                cited diagnosis of one session (review.v1 with --json), local only: no transcript
                                text unless --excerpts, where some credentials may still print;
                                --out needs "diagnose": { "export": true } (exit 0 produced, 2 could-not-measure)
  emberdoor statusline            one line for the statusLine of Claude Code; 'profile --statusline' adds it to a project
  emberdoor notify                tell me when an agent asked me and went quiet (needs emberdoor-office); --check looks at the notifier
  emberdoor delivery check        what is configured and missing on the way to production, from .emberdoor/delivery.json
                                (plugin emberdoor-delivery, incubating; exit 0 complete, 1 something to fix, 2 could-not-measure)
                                [--online] asks your forge with your read-only token [--json]
  emberdoor delivery read         what your platform shows now, writing nothing; also status, why, verify-ledger, reconcile and help
  emberdoor graph impact|importers <file>   what a change touches, or what imports a file, with the line behind each
                                edge (plugin emberdoor-graph, incubating; 'graph help' lists the rest;
                                exit 0 answered, 1 no match or stale, 2 could-not-measure)
  emberdoor packs [list]          every pack the kernel loader reads from enabled plugins
  emberdoor packs show <ref>      one resolved pack as JSON [--profile <file>] [--control <id>]
  emberdoor packs check <ref>     run its checks[] into check-result.v1 (exit 0 clean, 1 failed,
                                2 could-not-measure) [--control <id>] [--plugins-dir <dir>]
  emberdoor register list        every register the enabled plugins describe, and which this project keeps
  emberdoor register show|example <id>   its fields and rules, or a starting file [--csv]
  emberdoor register check [id]   check the rows a project keeps (exit 0 every rule holds, 1 findings,
                                2 could-not-measure) [--file <path>] [--on YYYY-MM-DD] [--json]
  emberdoor notice check <file>   find phrases only a professional may write, and missing notices
                                [--acts <id>,...]; 'stamp' adds the notices, 'list' names the acts
  emberdoor decisions             what waits for you (exit 0 nothing, 1 something, 2 could-not-measure) [--json]
  emberdoor decide <id>           record your own answer; refused where there is no terminal
                                --choose <answer> --by "Your Name" [--reason "..."] [--expires YYYY-MM-DD]
  emberdoor signoff check [file]  was each document put forward signed by a person, as it is now?
  emberdoor departments           the departments, and which are on in this project [--json]
  emberdoor document check <file> what a Word, Excel or PowerPoint file leaves behind for its reader
                                (exit 0 nothing found, review it; 1 found; 2 could-not-measure)
  emberdoor eol check            is each version this project declares still supported, and until when
                                [--root <dir>] [--only a,b] [--exclude dir,dir] [--json]
  emberdoor eol query <p> <v>     the same for one product and version, for example: node 22
  emberdoor eol list              the products it knows, their source and the day it was read
                                (exit 0 supported, 1 out of support, 2 could-not-measure)
  emberdoor inventory build       one entry for every file git knows, with modules, entry points and the NAMES
                                of environment variables; --budget <tokens> makes a reading list of files git
                                tracks (exit 0 everything was read, 2 something could not be read whole)
  emberdoor inventory status [--all]  is the inventory still true (exit 0 no file git can compare changed, 1 a file
                                changed, 2 no change found, and no git, none usable or not complete)
  emberdoor inventory show [modules|interfaces|env|reading|files|ignored]   what was found [--json]
  emberdoor inventory read [status|next|done <path>]   continue a reading pass over the reading list
  emberdoor inventory history [--json]   what the git history says, with no author, message or diff
  emberdoor platform status | places      what version each configured platform is at, and where it is stated
  emberdoor platform delta <id> | check <record> <classes> | statements <file>   the entries of an update, checked
  emberdoor impact check <manifest>   did every file a change-impact.v1 manifest lists change on this branch, or
                                carry a waiver (exit 0 yes, 1 one did not, 2 could-not-measure)
                                [--base <branch or commit>] [--on YYYY-MM-DD]
  emberdoor impact links [<event>]    which departments a change touches: a price, a market, a policy
  emberdoor stacks [list]         the stacks this repository uses, the files that show it, the pack for each
  emberdoor stacks show <pack>    what a stack pack runs here, and what it leaves to a reader
  emberdoor stacks check [<pack>] run it with the project's own tools; nothing is downloaded (exit 0 clean,
                                1 findings, 2 could-not-measure) [--at <dir>] [--timeout seconds] [--json]
  emberdoor scan                 what the agent configuration lets code do, read offline; --path <dir> for a
                                repository or plugin not yet installed (exit 0 no known pattern found,
                                1 findings, 2 could-not-measure)
  emberdoor runbooks              list available runbooks
  emberdoor validate <id> <file>  validate a JSON artifact against a contract
  emberdoor profile [name]        list or apply a project profile
                                [--scale solo|sme|enterprise] sets the scale axis (profiles/scales.json)
                                [--statusline] alone: shows, then adds the Emberdoor status line to this project's settings
  emberdoor uninstall [--apply]   remove the files install.mjs recorded (dry run unless --apply; --apply only once every gate is off)
  emberdoor repair [--apply]      restore deleted recorded files; modified ones are reported as drift
  emberdoor migrate [--apply]     bring deny and ask rules and local install entries written under a former name
                                or checkout path to the present one, and list the rest (preview unless --apply)

Project root: ${ROOT}`);
}

/* ------------------------------------------------------------------ scales */

/**
 * doctor lines for the scale axis (M16) and the scale-profile model policy (M68): the active
 * scale and what it drives, the ledger a scale makes mandatory, the adversarial class (always
 * shown) and every model override in effect with the scale that set it.
 */
function scaleChecks(cfg) {
  const out = [];
  const push = (status, label, detail = '') => out.push({ status, label, detail });
  const sc = loadScales(path.join(profilesDir(), SCALES_FILENAME));
  if (sc.error) {
    if (sc.missing && !cfg.scale) push('note', `scale: not set, and no ${SCALES_FILENAME} found beside the profiles`);
    else push('cnm', `scale${cfg.scale ? ` "${cfg.scale}"` : ''}: could not read the scale matrix`, sc.error);
    return out;
  }
  const scales = sc.scales;
  const r = resolveScale(scales, cfg.scale);
  const t2 = tier2Requirements(scales, r.id);
  const dims = describeDimensions(scales, r.id);
  const enforced = dims.filter((d) => d.status === 'enforced').map((d) => d.name);
  const detail = [
    ...dims.map((d) => `${d.label}: ${d.summary}`),
    `Tier 2: confirmation ${t2.confirm ? 'required' : 'not required'}; ledger row ${t2.ledger}; distinct approver ${t2.distinctApprover ? 'required' : 'not required'}. Confirmation and the distinct approver are enforced by hooks/connector-gate.mjs on every mcp__ call it classifies Tier 2 (M17); the approver is an attestation in .emberdoor/approvals.json.`,
  ].join('\n');
  if (r.source === 'fail-closed') push('fail', r.issue, detail);
  else if (r.source === 'default') push('note', `scale: not set; resolves to "${r.id}" (run \`emberdoor profile <id> --scale ${scales.order.join('|')}\`)`);
  else push('ok', `scale: ${r.id} (set in config.json); ${dims.length} of ${dims.length} dimensions resolved, enforced today: ${enforced.join(', ') || 'none'}`, detail);

  if (t2.ledger === 'mandatory') {
    const label = `scale ${r.id} requires an action-ledger row`;
    const enabled = enabledPluginNames();
    if (cfg.enforcement === 'off') push('fail', `${label}, but enforcement is "off", which switches the ledger off`);
    else if (cfg.business && cfg.business.actionLedger === false) push('fail', `${label}, but business.actionLedger is false in config.json`);
    else if (enabled === null) push('cnm', `${label}; could not tell whether emberdoor-business is enabled (no settings file names a plugin)`);
    else if (!enabled.has('emberdoor-business')) push('fail', `${label}, but emberdoor-business, which writes it, is not enabled`, `run \`emberdoor profile <id> --scale ${r.id}\` or enable emberdoor-business@emberdoor`);
    else push('ok', `${label}: emberdoor-business is enabled and business.actionLedger is not false`);
  }

  const reg = loadRegistry(REGISTRY_FILE, isoToday());
  const cls = loadClasses(CLASSES_FILE);
  if (reg.error || cls.error) {
    push('cnm', 'model overrides: could not read the model registry or the work classes', reg.error || cls.error);
    return out;
  }
  const adv = cls.classes.classes[ADVERSARIAL_CLASS];
  push(adv ? 'ok' : 'cnm', adv
    ? `${ADVERSARIAL_CLASS}: ${adv.model}/${adv.effort}; no scale override can change it`
    : `${ADVERSARIAL_CLASS}: no such class in agent-classes.json`);
  const mo = modelOverrides(scales, r.id, { registry: reg.registry, classes: cls.classes });
  for (const v of mo.violations) push('fail', `scale override rejected and not applied: ${v.message}`);
  for (const o of mo.overrides) {
    push('note', `model override (declarative) ${o.class}: ${o.from} -> ${o.to}, set by scale profile "${o.scale}"`,
      `why: ${o.why}\nno agent file or setting is rewritten; models audit checks the entry`);
  }
  return out;
}

/** The scales.json check of `emberdoor models audit` (M68): no override may touch the adversarial class. */
function auditScales(explicit, registry, classes) {
  const file = explicit || path.join(profilesDir(), SCALES_FILENAME);
  const res = { fail: [], cnm: [], notes: [], summary: '' };
  const sc = loadScales(file);
  if (sc.error) {
    if (sc.missing && !explicit) {
      res.summary = `${SCALES_FILENAME}: not found beside the profiles; no scale override can be in effect`;
    } else {
      res.cnm.push({ agent: SCALES_FILENAME, rule: 'scales-unreadable', message: sc.error });
      res.summary = `${SCALES_FILENAME}: could not be read`;
    }
    return res;
  }
  let count = 0;
  for (const id of sc.scales.order) {
    const mo = modelOverrides(sc.scales, id, { registry, classes });
    for (const v of mo.violations) res.fail.push({ agent: `${SCALES_FILENAME}:${id}`, rule: v.rule, message: v.message });
    for (const o of mo.overrides) {
      count += 1;
      res.notes.push({ agent: `${SCALES_FILENAME}:${id}`, rule: 'scale-override', message: `${o.class} ${o.from} -> ${o.to} (declarative): ${o.why}` });
    }
  }
  res.summary = `${SCALES_FILENAME}: ${sc.scales.order.length} scale(s), ${count} model override(s)`;
  return res;
}

/* ----------------------------------------------------------------- helpers */

/** The text of a regular file, or null; a link is not followed. */
function readRegular(file) {
  try { return fs.lstatSync(file).isFile() ? fs.readFileSync(file, 'utf8') : null; } catch { return null; }
}
function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}
/** A Node file-system error (ENOENT, EISDIR, EACCES, ...), as opposed to a defect in this file. */
function isFsError(err) {
  return Boolean(err) && typeof err.code === 'string' && typeof err.syscall === 'string';
}
/** "ENOENT: no such file or directory", without the path Node appends: the caller names it. */
function fsReason(err) {
  return String(err.message || err.code).split(',')[0];
}
function availableSchemas() {
  if (!fs.existsSync(SCHEMA_DIR)) return [];
  return fs.readdirSync(SCHEMA_DIR).filter((f) => f.endsWith('.schema.json')).map((f) => f.replace('.schema.json', ''));
}
function duplicateTitles(facts) {
  const seen = new Map();
  const dupes = [];
  for (const f of facts) {
    const key = String(f.title || '').toLowerCase().trim();
    if (seen.has(key)) dupes.push(`${seen.get(key)} / ${f.id}`);
    else seen.set(key, f.id);
  }
  return dupes;
}
function scanBlackboard() {
  const out = { checked: 0, bad: [], unchecked: [] };
  if (!realInside(ROOT, P.blackboard)) return out; // missing, or a link that has its own line
  for (const entry of fs.readdirSync(P.blackboard, { withFileTypes: true })) {
    const wave = entry.name;
    if (!entry.isDirectory()) { out.unchecked.push(`${wave}: not in a wave directory`); continue; }
    const dir = path.join(P.blackboard, wave);
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = item.name;
      if (item.isDirectory()) { out.unchecked.push(`${wave}/${file}: subdirectory, not descended into`); continue; }
      if (!file.endsWith('.json')) { out.unchecked.push(`${wave}/${file}: not .json`); continue; }
      out.checked += 1;
      const data = readJson(path.join(dir, file));
      if (!data) { out.bad.push(`${wave}/${file}: not valid JSON`); continue; }
      if (Array.isArray(data) && !data.length) { out.checked -= 1; out.unchecked.push(`${wave}/${file}: an empty list`); continue; }
      // A list artifact is one contract: blackboard_write gives every item the same one.
      const id = Array.isArray(data) ? data[0]?.schema : data.schema;
      const loaded = id ? loadSchema(id, SCHEMA_DIR) : null;
      if (!loaded) { out.bad.push(`${wave}/${file}: unknown or missing schema`); continue; }
      const errors = artifactProblems(id, loaded, data);
      if (errors.length) out.bad.push(`${wave}/${file}: ${errors.length} violation(s)`);
    }
  }
  return out;
}
function dirTokens(dir) {
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    total += entry.isDirectory() ? dirTokens(full) : estimateTokens(fs.readFileSync(full, 'utf8'));
  }
  return total;
}
function report(label, items) {
  if (!items.length) return;
  console.log(`  ${label}:`);
  for (const i of items) console.log(`    - ${i}`);
}
