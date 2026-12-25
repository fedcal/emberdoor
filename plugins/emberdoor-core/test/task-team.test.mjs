/** Who a task needs, against the agents that are really in this repository. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseAgent } from '../lib/models.mjs';
import { pluginFolders } from '../lib/plugins.mjs';
import { answerQuestion, changeTeam, checkTeam, loadTeamRules, pluginsHere, proposeTeam, rulesProblems } from '../lib/task-team.mjs';

const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pluginsDir = path.dirname(CORE);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'team-'));
after(() => fs.rmSync(temp, { recursive: true, force: true }));

const rules = loadTeamRules();
const [APPSEC, SPRING, PYTHON, ANGULAR] = ['appsec-reviewer', 'spring-engineer', 'python-engineer', 'angular-engineer'].map((n) => `emberdoor-dev:${n}`);
const [E2E, CONTRACT] = ['e2e-engineer', 'contract-tester'].map((n) => `emberdoor-quality:${n}`);
const WRITER = 'emberdoor-research:technical-writer';
const PRIVACY = 'emberdoor-legal:privacy-engineer';
const READER = 'emberdoor-workflow:code-reviewer';
const EVALUATOR = 'emberdoor-ai:llm-evaluator';

/**
 * Every agent below a plugin's agents/ folder. Claude Code reads that folder with its subfolders, and a subfolder is part
 * of the name: agents/review/security.md is `plugin:review:security` (code.claude.com/docs/en/sub-agents, read 2026-12-25).
 */
const below = (dir, prefix) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []).flatMap((e) => {
  const at = path.join(dir, e.name);
  if (fs.statSync(at).isDirectory()) return below(at, `${prefix}:${e.name}`);
  return e.name.endsWith('.md') ? [`${prefix}:${parseAgent(fs.readFileSync(at, 'utf8'), e.name).name}`] : [];
});
const shippedIn = (dir) => pluginFolders(dir).flatMap((plugin) => below(path.join(dir, plugin, 'agents'), plugin)).sort();
const tableOf = (r) => Object.entries(r.departments).flatMap(([d, names]) => names.map((n) => `${d}:${n}`)).sort();
const shipped = shippedIn(pluginsDir);
const everything = pluginsHere({ pluginsDir, enabled: 'all' });

const yes = (point, kinds) => ({ answer: 'yes', point, ...(kinds ? { kinds } : {}) });
const no = (point = 'What stays the same') => ({ answer: 'no', point });
const made = (...kinds) => ({ code: yes('What changes', kinds) });
/** PRE-70 of the approved screens: a customer moves a booking. */
const BOOKING = { ...Object.fromEntries(Object.keys(rules.areas).map((a) => [a, no()])), ...made('spring-boot'), 'customer-data': yes('Risks'), screens: yes('What changes'), documents: yes('Documents to bring up to date'), release: yes('How to go back') };
const NOTHING = Object.fromEntries(Object.keys(rules.areas).map((a) => [a, no()]));
const proposal = (touches, installed = everything) => proposeTeam({ touches }, { installed, rules });
const propose = (changes = {}, installed) => proposal({ ...BOOKING, ...changes }, installed);
const row = (p, id) => p.agents.find((a) => a.id === id);
const called = (p, id) => row(p, id).verdict === 'called';
const ready = (p, ids = p.team, standIns = []) => checkTeam(p, ids, standIns).state === 'ok';
const freeze = (v) => { if (v && typeof v === 'object') { Object.values(v).forEach(freeze); Object.freeze(v); } return v; };
const backwards = (v) => (Array.isArray(v) ? [...v].reverse().map(backwards) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, backwards(x)])) : v);
const KINDS = [...new Set(rules.rules.filter((r) => r.writes).flatMap((r) => r.kinds))];

/* ------------------------------------------------------------------ one department each */

test('every shipped agent, also in a subfolder, has exactly one department: the plugin that ships it', () => {
  assert.ok(shipped.length > 50, `only ${shipped.length} agents were found on disk`);
  assert.deepEqual(tableOf(rules), shipped);
  assert.equal(new Set(shipped.map((id) => id.split(':').at(-1))).size, shipped.length, 'a name is in two departments');
  assert.deepEqual(rulesProblems(rules), []);
  const p = propose();
  assert.deepEqual(p.agents.map((a) => a.id).sort(), shipped);
  for (const a of p.agents) assert.equal(a.department, a.id.split(':')[0]);
});

test('an agent in a subfolder is found by the test and by the program, under the name Claude Code gives it', () => {
  const dir = path.join(temp, 'nested');
  const at = path.join(dir, 'emberdoor-dev');
  fs.mkdirSync(path.join(at, '.claude-plugin'), { recursive: true });
  fs.mkdirSync(path.join(at, 'agents', 'review'), { recursive: true });
  fs.writeFileSync(path.join(at, '.claude-plugin', 'plugin.json'), '{"name":"emberdoor-dev"}');
  fs.writeFileSync(path.join(at, 'agents', 'spring-engineer.md'), '---\r\nname: spring-engineer\r\n---\r\n');
  fs.writeFileSync(path.join(at, 'agents', 'review', 'late.md'), '---\nname: late\n---\n');
  assert.deepEqual(shippedIn(dir), ['emberdoor-dev:review:late', SPRING]);
  assert.equal(tableOf(rules).includes('emberdoor-dev:review:late'), false, 'so the comparison above would fail');
  assert.deepEqual(pluginsHere({ pluginsDir: dir, enabled: 'all' })[0].agents, ['review:late', 'spring-engineer']);
  assert.equal(row(propose({}, pluginsHere({ pluginsDir: dir, enabled: 'all' })), ANGULAR).available, 'not-in-plugin');
});

test('a table that is wrong is named, and is not used', () => {
  const broken = (change) => rulesProblems({ ...rules, ...change }).join('\n');
  const { 'emberdoor-dev': dev, ...others } = rules.departments;
  const extra = (more) => broken({ rules: [...rules.rules, { ...rules.rules[0], id: 'extra', ...more }] });
  assert.match(broken({ departments: { ...rules.departments, 'emberdoor-ops': [...rules.departments['emberdoor-ops'], 'spring-engineer'] } }), /spring-engineer is in two departments/);
  assert.match(broken({ departments: { ...others, 'emberdoor-nowhere': dev } }), /emberdoor-nowhere is not in departments\.json/);
  assert.match(broken({ rules: rules.rules.filter((r) => !r.agents.includes('technical-writer')) }), /technical-writer is in no rule/);
  assert.match(extra({ agents: ['nobody'] }), /extra names nobody, who is in no department/);
  assert.match(extra({ areas: ['weather'] }), /extra asks about weather, which is not an area/);
  assert.match(extra({ agents: ['spring-engineer'], stages: ['checks'] }), /spring-engineer writes code and checks it/);
  const file = path.join(temp, 'broken.json');
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(path.join(CORE, 'data', 'task-team.json'), 'utf8')), rules: [] }));
  assert.throws(() => loadTeamRules(file), /is in no rule/);
});

/* ------------------------------------------------------------------ who is called */

test('the approved example gives its five workers, in its order', () => {
  const p = propose();
  assert.equal(p.state, 'proposed');
  assert.deepEqual(p.order, [[E2E], [SPRING, WRITER], [APPSEC], ['emberdoor-ops:release-engineer']]);
  assert.deepEqual([p.gaps, p.doubts, p.notUnderstood, p.team.length], [[], [], [], 5]);
  assert.ok(ready(p));
});

test('the stages are phases of the interface, in its order', () => {
  const text = fs.readFileSync(path.join(CORE, '..', '..', 'docs', 'requirements', 'app-tasks-interfaces.md'), 'utf8');
  const phases = JSON.parse(/"phase": \{ "enum": (\[[^\]]+\])/.exec(text)[1]);
  assert.deepEqual(rules.stages, [['tests'], ['code', 'documents'], ['checks'], ['prepare-release']]);
  for (const stage of rules.stages.flat()) assert.ok(phases.includes(stage), stage);
  assert.deepEqual(rules.rules.find((r) => r.id === 'public-text-is-clear').stages, ['checks']);
});

test('the assignments that were decided', () => {
  for (const kind of ['prompt', 'retrieval']) assert.ok(called(proposal({ ...NOTHING, ...made(kind) }), EVALUATOR), kind);
  const open = proposal({ ...NOTHING, ...made('spring-boot'), 'public-interface': yes('C2') });
  for (const id of [CONTRACT, 'emberdoor-dev:service-versioning-engineer']) assert.ok(called(open, id), id);
  assert.deepEqual(row(open, CONTRACT).stages, ['tests'], 'it writes the expectations, and checks may not change the branch');
  assert.deepEqual(row(proposal({ ...NOTHING, ...made('python'), monitoring: yes('C1') }), 'emberdoor-quality:observability-engineer').stages, ['code']);
  for (const [area, kind, id] of [['access', 'python', 'emberdoor-dev:security-architect'], ['public-interface', 'python', 'emberdoor-dev:security-architect'], ['documents', 'database-migration', 'emberdoor-dev:database-architect'], ['release', 'python', 'emberdoor-oss:release-communicator'], ['public-text', 'python', 'emberdoor-growth:positioning-strategist']]) {
    assert.equal(row(proposal({ ...NOTHING, ...made(kind), [area]: yes('C1') }), id).verdict, 'maybe', id);
  }
  assert.equal(row(propose({ 'public-text': yes('C1') }), 'emberdoor-growth:launch-strategist').verdict, 'not-called');
});

test('without a journey the tests go to the specialist of that code, and somebody else reads them', () => {
  for (const kind of KINDS) {
    const p = proposal({ ...NOTHING, ...made(kind) });
    const testers = p.agents.filter((a) => a.verdict === 'called' && a.stages.includes('tests')).map((a) => a.id);
    assert.equal(called(p, E2E), false, kind);
    assert.equal(testers.length, 1, `${kind}: ${testers}`);
    const checkers = p.agents.filter((a) => a.verdict === 'called' && a.stages.includes('checks') && !testers.includes(a.id)).map((a) => a.id);
    assert.ok(checkers.some((id) => id !== APPSEC), `${kind} is read by ${checkers}`);
  }
  assert.ok(called(propose(made('terraform')), E2E), 'with a journey it is called');
  assert.ok(called(propose(made('terraform')), READER), 'and the plan of the infrastructure is still read by another');
});

test('who writes the code never checks it, whatever is touched', () => {
  for (const kind of KINDS) for (const base of [NOTHING, BOOKING, Object.fromEntries(Object.keys(rules.areas).map((a) => [a, yes('C1')]))]) {
    for (const a of proposal({ ...base, ...made(kind) }).agents) assert.equal(a.stages.includes('code') && a.stages.includes('checks'), false, a.id);
  }
});

/* ------------------------------------------------------------------ who cannot be removed */

test('whoever writes the code cannot be removed, for each kind of code', () => {
  assert.ok(KINDS.length > 5);
  for (const kind of KINDS) {
    const p = propose(made(kind));
    const writers = p.agents.filter((a) => a.verdict === 'called' && a.stages.includes('code'));
    assert.equal(writers.length, 1, `${kind} has ${writers.length} writers`);
    const [{ id }] = writers;
    const change = changeTeam(p, { remove: [id] });
    assert.deepEqual([change.state, change.refused[0].why], ['refused', 'locked']);
    assert.deepEqual(change.team.map((m) => m.id), p.team);
    assert.ok(rules.rules.find((r) => r.id === change.refused[0].rule).writes);
    assert.deepEqual(checkTeam(p, p.team.filter((x) => x !== id)).lacking.map((l) => l.id), [id]);
  }
  const two = propose(made('spring-boot', 'angular'));
  for (const id of [SPRING, ANGULAR]) assert.equal(changeTeam(two, { remove: [id] }).state, 'refused');
});

test('security cannot be removed where customers\' data is touched, also when no code changes', () => {
  for (const p of [propose(), propose({ code: no() })]) {
    assert.equal(p.customersData, 'yes');
    assert.equal(changeTeam(p, { remove: [APPSEC] }).refused[0].rule, 'customer-data-needs-security');
  }
});

test('only a plain "no" with its place lets security go: anything else is said, and security stays', () => {
  const free = propose({ 'customer-data': no() });
  assert.equal(free.customersData, 'no');
  assert.equal(changeTeam(free, { remove: [APPSEC] }).state, 'changed');
  assert.equal(called(propose({ 'customer-data': no(), code: no() }), APPSEC), false);
  const at = (answer) => ({ answer, point: 'Risks' });
  const unclear = [undefined, null, false, 0, '', 'no', [], {}, at(null), at(false), at('No'), at('NO'), at('no '), at(['no']), at('not-known'), at('none'), at(new String('no')), Object.create(no()), JSON.parse('{"__proto__":{"answer":"no","point":"x"}}'), // eslint-disable-line no-new-wrappers
    { answer: 'no' }, { answer: 'no', point: null }, no(''), no('  '), no('-'), no('a\u001b[2Kb'), no('x'.repeat(5000)), no(['Risks'])];
  for (const value of unclear) for (const code of [BOOKING.code, no()]) {
    const p = propose({ 'customer-data': value, code });
    const label = JSON.stringify(value)?.slice(0, 60);
    assert.equal(p.customersData, 'not-known', label);
    assert.ok(p.notAnswered.includes('customer-data'), label);
    assert.match(row(p, APPSEC).reasons.find((r) => r.rule === 'customer-data-needs-security').text, /customers' data.*so the security check stays/, label);
    assert.equal(changeTeam(p, { remove: [APPSEC] }).state, 'refused', label);
    assert.ok(checkTeam(p, []).lacking.some((l) => l.id === APPSEC), label);
  }
  for (const facts of [{}, null, undefined, [], 'no', { touches: [] }]) assert.equal(proposeTeam(facts, { installed: everything, rules }).customersData, 'not-known');
});

/* ------------------------------------------------------------------ what is not understood */

test('a kind of code that is not understood is a named gap, and the team is never ready', () => {
  for (const strange of ['Angular', ' angular', 'angular ', 'node js', 'Cobol', '__proto__', 7, null, '', 'a\u001b[2Kb', ['angular']]) {
    const p = propose(made('spring-boot', strange));
    const label = JSON.stringify(strange);
    assert.deepEqual(p.gaps.map((g) => [g.rule, g.kind]), [['kind-not-known', null]], label);
    assert.deepEqual(p.notUnderstood, ['code: kinds'], label);
    assert.equal(ready(p), false, label);
    assert.ok(called(p, SPRING), label);
    assert.equal(row(p, ANGULAR).verdict, 'not-known', 'nobody may say that none of it is angular');
    assert.equal(changeTeam(p, { standIn: [{ agent: PYTHON, kind: null }] }).state, 'refused', 'the analysis is corrected, nobody stands in');
    assert.equal(/\p{Cc}/u.test(p.gaps[0].text), false);
  }
  assert.match(propose(made('spring-boot', 'Angular')).gaps[0].text, /"Angular"/);
  assert.deepEqual([propose(made('Angular')).state, propose(made('Angular')).gaps.length], ['cannot-propose', 1]);
  const text = propose({ code: { answer: 'yes', point: 'x', kinds: 'angular' } });
  assert.deepEqual([text.state, text.gaps[0].rule, text.notUnderstood, ready(text)], ['cannot-propose', 'kind-not-known', ['code: kinds'], false]);
});

test('facts that contradict each other are named, and count as not known', () => {
  const code = propose({ code: { ...no(), kinds: ['spring-boot'] } });
  assert.deepEqual([code.doubts.map((d) => d.rule), code.gaps.map((g) => g.rule), ready(code)], [['no-code-with-kinds'], ['code-not-known'], false]);
  const people = proposal({ ...NOTHING, 'new-personal-data': yes('Data') });
  assert.deepEqual([people.doubts.map((d) => d.rule), people.customersData], [['people-data-disagree'], 'not-known']);
  assert.equal(changeTeam(people, { remove: [APPSEC] }).state, 'refused');
  for (const key of ['Customer-Data', ' customer-data', 'customer_data', 'CUSTOMER DATA']) for (const second of [yes('Risks'), no(), 'x']) {
    const twice = proposal({ ...NOTHING, [key]: second });
    assert.deepEqual([twice.doubts.map((d) => d.rule), twice.customersData, twice.notUnderstood], [['area-said-twice'], 'not-known', [key]]);
    assert.equal(changeTeam(twice, { remove: [APPSEC] }).state, 'refused', key);
  }
  assert.equal(ready(propose({ Code: no() })), false);
  assert.deepEqual(propose({ code: { answer: 'no' } }).doubts.map((d) => d.rule), ['no-without-a-place']);
  for (const p of [code, people]) for (const d of p.doubts) assert.ok(d.text && d.areas.length);
});

test('what the rule does not understand is listed, not dropped', () => {
  const p = propose({ weather: yes('x'), documents: { answer: 'perhaps' }, release: yes('x'.repeat(5000)) });
  assert.deepEqual(p.notUnderstood, ['documents: answer', 'release: point', 'weather']);
  assert.equal(row(p, WRITER).verdict, 'not-known');
});

test('an analysis that does not say what it touches gives no proposal, only the base group with an open place', () => {
  for (const touches of [undefined, {}, { code: { answer: 'yes' } }, { code: yes('x', []) }, { code: { answer: 'no' } }]) {
    const p = proposal(touches);
    assert.equal(p.state, 'cannot-propose');
    assert.deepEqual(p.team, [E2E, APPSEC]);
    assert.deepEqual(p.gaps.map((g) => [g.rule, g.needs, g.kind]), [['code-not-known', 'writes-code', null]]);
    assert.equal(ready(p), false);
    const filled = changeTeam(p, { standIn: [{ agent: PYTHON, kind: null }] });
    assert.deepEqual(filled.team.find((m) => m.id === PYTHON).standsIn, [{ kind: null, specialist: 'not-known' }]);
    assert.ok(ready(p, filled.team.map((m) => m.id), [{ agent: PYTHON, kind: null }]));
  }
  assert.equal(ready(proposal(NOTHING)), false, 'a team with nobody in it does not start');
});

/* ------------------------------------------------------------------ missing, never replaced */

test('an agent that is not there is named with the right word, keeps its place and is not replaced', () => {
  const research = (change) => everything.map((p) => (p.plugin === 'emberdoor-research' ? { ...p, ...change } : p));
  const cases = [
    ['off', research({ enabled: false })], ['not-installed', everything.filter((p) => p.plugin !== 'emberdoor-research')], ['not-in-plugin', research({ agents: ['docs-architect'] })],
    ['not-known', research({ agents: null })], ['not-known', research({ enabled: null })], ['not-known', null], ['not-known', [...everything, ...research({ enabled: false })]],
  ];
  for (const [word, installed] of cases) {
    const p = propose({}, installed);
    assert.equal(row(p, WRITER).available, word);
    assert.deepEqual(p.team, propose().team, `${word}: the team changed`);
    assert.ok(checkTeam(p, p.team).missing.some((m) => m.id === WRITER && m.available === word));
    assert.equal(ready(p), false);
    assert.equal(/general-purpose|"claude"/.test(JSON.stringify(p)), false);
  }
  const noDev = propose({}, everything.filter((x) => x.plugin !== 'emberdoor-dev'));
  for (const id of [SPRING, APPSEC]) assert.equal(changeTeam(noDev, { remove: [id] }).state, 'refused');
  assert.equal(changeTeam(noDev, { standIn: [{ agent: PYTHON, kind: 'spring-boot' }] }).refused[0].why, 'no-such-gap', 'nobody stands in for a writer who is shipped');
});

test('settings: a project that turns a plugin off wins, and what cannot be read is not known', () => {
  const [home, root] = ['home', 'project'].map((n) => path.join(temp, 'settings', n));
  for (const d of [home, root]) fs.mkdirSync(path.join(d, '.claude'), { recursive: true });
  const put = (dir, value, name = 'settings.json') => fs.writeFileSync(path.join(dir, '.claude', name), typeof value === 'string' ? value : JSON.stringify(value));
  const plugins = (on) => ({ enabledPlugins: { 'emberdoor-dev@emberdoor': on } });
  const dev = (env = {}) => pluginsHere({ pluginsDir, root, home, env }).find((p) => p.plugin === 'emberdoor-dev').enabled;
  assert.equal(dev(), null, 'no settings at all');
  put(home, plugins(true));
  assert.equal(dev(), true);
  assert.equal(dev({ CLAUDE_CONFIG_DIR: path.join(temp, 'elsewhere') }), null, 'the user settings are somewhere else');
  put(root, plugins(false));
  assert.equal(dev(), false);
  for (const broken of ['{', '[]', 'null', '{"enabledPlugins":"all"}']) {
    put(root, broken, 'settings.local.json');
    assert.equal(dev(), null, broken);
  }
  fs.rmSync(path.join(root, '.claude', 'settings.local.json'));
  put(home, '{');
  assert.equal(dev(), null, 'the user file is not JSON');
  assert.equal(pluginsHere({ pluginsDir: path.join(temp, 'nowhere'), enabled: 'all' }), null);
});

/* ------------------------------------------------------------------ standing in */

test('code that no shipped agent writes is a named gap, until a person gives it to a shipped agent', () => {
  const p = propose(made('go'));
  assert.deepEqual(p.gaps.map((g) => [g.rule, g.kind]), [['no-writer', 'go']]);
  assert.equal(p.agents.some((a) => a.verdict === 'called' && a.stages.includes('code')), false, 'no other engineer is proposed');
  assert.equal(ready(p), false);
  assert.equal(ready(p, [...p.team, PYTHON]), false, 'being in the team is not standing in');
  const change = changeTeam(p, { standIn: [{ agent: PYTHON, kind: 'go' }] });
  assert.deepEqual(change.team.at(-1), { id: PYTHON, by: 'person', stages: ['code'], standsIn: [{ kind: 'go', specialist: 'no' }] });
  const check = checkTeam(p, change.team.map((m) => m.id), [{ agent: PYTHON, kind: 'go' }]);
  assert.deepEqual([check.state, check.gaps, check.covered.map((c) => [c.kind, c.by, c.specialist])], ['ok', [], [['go', PYTHON, 'no']]]);
  assert.equal(p.gaps.length, 1, 'covered, not gone');
  assert.deepEqual(changeTeam(proposal({ ...NOTHING, ...made('go') }), { standIn: [{ agent: PYTHON, kind: 'go' }] }).team.at(-1).stages, ['tests', 'code'], 'with no journey nobody else writes the tests');
});

test('who stands in is never a checker, a generic agent, or for code that has a writer', () => {
  const p = propose(made('go', 'spring-boot'));
  const why = (choice) => { const c = changeTeam(p, choice); return [c.state, c.refused[0]?.why]; };
  const go = (agent) => ({ agent, kind: 'go' });
  assert.deepEqual(why({ standIn: [go(APPSEC)] }), ['refused', 'writes-and-checks']);
  assert.deepEqual(why({ add: [PRIVACY], standIn: [go(PRIVACY)] }), ['refused', 'writes-and-checks']);
  assert.deepEqual(why({ standIn: [{ agent: PYTHON, kind: 'spring-boot' }] }), ['refused', 'no-such-gap']);
  assert.deepEqual(why({ standIn: [{ agent: PYTHON, kind: null }] }), ['refused', 'no-such-gap']);
  assert.deepEqual(why({ standIn: [go(PYTHON), go(ANGULAR)] }), ['refused', 'said-twice']);
  assert.deepEqual(why({ standIn: [go(WRITER)], remove: [WRITER] }), ['refused', 'said-twice']);
  assert.deepEqual(why({ standIn: [go(SPRING)] }), ['changed', undefined], 'another writer of the team may');
  assert.deepEqual(checkTeam(p, [...p.team, APPSEC], [go(APPSEC)]).conflicts.map((c) => c.id), [APPSEC], 'a list is looked at again');
  for (const id of ['general-purpose', 'claude', 'spring-engineer', 'emberdoor-dev:threat-model', 'emberdoor-x:nobody', 'constructor', '__proto__', '', `${SPRING} `, SPRING.toUpperCase(), [SPRING], null, 7]) {
    for (const choice of [{ add: [id] }, { remove: [id] }, { standIn: [go(id)] }]) assert.deepEqual(why(choice), ['refused', 'not-an-agent'], JSON.stringify(id));
    assert.equal(ready(propose(), [...propose().team, id]), false);
    assert.equal(checkTeam(p, p.team, [go(id)]).state, 'not-ready');
  }
});

/* ------------------------------------------------------------------ reasons */

/** What a rule says of these facts, worked out here and not by the code under test. */
function expected(rule, touches) {
  if (!rule.areas) return 'not-called';
  const said = (area) => (['yes', 'no'].includes(touches[area]?.answer) ? touches[area].answer : 'not-known');
  const answers = rule.areas.map((area) => {
    if (said(area) !== 'yes' || !rule.kinds) return said(area);
    if (!touches[area].kinds?.length) return 'not-known';
    return touches[area].kinds.some((k) => rule.kinds.includes(k)) ? 'yes' : 'no';
  });
  if (answers.every((a) => a === 'no')) return 'not-called';
  if (Object.entries(rule.only ?? {}).some(([area, allowed]) => !allowed.includes(said(area)))) return 'not-called';
  if (answers.includes('yes')) return rule.verdict;
  return rule.whenUnknown ? 'called' : 'not-known';
}

test('each reason comes from a rule in the data, names the agent, and gives that verdict for these facts', () => {
  const variants = [{}, { code: no() }, { ...made('fastapi', 'terraform'), screens: no() }, { code: undefined }, { 'customer-data': undefined, screens: undefined }, { 'new-personal-data': yes('Data') }, { law: undefined, documents: no() }, Object.fromEntries(Object.keys(BOOKING).map((a) => [a, undefined]))];
  for (const change of variants) for (const a of propose(change).agents) {
    const mine = rules.rules.filter((r) => r.agents.includes(a.id.split(':')[1]));
    const verdicts = mine.map((r) => expected(r, { ...BOOKING, ...change }));
    assert.equal(a.verdict, ['called', 'maybe', 'not-known', 'not-called'].find((v) => verdicts.includes(v)), a.id);
    assert.deepEqual(a.reasons.map((r) => r.rule).sort(), mine.filter((r, i) => verdicts[i] === a.verdict).map((r) => r.id).sort(), a.id);
    for (const reason of a.reasons) {
      const rule = mine.find((r) => r.id === reason.rule);
      if (!rule.areas || (reason.answer === 'yes' && a.verdict !== 'not-called')) assert.equal(reason.text, rule.text);
      else for (const area of reason.areas) assert.ok(reason.text.includes(rules.areas[area]), `${a.id}: ${reason.text}`);
    }
    for (const said of [a.lock, a.loses].filter(Boolean)) assert.ok([mine.find((r) => r.id === said.rule)].some((r) => [r.lock, r.loses].includes(said.text)), a.id);
  }
});

test('a reason points at its place in the analysis, and without a rule there is none', () => {
  assert.equal(row(propose(), WRITER).reasons[0].point, 'Documents to bring up to date');
  assert.equal(row(propose(), APPSEC).reasons.find((r) => r.rule === 'customer-data-needs-security').point, 'Risks');
  assert.equal(row(propose({ documents: { answer: 'yes' } }), WRITER).reasons[0].point, null);
  const fewer = { ...rules, rules: rules.rules.filter((r) => !r.agents.includes('technical-writer')) };
  const orphan = row(proposeTeam({ touches: BOOKING }, { installed: everything, rules: fewer }), WRITER);
  assert.deepEqual([orphan.verdict, orphan.reasons, orphan.loses], ['not-known', [], null]);
});

test('a department says why it was not called, and that it is not known when the analysis is silent', () => {
  const of = (p, id, room = null) => p.departments.find((d) => d.department === id && d.room === room);
  assert.equal(of(propose(), 'emberdoor-legal').verdict, 'not-called');
  assert.ok(of(propose(), 'emberdoor-legal').reasons.some((r) => r.areas.includes('licences') && r.answer === 'no'));
  assert.match(of(propose({ licences: undefined }), 'emberdoor-legal').reasons[0].text, /does not say/);
  assert.deepEqual([of(propose(), 'emberdoor-tax').verdict, of(propose(), 'emberdoor-tax').status], ['no-agents', 'planned']);
  assert.equal(of(propose({}, null), 'emberdoor-legal').state, 'not-known', 'never "off" when nobody could look');
  assert.deepEqual([of(propose(), 'emberdoor-dev', 'security').verdict, of(propose(), 'emberdoor-dev', 'security').agents.includes(APPSEC)], ['called', true]);
  const p = propose({ 'new-personal-data': yes('Data that is kept') });
  assert.deepEqual([row(p, PRIVACY).verdict, row(p, PRIVACY).reasons[0].point, p.team.includes(PRIVACY)], ['maybe', 'Data that is kept', false]);
});

/* ------------------------------------------------------------------ changing, and being the same */

test('removing says what is lost and by which rule, adding says when they work, and no change is the proposal again', () => {
  const p = propose();
  const change = changeTeam(p, { remove: [WRITER], add: [PRIVACY, 'emberdoor-growth:audience-builder'] });
  assert.equal(change.state, 'changed');
  assert.deepEqual([change.loses[0].id, change.loses[0].rule], [WRITER, 'documents-are-updated']);
  assert.deepEqual(change.team.slice(-2).map((m) => [m.by, m.stages]), [['person', ['checks']], ['person', ['checks']]]);
  assert.deepEqual(change.order[2], [APPSEC, PRIVACY, 'emberdoor-growth:audience-builder']);
  assert.equal(changeTeam(p, { remove: [PRIVACY] }).refused[0].why, 'not-in-team');
  assert.deepEqual(changeTeam(p, {}).team.map((m) => m.id), p.team);
  for (const a of p.agents.filter((x) => x.verdict === 'called')) assert.ok(a.loses.rule && a.loses.text, a.id);
});

test('the same facts give the same answer, in any order, and nothing given is changed', () => {
  const facts = freeze({ touches: { ...BOOKING, ...made('spring-boot', 'angular', 'cobol', 'ada', 'Zig', 'Awk') } });
  const options = { installed: freeze(structuredClone(everything)), rules: freeze(structuredClone(rules)) };
  const first = JSON.stringify(proposeTeam(facts, options));
  assert.equal(JSON.stringify(proposeTeam(facts, options)), first);
  assert.equal(JSON.stringify(proposeTeam(backwards(facts), { installed: backwards(everything), rules })), first);
  assert.equal(changeTeam(freeze(proposeTeam(facts, options)), { remove: [WRITER] }).state, 'changed');
});

/* ------------------------------------------------------------------ the program */

const change = (agent, what, more = {}) => ({ agent, change: what, by: { provider: 'github', accountId: '1' }, at: '2026-12-25T09:40:00Z', ...more });
const choice = (...changes) => ({ schema: 'task-team.v1', task: 'PRE-70', analysis: `sha256:${'a'.repeat(64)}`, changes });

test('the saved choice of a person is checked like a stranger\'s', () => {
  const ask = (c, touches = { ...BOOKING, ...made('go') }) => answerQuestion({ ask: 'proposal', facts: { touches }, choice: c }, { installed: everything, rules });
  const good = ask(choice(change(PYTHON, 'stands-in', { kind: 'go', specialist: 'no' }), change(PRIVACY, 'added'), change(WRITER, 'removed')));
  assert.deepEqual([good.format, good.change.state, good.check.state], [1, 'changed', 'ok']);
  assert.deepEqual([ask(null, BOOKING).change, ask(null, BOOKING).check.state], [null, 'ok']);
  const bad = [choice(change(APPSEC, 'removed')), choice(change('general-purpose', 'added')), choice(change(PYTHON, 'stands-in', { kind: 'go', specialist: 'yes' })), choice(change(PYTHON, 'stands-in')), choice(change(PRIVACY, 'replaced')), choice(null), choice(change(PRIVACY, 'added'), change(PRIVACY, 'removed')), { ...choice(), schema: 'task-team.v2' }, {}, [], 'x'];
  for (const c of bad) {
    const answer = ask(c, BOOKING);
    assert.deepEqual([answer.change.state, answer.check.state], ['refused', 'not-ready'], JSON.stringify(c));
    assert.ok(answer.check.refused.length, 'the team as proposed must not start in its place');
  }
});

test('the program takes one question and gives one answer, in JSON', () => {
  const run = (input, args = []) => {
    const r = spawnSync(process.execPath, [path.join(CORE, 'scripts', 'task-team.mjs'), ...args], { input, encoding: 'utf8', cwd: temp, env: { ...process.env, HOME: temp, USERPROFILE: temp } });
    return { status: r.status, answer: JSON.parse(r.stdout), lines: r.stdout.trimEnd().split('\n').length };
  };
  const good = run(JSON.stringify({ ask: 'proposal', facts: { touches: BOOKING }, choice: null }));
  assert.deepEqual([good.status, good.lines, good.answer.format, good.answer.proposal.team], [0, 1, 1, propose().team]);
  assert.deepEqual([good.answer.check.state, good.answer.check.missing[0].available], ['not-ready', 'not-known'], 'no settings here');
  for (const input of ['', '{', '[]', 'null', '{"ask":"weather"}', '{"ask":"analysis-team","depth":"full"}', '{"ask":"analysis-team","depth":"x"}', ' '.repeat(2 ** 20 + 1), Buffer.from([0xff, 0xfe, 0x00])]) {
    const { status, answer } = run(input);
    assert.deepEqual([status, answer.format, typeof answer.problem], [2, 1, 'string'], String(input).slice(0, 40));
  }
  assert.equal(run('{}', ['--pluginsDir=/']).status, 2);
});
