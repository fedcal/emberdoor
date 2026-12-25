/**
 * Who a task needs, and why (slice K3 of docs/requirements/app-tasks-plan.md; REQ-DESK-254, 259,
 * 260, 262). Node standard library only. A fixed rule: no model is asked and nobody is scored.
 *
 *   loadTeamRules(file)                 data/task-team.json with departments.json; throws when wrong.
 *   rulesProblems(rules)                what is wrong with them, one sentence each.
 *   pluginsHere({ pluginsDir, enabled })   the plugins on this disk and their agents; null: not read.
 *   proposeTeam(facts, { installed, rules })   every shipped agent once, with a verdict and reasons.
 *   changeTeam(proposal, { add, remove })   the team a person chose; all of the change or none of it.
 *   checkTeam(proposal, ids)            may this list start? For whoever is handed a list of names.
 *
 * `facts.touches` is what the approved analysis says: { [area]: { answer: 'yes' | 'no', point, kinds } }.
 * `point` is the place in the analysis; `kinds`, for `code`, is what the code is made with. Any other
 * answer, and an area that is absent, is "not known": it is said, and it never lets security go.
 *
 * verdict: called | maybe (a person looks) | not-known (the analysis does not say) | not-called.
 * available: yes | off | not-installed | not-in-plugin | not-known. An agent that is not available
 * keeps its place and its name: nothing here puts another one there.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseAgent } from './models.mjs';
import { defaultPluginsDir, enabledPluginNames, pluginRoots } from './plugins.mjs';
import { readText, why } from './read-whole.mjs';

const RULES_FILE = fileURLToPath(new URL('../data/task-team.json', import.meta.url));
const DEPARTMENTS_FILE = fileURLToPath(new URL('../data/departments.json', import.meta.url));
const VERDICTS = ['called', 'maybe', 'not-known', 'not-called']; // the strongest first
const KIND = /^[a-z0-9][a-z0-9+#.-]{0,40}$/;
const MAX_POINT = 200;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const own = (o, key) => (isObject(o) && Object.hasOwn(o, key) ? o[key] : undefined);
const unique = (list) => [...new Set(list)];
const strongest = (verdicts) => VERDICTS.find((v) => verdicts.includes(v)) ?? 'not-known';

/* ------------------------------------------------------------------ the data */

function readJson(file) {
  try { return JSON.parse(readText(file).replace(/^\uFEFF/, '')); } catch (e) {
    throw new Error(`${path.basename(file)} cannot be read (${e instanceof SyntaxError ? 'not JSON' : why(e)})`);
  }
}

function ruleProblems(rule, rules, names) {
  const stages = rules.stages.flat();
  return [
    ...rule.agents.filter((a) => !names.includes(a)).map((a) => `${rule.id} names ${a}, who is in no department`),
    ...(rule.areas ?? []).filter((a) => !Object.hasOwn(rules.areas, a)).map((a) => `${rule.id} asks about ${a}, which is not an area`),
    ...(rule.text ? [] : [`${rule.id} has no text`]),
    ...(rule.areas && !['called', 'maybe'].includes(rule.verdict) ? [`${rule.id} has no verdict`] : []),
    ...(rule.areas && !stages.includes(rule.stage) ? [`${rule.id} has the stage ${rule.stage}, which does not exist`] : []),
    ...(rule.writes && !(rule.lock && rule.kinds?.length) ? [`${rule.id} writes code and has no lock or no kind of code`] : []),
  ];
}

export function rulesProblems(rules) {
  const names = Object.values(rules.departments).flat();
  const ruled = new Set(rules.rules.flatMap((r) => r.agents));
  const ids = rules.rules.map((r) => r.id);
  const known = rules.directory.map((d) => d.id);
  return [
    ...Object.keys(rules.departments).filter((d) => !known.includes(d)).map((d) => `${d} is not in departments.json`),
    ...unique(names.filter((n, i) => names.indexOf(n) !== i)).map((n) => `${n} is in two departments`),
    ...unique(names).filter((n) => !ruled.has(n)).map((n) => `${n} is in no rule`),
    ...ids.filter((id, i) => ids.indexOf(id) !== i).map((id) => `the rule ${id} is there twice`),
    ...Object.entries(rules.rooms).flatMap(([room, { department, agents }]) => agents.filter((a) => !own(rules.departments, department)?.includes(a)).map((a) => `the room ${room} has ${a}, who is not in ${department}`)),
    ...rules.rules.flatMap((r) => ruleProblems(r, rules, names)),
  ];
}

export function loadTeamRules(file = RULES_FILE) {
  const { departments, rooms, areas, stages, rules } = readJson(file);
  const directory = readJson(DEPARTMENTS_FILE).departments.map(({ id, line, owner }) => ({ id, line, owner }));
  const loaded = { departments, rooms, areas, stages, rules, directory };
  const problems = rulesProblems(loaded);
  if (problems.length) throw new Error(`${path.basename(file)}: ${problems.join('; ')}`);
  return loaded;
}

/* ------------------------------------------------------------------ what is on this disk */

function agentsIn(root) {
  const dir = path.join(root, 'agents');
  try {
    return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => parseAgent(readText(path.join(dir, f)), f).name).sort();
  } catch (e) { return e.code === 'ENOENT' ? [] : null; }
}

export function pluginsHere({ pluginsDir = defaultPluginsDir(), enabled = enabledPluginNames() } = {}) {
  try { fs.readdirSync(pluginsDir); } catch { return null; }
  return pluginRoots(pluginsDir).map(({ name, root }) => ({ plugin: name, enabled: enabled === null || enabled.has(name), agents: agentsIn(root) }));
}

/** One plugin can be listed once for each scope: it is on when one of them is. */
function stateOfPlugin(installed, plugin) {
  if (!Array.isArray(installed)) return { state: 'not-known', agents: null };
  const mine = installed.filter((p) => p?.plugin === plugin);
  if (!mine.length) return { state: 'not-installed', agents: null };
  const on = mine.filter((p) => p.enabled === true);
  if (on.length) return { state: 'on', agents: on.some((p) => !Array.isArray(p.agents)) ? null : on.flatMap((p) => p.agents) };
  return { state: mine.every((p) => p.enabled === false) ? 'off' : 'not-known', agents: null };
}

function availability(installed, plugin, name) {
  const { state, agents } = stateOfPlugin(installed, plugin);
  if (state !== 'on') return state;
  if (agents === null) return 'not-known';
  return agents.includes(name) ? 'yes' : 'not-in-plugin';
}

/* ------------------------------------------------------------------ what the analysis says */

function pointOf(said) {
  const { point } = said;
  return typeof point === 'string' && point.trim() && point.length <= MAX_POINT && !/[\p{Cc}\p{Cf}]/u.test(point) ? point : null;
}

/** One area, read strictly: only the exact words `yes` and `no` are an answer. */
function readArea(touches, area) {
  const said = own(touches, area);
  const answer = ['yes', 'no'].includes(own(said, 'answer')) ? said.answer : 'not-known';
  const given = Array.isArray(own(said, 'kinds')) ? said.kinds : [];
  const kinds = unique(given.filter((k) => typeof k === 'string' && KIND.test(k))).sort();
  const strange = [
    ...(said !== undefined && said !== null && answer === 'not-known' && own(said, 'answer') !== 'not-known' ? [`${area}: answer`] : []),
    ...(given.some((k) => !kinds.includes(k)) ? [`${area}: kinds`] : []),
  ];
  return { answer, kinds, point: answer === 'not-known' ? null : pointOf(said), strange };
}

function readFacts(facts, areas) {
  const touches = own(facts, 'touches');
  const read = Object.fromEntries(Object.keys(areas).map((area) => [area, readArea(touches, area)]));
  const others = isObject(touches) ? Object.keys(touches).filter((a) => !Object.hasOwn(areas, a)) : [];
  return { read, notUnderstood: [...Object.values(read).flatMap((r) => r.strange), ...others].sort() };
}

/** What a rule finds in one area. Code whose kind is not named does not say who writes it. */
function answerFor(rule, area, read) {
  const said = read[area];
  if (said.answer !== 'yes' || !rule.kinds) return said.answer;
  if (!said.kinds.length) return 'not-known';
  return said.kinds.some((k) => rule.kinds.includes(k)) ? 'yes' : 'no';
}

/* ------------------------------------------------------------------ one rule, one reason */

const either = (areas, rules) => areas.map((a) => rules.areas[a]).join(', or ');

function noText(rule, read, rules) {
  if (rule.kinds && read.code.answer === 'yes') return `The analysis names the code that changes, and none of it is ${rule.kinds.join(' or ')}.`;
  return `The analysis says that the task does not touch ${either(rule.areas, rules)}.`;
}

function unknownText(rule, open, read, rules) {
  const what = rule.kinds && read.code.answer === 'yes' ? 'The analysis does not say what the code that changes is made with' : `The analysis does not say whether the task touches ${either(open, rules)}`;
  return `${what}${rule.whenUnknown ? `, ${rule.whenUnknown}` : ''}.`;
}

/** The verdict of one rule, and the reason it gives: always its own words or those of its areas. */
function judge(rule, read, rules) {
  const reason = (answer, areas, text) => ({ rule: rule.id, answer, areas, point: areas.map((a) => read[a].point).find(Boolean) ?? null, text });
  if (!rule.areas) return { rule, verdict: 'not-called', reason: reason(null, [], rule.text) };
  const having = (answer) => rule.areas.filter((a) => answerFor(rule, a, read) === answer);
  const [yes, open] = [having('yes'), having('not-known')];
  if (yes.length) return { rule, verdict: rule.verdict, reason: reason('yes', yes, rule.text) };
  if (open.length) return { rule, verdict: rule.whenUnknown ? 'called' : 'not-known', reason: reason('not-known', open, unknownText(rule, open, read, rules)) };
  return { rule, verdict: 'not-called', reason: reason('no', rule.areas, noText(rule, read, rules)) };
}

/* ------------------------------------------------------------------ one agent, one department */

function roomOf(rules, department, name) {
  return Object.entries(rules.rooms).find(([, r]) => r.department === department && r.agents.includes(name))?.[0] ?? null;
}

function agentRow(department, name, { read, rules, installed }) {
  const judged = rules.rules.filter((r) => r.agents.includes(name)).map((r) => judge(r, read, rules));
  const verdict = strongest(judged.map((j) => j.verdict));
  const deciding = judged.filter((j) => j.verdict === verdict);
  const locking = verdict === 'called' ? deciding.find((j) => j.rule.lock) : undefined;
  return {
    id: `${department}:${name}`,
    department,
    room: roomOf(rules, department, name),
    verdict,
    reasons: deciding.map((j) => j.reason),
    stage: deciding[0]?.rule.stage ?? null,
    loses: (locking ?? deciding[0])?.rule.loses ?? null,
    lock: locking ? { rule: locking.rule.id, text: locking.rule.lock } : null,
    available: availability(installed, department, name),
  };
}

function departmentRows(agents, { rules, installed }) {
  return rules.directory.flatMap(({ id, line, owner }) => {
    const mine = agents.filter((a) => a.department === id);
    const rooms = [null, ...Object.keys(rules.rooms).filter((r) => rules.rooms[r].department === id)];
    return rooms.map((room) => {
      const here = mine.filter((a) => a.room === room);
      const verdict = here.length ? strongest(here.map((a) => a.verdict)) : 'no-agents';
      const reasons = here.filter((a) => a.verdict === verdict).flatMap((a) => a.reasons);
      const first = reasons.filter((r, i) => reasons.findIndex((x) => x.rule === r.rule) === i);
      return { department: id, room, line, owner, state: stateOfPlugin(installed, id).state, verdict, reasons: first, agents: here.map((a) => a.id) };
    });
  });
}

/* ------------------------------------------------------------------ the proposal */

function gapsOf({ code }, rules) {
  const gap = (kind, text) => ({ needs: 'writes-code', kind, text });
  if (code.answer === 'no') return [];
  if (code.answer !== 'yes') return [gap(null, 'The analysis does not say whether code changes, so who writes it is not known.')];
  if (!code.kinds.length) return [gap(null, 'The analysis does not say what the code that changes is made with, so who writes it is not known.')];
  const written = new Set(rules.rules.filter((r) => r.writes).flatMap((r) => r.kinds));
  return code.kinds.filter((k) => !written.has(k)).map((k) => gap(k, `No shipped agent writes ${k}. No other agent is put in its place.`));
}

const inOrder = (rows, stages) => stages.map((side) => side.flatMap((stage) => rows.filter((a) => a.stage === stage).map((a) => a.id))).filter((ids) => ids.length);

export function proposeTeam(facts, { installed = null, rules = loadTeamRules() } = {}) {
  const { read, notUnderstood } = readFacts(facts, rules.areas);
  const context = { read, rules, installed };
  const agents = Object.entries(rules.departments).flatMap(([department, names]) => names.map((name) => agentRow(department, name, context)));
  const order = inOrder(agents.filter((a) => a.verdict === 'called'), rules.stages);
  const gaps = gapsOf(read, rules);
  return {
    state: gaps.some((g) => g.kind === null) ? 'cannot-propose' : 'proposed',
    customersData: read['customer-data'].answer,
    notAnswered: Object.keys(rules.areas).filter((a) => read[a].answer === 'not-known'),
    notUnderstood,
    team: order.flat(),
    order,
    gaps,
    agents,
    departments: departmentRows(agents, context),
  };
}

/* ------------------------------------------------------------------ a person's choice */

const rowOf = (proposal, id) => proposal.agents.find((a) => a.id === id);

function refusal(proposal, id, removing) {
  const row = rowOf(proposal, id);
  if (!row) return { id, why: 'not-an-agent', rule: null, text: 'It is not an agent of the plugins.' };
  if (!removing) return null;
  if (row.lock) return { id, why: 'locked', ...row.lock };
  return proposal.team.includes(id) ? null : { id, why: 'not-in-team', rule: null, text: 'It is not in the proposed team.' };
}

/** `add` and `remove` are counted from the proposal each time, so two empty lists give it back. */
export function changeTeam(proposal, { add = [], remove = [] } = {}) {
  const proposed = proposal.team.map((id) => ({ id, by: 'rule' }));
  const refused = [...unique(remove).map((id) => refusal(proposal, id, true)), ...unique(add).map((id) => refusal(proposal, id, false))].filter(Boolean);
  if (refused.length) return { state: 'refused', team: proposed, refused, loses: [] };
  const added = unique(add).filter((id) => !proposal.team.includes(id)).map((id) => ({ id, by: 'person' }));
  const loses = unique(remove).map((id) => ({ id, text: rowOf(proposal, id).loses }));
  return { state: 'changed', team: [...proposed.filter((m) => !remove.includes(m.id)), ...added], refused: [], loses };
}

/** The list can come from a file that anybody can write, so the locks are looked at again here. */
export function checkTeam(proposal, ids) {
  const lacking = proposal.agents.filter((a) => a.lock && !ids.includes(a.id)).map((a) => ({ id: a.id, ...a.lock }));
  const notAgents = unique(ids).filter((id) => !rowOf(proposal, id));
  const missing = proposal.agents.filter((a) => ids.includes(a.id) && a.available !== 'yes').map(({ id, department, available }) => ({ id, department, available }));
  const ready = ![lacking, notAgents, missing, proposal.gaps].some((list) => list.length);
  return { state: ready ? 'ok' : 'not-ready', lacking, notAgents, missing, gaps: proposal.gaps };
}
