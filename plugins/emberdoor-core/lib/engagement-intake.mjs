/**
 * Before the work starts (ROADMAP M110): is an engagement needed, can we do what is asked, who is there to
 * do it. Node standard library only. Each function reads; none writes or starts an agent.
 *
 *   intake(plan)                    { met: [{ id, says, found }], unknown: [agent] }
 *   acceptance(doc, { root })       { gaps, notes, findings } ; a gap not named in scope.out is a finding.
 *   staffing(doc, { root, manifests })  { departments, unavailable, notListed }
 */

import fs from 'node:fs';
import path from 'node:path';

import { directory } from './departments.mjs';
import { defaultPluginsDir, pluginRoots } from './plugins.mjs';
import { readText } from './read-whole.mjs';
import { agentSlug } from './register-values.mjs';
import { loadActs } from './reserved-acts.mjs';

const data = (name) => JSON.parse(fs.readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8'));
export const intakeRules = () => data('engagement-intake.json').conditions;

function agentFiles(root) {
  const dir = path.join(root, 'agents');
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort().map((f) => path.join(dir, f)) : [];
}

/** Every agent on this machine: { name, plugin, model }. */
export function agentsHere({ pluginsDir = defaultPluginsDir() } = {}) {
  return pluginRoots(pluginsDir).flatMap((p) => agentFiles(p.root).map((f) => {
    const head = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readText(f))?.[1] ?? '';
    return { name: agentSlug(path.basename(f, '.md')), plugin: p.name, model: /^model:\s*(\S+)/m.exec(head)?.[1] ?? null };
  }));
}

/** The department of an agent, by its name with or without the plugin in front. */
export function departmentOf(agent, agents) {
  // An agent signs its signals and its reviews with an ending: `spring-engineer.signals`.
  const [first, ...rest] = String(agent).replace(/\.(signals|review|strike)$/, '').split(':');
  const name = agentSlug(rest.length ? rest.join(':') : first);
  const own = agents.filter((a) => a.name === name && (!rest.length || a.plugin === first.trim()));
  return own.length === 1 ? own[0].plugin : null;
}

const tasksOf = (plan) => plan.waves.flatMap((w) => w.tasks);
const literal = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
const saysWord = (text, word) => new RegExp(`(^|[^\\p{L}\\p{N}-])${literal(word)}($|[^\\p{L}\\p{N}-])`, 'iu').test(text);

/** The tasks whose words say that something goes out or cannot be undone. */
export const outwardTasks = (plan) => tasksOf(plan).filter((t) => intakeRules().outward.doing.some((w) => saysWord(t.description, w))).map((t) => t.id);

export function intake(plan, { agents = agentsHere() } = {}) {
  const rules = intakeRules();
  const found = [...new Set(tasksOf(plan).map((t) => t.agent))].map((n) => [n, departmentOf(n, agents)]);
  const all = [...new Set(found.map(([, d]) => d).filter(Boolean))].sort();
  const counted = all.filter((d) => !rules.departments.notCounted.includes(d));
  const outward = outwardTasks(plan);
  const met = [
    ['departments', counted.length >= rules.departments.atLeast ? counted : []],
    ['outward', outward],
    ['regulated', all.filter((d) => rules.regulated.departments.includes(d))],
  ].filter(([, what]) => what.length).map(([id, what]) => ({ id, says: rules[id].says, found: what }));
  return { met, unknown: found.filter(([, d]) => !d).map(([n]) => n) };
}

/** Why a department cannot work here, or null when it can. */
function absent(id, rows) {
  const r = rows.find((x) => x.id === id);
  if (!r) return 'is not a department we know';
  if (r.status === 'project' || r.enabled) return null;
  if (r.installed) return 'is installed and disabled in this project';
  return r.status === 'planned' ? `is planned (${r.milestone}) and not installed` : 'is not installed';
}

export function acceptance(doc, { root, ...where } = {}) {
  const { rows } = directory({ root, ...where });
  const out = doc.scope?.out ?? [];
  const gaps = doc.departments.map((id) => ({ id, why: absent(id, rows) })).filter((g) => g.why)
    .map((g) => ({ ...g, leftOut: out.some((line) => saysWord(line, g.id)) }));
  const acts = loadActs().acts.filter((a) => (doc.boundary ?? []).includes(a.id));
  const notes = acts.map((a) => `${a.id}: ${a.act}. Reserved to ${a.profession}. We may prepare: ${a.mayPrepare.join(', ')}. ${a.notice}`);
  const regulated = doc.departments.filter((d) => intakeRules().regulated.departments.includes(d));
  const findings = [
    ...gaps.filter((g) => !g.leftOut).map((g) => `${g.id} ${g.why}: say in scope.out what will not be done`),
    ...(regulated.length && !acts.length ? [`${regulated.join(', ')}: regulated department listed, no boundary class declared (the classes: emberdoor notice list)`] : []),
    ...(acts.length && !doc.jurisdictions?.length ? ['a reserved act is near, and no country is named in jurisdictions'] : []),
  ];
  return { gaps, notes, findings };
}

/** `manifests` is null when no change-impact.v1 could be looked for. */
export function staffing(doc, { root, manifests = null, ...where } = {}) {
  const { rows } = directory({ root, ...where });
  const here = agentsHere(where.pluginsDir ? { pluginsDir: where.pluginsDir } : {});
  const classes = data('agent-classes.json').agents;
  const members = (id) => here.filter((a) => a.plugin === id).map(({ name, model }) => ({ name, class: classes[name]?.class ?? null, model }));
  const pluginOf = new Map(data('change-links.json').departments.map((d) => [d.id, d.plugin]));
  const touched = (manifests ?? []).flatMap((m) => m.departments ?? []).map((d) => pluginOf.get(d.department) ?? d.department);
  return {
    departments: doc.departments.filter((id) => !absent(id, rows)).map((id) => ({ id, agents: members(id) })),
    unavailable: doc.departments.map((id) => ({ id, why: absent(id, rows) })).filter((d) => d.why),
    notListed: manifests === null ? null : [...new Set(touched)].filter((d) => !doc.departments.includes(d)),
  };
}

/** The waves of a plan that do not carry the name of the engagement, so their work would not be found. */
export const unnamedWaves = (plan, id) => plan.waves.map((w) => w.id).filter((w) => !w.startsWith(`${id}.`));
