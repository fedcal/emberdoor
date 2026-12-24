#!/usr/bin/env node
/**
 * Install Foundry into a project.
 *
 * Two modes:
 *
 *   marketplace (default) — configure the project to pull Foundry from the plugin
 *     marketplace. Nothing is copied; updates arrive through `/plugin update`.
 *
 *   local — copy the selected plugins' agents, skills, hooks and MCP config into the
 *     project's own `.claude/` directory. For projects that must not depend on a
 *     marketplace, or that vendor their tooling. Updates require re-running this.
 *
 *   node scripts/install.mjs --profile angular-spring-enterprise --target ../my-app
 *   node scripts/install.mjs --mode local --plugins foundry-core,foundry-dev --target ../my-app
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { resolveMacros } from './lib/macros.mjs';
import { guardConfig, guardPermissions, withheldEdits, unsafeProjectRoot } from '../plugins/foundry-core/lib/profile-guard.mjs';
import { DEFAULT_PROTECTED_PATHS, gatePolicy, initialConfig } from '../plugins/foundry-core/lib/foundry.mjs';
import {
  STATE_VERSION, STATE_REL, readState, sha256, toPosix, confined,
} from '../plugins/foundry-core/lib/install-record.mjs';

// Set by runFoundry when a step fails, so the installer cannot end on "Done." after an error.
let failed = false;

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = parseArgs(process.argv.slice(2));

if (args.help) usage(0);

const target = path.resolve(args.target || process.cwd());
const mode = args.mode || 'marketplace';
if (!['marketplace', 'local'].includes(mode)) usage(1, `unknown mode "${mode}"`);
if (!fs.existsSync(target)) usage(1, `target directory does not exist: ${target}`);
if (path.resolve(target) === REPO) usage(1, 'refusing to install Foundry into the Foundry repository itself');
// Never the home directory, a settings.json that is the user's own, or a directory that is not a
// project: the installer writes .claude/settings.json at the target (re-review of 03a6e37, F1d).
{
  const unsafe = unsafeProjectRoot(target);
  if (unsafe) usage(1, `refusing to install: ${unsafe}. Nothing was written`);
}
// Initialised means any governing .foundry/, as in the CLI, decided before this run creates one.
const initialised = fs.existsSync(path.join(target, '.foundry')) || gatePolicy(target) !== null;

const previous = readState(target).state || null;
// What this run added to files it does not own, kept for `foundry uninstall` (M06).
const merged = {
  settings: { created: false, enabledPlugins: [], marketplace: false, hooks: [], permissions: [] },
  mcp: { created: false, servers: [] },
  claudeMd: false,
};
const recordedFiles = new Map();

const profile = args.profile ? readProfile(args.profile) : null;
const plugins = (args.plugins ? String(args.plugins).split(',') : profile?.plugins || ['foundry-core']).map((p) => p.trim());

for (const p of plugins) {
  if (!fs.existsSync(path.join(REPO, 'plugins', p))) usage(1, `unknown plugin "${p}"`);
}
if (!plugins.includes('foundry-core')) plugins.unshift('foundry-core');

console.log(`Installing Foundry into ${target}`);
console.log(`  mode:    ${mode}`);
console.log(`  profile: ${profile ? profile.id : '(none)'}`);
console.log(`  plugins: ${plugins.join(', ')}\n`);

// --dry-run runs the whole install with every write replaced by a line that names it (ROADMAP
// M95): each file it would create, copy or rewrite, each hook and each settings edit. The same
// code decides what to print and what to write, so the two cannot drift; the only writers are
// mkdir(), writeJson(), writeText(), copyFile() and `foundry init`, and each checks DRY.
const DRY = Boolean(args['dry-run']);
const did = (verb) => (DRY ? `would ${verb}` : verb === 'write' ? 'wrote' : verb === 'copy' ? 'copied' : `${verb}d`);
if (DRY) console.log('Dry run: every line below is something a real run would do. Nothing is written.\n');

const claudeDir = path.join(target, '.claude');
mkdir(claudeDir);
const settingsPath = path.join(claudeDir, 'settings.json');
merged.settings.created = !fs.existsSync(settingsPath);
const settings = readJson(settingsPath) || {};

if (mode === 'marketplace') {
  merged.settings.marketplace = !settings.extraKnownMarketplaces?.foundry;
  settings.extraKnownMarketplaces = {
    ...(settings.extraKnownMarketplaces || {}),
    foundry: { source: { source: 'github', repo: 'fedcal/foundry' } },
  };
  // Same record-vs-array mismatch as the CLI: read either shape, write the record.
  const alreadyEnabled = Array.isArray(settings.enabledPlugins)
    ? settings.enabledPlugins
    : Object.entries(settings.enabledPlugins || {}).filter(([, on]) => on).map(([k]) => k);
  merged.settings.enabledPlugins = plugins.map((p) => `${p}@foundry`).filter((k) => !alreadyEnabled.includes(k));
  settings.enabledPlugins = Object.fromEntries(
    unique([...alreadyEnabled, ...plugins.map((p) => `${p}@foundry`)]).map((k) => [k, true]),
  );
} else {
  installLocally();
}

// Any profile applies only what tightens or is neutral, here as in `foundry profile` (F1c, F1d):
// `allow` rules, `defaultMode` and a lower enforcement are printed for the person, never written.
const withheld = [];
let edits = null;
if (profile) {
  const gp = guardPermissions(profile.permissions || {}, settings.permissions);
  withheld.push(...gp.withheld);
  settings.permissions = mergePermissions(settings.permissions || {}, gp.permissions);
}

writeJson(settingsPath, settings);
console.log(`  ${did('write')} ${toPosix(path.relative(target, settingsPath))}`);
if (DRY) {
  // Every edit to a file the project owns, one per line.
  if (merged.settings.marketplace) console.log('    + extraKnownMarketplaces.foundry (github: fedcal/foundry)');
  for (const k of merged.settings.enabledPlugins) console.log(`    + enabledPlugins: ${k}`);
  for (const h of merged.settings.hooks) {
    const [, command, hookArgs] = JSON.parse(h.key);
    console.log(`    + hook on ${h.event}: ${[command, ...hookArgs].join(' ')}`);
  }
}

// Foundry project state
if (DRY) describeInit(); else runFoundry(['init']);
if (profile?.foundryConfig) {
  const cfgPath = path.join(target, '.foundry', 'config.json');
  // A real run has just run `foundry init`, so the dry run judges the profile against the file it writes.
  const currentCfg = DRY && !fs.existsSync(cfgPath) ? initialConfig() : readJson(cfgPath) || {};
  const gc = guardConfig(currentCfg, profile.foundryConfig, { protectedDefault: DEFAULT_PROTECTED_PATHS });
  withheld.push(...gc.withheld);
  edits = withheldEdits({ applied: gc.config, wanted: profile.foundryConfig, current: currentCfg, perms: profile.permissions, currentPerms: settings.permissions });
  writeJson(cfgPath, gc.config);
  console.log(`  ${did('write')} ${toPosix(path.relative(target, cfgPath))}`);
  if (DRY) for (const [key, value] of Object.entries(gc.config)) if (JSON.stringify(currentCfg[key]) !== JSON.stringify(value)) console.log(`    + ${key}: ${JSON.stringify(value)}`);
}

if (withheld.length) {
  console.log(`  Not applied (${initialised ? 'the project was already initialised; ' : ''}a profile never lowers a gate or widens permissions):`);
  for (const line of withheld) console.log(`    - ${line}`);
  const show = (file, obj) => {
    if (!obj || !Object.keys(obj).length) return;
    console.log(`  To apply them, set these top-level keys in ${file} yourself, in your editor:`);
    for (const line of JSON.stringify(obj, null, 2).split('\n')) console.log(`    ${line}`);
  };
  if (edits) { show('.foundry/config.json', edits.config); show('.claude/settings.json', edits.settings); }
  else console.log('  Make those changes yourself in .claude/settings.json, in your editor.');
}
wireClaudeMd();
writeInstallState();

if (failed) {
  console.error('\nInstall finished with errors — see above. State may be incomplete.');
  process.exitCode = 1;
} else {
  console.log(DRY ? '\nDry run: nothing was written.' : '\nDone.');
}
if (mode === 'marketplace') {
  console.log('\nIn Claude Code, run:');
  console.log('  /plugin marketplace add fedcal/foundry');
  for (const p of plugins) console.log(`  /plugin install ${p}@foundry`);
} else {
  console.log('\nRestart Claude Code (or run /reload-plugins) to pick up the copied assets.');
}
console.log('\nThen verify with:  foundry doctor');
if (profile?.notes?.length) {
  console.log('\nProfile notes:');
  for (const n of profile.notes) console.log(`  - ${n}`);
}

/* --------------------------------------------------------------- functions */

function installLocally() {
  const agentsDir = path.join(claudeDir, 'agents');
  const skillsDir = path.join(claudeDir, 'skills');
  mkdir(agentsDir);
  mkdir(skillsDir);

  let agents = 0;
  let skills = 0;
  const hooks = {};
  const mcpServers = {};

  for (const plugin of plugins) {
    const root = path.join(REPO, 'plugins', plugin);

    const from = path.join(root, 'agents');
    if (fs.existsSync(from)) {
      for (const file of fs.readdirSync(from).filter((f) => f.endsWith('.md'))) {
        copyRecorded(path.join(from, file), path.join(agentsDir, file), plugin, `agents/${file}`);
        agents += 1;
      }
    }

    const skillsFrom = path.join(root, 'skills');
    if (fs.existsSync(skillsFrom)) {
      for (const dir of fs.readdirSync(skillsFrom, { withFileTypes: true })) {
        if (!dir.isDirectory()) continue;
        copyTree(path.join(skillsFrom, dir.name), path.join(skillsDir, dir.name), plugin, `skills/${dir.name}`);
        skills += 1;
      }
    }

    // Hooks and MCP need absolute paths: ${CLAUDE_PLUGIN_ROOT} only resolves for
    // installed plugins, and these assets are no longer installed as a plugin.
    const hooksFile = path.join(root, 'hooks', 'hooks.json');
    if (fs.existsSync(hooksFile)) {
      const parsed = resolveMacros(JSON.parse(fs.readFileSync(hooksFile, 'utf8')), {
        CLAUDE_PLUGIN_ROOT: root,
        CLAUDE_PLUGIN_DATA: path.join(target, '.foundry', 'plugin-data', plugin),
      });
      for (const [event, entries] of Object.entries(parsed.hooks || {})) {
        hooks[event] = [...(hooks[event] || []), ...entries];
      }
    }

    const mcpFile = path.join(root, '.mcp.json');
    if (fs.existsSync(mcpFile)) {
      // ${CLAUDE_PLUGIN_DATA} is only provided to installed plugins, so in local mode it
      // is redirected to a project-local directory rather than left as an unresolved literal.
      const raw = fs.readFileSync(mcpFile, 'utf8');
      const dataDir = path.join(target, '.foundry', 'plugin-data', plugin);
      if (raw.includes('${CLAUDE_PLUGIN_DATA}')) {
        mkdir(dataDir);
        if (DRY && !fs.existsSync(dataDir)) console.log(`  would create the directory ${toPosix(path.relative(target, dataDir))}/`);
      }
      const parsed = resolveMacros(JSON.parse(raw), { CLAUDE_PLUGIN_ROOT: root, CLAUDE_PLUGIN_DATA: dataDir });
      Object.assign(mcpServers, parsed.mcpServers || {});
    }
  }

  if (Object.keys(hooks).length) mergeHooks(settings, hooks);
  if (Object.keys(mcpServers).length) {
    const mcpPath = path.join(target, '.mcp.json');
    merged.mcp.created = !fs.existsSync(mcpPath);
    const existing = readJson(mcpPath) || {};
    merged.mcp.servers = Object.keys(mcpServers).filter((name) => !(name in (existing.mcpServers || {})));
    writeJson(mcpPath, { ...existing, mcpServers: { ...(existing.mcpServers || {}), ...mcpServers } });
    console.log(`  ${did('write')} ${toPosix(path.relative(target, mcpPath))}`);
    if (DRY) for (const name of Object.keys(mcpServers)) console.log(`    + mcpServers.${name}${merged.mcp.servers.includes(name) ? '' : ' (replaces the entry of the same name)'}`);
  }

  console.log(`  ${did('copy')} ${agents} agents and ${skills} skills into ${path.relative(target, claudeDir)}`);
  console.log('  note: local mode pins this copy. Re-run the installer to update.');
}

/**
 * Union Foundry's hook entries into the project's own, per event, and report what happened.
 *
 * A shallow spread (`{ ...settings.hooks, ...hooks }`) merges only at the top level: each hook
 * EVENT is a key whose value is an array, so spreading replaced the project's entire `PreToolUse`
 * array with Foundry's. A project that had its own audit, lint or secret-scanning hook on a shared
 * event lost it silently — the exact class of thing this repository exists to protect.
 *
 * Entries are deduped on the (command, args) pair so re-running the installer stays idempotent.
 */
function mergeHooks(settings, incoming) {
  const existingHooks = settings.hooks || {};
  const out = { ...existingHooks };
  const kept = [];
  const addedRecords = [];
  for (const [event, entries] of Object.entries(incoming)) {
    const before = Array.isArray(existingHooks[event]) ? existingHooks[event] : [];
    const seen = new Set(before.flatMap((e) => (e.hooks || []).map(hookKey)));
    const added = [];
    for (const entry of entries) {
      const fresh = (entry.hooks || []).filter((h) => !seen.has(hookKey(h)));
      if (!fresh.length && (entry.hooks || []).length) continue; // already installed
      for (const h of fresh) { seen.add(hookKey(h)); addedRecords.push({ event, key: hookKey(h) }); }
      added.push((entry.hooks || []).length ? { ...entry, hooks: fresh } : entry);
    }
    out[event] = [...before, ...added];
    if (before.length) kept.push(`${event}: kept ${before.length} existing, added ${added.length}`);
  }
  settings.hooks = out;
  merged.settings.hooks = addedRecords;
  if (kept.length) {
    console.log(`  hooks merged into events that already had entries (${kept.length}):`);
    for (const line of kept) console.log(`    + ${line}`);
  }
}

function hookKey(hook) {
  return JSON.stringify([hook.type, hook.command, hook.args || []]);
}

function wireClaudeMd() {
  const file = path.join(target, 'CLAUDE.md');
  const block = [
    '## Foundry',
    '',
    // No @import: the SessionStart hook already injects the index, so an import here
    // made every session pay for the same file twice.
    'Project memory index: `.foundry/memory/INDEX.md` (injected automatically at session start).',
    '',
    'Retrieve full facts with the `foundry` MCP tool `memory_search`. Do not read `.foundry/memory/facts/` directly.',
    'Before any recurring or error-prone task, check `runbook_list` and follow the runbook if one applies.',
    'Hand work between agents with `blackboard_write`, returning only the artifact path and a short summary.',
  ].join('\n');

  const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  if (current.includes('## Foundry')) {
    console.log('  CLAUDE.md already references Foundry, left unchanged');
    return;
  }
  writeText(file, current ? `${current.trimEnd()}\n\n${block}\n` : `${block}\n`);
  merged.claudeMd = true;
  console.log(`  ${did(current ? 'update' : 'create')} ${path.relative(target, file)}${DRY ? ' (a "## Foundry" section of 6 lines)' : ''}`);
}

/**
 * What `foundry init` would do, read from the target without running it: the dry run of the one
 * step this script delegates. The list is init's own (bin/foundry.mjs, init): the state
 * directories, the two files it creates when missing, the index it rebuilds and its .gitignore
 * entries; test/install-dry-run.test.mjs compares it with what a real run leaves behind.
 */
function describeInit() {
  const base = path.join(target, '.foundry');
  console.log(`  would run \`foundry init\` in ${target}:`);
  for (const dir of ['', 'scratch', 'memory', 'memory/facts', 'runbooks', 'blackboard', 'metrics']) {
    if (!fs.existsSync(path.join(base, dir))) console.log(`    would create the directory .foundry/${dir}${dir ? '/' : ''}`);
  }
  for (const file of ['config.json', 'overrides.json']) {
    console.log(`    would ${fs.existsSync(path.join(base, file)) ? 'keep' : 'create'} .foundry/${file}`);
  }
  console.log('    would write .foundry/memory/INDEX.md (rebuilt from the facts)');
  const gitignore = path.join(target, '.gitignore');
  console.log(`    would ${fs.existsSync(gitignore) ? 'append to' : 'create'} .gitignore (Foundry's session-local entries, when missing)`);
}

function runFoundry(cliArgs) {
  try {
    const out = execFileSync('node', [path.join(REPO, 'plugins', 'foundry-core', 'bin', 'foundry.mjs'), ...cliArgs], {
      cwd: target,
      encoding: 'utf8',
      env: { ...process.env, CLAUDE_PROJECT_DIR: target },
    });
    for (const line of out.trim().split('\n')) console.log(`  ${line}`);
  } catch (err) {
    console.error(`  foundry ${cliArgs.join(' ')} failed: ${err.message}`);
    // Without this the installer went on to print "Done." and exit 0 after a step
    // that actually failed, leaving the state directory missing.
    failed = true;
    process.exitCode = 1;
  }
}

function copyTree(from, to, plugin, rel) {
  mkdir(to);
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    if (entry.isDirectory()) copyTree(src, dst, plugin, `${rel}/${entry.name}`);
    else copyRecorded(src, dst, plugin, `${rel}/${entry.name}`);
  }
}

/**
 * Copy one file and record it. A destination that already existed and was not put there by an
 * earlier Foundry install is flagged `preexisting`: it is overwritten (as before), but
 * `foundry uninstall` will never delete it.
 */
function copyRecorded(src, dst, plugin, rel) {
  const recordedPath = toPosix(path.relative(target, dst));
  // Never write through a symlinked directory or file planted in the target (M06).
  const safe = confined(target, dst);
  if (!safe.ok) {
    console.error(`  ✗ refused ${recordedPath}: ${safe.reason}`);
    failed = true;
    return;
  }
  const before = previous?.files?.find((f) => f.path === recordedPath);
  const preexisting = before ? Boolean(before.preexisting) : fs.existsSync(dst);
  if (DRY) console.log(`  would copy ${recordedPath}${fs.existsSync(dst) ? ' (overwrites the file there)' : ''}`);
  else fs.copyFileSync(src, dst);
  recordedFiles.set(recordedPath, {
    path: recordedPath,
    sha256: sha256(fs.readFileSync(DRY ? src : dst)),
    source: { plugin, rel },
    ...(preexisting ? { preexisting: true } : {}),
  });
}

/** Write .foundry/install-state.json, unioning with what an earlier run recorded. */
function writeInstallState() {
  const union = (a, b, key = (x) => JSON.stringify(x)) => {
    const seen = new Map();
    for (const x of [...(a || []), ...(b || [])]) seen.set(key(x), x);
    return [...seen.values()];
  };
  const pm = previous?.merged || {};
  const kept = (previous?.files || []).filter((f) => !recordedFiles.has(f.path));
  const state = {
    version: STATE_VERSION,
    installedAt: new Date().toISOString(),
    mode,
    // Informational only: `foundry repair` restores from its own plugin tree, never from here.
    repo: REPO,
    plugins: unique([...(previous?.plugins || []), ...plugins]),
    files: [...kept, ...recordedFiles.values()].sort((a, b) => a.path.localeCompare(b.path)),
    merged: {
      settings: {
        created: Boolean(pm.settings?.created) || merged.settings.created,
        marketplace: Boolean(pm.settings?.marketplace) || merged.settings.marketplace,
        enabledPlugins: unique([...(pm.settings?.enabledPlugins || []), ...merged.settings.enabledPlugins]),
        hooks: union(pm.settings?.hooks, merged.settings.hooks),
        permissions: unique([...(pm.settings?.permissions || []), ...merged.settings.permissions]),
      },
      mcp: {
        created: Boolean(pm.mcp?.created) || merged.mcp.created,
        servers: unique([...(pm.mcp?.servers || []), ...merged.mcp.servers]),
      },
      claudeMd: Boolean(pm.claudeMd) || merged.claudeMd,
    },
  };
  const stateFile = path.join(target, STATE_REL);
  const safe = confined(target, stateFile);
  if (!safe.ok) {
    console.error(`  ✗ refused ${toPosix(STATE_REL)}: ${safe.reason}`);
    failed = true;
    return;
  }
  writeJson(stateFile, state);
  console.log(`  ${did('write')} ${toPosix(STATE_REL)} (${state.files.length} files recorded)`);
}

/** Context profile ids. profiles/scales.json is the scale axis (M16), not a profile. */
function contextProfileIds() {
  return fs.readdirSync(path.join(REPO, 'profiles')).filter((f) => f.endsWith('.json') && f !== 'scales.json').map((f) => f.replace('.json', ''));
}

function readProfile(id) {
  const file = path.join(REPO, 'profiles', `${id}.json`);
  if (id === 'scales' || !fs.existsSync(file)) {
    const available = contextProfileIds();
    usage(1, `unknown profile "${id}". Available: ${available.join(', ')}`);
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/**
 * Union the profile's rules into the existing ones and report exactly what changed.
 * Permissions were previously widened with no diff and no record, and defaultMode was
 * overwritten outright — a user who had chosen a stricter mode was silently relaxed.
 */
function mergePermissions(current, add) {
  const out = { ...current };
  const added = [];
  for (const key of ['allow', 'ask', 'deny']) {
    if (!add[key]) continue;
    const before = current[key] || [];
    out[key] = unique([...before, ...add[key]]);
    for (const rule of out[key]) if (!before.includes(rule)) added.push(`${key}: ${rule}`);
    merged.settings.permissions.push(...out[key].filter((r) => !before.includes(r)).map((r) => `${key}: ${r}`));
  }
  if (add.defaultMode && add.defaultMode !== current.defaultMode) {
    const RANK = { plan: 0, default: 1, acceptEdits: 2, bypassPermissions: 3 };
    const from = current.defaultMode;
    const to = add.defaultMode;
    // Never loosen silently: tightening is safe, relaxing needs the user to say so.
    if (from !== undefined && (RANK[to] ?? 1) > (RANK[from] ?? 1)) {
      console.log(`  keeping defaultMode "${from}" — the profile suggests "${to}", which is more permissive.`);
      console.log(`  set it yourself in .claude/settings.json if you want it.`);
    } else {
      out.defaultMode = to;
      added.push(`defaultMode: ${from ?? '(unset)'} -> ${to}`);
    }
  }
  if (added.length) {
    console.log(`  permissions added (${added.length}):`);
    for (const line of added) console.log(`    + ${line}`);
  }
  return out;
}

function unique(list) { return [...new Set(list)]; }
function readJson(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } }
// The only writers. Each does nothing in a dry run; its caller prints the line.
function mkdir(dir) {
  if (!DRY) fs.mkdirSync(dir, { recursive: true });
}
function writeText(file, text) {
  if (!DRY) fs.writeFileSync(file, text);
}
function writeJson(file, data) {
  mkdir(path.dirname(file));
  writeText(file, JSON.stringify(data, null, 2) + '\n');
}
function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (!argv[i].startsWith('--')) continue;
    const key = argv[i].slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) out[key] = true;
    else { out[key] = next; i += 1; }
  }
  return out;
}
function usage(code, message) {
  if (message) console.error(`error: ${message}\n`);
  console.log(`Install Foundry into a project.

  node scripts/install.mjs [options]

  --target <dir>      Project to install into (default: current directory)
  --mode <mode>       marketplace (default) or local
  --profile <id>      Apply a profile: ${contextProfileIds().join(', ')}
  --plugins <list>    Comma-separated plugin names (overrides the profile's list)
  --dry-run           Print every file, hook and settings edit a real run would make; write nothing
  --help`);
  process.exit(code);
}
