/**
 * What the session of a run with nobody present is started with (ROADMAP M136), so that no tool escapes the gates,
 * also one that Claude Code gets after this release.
 *
 *   allowedTools(sheet)    what runs without a question (`--allowedTools`)
 *   builtInTools(sheet)    the only built-in tools the session has (`--tools`): the vendor removes the others. It does
 *                          not cover connectors, and the vendor does not say whether it covers subagents
 *   runSettings()          a hook for EVERY tool that no gate of hooks.json sees (`--settings`): connector-gate.mjs, where
 *                          whatever no list names is outward and waits. A hook runs in subagents too, and a refusal
 *                          comes before the person's own allow rules. Hooks of the settings add up, and
 *                          `disableAllHooks: false` here wins over the same key of the project and the person
 *
 *                          For the tools that a gate of the plugin does see it registers run-proof.mjs, which holds each
 *                          call until that gate has answered for it, and which gives the session its prompt
 *   promptOf(sheet)        that prompt
 *   whyNoGates(root)       what the settings files already say against a start, or null. It saves a session, and proves
 *                          nothing: a policy set by a server, MDM or the registry is not read. The proof is run-proof.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { isOwnPluginKey, ownPlugin } from '../names.mjs';
import { notInstalled } from '../not-loaded.mjs';
import { managedFiles, managedSettingsDirs, userSettingsFile } from '../renamed-rules.mjs';
import { loadActions } from './classify.mjs';

/** The gates that know a run with a name. */
const GATES = ['guard-bash.mjs', 'guard-write.mjs', 'connector-gate.mjs'];
const hook = (name) => fileURLToPath(new URL(`../../hooks/${name}`, import.meta.url));
const isShell = (t) => loadActions().shellTools.includes(t);

/**
 * The actions of the sheet are not here: with `dontAsk` they are refused unless the gate itself allows one, so a session
 * in which the gate does not run does none of them. Nor is a whole shell: each command is allowed by its own text.
 */
export function allowedTools(sheet) {
  const shells = sheet.tools.filter(isShell);
  return [...new Set([...sheet.tools.filter((t) => !isShell(t)), ...shells.flatMap((t) => (sheet.commands ?? []).map((c) => `${t}(${c})`))])];
}

export function builtInTools(sheet) {
  const actions = (sheet.actions ?? []).map((a) => a.tool);
  const all = [...sheet.tools, ...actions];
  // A connector is found through ToolSearch, and a skill is started by Skill.
  const needed = [...(all.some((t) => t.startsWith('mcp__')) ? ['ToolSearch'] : []), ...(sheet.skill ? ['Skill'] : [])];
  return [...new Set([...all.filter((t) => !t.startsWith('mcp__')), ...needed])];
}

/** The matchers of hooks.json that lead to a gate. Throws when a gate is not registered: then no run starts. */
function seenByAGate() {
  const groups = JSON.parse(fs.readFileSync(hook('hooks.json'), 'utf8')).hooks.PreToolUse;
  return GATES.flatMap((gate) => {
    const found = groups.filter((g) => g.hooks.some((h) => h.args?.some((a) => a.endsWith(`/${gate}`)))).map((g) => g.matcher);
    if (!found.length) throw new Error(`${gate} is not registered`);
    return found;
  });
}

const command = (name, timeout) => ({ type: 'command', timeout, onFailure: 'block', command: process.execPath, args: [hook(name)] });
export function runSettings() {
  const seen = `(?:${seenByAGate().join('|')})$`;
  // Longer than the wait of run-proof.mjs, so that it is the hook that refuses and not its time limit.
  const proof = [command('run-proof.mjs', 60)];
  return {
    disableAllHooks: false,
    hooks: {
      SessionStart: [{ matcher: 'startup', hooks: proof }],
      PreToolUse: [{ matcher: `^${seen}`, hooks: proof }, { matcher: `^(?!${seen})`, hooks: [command('connector-gate.mjs', 15)] }],
    },
  };
}

export function promptOf(sheet) {
  return [
    `${sheet.goal}`,
    sheet.skill ? `Use the skill ${sheet.skill}.` : '',
    sheet.inputs?.length ? `Inputs: ${sheet.inputs.join(', ')}` : '',
    'Nobody is present. What is outward, paid, irreversible or part of a regulated profession is refused unless a person allowed it for this run, and waits for one: do not look for another way, go on with the rest, and end with a list of what waits.',
  ].filter(Boolean).join('\n\n');
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const settingsIn = (file) => { try { const v = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); return isObject(v) ? v : {}; } catch { return {}; } };
const isCore = (key) => isOwnPluginKey(key) && ownPlugin(key.split('@')[0]) === 'core';

export function whyNoGates(root, { env = process.env, home = os.homedir(), managedDirs = managedSettingsDirs() } = {}) {
  const managed = managedDirs.flatMap(managedFiles).map(settingsIn);
  for (const key of ['allowManagedHooksOnly', 'disableAllHooks']) {
    if (managed.some((s) => s[key] === true)) return `the organisation that manages this computer set ${key}, and the gates that hold a run are not its hooks`;
  }
  // The later file wins, and a policy wins over all.
  const files = [userSettingsFile(env, home), path.join(root, '.claude', 'settings.json'), path.join(root, '.claude', 'settings.local.json')].map(settingsIn);
  const said = Object.entries(Object.assign({}, ...[...files, ...managed].map((s) => (isObject(s.enabledPlugins) ? s.enabledPlugins : {})))).filter(([key]) => isCore(key));
  if (said.length && !said.some(([, on]) => on)) return 'emberdoor-core is switched off for this project';
  const missing = notInstalled({ root, home, env });
  if (missing.keys?.some(isCore)) return 'emberdoor-core is enabled and not installed';
  return null;
}
