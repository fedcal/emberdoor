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
import { projectActs } from './project-acts.mjs';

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

/** A clause that tells how something is done, or names a document, does none of it. */
const TOLD = /\b(?:how (?:to|we|you|they|it|the \p{L}+)|come (?:si|viene|vengono)|quando (?:si|viene))\b(?:(?! and | then | e poi | poi )[^,.;:])*|\b(?:pre-?)?release notes?\b|\bnot[ea] di rilascio\b/giu;
/** The first word of the text, or of a clause of it, is what the task does: "email it", and not "the email field". */
const startsWith = (text, word) => new RegExp(`(?:^|[,.;:]\\s*(?:then |and |poi |e )?|\\b(?:and|then|poi|e)\\s+)${literal(word)}(?![\\p{L}\\p{N}-])`, 'iu').test(text.trim());
function goesOut(text) {
  const { doing, first, onLive, live } = intakeRules().outward;
  const said = text.replace(TOLD, ' ');
  return doing.some((w) => saysWord(said, w)) || first.some((w) => startsWith(said, w)) || (onLive.some((w) => startsWith(said, w)) && live.some((w) => saysWord(said, w)));
}

const tasksOf = (plan) => plan.waves.flatMap((w) => w.tasks);
const literal = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
const saysWord = (text, word) => new RegExp(`(^|[^\\p{L}\\p{N}-])${literal(word)}($|[^\\p{L}\\p{N}-])`, 'iu').test(text);

/** The tasks whose words say that something goes out or cannot be undone. */
export const outwardTasks = (plan) => tasksOf(plan).filter((t) => goesOut(t.description)).map((t) => t.id);

export function intake(plan, { agents = agentsHere(), rules = intakeRules() } = {}) {
  const found = [...new Set(tasksOf(plan).map((t) => t.agent))].map((n) => [n, departmentOf(n, agents)]);
  const all = [...new Set(found.map(([, d]) => d).filter(Boolean))].sort();
  const counted = all.filter((d) => !rules.departments.notCounted.includes(d));
  const outward = outwardTasks(plan);
  const met = [
    ['departments', counted.length >= rules.departments.atLeast ? counted : []],
    ['outward', outward],
    ['regulated', all.filter((d) => rules.regulated.departments.includes(d))],
  ].filter(([id, what]) => rules[id].on && what.length).map(([id, what]) => ({ id, says: rules[id].says, found: what }));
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

/** Regulated departments on work that declares no reserved act: its files would carry no notice. */
export function undeclared(doc) {
  if (doc.boundary?.length) return [];
  const regulated = doc.departments.filter((d) => intakeRules().regulated.departments.includes(d) && !(doc.scope?.out ?? []).some((line) => saysWord(line, d)));
  return regulated.length ? [`${regulated.join(', ')}: regulated department listed, no boundary class declared (the classes: emberdoor notice list)`] : [];
}

export function acceptance(doc, { root, ...where } = {}) {
  const { rows } = directory({ root, ...where });
  const out = doc.scope?.out ?? [];
  const gaps = doc.departments.map((id) => ({ id, why: absent(id, rows) })).filter((g) => g.why)
    .map((g) => ({ ...g, leftOut: out.some((line) => saysWord(line, g.id)) }));
  const { acts: known, problems } = projectActs(root);
  const acts = known.filter((a) => (doc.boundary ?? []).includes(a.id));
  const notes = acts.map((a) => `${a.id}: ${a.act}. Reserved to ${a.profession}. We may prepare: ${a.mayPrepare.join(', ')}. ${a.notice}`);
  const findings = [
    ...gaps.filter((g) => !g.leftOut).map((g) => `${g.id} ${g.why}: say in scope.out what will not be done`),
    ...undeclared(doc),
    ...problems,
    ...(acts.length && !doc.jurisdictions?.length ? ['a reserved act is near, and no country is named in jurisdictions'] : []),
    ...(doc.jurisdictions?.length === 0 && !acts.length ? ['jurisdictions is there and names no country'] : []),
  ];
  return { gaps, notes, findings };
}

/** What a department must know before it starts (REQ-CONS-FIN-005). An empty list is an answer only for `boundary`. */
const NEEDED = { requester: (d) => d.request.requester ?? d.request.decisionOwner, purpose: (d) => d.request.purpose, entity: (d) => d.entity, jurisdictions: (d) => d.jurisdictions?.length, period: (d) => d.period, departments: (d) => d.departments.length, intendedUsers: (d) => d.intendedUsers?.length, boundary: (d) => d.boundary !== undefined && !undeclared(d).length };

/** Is there accepted work for the department called one of `names`, and what does it leave unsaid? */
export function readiness(items, names) {
  const mine = items.filter((d) => d.departments.some((x) => names.includes(x)));
  const accepted = mine.filter((d) => d.status === 'accepted');
  const waits = mine.filter((d) => ['proposed', 'on-hold'].includes(d.status)).map((d) => `${d.id} is ${d.status}`);
  const missing = accepted.map((d) => ({ id: d.id, fields: Object.keys(NEEDED).filter((k) => !NEEDED[k](d)) })).filter((m) => m.fields.length);
  return { accepted: accepted.map((d) => d.id), missing, waits, message: `no accepted engagement names ${names.at(-1)}${waits.length ? ` (${waits.join(', ')})` : ''}. It must say: ${Object.keys(NEEDED).join(', ')}` };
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
