/**
 * Deny and ask rules written while the product had another name.
 *
 * Claude Code follows a plugin's rename for `Skill(...)` and `Agent(...)` rules, but not for the
 * name of an MCP tool (measured on 2.1.358): a person's deny rule on one of our tools stops
 * matching without a word. hooks/connector-gate.mjs asks this file whether such a rule covers the
 * call under another of our names (lib/names.mjs) and applies it.
 *
 * It only tightens. Allow rules are never read. A rule that matches the tool's present name is
 * left to Claude Code. A settings file that cannot be read gives no rule, as it gives none in
 * Claude Code. Matching follows https://code.claude.com/docs/en/permissions (read 2026-12-24).
 *
 * Out of reach, because no hook can read them: rules delivered by a management server, an MDM
 * profile or the registry, and rules given on the command line.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ruleNamed, toolAliases } from './names.mjs';
import { readPlain } from './safe-write.mjs';

const PARAMETER_RULE = /^([^()]+)\(\s*([^:()]+?)\s*:\s*(.*?)\s*\)$/s;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Glob match where `*` is any text, ignoring letter case. Linear steps back, so never exponential. */
function globMatch(pattern, text) {
  const p = pattern.toLowerCase();
  const t = text.toLowerCase();
  let [i, j, star, mark] = [0, 0, -1, 0];
  while (j < t.length) {
    if (p[i] === '*') { star = i; mark = j; i += 1; } else if (i < p.length && p[i] === t[j]) { i += 1; j += 1; } else if (star >= 0) { i = star + 1; mark += 1; j = mark; } else return false;
  }
  while (p[i] === '*') i += 1;
  return i === p.length;
}

/** `mcp__server__tool` gives `mcp__server`: a rule may name the whole server. */
const serverOf = (tool) => tool.slice(0, tool.indexOf('__', 5));

const coversTool = (pattern, tool) => globMatch(pattern, tool) || globMatch(pattern, serverOf(tool));

function valueMatches(pattern, value) {
  if (Array.isArray(value)) return value.some((v) => valueMatches(pattern, v));
  // Documented: an object matches without looking at the value written in the rule.
  return value !== undefined && ((value !== null && typeof value === 'object') || globMatch(pattern, String(value)));
}

function covers(rule, tool, input) {
  if (!rule.includes('(')) return coversTool(rule, tool);
  const m = PARAMETER_RULE.exec(rule);
  if (!m || m[1].includes('*') || m[1].toLowerCase() !== tool.toLowerCase()) return false;
  return Object.entries(isObj(input) ? input : {}).some(([k, v]) => k.toLowerCase() === m[2].toLowerCase() && valueMatches(m[3], v));
}

/**
 * The strictest rule that covers this call only under another of our names:
 * { decision: 'deny' | 'ask', rule } or null.
 */
export function matchRenamedRule(tool, input, rules) {
  const aliases = toolAliases(tool);
  if (!aliases.length) return null;
  for (const decision of ['deny', 'ask']) {
    const rule = (rules[decision] || []).find((r) => typeof r === 'string' && r
      && aliases.some((a) => covers(r, a, input)) && !covers(r, tool, input));
    if (rule) return { decision, rule };
  }
  return null;
}

/** The deny and ask rules that name something of ours under another name and have no present twin. */
export function rulesToRename(rules, product, { server = false } = {}) {
  return ['deny', 'ask'].flatMap((kind) => rules[kind].filter((r) => !rules[kind].includes(ruleNamed(product, r, { server }))));
}

/** What to tell the person about those rules at the start of a session, or null. `server`: names.mjs, ruleNamed(). */
export function renamedRulesMessage(rules, product, { server = false } = {}) {
  const n = rulesToRename(rules, product, { server }).length;
  if (!n) return null;
  return `${n} of your deny or ask rules ${n === 1 ? 'names' : 'name'} a tool, agent or skill of this plugin under another name it had. `
    + 'For MCP tools the plugin still applies them; Claude Code itself does not.\n'
    + 'What to do: run `emberdoor migrate` to see the rules to add under the present name.';
}

/* ---------------------------------------------------------------- settings files */

/** The system folders of file-based managed settings, per platform. */
export function managedSettingsDirs(platform = process.platform) {
  if (platform === 'darwin') return ['/Library/Application Support/ClaudeCode'];
  if (platform === 'win32') return ['C:\\Program Files\\ClaudeCode'];
  // WSL can be told to follow the Windows policy.
  return ['/etc/claude-code', '/mnt/c/Program Files/ClaudeCode'];
}

const readText = (file) => { try { return readPlain(file).replace(/^\uFEFF/, ''); } catch { return null; } };

export function managedFiles(dir) {
  const dropIn = path.join(dir, 'managed-settings.d');
  let names = [];
  try { names = fs.readdirSync(dropIn).filter((f) => f.endsWith('.json')).sort(); } catch { /* none */ }
  return [path.join(dir, 'managed-settings.json'), ...names.map((f) => path.join(dropIn, f))];
}

/** `dir` and its parents up to the repository root; `dir` alone outside a repository. */
function upToRepository(dir) {
  const chain = [];
  for (let cur = path.resolve(dir); ; cur = path.dirname(cur)) {
    chain.push(cur);
    if (fs.existsSync(path.join(cur, '.git'))) return chain;
    if (path.dirname(cur) === cur) return [path.resolve(dir)];
  }
}

/** The main checkout of a linked worktree, where Claude Code keeps the local settings; else null. */
function mainCheckout(root) {
  const gitDir = /^gitdir:\s*(.+?)\s*$/m.exec(readText(path.join(root, '.git')) ?? '')?.[1];
  if (!gitDir) return null;
  const full = path.resolve(root, gitDir);
  const common = readText(path.join(full, 'commondir'));
  return common === null ? null : path.dirname(path.resolve(full, common.trim()));
}

/** CLAUDE_CONFIG_DIR when it is a relative path, else null: such a path is another folder from each place it is read in. */
export const relativeSetting = (env = process.env) => (env.CLAUDE_CONFIG_DIR && !path.isAbsolute(env.CLAUDE_CONFIG_DIR) ? env.CLAUDE_CONFIG_DIR : null);

/**
 * The folders the user's own settings may be in. One, unless CLAUDE_CONFIG_DIR is relative: then the folder it
 * names from `from` and from every folder above, and ~/.claude, because the session may have started in any of
 * them. For reading rules that only tighten, never for choosing a place to write.
 */
export function userConfigDirs(from, env = process.env, home = os.homedir()) {
  const relative = relativeSetting(env);
  if (!relative) return [path.dirname(userSettingsFile(env, home))];
  const above = (dir) => (path.dirname(dir) === dir ? [dir] : [dir, ...above(path.dirname(dir))]);
  return [...new Set([...from.filter(Boolean).flatMap((d) => above(path.resolve(d))).map((d) => path.resolve(d, relative)), path.join(home, '.claude')])];
}

/** The user's own settings file. */
export function userSettingsFile(env = process.env, home = os.homedir()) {
  return path.join(env.CLAUDE_CONFIG_DIR || path.join(home, '.claude'), 'settings.json');
}

/** Every settings file whose rules may apply in `cwd`, whether it exists or not. */
export function settingsFiles({
  cwd, projectDir = null, configDirs = userConfigDirs([cwd, projectDir]), managedDirs = managedSettingsDirs(),
}) {
  const project = [cwd, projectDir].filter(Boolean).flatMap((d) => {
    const chain = upToRepository(d);
    const main = mainCheckout(chain[chain.length - 1]);
    return [
      ...chain.flatMap((x) => [path.join(x, '.claude', 'settings.json'), path.join(x, '.claude', 'settings.local.json')]),
      ...(main ? [path.join(main, '.claude', 'settings.local.json')] : []),
    ];
  });
  return [...new Set([...configDirs.map((d) => path.join(d, 'settings.json')), ...project, ...managedDirs.flatMap(managedFiles)])];
}

/** The deny and ask rules of those files, each once. */
export function permissionRules(files) {
  const out = { deny: new Set(), ask: new Set() };
  for (const file of files) {
    let data = null;
    try { data = JSON.parse(readText(file) ?? 'null'); } catch { /* no rule, as in Claude Code */ }
    for (const kind of ['deny', 'ask']) {
      const list = data?.permissions?.[kind];
      for (const r of Array.isArray(list) ? list : []) if (typeof r === 'string') out[kind].add(r);
    }
  }
  return { deny: [...out.deny], ask: [...out.ask] };
}
