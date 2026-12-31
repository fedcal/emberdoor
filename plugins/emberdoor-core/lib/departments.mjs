/**
 * The directory of departments (ROADMAP M110, REQ-CONS-ORG-005). Node standard library only.
 *
 * data/departments.json says which departments exist or are planned; what is really on this
 * machine is read from the plugin manifests, so a planned department that has arrived shows its
 * own status without an edit here. A project may add its own in .emberdoor/departments.json (the
 * same row shape without `status`); it cannot redefine one of ours.
 *
 *   directory({ root, pluginsDir, enabled, source })   { lines, rows, problems } ; a problem is a sentence.
 *   departmentsCommand(args, { root })                 `emberdoor departments`: 0 clean, 1 problems, 2 unreadable.
 *
 * `source: true` (--plugins-dir) reads a source tree, where a shipped department with no plugin is
 * a problem, and so is an agent that no department gives a reason to exist (REQ-CONS-ORG-033), or two agents
 * with the same one. On a user's machine a missing plugin only means that it is not installed.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { paths } from './emberdoor.mjs';
import { defaultPluginsDir, enabledPluginNames, pluginRoots } from './plugins.mjs';
import { entry, readText, why } from './read-whole.mjs';
import { parseJson } from './register-rows.mjs';
import { brief, isFilled, isObject, printJson } from './register-values.mjs';

const FILE = fileURLToPath(new URL('../data/departments.json', import.meta.url));
const SCHEMAS = fileURLToPath(new URL('../schemas/', import.meta.url));
/** A reason is one sentence. */
const LONGEST = 200;
const ID = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
function read(f) {
  let text;
  try { text = readText(f); } catch (e) { throw new Error(`${path.basename(f)} cannot be read (${why(e)})`); }
  const { doc, error } = parseJson(text.replace(/^\uFEFF/, ''));
  if (error) throw new Error(`${path.basename(f)} ${error}`);
  return doc;
}

function rowProblems(r, lines, own) {
  if (!isObject(r) || !ID.test(r.id ?? '')) return [`a department has no usable id: ${JSON.stringify(r?.id)}`];
  const out = [];
  if (!isFilled(r.owner)) out.push('has no owner');
  if (!Object.hasOwn(lines, r.line)) out.push(`names the line ${JSON.stringify(r.line)}, which does not exist`);
  if (!own && !['shipped', 'planned'].includes(r.status)) out.push('its status must be shipped or planned');
  if (r.status === 'planned' && !/^M\d+$/.test(r.milestone ?? '')) out.push('is planned and names no milestone');
  for (const c of [...(r.emits ?? []), ...(r.accepts ?? [])]) if (!fs.existsSync(path.join(SCHEMAS, `${c}.schema.json`))) out.push(`names the contract ${c}, which does not exist`);
  // A role is an agent the department relies on, its own or one another plugin ships, and why.
  for (const role of r.roles ?? []) {
    if (!/^[a-z0-9-]+:[a-z0-9-]+$/.test(role?.agent ?? '')) out.push(`has a role whose agent is not written plugin:name: ${JSON.stringify(role?.agent)}`);
    else if (!isFilled(role.reason)) out.push(`names the role agent ${role.agent} with no reason`);
    else if (role.reason.length > LONGEST) out.push(`gives ${role.agent} a reason of more than ${LONGEST} characters`);
  }
  return out.map((m) => `${r.id} ${m}`);
}

/** Each agent file of a source tree has a role in some department, and no two agents exist for the same reason. */
function reasonProblems(departments, installed) {
  const roles = departments.flatMap((r) => r.roles ?? []).filter((r) => isFilled(r?.agent) && isFilled(r.reason));
  const listed = new Set(roles.map((r) => r.agent));
  const shipped = [...installed].flatMap(([plugin, at]) => {
    const dir = path.join(at, 'agents');
    return entry(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => `${plugin}:${f.slice(0, -3)}`) : [];
  });
  const first = new Map();
  const same = [];
  for (const { agent, reason } of roles) {
    const key = reason.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (!first.has(key)) first.set(key, agent);
    else if (first.get(key) !== agent) same.push(`${first.get(key)} and ${agent} have the same reason`);
  }
  return [...shipped.filter((a) => !listed.has(a)).map((a) => `the agent ${a} has no reason: give it a row in the roles of a department`), ...same];
}

export function directory({ root = process.cwd(), pluginsDir = defaultPluginsDir(), enabled = enabledPluginNames({ root }), source = false, file = FILE } = {}) {
  const { lines, departments } = read(file);
  const installed = new Map(pluginRoots(pluginsDir).map((p) => [p.name, p.root]));
  const problems = departments.flatMap((r) => rowProblems(r, lines, false));
  const ids = departments.map((r) => r.id);
  problems.push(...ids.filter((id, i) => ids.indexOf(id) !== i).map((id) => `${id} is listed twice`));

  let own = [];
  const mine = path.join(paths(root).base, 'departments.json');
  if (entry(mine)) { // a link that leads nowhere is there, and cannot be read
    own = read(mine)?.departments;
    if (!Array.isArray(own)) throw new Error('.emberdoor/departments.json must hold a "departments" list');
    problems.push(...own.flatMap((r) => rowProblems(r, lines, true)));
    problems.push(...own.filter((r) => ids.includes(r?.id)).map((r) => `${r.id} is one of our departments: .emberdoor/departments.json cannot redefine it`));
    own = own.filter((r) => isObject(r) && !ids.includes(r.id)).map((r) => ({ ...r, status: 'project' }));
  }
  if (source) {
    problems.push(...departments.filter((r) => r.status === 'shipped' && !installed.has(r.id)).map((r) => `${r.id} is listed as shipped, but there is no such plugin`));
    for (const r of departments) {
      for (const { agent = '' } of r.roles ?? []) {
        const [plugin, name] = agent.split(':');
        if (name && !entry(path.join(installed.get(plugin) ?? path.join(pluginsDir, plugin), 'agents', `${name}.md`))) problems.push(`${r.id} names the role agent ${agent}, and there is no such agent`);
      }
    }
    problems.push(...reasonProblems(departments, installed));
    problems.push(...[...installed.keys()].filter((n) => !ids.includes(n)).map((n) => `${n} is a plugin with no department`));
  }
  const rows = [...departments, ...own].map((r) => {
    const at = installed.get(r.id);
    const marker = at ? read(path.join(at, '.claude-plugin', 'plugin.json')).metadata?.emberdoor?.status ?? null : null;
    return { ...r, installed: Boolean(at), enabled: Boolean(at) && (enabled === null || enabled.has(r.id)), marker };
  });
  return { lines, rows, problems };
}

export function departmentsCommand(args, { root, out = console.log, errOut = console.error } = {}) {
  const at = args.indexOf('--plugins-dir');
  const extra = args.filter((a, i) => a !== '--json' && !(at >= 0 && (i === at || i === at + 1)));
  if (extra.length || (at >= 0 && !args[at + 1])) { errOut('usage: emberdoor departments [--json] [--plugins-dir <dir>]'); return 2; }
  let d;
  try { d = directory({ root, ...(at >= 0 ? { pluginsDir: path.resolve(args[at + 1]), enabled: null, source: true } : {}) }); } catch (e) {
    errOut(`could not measure: ${brief(e.message)}`);
    return 2;
  }
  if (args.includes('--json')) out(printJson(d));
  else {
    for (const [line, title] of Object.entries(d.lines)) {
      const rows = d.rows.filter((r) => r.line === line);
      if (!rows.length) continue;
      out(`\n${title}`);
      for (const r of rows) {
        const state = r.status === 'project' ? 'yours' : r.enabled ? 'on' : r.installed ? 'installed, off' : r.status === 'planned' ? `planned (${r.milestone})` : 'not installed';
        out(`  ${r.id.padEnd(24)} ${(state + (r.marker && r.marker !== 'stable' ? `, ${r.marker}` : '')).padEnd(26)} ${brief(r.owner)}`);
      }
    }
    for (const p of d.problems) out(`problem: ${brief(p)}`);
  }
  return d.problems.length ? 1 : 0;
}
