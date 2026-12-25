#!/usr/bin/env node
/**
 * Install Emberdoor into a project.
 *
 * Two modes:
 *
 *   marketplace (default) — configure the project to pull Emberdoor from the plugin
 *     marketplace. Nothing is copied; updates arrive through `/plugin update`.
 *
 *   local — copy the selected plugins' agents, skills, hooks and MCP config into the
 *     project's own `.claude/` directory. For projects that must not depend on a
 *     marketplace, or that vendor their tooling. Updates require re-running this.
 *
 *   node scripts/install.mjs --profile angular-spring-enterprise --target ../my-app
 *   node scripts/install.mjs --mode local --plugins emberdoor-core,emberdoor-dev --target ../my-app
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { resolveMacros } from './lib/macros.mjs';
import { guardConfig, guardPermissions, withheldEdits, unsafeProjectRoot } from '../plugins/emberdoor-core/lib/profile-guard.mjs';
import { DEFAULT_PROTECTED_PATHS, gatePolicy, initialConfig, paths, refusedState } from '../plugins/emberdoor-core/lib/emberdoor.mjs';
import {
  STATE_VERSION, recordRel, readState, sha256, toPosix, confined, inspectFile, pruneEmptyDirs,
  mkdirConfined,
} from '../plugins/emberdoor-core/lib/install-record.mjs';
import { safeWrite, safeMkdir, checkWritable, REFUSED } from '../plugins/emberdoor-core/lib/safe-write.mjs';
import { ownPlugin, pluginNamed, profileConfig } from '../plugins/emberdoor-core/lib/names.mjs';
import { NotAnObject, readObject } from '../plugins/emberdoor-core/lib/json-object.mjs';
import {
  MarketplaceUnknown, declareMarketplace, marketplaceInUse, marketplaceLines, offForPerson, offLines, pluginIdsToAdd, userPlugins,
} from '../plugins/emberdoor-core/lib/marketplace.mjs';
import { installHeldBy, skillSettingsLost } from '../plugins/emberdoor-core/lib/migrate.mjs';
import { withRejections } from '../plugins/emberdoor-core/lib/rule-twins.mjs';
import { hasState, stateBase, stateName } from '../plugins/emberdoor-core/lib/state-folders.mjs';
import {
  currentProduct, hookKey, hookLocator, instructionsBlock, ownHook, presentPluginKeys, recordableServers, recordedPathNamed,
  repointHooks, repointRecord, repointServers, rewireInstructions,
} from '../plugins/emberdoor-core/lib/own-entries.mjs';

// Set by runEmberdoor when a step fails, so the installer cannot end on "Done." after an error.
let failed = false;

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROFILES = path.join(REPO, 'plugins', 'emberdoor-core', 'profiles');
const args = parseArgs(process.argv.slice(2));

if (args.help) usage(0);

const target = path.resolve(args.target || process.cwd());
const mode = args.mode || 'marketplace';
if (!['marketplace', 'local'].includes(mode)) usage(1, `unknown mode "${mode}"`);
if (!fs.existsSync(target)) usage(1, `target directory does not exist: ${target}`);
if (path.resolve(target) === REPO) usage(1, 'refusing to install Emberdoor into the Emberdoor repository itself');
// Never the home directory, a settings.json that is the user's own, or a directory that is not a
// project: the installer writes .claude/settings.json at the target (re-review of 03a6e37, F1d).
{
  const unsafe = unsafeProjectRoot(target);
  if (unsafe) usage(1, `refusing to install: ${unsafe}. Nothing was written`);
}
// Initialised means any governing .emberdoor/, as in the CLI, decided before this run creates one.
const initialised = hasState(target) || gatePolicy(target) !== null;

// The name this checkout ships under, and where each hook script of ours is now. An earlier run may
// have written another checkout's path or another name of ours (lib/own-entries.mjs).
const PRODUCT = currentProduct();
const locateHook = hookLocator(path.join(REPO, 'plugins'), PRODUCT);
// Only marketplace mode writes plugin ids; they are found only under the name the marketplace has here.
const marketplace = mode === 'marketplace' ? marketplaceHere() : null;
const recorded = readState(target).state || null;
const previous = recorded ? repointRecord(recorded, { product: PRODUCT, locate: locateHook, pluginIds: marketplace !== null }) : null;
/** The servers in .mcp.json once this run is over. */
let serversNow = null;
// What this run added to files it does not own, kept for `emberdoor uninstall` (M06).
const merged = {
  settings: { created: false, enabledPlugins: [], marketplace: false, hooks: [], permissions: [] },
  mcp: { created: false, servers: [] },
  claudeMd: false,
};
const recordedFiles = new Map();
/** Recorded paths of a former name whose file is gone, dropped from the record. */
const retired = new Set();

const profile = args.profile ? readProfile(args.profile) : null;
// A plugin of ours may be asked for by a former name; it is installed under the present one.
const presentPlugin = (name) => (ownPlugin(name) === null ? name : pluginNamed(PRODUCT, ownPlugin(name)));
const plugins = unique((args.plugins ? String(args.plugins).split(',') : profile?.plugins || ['emberdoor-core']).map((p) => presentPlugin(p.trim())));

for (const p of plugins) {
  if (!fs.existsSync(path.join(REPO, 'plugins', p))) usage(1, `unknown plugin "${p}"`);
}
if (!plugins.includes('emberdoor-core')) plugins.unshift('emberdoor-core');

console.log(`Installing Emberdoor into ${target}`);
console.log(`  mode:    ${mode}`);
console.log(`  profile: ${profile ? profile.id : '(none)'}`);
console.log(`  plugins: ${plugins.join(', ')}`);
for (const line of marketplace ? marketplaceLines(marketplace) : []) console.log(`  ${line}`);
console.log('');

// --dry-run runs the whole install with every write replaced by a line that names it (ROADMAP
// M95): each file it would create, copy, rewrite or remove, each hook and each settings edit. The
// same code decides what to print and what to write, so the two cannot drift; everything that
// writes goes through writeJson(), writeText(), makeDir(), copyRecorded(), retireFormerCopies() or
// `emberdoor init`, and each checks DRY.
const DRY = Boolean(args['dry-run']);
const did = (verb) => (DRY ? `would ${verb}` : verb === 'write' ? 'wrote' : verb === 'copy' ? 'copied' : `${verb}d`);
if (DRY) console.log('Dry run: every line below is something a real run would do. Nothing is written.\n');

const claudeDir = path.join(target, '.claude');
const settingsPath = path.join(claudeDir, 'settings.json');
const mcpPath = path.join(target, '.mcp.json');
const configPath = path.join(stateBase(target), 'config.json');
// Before the first write, so a link in the target leaves nothing half installed.
for (const f of [settingsPath, mcpPath, configPath]) {
  if (fs.lstatSync(f, { throwIfNoEntry: false })?.isDirectory()) readOrStop(f); // a folder is no link: it is a file nobody can read
  try { checkWritable(target, f); } catch (err) {
    if (err.code !== REFUSED) throw err;
    console.error(`refusing to install: ${err.message} Nothing was written.`);
    process.exit(1);
  }
}
// A file that is there and cannot be read is not a missing one: writing would replace what it holds.
const [mine, mcpBefore] = [settingsPath, mcpPath, configPath].map(readOrStop);
// Only marketplace mode writes plugin ids, and tells this person which of them stay off for them.
const local = marketplace ? readOrStop(path.join(claudeDir, 'settings.local.json')) : null;
merged.settings.created = mine === null;
serversNow = mcpBefore?.mcpServers;
const settings = mine ?? {};
/** Plugins asked for that this project, or whoever runs this in it, switched off: no command to install them is printed. */
let off = [];

if (mode === 'marketplace') {
  merged.settings.marketplace = marketplace.names.filter((name) => !settings.extraKnownMarketplaces?.[name]);
  settings.extraKnownMarketplaces = declareMarketplace(settings.extraKnownMarketplaces, marketplace);
  // Same record-vs-array mismatch as the CLI: read either shape, write the record.
  const enabled = presentPluginKeys(settings.enabledPlugins, PRODUCT);
  const adding = pluginIdsToAdd(plugins, marketplace.names, enabled);
  const person = offForPerson(plugins.filter((p) => !adding.off.includes(p)), marketplace.names, local?.enabledPlugins, userPlugins());
  off = [...adding.off, ...person.local];
  merged.settings.enabledPlugins = adding.ids;
  settings.enabledPlugins = { ...enabled, ...Object.fromEntries(adding.ids.map((id) => [id, true])) };
  for (const line of offLines(adding.off, person)) console.log(`  ${line}`);
} else {
  installLocally();
}

// Any profile applies only what tightens or is neutral, here as in `emberdoor profile` (F1c, F1d):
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
  for (const name of merged.settings.marketplace || []) console.log(`    + extraKnownMarketplaces.${name} (github: fedcal/emberdoor)`);
  for (const k of merged.settings.enabledPlugins) console.log(`    + enabledPlugins: ${k}`);
  for (const h of merged.settings.hooks) {
    const [, command, hookArgs] = JSON.parse(h.key);
    console.log(`    + hook on ${h.event}: ${[command, ...hookArgs].join(' ')}`);
  }
}

// Emberdoor project state
if (DRY) describeInit(); else runEmberdoor(['init']);
const profileCfg = profileConfig(profile);
if (profileCfg) {
  const cfgPath = path.join(stateBase(target), 'config.json'); // `init` may just have created it
  // A real run has just run `emberdoor init`, so the dry run judges the profile against the file it writes.
  const currentCfg = readObject(cfgPath) ?? (DRY ? initialConfig() : {});
  const gc = guardConfig(currentCfg, profileCfg, { protectedDefault: DEFAULT_PROTECTED_PATHS });
  withheld.push(...gc.withheld);
  edits = withheldEdits({ applied: gc.config, wanted: profileCfg,current: currentCfg, perms: profile.permissions, currentPerms: settings.permissions });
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
  if (edits) { show(`${stateName(target)}/config.json`, edits.config); show('.claude/settings.json', edits.settings); }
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
  console.log(marketplace.registered ? `  /plugin marketplace update ${marketplace.id}` : '  /plugin marketplace add fedcal/emberdoor');
  for (const p of plugins.filter((name) => !off.includes(name))) console.log(`  /plugin install ${p}@${marketplace.id}`);
} else {
  console.log('\nRestart Claude Code (or run /reload-plugins) to pick up the copied assets.');
}
console.log('\nThen verify with:  emberdoor doctor');
if (profile?.notes?.length) {
  console.log('\nProfile notes:');
  for (const n of profile.notes) console.log(`  - ${n}`);
}

/* --------------------------------------------------------------- functions */

/** The name of our marketplace on this computer. Exit 2, before any write, when it cannot be known. */
function marketplaceHere() {
  try { return marketplaceInUse({ plugin: 'emberdoor-core' }); } catch (err) {
    if (!(err instanceof MarketplaceUnknown)) throw err;
    console.error(`could-not-measure: ${err.message}. The name of the marketplace on this computer is not known. Nothing was written.`);
    process.exit(2);
  }
}

/** Before any write: the JSON object in a file of the project, null when there is none. Exit 2 when it cannot be read. */
function readOrStop(file) {
  try { return readObject(file); } catch (err) {
    if (!(err instanceof NotAnObject)) throw err;
    console.error(`refusing to install: ${err.message}. Nothing was written. Fix the file, then run this again.`);
    process.exit(2);
  }
}

function installLocally() {
  const agentsDir = path.join(claudeDir, 'agents');
  const skillsDir = path.join(claudeDir, 'skills');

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
        CLAUDE_PLUGIN_DATA: path.join(stateBase(target), 'plugin-data', plugin),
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
      const dataDir = path.join(stateBase(target), 'plugin-data', plugin);
      if (raw.includes('${CLAUDE_PLUGIN_DATA}')) makeDir(dataDir);
      const parsed = resolveMacros(JSON.parse(raw), { CLAUDE_PLUGIN_ROOT: root, CLAUDE_PLUGIN_DATA: dataDir });
      Object.assign(mcpServers, parsed.mcpServers || {});
    }
  }

  if (Object.keys(hooks).length) mergeHooks(settings, hooks);
  if (Object.keys(mcpServers).length) {
    merged.mcp.created = mcpBefore === null;
    const existing = mcpBefore ?? {};
    const { servers, added, renamed, conflicts } = repointServers(existing.mcpServers, mcpServers);
    // A server a person refused under its former name must not come back under the present one.
    const appears = renamed.length > 0 || added.includes(PRODUCT);
    const held = appears ? installHeldBy(target, settingsPath) : null;
    if (held) {
      merged.mcp.servers = renamed.map(([from]) => from);
      merged.mcp.created = false;
      const outcome = renamed.length ? `our server keeps the name "${renamed[0][0]}"` : 'our server was not added';
      console.error(`  ✗ .mcp.json was left as it is: ${outcome}, because ${held}.`);
      console.error(`    Write the same refusal for "${PRODUCT}" there, or remove it, or repair a file that cannot be read. Then run this again.`);
      failed = true;
    } else {
      merged.mcp.servers = [...added, ...renamed.map(([, to]) => to)];
      writeJson(mcpPath, { ...existing, mcpServers: servers });
      serversNow = servers;
      console.log(`  ${did('write')} ${toPosix(path.relative(target, mcpPath))}`);
      if (DRY) for (const name of added) console.log(`    + mcpServers.${name}`);
      for (const [from, to] of renamed) console.log(`  MCP server "${from}" of an earlier install is now "${to}"`);
      if (appears) Object.assign(settings, withRejections(settings, PRODUCT));
    }
    for (const name of conflicts) {
      console.error(`  ✗ .mcp.json already has a server named "${name}" that is not ours: it was left as it is, and ours was not added.`);
      console.error('    Rename that server, then run this again.');
      failed = true;
    }
  }
  retireFormerCopies();

  console.log(`  ${did('copy')} ${agents} agents and ${skills} skills into ${path.relative(target, claudeDir)}`);
  for (const { file, former, entry } of skillSettingsLost(target)) {
    console.log(`  ${file} has a setting for the skill "${former}", which no longer applies: the skill has a new name.`);
    console.log(`    To keep it as you had it, add to "skillOverrides" in that file yourself:  ${entry}`);
  }
  console.log('  note: local mode pins this copy. Re-run the installer to update.');
}

/**
 * Union Emberdoor's hook entries into the project's own, per event, and report what happened.
 *
 * A shallow spread (`{ ...settings.hooks, ...hooks }`) merges only at the top level: each hook
 * EVENT is a key whose value is an array, so spreading replaced the project's entire `PreToolUse`
 * array with Emberdoor's. A project that had its own audit, lint or secret-scanning hook on a shared
 * event lost it silently — the exact class of thing this repository exists to protect.
 *
 * Entries are deduped on event, matcher, command and args, so re-running the installer stays
 * idempotent and a script registered for two matchers keeps both.
 *
 * Our own entries of an earlier run are first pointed at this checkout, so a moved checkout or a
 * changed name replaces them instead of adding a second set beside; they also gain the fields
 * shipped since, while a value the person changed is kept.
 */
function mergeHooks(settings, incoming) {
  const entryId = (matcher, hook) => JSON.stringify([matcher ?? '', hookKey(hook)]);
  const { hooks: existingHooks, changes, dropped, stale } = repointHooks(settings.hooks, locateHook);
  const out = { ...existingHooks };
  const kept = [];
  const addedRecords = changes.map((c) => ({ event: c.event, key: c.to }));
  for (const [event, entries] of Object.entries(incoming)) {
    const shipped = new Map(entries.flatMap((e) => (e.hooks || []).map((h) => [entryId(e.matcher, h), h])));
    const before = (Array.isArray(existingHooks[event]) ? existingHooks[event] : []).map((e) => (Array.isArray(e?.hooks)
      ? { ...e, hooks: e.hooks.map((h) => (ownHook(h) ? { ...shipped.get(entryId(e.matcher, h)), ...h } : h)) }
      : e));
    const seen = new Set(before.flatMap((e) => (e?.hooks || []).map((h) => entryId(e.matcher, h))));
    const added = [];
    for (const entry of entries) {
      const fresh = (entry.hooks || []).filter((h) => !seen.has(entryId(entry.matcher, h)));
      if (!fresh.length && (entry.hooks || []).length) continue; // already installed
      for (const h of fresh) { seen.add(entryId(entry.matcher, h)); addedRecords.push({ event, key: hookKey(h) }); }
      added.push((entry.hooks || []).length ? { ...entry, hooks: fresh } : entry);
    }
    out[event] = [...before, ...added];
    if (before.length) kept.push(`${event}: kept ${before.length} existing, added ${added.length}`);
  }
  settings.hooks = out;
  merged.settings.hooks = addedRecords;
  if (changes.length) console.log(`  ${changes.length} hook(s) of an earlier install ${DRY ? 'would then' : 'now'} start the scripts in ${REPO}`);
  for (const d of dropped) console.log(`  ${did('remove')} a second ${d.event} entry for ${path.basename(d.hook.args[0])}: the one that stays covers every call it did`);
  if (stale.length) {
    console.log(`  ${stale.length} hook(s) of an earlier install start a script this checkout does not have, left as they are:`);
    for (const s of stale) console.log(`    - ${s.event}: ${s.hook.args[0]}`);
  }
  if (kept.length) {
    console.log(`  hooks merged into events that already had entries (${kept.length}):`);
    for (const line of kept) console.log(`    + ${line}`);
  }
}

/**
 * Remove an agent or skill file an earlier run copied under a former name of ours, once the same
 * file has been copied under the present one. Only a recorded file with its recorded bytes goes; a
 * changed one stays and is named, because the change is the person's.
 */
function retireFormerCopies() {
  for (const entry of previous?.files || []) {
    const now = recordedPathNamed(PRODUCT, entry.path);
    if (now === entry.path || !recordedFiles.has(now)) continue;
    const { status, full } = entry.preexisting ? { status: 'preexisting' } : inspectFile(target, entry);
    if (status === 'ok') {
      if (!DRY) {
        fs.rmSync(full, { force: true });
        pruneEmptyDirs(path.dirname(full), claudeDir);
      }
      console.log(`  ${did('remove')} ${entry.path}: it is ${now} now`);
    } else if (status !== 'missing') {
      console.log(`  ${DRY ? 'would keep' : 'kept'} ${entry.path} beside ${now}: it was changed or was there before the install. Delete it when you no longer need it`);
      continue;
    }
    retired.add(entry.path);
  }
}

function wireClaudeMd() {
  const file = path.join(target, 'CLAUDE.md');
  const block = instructionsBlock(PRODUCT, stateName(target));
  const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const wired = rewireInstructions(current, PRODUCT, stateName(target));
  if (wired.state === 'replaced') {
    if (!DRY) fs.writeFileSync(file, wired.text);
    console.log(`  ${did('update')} the section of an earlier install in ${path.relative(target, file)}`);
    return;
  }
  if (wired.state !== 'absent') {
    console.log(`  CLAUDE.md already references Emberdoor, left unchanged${wired.state === 'edited' ? ' (the section was edited: check that the names in it are the present ones)' : ''}`);
    return;
  }
  try { writeText(file, current ? `${current.trimEnd()}\n\n${block}\n` : `${block}\n`); } catch (err) {
    if (err.code !== REFUSED) throw err;
    // A CLAUDE.md linked to another file is common and theirs: the rest of the install stands.
    console.log(`  CLAUDE.md not changed: ${err.message}\n  To add the section yourself, append:\n\n${block}\n`);
    return;
  }
  merged.claudeMd = true;
  console.log(`  ${did(current ? 'update' : 'create')} ${path.relative(target, file)}${DRY ? ` (a "## Emberdoor" section of ${block.split('\n').length} lines)` : ''}`);
}

/**
 * What `emberdoor init` would do, read from the target without running it: the dry run of the one
 * step this script delegates. The list is init's own (bin/emberdoor.mjs, init): the state
 * directories, the two files it creates when missing, the index it rebuilds and its .gitignore
 * entries; test/install-dry-run.test.mjs compares it with what a real run leaves behind.
 */
function describeInit() {
  const p = paths(target);
  const rel = (file) => toPosix(path.relative(target, file));
  console.log(`  would run \`emberdoor init\` in ${target}:`);
  for (const line of refusedState(target)) console.log(`    would be refused: ${line}`);
  for (const dir of [p.base, p.scratch, p.memory, p.facts, p.runbooks, p.blackboard, p.metrics]) {
    if (!fs.existsSync(dir)) console.log(`    would create the directory ${rel(dir)}/`);
  }
  for (const file of [p.config, p.overrides]) console.log(`    would ${fs.existsSync(file) ? 'keep' : 'create'} ${rel(file)}`);
  console.log(`    would write ${rel(p.index)} (rebuilt from the facts)`);
  const gitignore = path.join(target, '.gitignore');
  console.log(`    would ${fs.existsSync(gitignore) ? 'append to' : 'create'} .gitignore (Emberdoor's session-local entries, when missing)`);
}

function runEmberdoor(cliArgs) {
  try {
    const out = execFileSync(process.execPath, [path.join(REPO, 'plugins', 'emberdoor-core', 'bin', 'emberdoor.mjs'), ...cliArgs], {
      cwd: target,
      encoding: 'utf8',
      env: { ...process.env, CLAUDE_PROJECT_DIR: target },
    });
    for (const line of out.trim().split('\n')) console.log(`  ${line}`);
  } catch (err) {
    console.error(`  emberdoor ${cliArgs.join(' ')} failed: ${err.message}`);
    // Without this the installer went on to print "Done." and exit 0 after a step
    // that actually failed, leaving the state directory missing.
    failed = true;
    process.exitCode = 1;
  }
}

function copyTree(from, to, plugin, rel) {
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    if (entry.isDirectory()) copyTree(src, dst, plugin, `${rel}/${entry.name}`);
    else copyRecorded(src, dst, plugin, `${rel}/${entry.name}`);
  }
}

/**
 * Copy one file and record it. A destination that already existed and was not put there by an
 * earlier Emberdoor install is flagged `preexisting`: it is overwritten (as before), but
 * `emberdoor uninstall` will never delete it.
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
  if (DRY) {
    console.log(`  would copy ${recordedPath}${fs.existsSync(dst) ? ' (overwrites the file there)' : ''}`);
  } else {
    mkdirConfined(target, path.dirname(dst));
    fs.copyFileSync(src, dst);
  }
  recordedFiles.set(recordedPath, {
    path: recordedPath,
    sha256: sha256(fs.readFileSync(DRY ? src : dst)),
    source: { plugin, rel },
    ...(preexisting ? { preexisting: true } : {}),
  });
}

/** The names the installer added, over all runs; `true`, from an older release, does not say which. */
function addedMarketplaces(before, now) {
  if (before === true) return true;
  const ids = unique([...(before || []), ...(now || [])]);
  return ids.length ? ids : false;
}

/** Write .emberdoor/install-state.json, unioning with what an earlier run recorded. */
function writeInstallState() {
  const union = (a, b, key = (x) => JSON.stringify(x)) => {
    const seen = new Map();
    for (const x of [...(a || []), ...(b || [])]) seen.set(key(x), x);
    return [...seen.values()];
  };
  const pm = previous?.merged || {};
  const kept = (previous?.files || []).filter((f) => !recordedFiles.has(f.path) && !retired.has(f.path));
  const state = {
    version: STATE_VERSION,
    installedAt: new Date().toISOString(),
    mode,
    // Informational only: `emberdoor repair` restores from its own plugin tree, never from here.
    repo: REPO,
    plugins: unique([...(previous?.plugins || []), ...plugins]),
    files: [...kept, ...recordedFiles.values()].sort((a, b) => a.path.localeCompare(b.path)),
    merged: {
      settings: {
        created: Boolean(pm.settings?.created) || merged.settings.created,
        marketplace: addedMarketplaces(pm.settings?.marketplace, merged.settings.marketplace),
        enabledPlugins: unique([...(pm.settings?.enabledPlugins || []), ...merged.settings.enabledPlugins]),
        hooks: union(pm.settings?.hooks, merged.settings.hooks),
        permissions: unique([...(pm.settings?.permissions || []), ...merged.settings.permissions]),
      },
      mcp: {
        created: Boolean(pm.mcp?.created) || merged.mcp.created,
        servers: recordableServers([...(recorded?.merged?.mcp?.servers || []), ...(pm.mcp?.servers || []), ...merged.mcp.servers], serversNow),
      },
      claudeMd: Boolean(pm.claudeMd) || merged.claudeMd,
    },
  };
  const rel = recordRel(target);
  const stateFile = path.join(target, rel);
  const safe = confined(target, stateFile);
  if (!safe.ok) {
    console.error(`  ✗ refused ${rel}: ${safe.reason}`);
    failed = true;
    return;
  }
  writeJson(stateFile, state);
  console.log(`  ${did('write')} ${toPosix(rel)} (${state.files.length} files recorded)`);
}

/** Context profile ids. profiles/scales.json is the scale axis (M16), not a profile. */
function contextProfileIds() {
  return fs.readdirSync(PROFILES).filter((f) => f.endsWith('.json') && f !== 'scales.json').map((f) => f.replace('.json', ''));
}

function readProfile(id) {
  const file = path.join(PROFILES, `${id}.json`);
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
// The writers. In a dry run each one only checks that it could write, so that a refusal shows; its caller prints the line.
function makeDir(dir) {
  if (!DRY) safeMkdir(target, dir);
  else if (!fs.existsSync(dir)) console.log(`  would create the directory ${toPosix(path.relative(target, dir))}/`);
}
function writeText(file, text) {
  if (DRY) checkWritable(target, file);
  else safeWrite(target, file, text);
}
function writeJson(file, data) {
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
  console.log(`Install Emberdoor into a project.

  node scripts/install.mjs [options]

  --target <dir>      Project to install into (default: current directory)
  --mode <mode>       marketplace (default) or local
  --profile <id>      Apply a profile: ${contextProfileIds().join(', ')}
  --plugins <list>    Comma-separated plugin names (overrides the profile's list)
  --dry-run           Print every file, hook and settings edit a real run would make; write nothing
  --help`);
  process.exit(code);
}
