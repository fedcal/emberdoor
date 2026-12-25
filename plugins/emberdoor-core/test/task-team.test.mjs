/** Who a task needs, against the agents that are really in this repository. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseAgent } from '../lib/models.mjs';
import { pluginFolders } from '../lib/plugins.mjs';
import { changeTeam, checkTeam, loadTeamRules, pluginsHere, proposeTeam, rulesProblems } from '../lib/task-team.mjs';

const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pluginsDir = path.dirname(CORE);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'team-'));
after(() => fs.rmSync(temp, { recursive: true, force: true }));

const rules = loadTeamRules();
const APPSEC = 'emberdoor-dev:appsec-reviewer';
const SPRING = 'emberdoor-dev:spring-engineer';
const WRITER = 'emberdoor-research:technical-writer';

/** What is really shipped: `plugin:name`, from the files. */
const shipped = pluginFolders(pluginsDir).flatMap((plugin) => {
  const dir = path.join(pluginsDir, plugin, 'agents');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => `${plugin}:${parseAgent(fs.readFileSync(path.join(dir, f), 'utf8'), f).name}`);
}).sort();
const everything = pluginsHere({ pluginsDir, enabled: null });

const yes = (point, more = {}) => ({ answer: 'yes', point, ...more });
const no = (point = 'What stays the same') => ({ answer: 'no', point });
/** PRE-70 of the approved screens: a customer moves a booking. */
const BOOKING = {
  code: yes('What changes', { kinds: ['spring-boot'] }), 'customer-data': yes('Risks'), 'new-personal-data': no(), access: no(), screens: yes('What changes'),
  'public-interface': no(), documents: yes('Documents to bring up to date'), release: yes('How to go back'), dependencies: no(), licences: no(), law: no(),
  'public-text': no(), speed: no(), monitoring: no(), 'ai-feature': no(), 'data-analysis': no(),
};
const propose = (changes = {}, options = {}) => proposeTeam({ touches: { ...BOOKING, ...changes } }, { installed: everything, rules, ...options });
const row = (proposal, id) => proposal.agents.find((a) => a.id === id);
const freeze = (v) => { if (v && typeof v === 'object') { Object.values(v).forEach(freeze); Object.freeze(v); } return v; };
const backwards = (v) => (Array.isArray(v) ? [...v].reverse().map(backwards) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, backwards(x)])) : v);

/* ------------------------------------------------------------------ one department each */

test('every shipped agent has exactly one department, the plugin that ships it, and no other agent is named', () => {
  assert.ok(shipped.length > 50, `only ${shipped.length} agents were found on disk`);
  const table = Object.entries(rules.departments).flatMap(([department, names]) => names.map((n) => `${department}:${n}`));
  assert.deepEqual([...table].sort(), shipped);
  assert.equal(new Set(table.map((id) => id.split(':')[1])).size, table.length, 'a name is in two departments');
  const known = JSON.parse(fs.readFileSync(path.join(CORE, 'data', 'departments.json'), 'utf8')).departments.map((d) => d.id);
  for (const department of Object.keys(rules.departments)) assert.ok(known.includes(department), `${department} is not in departments.json`);
  assert.deepEqual(rulesProblems(rules), []);
});

test('a proposal has every shipped agent once, each with its department and a verdict', () => {
  const p = propose();
  assert.deepEqual(p.agents.map((a) => a.id).sort(), shipped);
  for (const a of p.agents) {
    assert.equal(a.department, a.id.split(':')[0]);
    assert.ok(['called', 'maybe', 'not-called', 'not-known'].includes(a.verdict), `${a.id}: ${a.verdict}`);
  }
});

test('security is a room of the department that ships it', () => {
  const room = propose().departments.find((d) => d.room === 'security');
  assert.equal(room.department, 'emberdoor-dev');
  assert.ok(room.agents.includes(APPSEC));
  assert.equal(room.verdict, 'called');
});

test('a table that is wrong is named, and is not used', () => {
  const broken = (change) => rulesProblems({ ...rules, ...change }).join('\n');
  const { 'emberdoor-dev': dev, ...others } = rules.departments;
  assert.match(broken({ departments: { ...rules.departments, 'emberdoor-ops': [...rules.departments['emberdoor-ops'], 'spring-engineer'] } }), /spring-engineer is in two departments/);
  assert.match(broken({ departments: { ...others, 'emberdoor-nowhere': dev } }), /emberdoor-nowhere is not in departments\.json/);
  assert.match(broken({ rules: rules.rules.filter((r) => !r.agents.includes('technical-writer')) }), /technical-writer is in no rule/);
  assert.match(broken({ rules: [...rules.rules, { ...rules.rules[0], id: 'extra', agents: ['nobody'] }] }), /extra names nobody, who is in no department/);
  assert.match(broken({ rules: [...rules.rules, { ...rules.rules[0], id: 'extra', areas: ['weather'] }] }), /extra asks about weather, which is not an area/);
  const file = path.join(temp, 'broken.json');
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(path.join(CORE, 'data', 'task-team.json'), 'utf8')), rules: [] }));
  assert.throws(() => loadTeamRules(file), /is in no rule/);
});

/* ------------------------------------------------------------------ the approved example */

test('the approved example gives its five workers, in its order', () => {
  const p = propose();
  assert.equal(p.state, 'proposed');
  assert.deepEqual(p.order, [['emberdoor-quality:e2e-engineer'], [SPRING, WRITER], [APPSEC], ['emberdoor-ops:release-engineer']]);
  assert.deepEqual([...p.team].sort(), p.order.flat().sort());
  assert.deepEqual(p.gaps, []);
  assert.equal(checkTeam(p, p.team).state, 'ok');
});

/* ------------------------------------------------------------------ who cannot be removed */

test('whoever writes the code cannot be removed, for each kind of code', () => {
  const kinds = [...new Set(rules.rules.filter((r) => r.writes).flatMap((r) => r.kinds))];
  assert.ok(kinds.length > 5);
  for (const kind of kinds) {
    const p = propose({ code: yes('What changes', { kinds: [kind] }) });
    const writers = p.agents.filter((a) => a.verdict === 'called' && a.stage === 'code');
    assert.equal(writers.length, 1, `${kind} has ${writers.length} writers`);
    const [{ id }] = writers;
    const change = changeTeam(p, { remove: [id] });
    assert.equal(change.state, 'refused', `${id} could be removed`);
    assert.deepEqual(change.team.map((m) => m.id).sort(), [...p.team].sort());
    assert.equal(change.refused[0].why, 'locked');
    assert.ok(rules.rules.find((r) => r.id === change.refused[0].rule).writes);
    assert.deepEqual(checkTeam(p, p.team.filter((x) => x !== id)).lacking.map((l) => l.id), [id]);
  }
});

test('two kinds of code have two writers, and neither can be removed', () => {
  const p = propose({ code: yes('What changes', { kinds: ['spring-boot', 'angular'] }) });
  for (const id of [SPRING, 'emberdoor-dev:angular-engineer']) assert.equal(changeTeam(p, { remove: [id] }).state, 'refused');
});

test('security cannot be removed where customers\' data is touched', () => {
  const p = propose();
  assert.equal(p.customersData, 'yes');
  const change = changeTeam(p, { remove: [APPSEC] });
  assert.equal(change.state, 'refused');
  assert.equal(change.refused[0].rule, 'customer-data-needs-security');
  const documentsOnly = propose({ code: no() });
  assert.equal(changeTeam(documentsOnly, { remove: [APPSEC] }).state, 'refused', 'also when no code changes');
});

test('only a plain "no" lets security go: anything else is "not known", is said, and security stays', () => {
  const free = propose({ 'customer-data': no() });
  assert.equal(free.customersData, 'no');
  assert.equal(changeTeam(free, { remove: [APPSEC] }).state, 'changed');
  assert.equal(row(propose({ 'customer-data': no(), code: no() }), APPSEC).verdict, 'not-called');

  const unclear = [undefined, null, false, 0, '', 'no', [], {}, { answer: null }, { answer: false }, { answer: 'No' }, { answer: 'no ' }, { answer: ['no'] }, { answer: 'not-known' }, { answer: 'none' }];
  for (const value of unclear) {
    for (const code of [BOOKING.code, no()]) {
      const p = propose({ 'customer-data': value, code });
      const label = JSON.stringify(value);
      assert.equal(p.customersData, 'not-known', label);
      assert.ok(p.notAnswered.includes('customer-data'), label);
      const security = row(p, APPSEC);
      assert.equal(security.verdict, 'called', label);
      assert.match(security.reasons.find((r) => r.rule === 'customer-data-needs-security').text, /does not say whether .*customers' data/, label);
      assert.equal(changeTeam(p, { remove: [APPSEC] }).state, 'refused', label);
      assert.deepEqual(checkTeam(p, []).lacking.some((l) => l.id === APPSEC), true, label);
    }
  }
  assert.equal(proposeTeam({}, { installed: everything, rules }).customersData, 'not-known');
  assert.equal(proposeTeam(null, { installed: everything, rules }).customersData, 'not-known');
});

/* ------------------------------------------------------------------ missing, never replaced */

test('an agent that is off, not installed, not in the plugin, or not known is named with that word and not replaced', () => {
  const without = (plugin) => everything.filter((p) => p.plugin !== plugin);
  const cases = [
    ['off', everything.map((p) => (p.plugin === 'emberdoor-research' ? { ...p, enabled: false } : p))],
    ['not-installed', without('emberdoor-research')],
    ['not-in-plugin', everything.map((p) => (p.plugin === 'emberdoor-research' ? { ...p, agents: p.agents.filter((a) => a !== 'technical-writer') } : p))],
    ['not-known', everything.map((p) => (p.plugin === 'emberdoor-research' ? { ...p, agents: null } : p))],
    ['not-known', null],
  ];
  const whole = propose();
  for (const [word, installed] of cases) {
    const p = propose({}, { installed });
    assert.equal(row(p, WRITER).available, word);
    assert.deepEqual(p.team, whole.team, `${word}: the team changed`);
    const check = checkTeam(p, p.team);
    assert.equal(check.state, 'not-ready');
    assert.ok(check.missing.some((m) => m.id === WRITER && m.available === word));
    assert.equal(/general-purpose|"claude"/.test(JSON.stringify(p)), false);
    assert.ok(p.team.every((id) => shipped.includes(id)));
  }
});

test('a writer and a security check that are missing stay in the team and still cannot be removed', () => {
  const p = propose({}, { installed: everything.filter((x) => x.plugin !== 'emberdoor-dev') });
  for (const id of [SPRING, APPSEC]) {
    assert.equal(row(p, id).available, 'not-installed');
    assert.equal(changeTeam(p, { remove: [id] }).state, 'refused');
  }
  assert.equal(checkTeam(p, p.team).state, 'not-ready');
});

test('code that no shipped agent writes is a gap with its name, not another engineer', () => {
  const p = propose({ code: yes('What changes', { kinds: ['cobol'] }) });
  assert.equal(p.agents.some((a) => a.verdict === 'called' && a.stage === 'code'), false);
  assert.deepEqual(p.gaps.map((g) => [g.needs, g.kind]), [['writes-code', 'cobol']]);
  assert.match(p.gaps[0].text, /No shipped agent writes cobol/);
  assert.equal(checkTeam(p, p.team).state, 'not-ready');
  assert.deepEqual(propose({ code: yes('x', { kinds: ['cobol', 'spring-boot'] }) }).gaps.map((g) => g.kind), ['cobol']);
});

test('a generic agent, or one nobody knows, cannot be added or passed off as part of the team', () => {
  const p = propose();
  for (const id of ['general-purpose', 'claude', 'spring-engineer', 'emberdoor-dev:threat-model', 'emberdoor-x:nobody', 'constructor', '__proto__', '']) {
    const change = changeTeam(p, { add: [id] });
    assert.equal(change.state, 'refused', id);
    assert.equal(change.refused[0].why, 'not-an-agent', id);
    assert.deepEqual(checkTeam(p, [...p.team, id]).notAgents, [id]);
  }
});

test('the disk is read as it is: off, absent and unreadable are three things', () => {
  const make = (plugin, names) => {
    fs.mkdirSync(path.join(temp, 'plugins', plugin, '.claude-plugin'), { recursive: true });
    fs.writeFileSync(path.join(temp, 'plugins', plugin, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: plugin }));
    if (names.length) fs.mkdirSync(path.join(temp, 'plugins', plugin, 'agents'));
    for (const n of names) fs.writeFileSync(path.join(temp, 'plugins', plugin, 'agents', `${n}.md`), `---\r\nname: ${n}\r\n---\r\ntext\r\n`);
  };
  make('emberdoor-dev', ['spring-engineer', 'appsec-reviewer']);
  make('emberdoor-tax', []);
  const here = pluginsHere({ pluginsDir: path.join(temp, 'plugins'), enabled: new Set(['emberdoor-dev']) });
  assert.deepEqual(here, [
    { plugin: 'emberdoor-dev', enabled: true, agents: ['appsec-reviewer', 'spring-engineer'] },
    { plugin: 'emberdoor-tax', enabled: false, agents: [] },
  ]);
  assert.equal(pluginsHere({ pluginsDir: path.join(temp, 'nowhere'), enabled: null }), null);
  assert.equal(row(propose({}, { installed: here }), 'emberdoor-dev:angular-engineer').available, 'not-in-plugin');
});

/* ------------------------------------------------------------------ reasons */

/** What a rule says of these facts, worked out here and not by the code under test. */
function expected(rule, touches) {
  if (!rule.areas) return 'not-called';
  const answers = rule.areas.map((area) => {
    const said = touches[area];
    if (said?.answer === 'no') return 'no';
    if (said?.answer !== 'yes') return 'unknown';
    if (!rule.kinds) return 'yes';
    if (!said.kinds?.length) return 'unknown';
    return said.kinds.some((k) => rule.kinds.includes(k)) ? 'yes' : 'no';
  });
  if (answers.includes('yes')) return rule.verdict;
  if (answers.includes('unknown')) return rule.whenUnknown ? 'called' : 'not-known';
  return 'not-called';
}

test('each reason comes from a rule that is in the data, names the agent, and gives that verdict for these facts', () => {
  const variants = [{}, { code: no() }, { code: yes('x', { kinds: ['fastapi', 'terraform'] }) }, { code: undefined }, { 'customer-data': undefined }, { 'new-personal-data': yes('Data') }, { law: undefined, documents: no() }, Object.fromEntries(Object.keys(BOOKING).map((a) => [a, undefined]))];
  for (const change of variants) {
    const touches = { ...BOOKING, ...change };
    const p = propose(change);
    for (const a of p.agents) {
      assert.ok(a.reasons.length > 0, `${a.id} has no reason`);
      const mine = rules.rules.filter((r) => r.agents.includes(a.id.split(':')[1]));
      const verdicts = mine.map((r) => expected(r, touches));
      assert.equal(a.verdict, ['called', 'maybe', 'not-known', 'not-called'].find((v) => verdicts.includes(v)), a.id);
      assert.deepEqual(a.reasons.map((r) => r.rule).sort(), mine.filter((r) => expected(r, touches) === a.verdict).map((r) => r.id).sort(), a.id);
      for (const reason of a.reasons) {
        const rule = mine.find((r) => r.id === reason.rule);
        if (!rule.areas) assert.equal(reason.text, rule.text);
        else if (reason.answer === 'yes') assert.equal(reason.text, rule.text);
        else for (const area of reason.areas) assert.ok(reason.text.includes(rules.areas[area]), `${a.id}: ${reason.text}`);
      }
    }
  }
});

test('a reason points at the place in the analysis that asks for it', () => {
  const p = propose();
  assert.equal(row(p, WRITER).reasons[0].point, 'Documents to bring up to date');
  assert.equal(row(p, APPSEC).reasons.find((r) => r.rule === 'customer-data-needs-security').point, 'Risks');
  assert.equal(row(propose({ documents: { answer: 'yes' } }), WRITER).reasons[0].point, null);
});

test('without its rule an agent has no reason: none is made up', () => {
  const fewer = { ...rules, rules: rules.rules.filter((r) => !r.agents.includes('technical-writer')) };
  const orphan = row(proposeTeam({ touches: BOOKING }, { installed: everything, rules: fewer }), WRITER);
  assert.equal(orphan.verdict, 'not-known');
  assert.deepEqual(orphan.reasons, []);
});

test('a department that was not called says why, and one the analysis is silent about says it is not known', () => {
  const of = (p, id) => p.departments.find((d) => d.department === id && d.room === null);
  const legal = of(propose(), 'emberdoor-legal');
  assert.equal(legal.verdict, 'not-called');
  assert.ok(legal.reasons.some((r) => r.areas.includes('licences') && r.answer === 'no'));
  const silent = of(propose({ licences: undefined }), 'emberdoor-legal');
  assert.equal(silent.verdict, 'not-known');
  assert.match(silent.reasons[0].text, /does not say/);
  const tax = of(propose(), 'emberdoor-tax');
  assert.equal(tax.verdict, 'no-agents');
  assert.deepEqual(tax.agents, []);
  assert.equal(of(propose({}, { installed: null }), 'emberdoor-legal').state, 'not-known', 'never "off" when nobody could look');
});

test('new data about people: who follows it "may be needed", with the place, and does not start alone', () => {
  const p = propose({ 'new-personal-data': yes('Data that is kept') });
  const privacy = row(p, 'emberdoor-legal:privacy-engineer');
  assert.equal(privacy.verdict, 'maybe');
  assert.equal(privacy.reasons[0].point, 'Data that is kept');
  assert.equal(p.team.includes(privacy.id), false);
});

test('an analysis that does not say what it touches gives no proposal, only the base group and what is not known', () => {
  for (const facts of [{}, { touches: {} }, { touches: { code: { answer: 'yes' } } }, { touches: { code: { answer: 'yes', kinds: [] } } }]) {
    const p = proposeTeam(facts, { installed: everything, rules });
    assert.equal(p.state, 'cannot-propose');
    assert.deepEqual(p.team, ['emberdoor-quality:e2e-engineer', APPSEC]);
    assert.deepEqual(p.gaps.map((g) => [g.needs, g.kind]), [['writes-code', null]]);
    assert.equal(checkTeam(p, p.team).state, 'not-ready');
  }
});

test('what the rule does not understand is listed, not dropped', () => {
  const p = propose({ weather: yes('x'), code: yes('x', { kinds: ['spring-boot', 'a\u001b[2Kb', 7] }), documents: { answer: 'perhaps' } });
  assert.deepEqual(p.notUnderstood, ['code: kinds', 'documents: answer', 'weather']);
  assert.equal(row(p, WRITER).verdict, 'not-known');
  assert.equal(propose({ documents: yes('a\u001b[2Kb') }).agents.find((a) => a.id === WRITER).reasons[0].point, null);
});

/* ------------------------------------------------------------------ changing, and being the same */

test('removing says what is lost, adding is marked as the person\'s, and no change is the proposal again', () => {
  const p = propose();
  const change = changeTeam(p, { remove: [WRITER], add: ['emberdoor-legal:privacy-engineer', 'emberdoor-growth:audience-builder'] });
  assert.equal(change.state, 'changed');
  assert.equal(change.team.some((m) => m.id === WRITER), false);
  assert.match(change.loses[0].text, /document/);
  assert.equal(change.team.find((m) => m.id === 'emberdoor-legal:privacy-engineer').by, 'person');
  assert.equal(change.team.find((m) => m.id === SPRING).by, 'rule');
  assert.equal(changeTeam(p, { remove: ['emberdoor-growth:audience-builder'] }).refused[0].why, 'not-in-team');
  assert.deepEqual(changeTeam(p, {}).team.map((m) => m.id), p.team);
  for (const a of p.agents.filter((x) => x.verdict === 'called' && !x.lock)) assert.ok(a.loses, `${a.id} does not say what is lost`);
});

test('the same facts give the same answer, in any order, and nothing given is changed', () => {
  const facts = freeze({ touches: { ...BOOKING, code: yes('What changes', { kinds: ['spring-boot', 'angular', 'cobol', 'ada'] }) } });
  const options = { installed: freeze(structuredClone(everything)), rules: freeze(structuredClone(rules)) };
  const first = proposeTeam(facts, options);
  assert.deepEqual(proposeTeam(facts, options), first);
  assert.equal(JSON.stringify(proposeTeam(backwards(facts), { installed: backwards(everything), rules })), JSON.stringify(first));
  const twice = [...everything.map((p) => ({ ...p, enabled: false })), ...everything];
  assert.equal(JSON.stringify(proposeTeam(facts, { installed: twice, rules })), JSON.stringify(first), 'the same plugin listed for two scopes is on when one is');
  assert.equal(JSON.stringify(changeTeam(first, { remove: [WRITER] })), JSON.stringify(changeTeam(freeze(first), { remove: [WRITER] })));
});
