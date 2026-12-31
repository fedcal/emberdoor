/**
 * Plugin-owned settings of `.emberdoor/config.json` (issue #164). Node standard library only.
 *
 * The kernel type-checks the settings it reads itself (CONFIG_RULES in lib/emberdoor.mjs) and used
 * to call everything else an "unknown setting", including keys a vertical plugin's hook reads.
 * Teaching the kernel those keys would make it know its verticals. Instead a plugin DECLARES its
 * keys in `data/config-keys.json`, and the kernel loads the declarations of the ENABLED plugins:
 *
 *   {
 *     "namespace": "acme",                         one top-level key of config.json, an object
 *     "keys": {
 *       "ledger": { "type": "boolean", "readBy": ["hooks/x.mjs"], "description": "..." },
 *       "auth":   { "type": ["string", "object"] },
 *       "limits": { "type": "object", "members": ["bank"] }     the only settings it may hold
 *     }
 *   }
 *
 * A declaration is data, never code: `type` is one name, or a list of names, from PLUGIN_KEY_TYPES.
 * It cannot claim a kernel setting or a namespace another plugin declared first (plugins are read
 * in name order), so a plugin can neither redefine `enforcement` nor shadow another plugin. The
 * kernel only REPORTS on these keys (`emberdoor doctor`); the value in config.json is never
 * altered, because the plugin's own hook reads the file itself. A key no enabled plugin declares
 * is still an unknown setting; when it is a section, each setting in it is named, so that a misspelled
 * one can be found without judging the whole section.
 *
 *   loadPluginConfigKeys({ pluginsDir, enabled, reserved })
 *     -> { namespaces: { [ns]: { plugin, file, keys } }, problems: [{ plugin, file, message }],
 *          issuesFor(key, value) }     issuesFor is what readConfig() takes as `pluginIssues`:
 *                                      null when no enabled plugin declares `key` and it holds no
 *                                      settings of its own, else string[].
 */

import fs from 'node:fs';
import path from 'node:path';
import { defaultPluginsDir, pluginRoots } from './plugins.mjs';
import { shown, shownJson } from './write-rules.mjs';

export const PLUGIN_CONFIG_FILE = path.join('data', 'config-keys.json');
export const PLUGIN_KEY_TYPES = Object.freeze(['boolean', 'string', 'number', 'object', 'array']);

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const NAME = /^[a-z][A-Za-z0-9]*$/;
const TYPE_CHECK = {
  boolean: (v) => typeof v === 'boolean',
  string: (v) => typeof v === 'string',
  number: (v) => typeof v === 'number' && Number.isFinite(v),
  object: isObject,
  array: Array.isArray,
};
const TYPE_WORDS = { boolean: 'true or false', string: 'a string', number: 'a number', object: 'an object', array: 'an array' };

/** `{ keys }` for a well-formed declaration, or `{ error }` saying what is wrong with it. */
function parseDeclaration(raw, reserved) {
  if (!isObject(raw)) return { error: 'must contain a JSON object' };
  const ns = raw.namespace;
  if (typeof ns !== 'string' || !NAME.test(ns)) return { error: '"namespace" must be one top-level key name (letters and digits, starting with a lowercase letter)' };
  if (reserved.includes(ns)) return { error: `"${ns}" is a kernel setting; a plugin cannot declare it` };
  if (!isObject(raw.keys) || !Object.keys(raw.keys).length) return { error: '"keys" must be a non-empty object of key declarations' };
  const keys = {};
  for (const [name, decl] of Object.entries(raw.keys)) {
    if (!NAME.test(name)) return { error: `key "${name}" is not a valid key name` };
    const types = isObject(decl) ? [].concat(decl.type) : [];
    if (!types.length || !types.every((t) => PLUGIN_KEY_TYPES.includes(t))) {
      return { error: `key "${name}" has type ${JSON.stringify(isObject(decl) ? decl.type : decl)}; use one or more of ${PLUGIN_KEY_TYPES.join(', ')}` };
    }
    if (decl.members !== undefined && !(Array.isArray(decl.members) && decl.members.length && decl.members.every((m) => NAME.test(m)) && types.includes('object'))) {
      return { error: `key "${name}" has "members", which must be a list of key names, on a key that may be an object` };
    }
    keys[name] = {
      types,
      ...(decl.members ? { members: decl.members } : {}),
      readBy: Array.isArray(decl.readBy) ? decl.readBy.filter((x) => typeof x === 'string') : [],
      description: typeof decl.description === 'string' ? decl.description : '',
    };
  }
  return { namespace: ns, keys };
}

const expected = (types) => types.map((t) => TYPE_WORDS[t]).join(' or ');

function issuesOf(ns, entry, value) {
  if (!isObject(value)) return [`config.json: "${ns}" must be an object (the settings of ${entry.plugin}), got ${shownJson(value)}`];
  const issues = [];
  for (const [key, v] of Object.entries(value)) {
    const decl = Object.hasOwn(entry.keys, key) ? entry.keys[key] : null;
    if (!decl) issues.push(`config.json: unknown setting "${ns}.${shown(key)}" — ${entry.plugin} declares no such key`);
    else if (!decl.types.some((t) => TYPE_CHECK[t](v))) {
      issues.push(`config.json: "${ns}.${key}" must be ${expected(decl.types)}, got ${shownJson(v)} — declared by ${entry.plugin}`);
    } else if (decl.members && isObject(v)) {
      issues.push(...Object.keys(v).filter((m) => !decl.members.includes(m)).map((m) => `config.json: unknown setting "${ns}.${key}.${shown(m)}" — ${entry.plugin} reads only ${decl.members.join(', ')} there`));
    }
  }
  return issues;
}

/** Every setting inside a section nobody declares, as `section.setting`: nothing reads any of them. */
const settingsIn = (at, value) => Object.entries(value).flatMap(([k, v]) => (isObject(v) && Object.keys(v).length ? settingsIn(`${at}.${shown(k)}`, v) : [`${at}.${shown(k)}`]));

function undeclared(ns, value) {
  if (!isObject(value) || !Object.keys(value).length) return null;
  const names = settingsIn(shown(ns), value).map((k) => `"${k}"`).join(', ');
  return [`config.json: unknown setting "${shown(ns)}" — no enabled plugin declares this section, so nothing reads ${names}`];
}

/** Declarations of every enabled plugin. `enabled` null means every plugin found, as for packs. */
export function loadPluginConfigKeys({ pluginsDir = defaultPluginsDir(), enabled = null, reserved = [] } = {}) {
  const namespaces = {};
  const problems = [];
  for (const p of pluginRoots(pluginsDir)) {
    if (enabled !== null && !enabled.has(p.name)) continue;
    const file = path.join(p.root, PLUGIN_CONFIG_FILE);
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch (err) {
      if (err.code !== 'ENOENT' && err.code !== 'ENOTDIR') problems.push({ plugin: p.name, file, message: `cannot be read (${err.code})` });
      continue;
    }
    let raw;
    try { raw = JSON.parse(text.replace(/^﻿/, '')); } catch {
      problems.push({ plugin: p.name, file, message: 'is not valid JSON' });
      continue;
    }
    const d = parseDeclaration(raw, reserved);
    if (d.error) { problems.push({ plugin: p.name, file, message: d.error }); continue; }
    if (namespaces[d.namespace]) {
      problems.push({ plugin: p.name, file, message: `"${d.namespace}" is already declared by ${namespaces[d.namespace].plugin}` });
      continue;
    }
    namespaces[d.namespace] = { plugin: p.name, file, keys: d.keys };
  }
  const issuesFor = (key, value) => (Object.hasOwn(namespaces, key) ? issuesOf(key, namespaces[key], value) : undeclared(key, value));
  return { namespaces, problems, issuesFor };
}
