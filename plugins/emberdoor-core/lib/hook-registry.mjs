/**
 * The hook registry (ROADMAP M95): one list of every hook and gate an enabled plugin registers,
 * with its class, the configuration keys that change it, its effective state in this project and
 * what it does when it cannot do its job. Node standard library only.
 *
 * `hooks/hooks.json` says WHEN a script runs. It cannot say what the script is for, which setting
 * switches it off, or whether a crash blocks the call. Those facts lived in each script's header
 * and in hand-written pages, so nothing could list them or notice a hook nobody had described.
 * A plugin now DECLARES them in `data/hook-registry.json`, next to `data/config-keys.json`
 * (lib/plugin-config.mjs), and the kernel joins the declarations of the enabled plugins with
 * their `hooks.json`:
 *
 *   {
 *     "hooks": {
 *       "guard-bash.mjs": {
 *         "id": "guard-bash",                      a slug, unique across enabled plugins
 *         "class": "gate",                         one of HOOK_CLASSES
 *         "summary": "...",                        one line, for the listing and the docs
 *         "requiresInit": true,                    silent until `emberdoor init` has run
 *         "switches": [{ "key": "enforcement", "off": ["off"] }],
 *         "keys": ["enforcement", "protectedPaths"],   every configuration key it reads
 *         "failure": { "crash": "deny", "unreadableInput": "deny" },
 *         "stdin": { "idleMs": 4000, "maxBytes": 8388608, "onLimit": "deny" }
 *       }
 *     }
 *   }
 *
 * Classes: `gate` decides before a call runs and fails closed; `stop-gate` can send a turn back
 * (Stop, SubagentStop) and, on a crash or unreadable input, blocks once and then passes
 * (`block-once`, lib/stop-gate.mjs); `context` adds text to
 * the session; `record` only writes a ledger or a metric. The failure policy is a declaration that
 * `test/hook-failure-policy.test.mjs` proves against the real script, one test per hook.
 *
 * A declaration is data, never code. Nothing here imports a hook script: a script runs on import.
 *
 *   loadHookRegistry({ pluginsDir, enabled })
 *     -> { registrations, unregistered, stale, invalid, unreadable }
 *   effectiveState(declaration, { cfg, initialised }) -> { state, reason }
 *   hooksCommand(args, { root, cfg, initialised, enabled }) -> exit code (0 clean, 1 violations,
 *     2 could-not-measure)
 */

import fs from 'node:fs';
import path from 'node:path';
import { defaultPluginsDir, pluginRoots } from './plugins.mjs';
import { stdinInForce } from './stdin-limits.mjs';

export const HOOK_REGISTRY_FILE = path.join('data', 'hook-registry.json');
export const HOOKS_FILE = path.join('hooks', 'hooks.json');
export const HOOK_CLASSES = Object.freeze(['gate', 'stop-gate', 'context', 'record']);
export const FAILURE_POLICIES = Object.freeze(['deny', 'block-once', 'no-opinion']);
/** What a payload at a stdin limit may do: never `block-once`, which needs a payload or a crash. */
export const LIMIT_POLICIES = Object.freeze(['deny', 'no-opinion']);
/** The version of the `--json` output. A CLI output with a format number, not a contract schema. */
export const HOOKS_LIST_FORMAT = 1;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const ID = /^[a-z][a-z0-9-]{0,63}$/;
const KEY = /^[A-Za-z][A-Za-z0-9]*(?:\.[A-Za-z][A-Za-z0-9]*)*$/;
const positiveInt = (v) => Number.isInteger(v) && v > 0;

/** `{ value }` for a file that parses, `{ absent: true }` when it is not there, else `{ error }`. */
function readJsonFile(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return { absent: true };
    return { error: `cannot be read (${err.code})` };
  }
  try { return { value: JSON.parse(text.replace(/^﻿/, '')) }; } catch { return { error: 'is not valid JSON' }; }
}

/** A normalised declaration, or `{ error }` saying what is wrong with it. */
function parseDeclaration(decl) {
  if (!isObject(decl)) return { error: 'must be an object' };
  if (typeof decl.id !== 'string' || !ID.test(decl.id)) return { error: '"id" must be a lowercase slug' };
  if (!HOOK_CLASSES.includes(decl.class)) return { error: `"class" must be one of ${HOOK_CLASSES.join(', ')}` };
  if (typeof decl.summary !== 'string' || !decl.summary.trim()) return { error: '"summary" must be a non-empty string' };
  const failure = decl.failure;
  if (!isObject(failure) || !FAILURE_POLICIES.includes(failure.crash) || !FAILURE_POLICIES.includes(failure.unreadableInput)) {
    return { error: `"failure" must be { "crash", "unreadableInput" }, each one of ${FAILURE_POLICIES.join(', ')}` };
  }
  const keys = decl.keys ?? [];
  if (!Array.isArray(keys) || !keys.every((k) => typeof k === 'string' && KEY.test(k))) return { error: '"keys" must be a list of dotted configuration keys' };
  const switches = decl.switches ?? [];
  const validSwitch = (s) => isObject(s) && typeof s.key === 'string' && KEY.test(s.key) && Array.isArray(s.off) && s.off.length > 0;
  if (!Array.isArray(switches) || !switches.every(validSwitch)) return { error: '"switches" must be a list of { "key", "off": [values] }' };
  const undeclared = switches.map((s) => s.key).filter((k) => !keys.includes(k));
  if (undeclared.length) return { error: `"keys" must list every switch key; missing ${undeclared.join(', ')}` };
  let stdin = null;
  if (decl.stdin !== undefined) {
    const s = decl.stdin;
    if (!isObject(s) || !positiveInt(s.idleMs) || !positiveInt(s.maxBytes) || !LIMIT_POLICIES.includes(s.onLimit)) {
      return { error: `"stdin" must be { "idleMs", "maxBytes" } as positive integers and "onLimit" one of ${LIMIT_POLICIES.join(', ')}` };
    }
    // `fixed`: the hook reads no configuration, so the setting `hookStdin` cannot move its limits.
    stdin = { idleMs: s.idleMs, maxBytes: s.maxBytes, onLimit: s.onLimit, ...(s.fixed === true ? { fixed: true } : {}) };
  }
  return {
    id: decl.id,
    class: decl.class,
    summary: decl.summary.trim(),
    requiresInit: decl.requiresInit !== false,
    switches: switches.map((s) => ({ key: s.key, off: [...s.off] })),
    keys: [...keys],
    failure: { crash: failure.crash, unreadableInput: failure.unreadableInput },
    stdin,
  };
}

/** The script a `hooks.json` entry runs: the first `.mjs` argument's file name, else the command. */
function scriptOf(hook) {
  const args = Array.isArray(hook.args) ? hook.args.filter((a) => typeof a === 'string') : [];
  const script = args.find((a) => /\.[cm]?js$/.test(a));
  return script ? script.split(/[\\/]/).pop() : String(hook.command ?? '');
}

/** Every `{ event, matcher, script, timeout, onFailure }` of a parsed hooks.json, in file order. */
export function registrationsOf(hooksJson) {
  const out = [];
  const events = isObject(hooksJson) && isObject(hooksJson.hooks) ? hooksJson.hooks : {};
  for (const [event, groups] of Object.entries(events)) {
    for (const group of Array.isArray(groups) ? groups : []) {
      for (const hook of Array.isArray(group?.hooks) ? group.hooks : []) {
        if (!isObject(hook)) continue;
        out.push({
          event,
          matcher: typeof group.matcher === 'string' ? group.matcher : '',
          script: scriptOf(hook),
          timeout: typeof hook.timeout === 'number' ? hook.timeout : null,
          onFailure: typeof hook.onFailure === 'string' ? hook.onFailure : null,
        });
      }
    }
  }
  return out;
}

/**
 * Join every enabled plugin's hooks.json with its declarations. `enabled` null means every plugin
 * found, as for packs and config keys.
 *  - registrations: one row per hooks.json entry that has a valid declaration;
 *  - unregistered:  entries whose script has no declaration (a hook nobody described);
 *  - stale:         declarations no entry uses;
 *  - invalid:       declarations that are malformed, or whose id another plugin declared first;
 *  - unreadable:    a hooks.json or registry file that exists and could not be read.
 */
export function loadHookRegistry({ pluginsDir = defaultPluginsDir(), enabled = null } = {}) {
  const result = { registrations: [], unregistered: [], stale: [], invalid: [], unreadable: [] };
  const idOwner = new Map();
  for (const p of pluginRoots(pluginsDir)) {
    if (enabled !== null && !enabled.has(p.name)) continue;
    const hooksFile = path.join(p.root, HOOKS_FILE);
    const hooks = readJsonFile(hooksFile);
    if (hooks.absent) continue;
    if (hooks.error) { result.unreadable.push({ plugin: p.name, file: hooksFile, message: hooks.error }); continue; }
    const registryFile = path.join(p.root, HOOK_REGISTRY_FILE);
    const registry = readJsonFile(registryFile);
    if (registry.error) { result.unreadable.push({ plugin: p.name, file: registryFile, message: registry.error }); continue; }
    const declared = !registry.absent && isObject(registry.value) && isObject(registry.value.hooks) ? registry.value.hooks : {};
    if (!registry.absent && !(isObject(registry.value) && isObject(registry.value.hooks))) {
      result.invalid.push({ plugin: p.name, file: registryFile, script: null, message: 'must contain { "hooks": { "<script>": { ... } } }' });
    }
    const parsed = new Map();
    for (const [script, raw] of Object.entries(declared)) {
      const decl = parseDeclaration(raw);
      if (decl.error) { result.invalid.push({ plugin: p.name, file: registryFile, script, message: decl.error }); continue; }
      const owner = idOwner.get(decl.id);
      if (owner && owner !== `${p.name}/${script}`) {
        result.invalid.push({ plugin: p.name, file: registryFile, script, message: `id "${decl.id}" is already declared by ${owner}` });
        continue;
      }
      idOwner.set(decl.id, `${p.name}/${script}`);
      parsed.set(script, decl);
    }
    const used = new Set();
    for (const reg of registrationsOf(hooks.value)) {
      const decl = parsed.get(reg.script);
      if (!decl) {
        // A malformed declaration is already reported as invalid; do not report it twice.
        if (!Object.hasOwn(declared, reg.script)) result.unregistered.push({ plugin: p.name, ...reg });
        continue;
      }
      used.add(reg.script);
      result.registrations.push({ plugin: p.name, ...reg, ...decl });
    }
    for (const script of parsed.keys()) if (!used.has(script)) result.stale.push({ plugin: p.name, file: registryFile, script });
  }
  return result;
}

const valueAt = (cfg, key) => key.split('.').reduce((v, part) => (isObject(v) ? v[part] : undefined), cfg);

/**
 * What a declared hook does in this project: `on`, `off` (a switch key holds an off value) or
 * `inactive` (it waits for `emberdoor init`). The reason names the key and the value, so the line
 * says what to change.
 */
export function effectiveState(decl, { cfg = {}, initialised = true } = {}) {
  if (decl.requiresInit && !initialised) return { state: 'inactive', reason: 'the project has not run `emberdoor init`' };
  for (const sw of decl.switches) {
    const value = valueAt(cfg, sw.key);
    if (sw.off.some((off) => off === value)) return { state: 'off', reason: `${sw.key} is ${JSON.stringify(value)}` };
  }
  return { state: 'on', reason: '' };
}

/** `Event (matcher)`, the way the listing and the docs table print where a hook is registered. */
export const whereOf = (reg) => (reg.matcher ? `${reg.event} (${reg.matcher})` : reg.event);

/**
 * The language-neutral cells of the documentation table, one row per registration: every cell is
 * an id, a key or a closed word, so the same rows serve both locales (site/scripts/gen-hook-registry.mjs).
 */
export function registryRows(registrations) {
  return registrations.map((r) => ({
    id: r.id,
    plugin: r.plugin,
    class: r.class,
    event: r.event,
    matcher: r.matcher,
    keys: r.switches.map((s) => s.key),
    crash: r.failure.crash,
    unreadableInput: r.failure.unreadableInput,
    stdin: r.stdin,
  }));
}

const pad = (s, n) => String(s).padEnd(n);

function printList(rows, problems) {
  const scripts = new Set(rows.map((r) => `${r.plugin}/${r.script}`));
  console.log(`${rows.length} hook registration(s), ${scripts.size} script(s), from the enabled plugins' hooks.json\n`);
  const head = ['state', 'class', 'plugin', 'id', 'registered on', 'switch key', 'crash', 'unreadable input'];
  const cells = rows.map((r) => [
    r.state, r.class, r.plugin, r.id, whereOf(r), r.switches.map((s) => s.key).join(', ') || '-', r.failure.crash, r.failure.unreadableInput,
  ]);
  const widths = head.map((h, i) => Math.max(h.length, ...cells.map((c) => c[i].length)));
  const line = (c) => c.map((v, i) => pad(v, widths[i])).join('  ').trimEnd();
  console.log(line(head));
  for (const c of cells) console.log(line(c));
  const notOn = rows.filter((r) => r.state !== 'on');
  if (notOn.length) {
    console.log('\nNot running here:');
    for (const id of new Set(notOn.map((r) => r.id))) {
      const r = notOn.find((x) => x.id === id);
      console.log(`  ${id}: ${r.state}, ${r.reason}`);
    }
  }
  for (const p of problems) console.log(p);
}

/**
 * `emberdoor hooks list [--json] [--plugins-dir <dir>]`. Exit 0 when every registration is
 * declared, 1 when one is not (or a declaration is stale or malformed), 2 when a hooks.json or a
 * registry file could not be read: "could not look" is never reported as "nothing missing".
 */
export function hooksCommand(args, { cfg = {}, initialised = true, enabled = null, pluginsDir } = {}) {
  const [sub, ...rest] = args;
  const usage = 'usage: emberdoor hooks list [--json] [--plugins-dir <dir>]';
  if (sub !== 'list') { console.error(usage); return 1; }
  let json = false;
  let dir = pluginsDir;
  for (let i = 0; i < rest.length; i += 1) {
    if (rest[i] === '--json') json = true;
    else if (rest[i] === '--plugins-dir' && rest[i + 1]) { dir = path.resolve(rest[i + 1]); i += 1; }
    else { console.error(`unknown option "${rest[i]}"\n${usage}`); return 1; }
  }
  const loaded = loadHookRegistry({ ...(dir ? { pluginsDir: dir } : {}), enabled });
  const limits = (r) => {
    if (!r.stdin) return {};
    const { idleMs, maxBytes } = stdinInForce(r, loaded.registrations, cfg.hookStdin);
    return { stdin: { ...r.stdin, idleMs, maxBytes } };
  };
  const rows = loaded.registrations.map((r) => ({ ...r, ...effectiveState(r, { cfg, initialised }), ...limits(r) }));
  const exit = loaded.unreadable.length ? 2 : (loaded.unregistered.length || loaded.stale.length || loaded.invalid.length ? 1 : 0);
  if (json) {
    console.log(JSON.stringify({
      format: HOOKS_LIST_FORMAT,
      initialised,
      registrations: rows,
      unregistered: loaded.unregistered,
      stale: loaded.stale.map(({ plugin, script }) => ({ plugin, script })),
      invalid: loaded.invalid.map(({ plugin, script, message }) => ({ plugin, script, message })),
      unreadable: loaded.unreadable.map(({ plugin, message }) => ({ plugin, message })),
    }, null, 2));
    return exit;
  }
  const problems = [
    ...loaded.unregistered.map((u) => `\nNOT IN THE REGISTRY: ${u.plugin} registers ${u.script} on ${whereOf(u)} and data/hook-registry.json does not declare it.`),
    ...loaded.stale.map((s) => `\nSTALE: ${s.plugin} declares ${s.script} and no hooks.json entry runs it.`),
    ...loaded.invalid.map((s) => `\nINVALID: ${s.plugin} data/hook-registry.json${s.script ? `, ${s.script}` : ''}: ${s.message}.`),
    ...loaded.unreadable.map((s) => `\ncould-not-measure: ${s.plugin}: ${path.basename(s.file)} ${s.message}.`),
  ];
  printList(rows, problems);
  return exit;
}
