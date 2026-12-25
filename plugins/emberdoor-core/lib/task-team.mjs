/**
 * Who a task needs, and why (slice K3 of docs/requirements/app-tasks-plan.md, interface 1.4; REQ-DESK-254, 259, 260,
 * 262). Node standard library only. A fixed rule: no model is asked and nobody is scored.
 *   loadTeamRules(file)          data/task-team.json with departments.json; throws when wrong.
 *   rulesProblems(rules)         what is wrong with them, one sentence each.
 *   pluginsHere(options)         the plugins on this disk and their agents; null: not read.
 *   proposeTeam(facts, { installed, rules })     every shipped agent once, with a verdict and reasons.
 *   changeTeam(proposal, { add, remove, standIn })   the team a person chose; all of the change or none.
 *   checkTeam(proposal, ids, standIns)           may this list start? For whoever is handed a list.
 *   refusedChoice(proposal)      for a saved choice that cannot be read. scripts/task-team.mjs reads it.
 *
 * `facts.touches` is the table of the approved analysis: { [area]: { answer: 'yes' | 'no', point, kinds } }.
 * Any other answer, an area that is absent or there twice, a `no` that does not say where it looked (for the
 * areas in NEEDS_PLACE) and facts that disagree are "not known": it is said, and it never lets security go.
 *
 * verdict: called | maybe (a person looks) | not-known (the analysis does not say) | not-called.
 * available: yes | off | not-installed | not-in-plugin | not-known. An agent that is not available keeps its
 * place and its name: nothing here puts another one there. Work out a proposal again each time; never save it.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseAgent } from './models.mjs';
import { defaultPluginsDir, enabledPluginNames, pluginFolders, pluginRoots } from './plugins.mjs';
import { clean, cut } from './printable.mjs';
import { entry, readText, why } from './read-whole.mjs';

const RULES_FILE = fileURLToPath(new URL('../data/task-team.json', import.meta.url));
const DEPARTMENTS_FILE = fileURLToPath(new URL('../data/departments.json', import.meta.url));
const VERDICTS = ['called', 'maybe', 'not-known', 'not-called']; // the strongest first
const NEEDS_PLACE = ['code', 'customer-data'];
const KIND = /^[a-z0-9][a-z0-9+#.-]{0,40}$/;
const PLAIN_NAME = /^[\w -]+$/; // letters without accents, digits, _ - and spaces: all of it can be seen
const MAX_POINT = 1000;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const own = (o, key) => (isObject(o) && Object.hasOwn(o, key) ? o[key] : undefined);
const unique = (list) => [...new Set(list)];
const strongest = (verdicts) => VERDICTS.find((v) => verdicts.includes(v)) ?? 'not-known';
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key]);

/* ------------------------------------------------------------------ the data */

function readJson(file) {
  try { return JSON.parse(readText(file).replace(/^\uFEFF/, '')); } catch (e) {
    throw new Error(`${path.basename(file)} cannot be read (${e instanceof SyntaxError ? 'not JSON' : why(e)})`);
  }
}

function ruleProblems(rule, rules, names) {
  const asked = [...(rule.areas ?? []), ...Object.keys(rule.only ?? {})];
  const writes = rules.rules.filter((r) => r.writes).flatMap((r) => r.agents);
  const stages = rule.stages ?? [];
  return [
    ...rule.agents.filter((a) => !names.includes(a)).map((a) => `${rule.id} names ${a}, who is in no department`),
    ...asked.filter((a) => !Object.hasOwn(rules.areas, a)).map((a) => `${rule.id} asks about ${a}, which is not an area`),
    ...(stages.includes('checks') ? rule.agents.filter((a) => writes.includes(a)).map((a) => `${a} writes code and checks it (${rule.id})`) : []),
    ...(rule.text ? [] : [`${rule.id} has no text`]),
    ...(rule.areas && !['called', 'maybe'].includes(rule.verdict) ? [`${rule.id} has no verdict`] : []),
    ...(rule.areas && !(stages.length && stages.every((s) => rules.stages.flat().includes(s))) ? [`${rule.id} has no stage that exists`] : []),
    ...(rule.writes ? rule.agents.filter((a) => rules.cannotEdit.includes(a)).map((a) => `${rule.id} has ${a} write code, who cannot edit files`) : []),
    ...(rule.writes && !(rule.lock && rule.kinds?.length) ? [`${rule.id} writes code and has no lock or no kind of code`] : []),
  ];
}

export function rulesProblems(rules) {
  const names = Object.values(rules.departments).flat();
  const ruled = new Set(rules.rules.flatMap((r) => r.agents));
  const ids = rules.rules.map((r) => r.id);
  const known = rules.directory.map((d) => d.id);
  const [department, reader] = rules.standIn.reader.split(':');
  return [
    ...(own(rules.departments, department)?.includes(reader) ? [] : ['who reads after a stand-in is in no department']),
    ...Object.keys(rules.departments).filter((d) => !known.includes(d)).map((d) => `${d} is not in departments.json`),
    ...unique(names.filter((n, i) => names.indexOf(n) !== i)).map((n) => `${n} is in two departments`),
    ...unique(names).filter((n) => !ruled.has(n)).map((n) => `${n} is in no rule`),
    ...ids.filter((id, i) => ids.indexOf(id) !== i).map((id) => `the rule ${id} is there twice`),
    ...Object.entries(rules.rooms).flatMap(([room, { department, agents }]) => agents.filter((a) => !own(rules.departments, department)?.includes(a)).map((a) => `the room ${room} has ${a}, who is not in ${department}`)),
    ...rules.rules.flatMap((r) => ruleProblems(r, rules, names)),
  ];
}

export function loadTeamRules(file = RULES_FILE) {
  const { departments, rooms, areas, stages, cannotEdit, standIn, gaps, doubts, rules } = readJson(file);
  const directory = readJson(DEPARTMENTS_FILE).departments.map(({ id, line, owner, status }) => ({ id, line, owner, status }));
  const loaded = { departments, rooms, areas, stages, cannotEdit, standIn, gaps, doubts, rules, directory };
  const problems = rulesProblems(loaded);
  if (problems.length) throw new Error(`${path.basename(file)}: ${problems.join('; ')}`);
  return loaded;
}

/* ------------------------------------------------------------------ what is on this disk */

/** Claude Code reads agents/ with its subfolders, and makes a subfolder part of the name. */
function agentsBelow(dir, prefix = '') {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const at = path.join(dir, e.name);
    if (e.isDirectory()) return agentsBelow(at, `${prefix}${e.name}:`);
    return e.name.endsWith('.md') ? [prefix + parseAgent(readText(at), e.name).name] : [];
  });
}

function agentsIn(root) {
  const dir = path.join(root, 'agents');
  try { return entry(dir) ? agentsBelow(dir).sort() : []; } catch { return null; }
}

/** The plugins that are on, or null when it cannot be told: no file says it, or one of them cannot be read. */
function pluginsOn({ root, home, env }) {
  if (env.CLAUDE_CONFIG_DIR && path.resolve(env.CLAUDE_CONFIG_DIR) !== path.join(home, '.claude')) return null;
  const files = [path.join(home, '.claude', 'settings.json'), path.join(root, '.claude', 'settings.json'), path.join(root, '.claude', 'settings.local.json')];
  try {
    for (const settings of files.filter((f) => entry(f)).map(readJson)) {
      if (!isObject(settings) || (Object.hasOwn(settings, 'enabledPlugins') && !isObject(settings.enabledPlugins))) return null;
    }
  } catch { return null; }
  return enabledPluginNames({ root, home }); // the project's word wins over the user's
}

/** `enabled`: a set of names, or 'all' for a source tree. Without it the settings are read. */
export function pluginsHere({ pluginsDir = defaultPluginsDir(), root = process.cwd(), home = os.homedir(), env = process.env, enabled = pluginsOn({ root, home, env }) } = {}) {
  try { pluginFolders(pluginsDir); } catch { return null; } // pluginRoots gives [] for a folder that cannot be read
  const isOn = (name) => enabled === 'all' || (enabled && enabled.has(name));
  return pluginRoots(pluginsDir).map((p) => ({ plugin: p.name, enabled: isOn(p.name), agents: agentsIn(p.root) }));
}

/** Two rows of one plugin that do not agree say nothing. */
function stateOfPlugin(installed, plugin) {
  if (!Array.isArray(installed)) return { state: 'not-known', agents: null };
  const mine = installed.filter((p) => p?.plugin === plugin);
  if (!mine.length) return { state: 'not-installed', agents: null };
  const said = unique(mine.map((p) => p.enabled));
  if (said.length !== 1 || typeof said[0] !== 'boolean') return { state: 'not-known', agents: null };
  if (!said[0]) return { state: 'off', agents: null };
  return { state: 'on', agents: mine.every((p) => Array.isArray(p.agents)) ? mine.flatMap((p) => p.agents) : null };
}

function availability(installed, plugin, name) {
  const { state, agents } = stateOfPlugin(installed, plugin);
  if (state !== 'on') return state;
  if (agents === null) return 'not-known';
  return agents.includes(name) ? 'yes' : 'not-in-plugin';
}

/* ------------------------------------------------------------------ what the analysis says */

const usable = (point) => typeof point === 'string' && point.length <= MAX_POINT && /[\p{L}\p{N}]/u.test(point) && !/[\p{Cc}\p{Cf}]/u.test(point);
const folded = (key) => key.trim().toLowerCase().replace(/[\s_]+/g, '-');

/** The doubt that makes the answer of one area count as not known, if there is one. */
function doubtAbout(area, { answer, point, given, twice, unclear }) {
  if (twice) return 'area-said-twice';
  if (answer !== 'no') return null;
  if (area === 'code' && given.length) return 'no-code-with-kinds';
  if (!NEEDS_PLACE.includes(area)) return null;
  if (point === null) return 'no-without-a-place';
  return unclear ? 'name-not-understood' : null;
}

/** One area, read strictly: only the exact words `yes` and `no` are an answer, and a kind is not corrected. */
function readArea(touches, area, { twice, unclear }) {
  const said = own(touches, area);
  const [answer, point, listed] = ['answer', 'point', 'kinds'].map((key) => own(said, key) ?? null);
  const given = listed === null ? [] : Array.isArray(listed) ? listed : [listed];
  const kinds = Array.isArray(listed) ? unique(given.filter((k) => typeof k === 'string' && KIND.test(k))).sort() : [];
  const unread = area === 'code' ? given.filter((k) => !kinds.includes(k)) : given;
  const place = usable(point) ? point : null;
  const doubt = doubtAbout(area, { answer, point: place, given, twice, unclear });
  const misread = said !== undefined && said !== null && !['yes', 'no', 'not-known'].includes(answer);
  const strange = [
    ...(misread ? [`${area}: answer`] : []),
    ...(unread.length ? [`${area}: kinds`] : []),
    ...(point !== null && point !== '' && place === null ? [`${area}: point`] : []),
  ];
  return { answer: ['yes', 'no'].includes(answer) && !doubt ? answer : 'not-known', kinds, unread, point: place, doubt, misread, strange };
}

function readFacts(facts, areas) {
  const touches = own(facts, 'touches');
  const others = isObject(touches) ? Object.keys(touches).filter((a) => !Object.hasOwn(areas, a)) : [];
  const unclear = others.some((o) => !PLAIN_NAME.test(o)); // it can look like any area, so nobody is let go by a no
  const twice = (area) => own(touches, area) !== undefined && others.some((o) => folded(o) === area);
  const first = Object.fromEntries(Object.keys(areas).map((area) => [area, readArea(touches, area, { twice: twice(area), unclear })]));
  const disagree = first['customer-data'].answer === 'no' && first['new-personal-data'].answer === 'yes';
  const read = disagree ? { ...first, 'customer-data': { ...first['customer-data'], answer: 'not-known', doubt: 'people-data-disagree' } } : first;
  return { read, notUnderstood: [...Object.values(read).flatMap((r) => r.strange), ...others].sort() };
}

function doubtsOf(read, rules) {
  return Object.entries(read).filter(([, r]) => r.doubt).map(([area, { doubt }]) => ({
    rule: doubt, areas: doubt === 'people-data-disagree' ? [area, 'new-personal-data'] : [area], text: fill(rules.doubts[doubt], { area: rules.areas[area] }),
  }));
}

/** What a rule finds in one area. Code with a kind that is not known does not say who writes it. */
function answerFor(rule, area, read) {
  const said = read[area];
  if (said.answer !== 'yes' || !rule.kinds) return said.answer;
  if (said.kinds.some((k) => rule.kinds.includes(k))) return 'yes';
  return said.kinds.length && !said.unread.length ? 'no' : 'not-known';
}

/* ------------------------------------------------------------------ one rule, one reason */

const either = (areas, rules) => areas.map((a) => rules.areas[a]).join(', or ');

function noText(rule, read, rules) {
  if (rule.kinds && read.code.answer === 'yes') return `The analysis names the code that changes, and none of it is ${rule.kinds.join(' or ')}.`;
  return `The analysis says that the task does not touch ${either(rule.areas, rules)}.`;
}

function unknownText(open, read, { rules, kinds, stays }) {
  const end = stays ? `, ${stays}.` : '.';
  if (kinds && read.code.answer === 'yes') return `The analysis does not say in full what the code that changes is made with${end}`;
  const misread = open.filter((a) => read[a].misread);
  if (misread.length) return `What the analysis answers about ${either(misread, rules)} was not understood${end}`;
  if (open.every((a) => read[a].doubt)) return `What the analysis says about ${either(open, rules)} counts as not known${end}`;
  return `The analysis does not say whether the task touches ${either(open, rules)}${end}`;
}

/** Another area can take a rule out: with no code there is nothing to test. */
function takenOut(rule, read, rules) {
  const area = Object.keys(rule.only ?? {}).find((a) => !rule.only[a].includes(read[a].answer));
  if (!area) return null;
  const { answer } = read[area];
  const text = answer === 'not-known' ? unknownText([area], read, { rules }) : `The analysis says that the task ${answer === 'yes' ? 'touches' : 'does not touch'} ${rules.areas[area]}.`;
  return { answer, area, text };
}

/** The verdict of one rule, and the reason it gives: always its own words or those of its areas. */
function judge(rule, read, rules) {
  const give = (verdict, answer, areas, text) => ({ rule, verdict, reason: { rule: rule.id, answer, areas, point: areas.map((a) => read[a].point).find(Boolean) ?? null, text } });
  if (!rule.areas) return give('not-called', null, [], rule.text);
  const having = (answer) => rule.areas.filter((a) => answerFor(rule, a, read) === answer);
  const [yes, open] = [having('yes'), having('not-known')];
  if (!yes.length && !open.length) return give('not-called', 'no', rule.areas, noText(rule, read, rules));
  const out = takenOut(rule, read, rules);
  if (out) return give('not-called', out.answer, [out.area], out.text);
  if (yes.length) return give(rule.verdict, 'yes', yes, rule.text);
  return give(rule.whenUnknown ? 'called' : 'not-known', 'not-known', open, unknownText(open, read, { rules, kinds: rule.kinds, stays: rule.whenUnknown }));
}

const roomOf = (rules, department, name) => Object.entries(rules.rooms).find(([, r]) => r.department === department && r.agents.includes(name))?.[0] ?? null;
const inStageOrder = (stages, rules) => rules.stages.flat().filter((s) => stages.includes(s));

function agentRow(department, name, { read, rules, installed }) {
  const judged = rules.rules.filter((r) => r.agents.includes(name)).map((r) => judge(r, read, rules));
  const verdict = strongest(judged.map((j) => j.verdict));
  const deciding = judged.filter((j) => j.verdict === verdict);
  const locking = verdict === 'called' ? deciding.find((j) => j.rule.lock) : undefined;
  const losing = [locking, ...deciding].find((j) => j?.rule.loses)?.rule;
  return {
    id: `${department}:${name}`, department, room: roomOf(rules, department, name), verdict,
    reasons: deciding.map((j) => j.reason),
    stages: inStageOrder(deciding.flatMap((j) => j.rule.stages ?? []), rules),
    loses: losing ? { rule: losing.id, text: losing.loses } : null,
    lock: locking ? { rule: locking.rule.id, text: locking.rule.lock } : null,
    canEdit: !rules.cannotEdit.includes(name),
    available: availability(installed, department, name),
  };
}

function departmentRows(agents, { rules, installed }) {
  return rules.directory.flatMap(({ id, line, owner, status }) => {
    const rooms = [null, ...Object.keys(rules.rooms).filter((r) => rules.rooms[r].department === id)];
    return rooms.map((room) => {
      const here = agents.filter((a) => a.department === id && a.room === room);
      const verdict = here.length ? strongest(here.map((a) => a.verdict)) : 'no-agents';
      const reasons = here.filter((a) => a.verdict === verdict).flatMap((a) => a.reasons);
      const first = reasons.filter((r, i) => reasons.findIndex((x) => x.rule === r.rule) === i);
      return { department: id, room, line, owner, status, state: stateOfPlugin(installed, id).state, verdict, reasons: first, agents: here.map((a) => a.id) };
    });
  });
}

function gapsOf({ code }, rules) {
  const gap = (rule, kind, values = {}) => ({ rule, needs: 'writes-code', kind, ...values, text: fill(rules.gaps[rule], { kind, ...values }) });
  if (code.answer === 'no') return [];
  if (code.answer !== 'yes' || !(code.kinds.length + code.unread.length)) return [gap('code-not-known', null)];
  const written = new Set(rules.rules.filter((r) => r.writes).flatMap((r) => r.kinds));
  const given = unique(code.unread.map((k) => (typeof k === 'string' ? cut(clean(k), 41) : 'something that is not a name'))).sort();
  return [...code.kinds.filter((k) => !written.has(k)).map((k) => gap('no-writer', k)), ...given.map((g) => gap('kind-not-known', null, { given: g }))];
}

const inOrder = (rows, stages) => stages.map((side) => unique(side.flatMap((stage) => rows.filter((a) => a.stages.includes(stage)).map((a) => a.id)))).filter((ids) => ids.length);

export function proposeTeam(facts, { installed = null, rules = loadTeamRules() } = {}) {
  const { read, notUnderstood } = readFacts(facts, rules.areas);
  const context = { read, rules, installed };
  const agents = Object.entries(rules.departments).flatMap(([department, names]) => names.map((name) => agentRow(department, name, context)));
  const order = inOrder(agents.filter((a) => a.verdict === 'called'), rules.stages);
  const whole = rules.rules.filter((r) => r.wholeCode).map((r) => r.id);
  return {
    state: read.code.answer === 'no' || (read.code.answer === 'yes' && read.code.kinds.length) ? 'proposed' : 'cannot-propose',
    customersData: read['customer-data'].answer, notAnswered: Object.keys(rules.areas).filter((a) => read[a].answer === 'not-known'),
    notUnderstood, doubts: doubtsOf(read, rules),
    team: unique(order.flat()), order, stages: rules.stages,
    testsAllCode: agents.find((a) => a.verdict === 'called' && a.reasons.some((r) => whole.includes(r.rule)))?.id ?? null, standIn: rules.standIn,
    gaps: gapsOf(read, rules), agents, departments: departmentRows(agents, context),
  };
}

/* ------------------------------------------------------------------ a person's choice */

const REFUSALS = {
  'not-an-agent': 'It is not an agent of the plugins.',
  'not-in-team': 'It is not in the proposed team.',
  'said-twice': 'The choice says two things about it.',
  'no-such-gap': 'Nobody can stand in here: this code has a writer, or the analysis has to be corrected.',
  'writes-and-checks': 'It is one of those who check, and who writes the code cannot check it.',
  'cannot-edit': 'It has no tools to edit files, so it cannot write code.',
  'not-understood': 'The saved choice cannot be read.',
};
const refuse = (id, reason) => ({ id, why: reason, rule: null, text: REFUSALS[reason] });
const listed = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]); // what is not a list is refused as one name
const pairs = (v) => listed(v).map((s) => ({ agent: own(s, 'agent'), kind: own(s, 'kind') }));
const rowOf = (proposal, id) => proposal.agents.find((a) => a.id === id);
const covers = (standIn, gap) => (gap.rule === 'no-writer' && standIn.kind === gap.kind) || (gap.rule === 'code-not-known' && standIn.kind === null);

function standInProblem(proposal, standIn) {
  const row = rowOf(proposal, standIn.agent);
  if (!row) return refuse(standIn.agent, 'not-an-agent');
  if (!proposal.gaps.some((g) => covers(standIn, g))) return refuse(standIn.agent, 'no-such-gap');
  if (row.stages.includes('checks')) return refuse(standIn.agent, 'writes-and-checks');
  return row.canEdit ? null : refuse(standIn.agent, 'cannot-edit');
}

function refusals(proposal, base, { add, remove, standIn }) {
  const removing = (id) => {
    const row = rowOf(proposal, id);
    if (!row) return refuse(id, 'not-an-agent');
    if (row.lock) return { id, why: 'locked', ...row.lock };
    return base.includes(id) ? null : refuse(id, 'not-in-team');
  };
  const twice = [...remove.filter((id) => add.includes(id) || standIn.some((s) => s.agent === id)), ...standIn.filter((s, i) => standIn.findIndex((x) => x.kind === s.kind) !== i).map((s) => s.agent)];
  return [
    ...unique(remove).map(removing), ...unique(add).map((id) => (rowOf(proposal, id) ? null : refuse(id, 'not-an-agent'))),
    ...standIn.map((s) => standInProblem(proposal, s)), ...unique(twice).map((id) => refuse(id, 'said-twice')),
  ].filter(Boolean);
}

/** One of the team. Somebody added whose trade has no stage works with those who check, and changes nothing. */
function member(proposal, id, { base, names, add, standIn }) {
  const standsIn = standIn.filter((s) => s.agent === id).map(({ kind }) => ({ kind, specialist: kind === null ? 'not-known' : 'no' }));
  const usual = base.includes(id) || add.includes(id) ? rowOf(proposal, id).stages : [];
  const standing = standsIn.length ? [...(testerOf(proposal, names, id) === id ? ['tests'] : []), 'code'] : [];
  const stages = proposal.stages.flat().filter((s) => usual.includes(s) || standing.includes(s));
  return { id, by: base.includes(id) ? 'rule' : 'person', stages: stages.length ? stages : ['checks'], standsIn };
}

/** Who tests the code of a stand-in: whoever tests all the code, when still in the team, or the stand-in. */
const testerOf = ({ testsAllCode }, names, standIn) => (names.includes(testsAllCode) ? testsAllCode : standIn);

/** All is counted from the proposal each time, so an empty choice gives it back. With a stand-in comes a second reader. */
export function changeTeam(proposal, asked = {}) {
  const choice = { add: listed(asked.add), remove: listed(asked.remove), standIn: pairs(asked.standIn) };
  const { id: rule, reader, text, loses } = proposal.standIn;
  const joins = choice.standIn.length && !proposal.team.includes(reader) ? [reader] : [];
  const refused = refusals(proposal, [...proposal.team, ...joins], choice);
  const done = refused.length ? { add: [], remove: [], standIn: [] } : choice;
  const base = refused.length ? proposal.team : [...proposal.team, ...joins];
  const names = unique([...base.filter((id) => !done.remove.includes(id)), ...done.add, ...done.standIn.map((s) => s.agent)]);
  const team = names.map((id) => member(proposal, id, { ...done, base, names }));
  const lost = (id) => (joins.includes(id) ? { rule, text: loses } : rowOf(proposal, id).loses ?? { rule: null, text: null });
  return {
    state: refused.length ? 'refused' : 'changed', team, order: inOrder(team, proposal.stages), refused,
    called: joins.filter((id) => base.includes(id) && names.includes(id)).map((id) => ({ id, rule, text })),
    loses: unique(done.remove).map((id) => ({ id, ...lost(id) })),
  };
}

/** The list can come from a file that anybody can write, so everything is looked at again here. */
export function checkTeam(proposal, ids, given) {
  const standIns = pairs(given);
  const names = unique([...listed(ids), ...standIns.map((s) => s.agent)]);
  const lacking = proposal.agents.filter((a) => a.lock && !names.includes(a.id)).map((a) => ({ id: a.id, ...a.lock }));
  const notAgents = names.filter((id) => !rowOf(proposal, id));
  const missing = proposal.agents.filter((a) => names.includes(a.id) && a.available !== 'yes').map(({ id, department, available }) => ({ id, department, available }));
  const conflicts = standIns.map((s) => standInProblem(proposal, s)).filter((p) => p && p.why !== 'not-an-agent');
  const good = standIns.filter((s) => !standInProblem(proposal, s));
  const gaps = proposal.gaps.filter((g) => !good.some((s) => covers(s, g)));
  const { reader } = proposal.standIn;
  const cover = (g, { agent }) => ({ ...g, by: agent, specialist: g.kind === null ? 'not-known' : 'no', tests: testerOf(proposal, names, agent), reads: names.includes(reader) ? reader : null });
  const covered = proposal.gaps.flatMap((g) => good.filter((s) => covers(s, g)).map((s) => cover(g, s)));
  const ready = names.length > 0 && ![lacking, notAgents, missing, conflicts, gaps].some((list) => list.length);
  return { state: ready ? 'ok' : 'not-ready', empty: names.length === 0, lacking, notAgents, missing, conflicts, gaps, covered };
}

/** The answer to a saved choice that cannot be read: the team as proposed, and never as if nobody had chosen. */
export const refusedChoice = (proposal) => ({ ...changeTeam(proposal), state: 'refused', refused: [refuse(null, 'not-understood')] });
