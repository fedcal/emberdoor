/** The engagement command (ROADMAP M110, M112, M114): who may do what, and what it says about the work. */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { checkResultProblems } from '../lib/checks.mjs';
import { loadSchema, validate } from '../lib/emberdoor.mjs';
import { engagementCommand } from '../lib/engagement-cli.mjs';
import { agentsHere, intake, intakeRules, staffing } from '../lib/engagement-intake.mjs';
import { ceremonies, loadRules, shippedScales } from '../lib/engagement-rules.mjs';
import { CORE, HANDOFF, cleanUp, put, temp } from './helpers/decision-project.mjs';

after(cleanUp);
// The settings of whoever runs the tests say nothing about which plugins are on here.
process.env.HOME = process.env.USERPROFILE = temp('home-');
const NOW = new Date();
const PERSON = 'Ada Neri';
const REQUEST = { title: 'New price list', request: { text: 'Prepare the new price list.', decisionOwner: PERSON }, departments: ['emberdoor-core'] };
const project = (config) => { const root = temp('eng-'); fs.mkdirSync(path.join(root, '.emberdoor')); if (config) put(root, '.emberdoor/config.json', config); return root; };
const plan = (...tasks) => ({ schema: 'plan.v1', producedBy: 'emberdoor-orchestrator', goal: 'Do it', waves: [{ id: 'build', gate: {}, tasks: tasks.map(([agent, description], i) => ({ id: `t${i + 1}`, agent, description })) }] });
const at = (root, id = 'eng-0001') => JSON.parse(fs.readFileSync(path.join(root, `.emberdoor/engagements/${id}.json`), 'utf8'));

/** Runs the command as a person at a terminal who types `typed`, unless `io` says otherwise. */
async function run(root, args, { typed = 'eng-0001', io = {} } = {}) {
  const lines = [];
  const asked = [];
  const code = await engagementCommand(args, { root, now: NOW, out: (s) => lines.push(s), errOut: (s) => lines.push(s), io: { env: {}, interactive: true, ask: async (q) => { asked.push(q); return typed; }, ...io } });
  return { code, text: lines.join('\n'), asked: asked.join('\n') };
}
async function opened(fields = {}, config) {
  const root = project(config);
  const r = await run(root, ['open', put(root, 'request.json', { ...REQUEST, ...fields })]);
  assert.equal(r.code, 0, r.text);
  return root;
}
const by = ['--by', PERSON];

test('a whole life: opened by anybody, accepted and closed by the person who decides', async () => {
  const root = await opened();
  assert.equal(at(root).status, 'proposed');
  const accepted = await run(root, ['accept', 'eng-0001', ...by]);
  assert.equal(accepted.code, 0, accepted.text);
  assert.match(accepted.asked, /Prepare the new price list/);
  assert.equal((await run(root, ['hold', 'eng-0001', '--reason', 'waiting for prices'])).code, 0);
  assert.equal((await run(root, ['resume', 'eng-0001'])).code, 0);
  const closed = await run(root, ['close', 'eng-0001', ...by, '--learned', 'fact-0050', '--outcome', 'published']);
  assert.equal(closed.code, 0, closed.text);
  assert.deepEqual([at(root).status, at(root).outcome, at(root).history.length], ['closed', 'published', 4]);
  const kept = JSON.parse(fs.readFileSync(path.join(root, '.emberdoor/engagements/eng-0001.closure.json'), 'utf8'));
  assert.deepEqual([kept.knowledge, kept.state.spend], [{ captured: null, learned: 'fact-0050' }, null]);
  assert.equal((await run(root, ['status'])).text, '', 'a closed engagement is not listed as open');
});

test('an agent cannot accept, close or decline: not in its shell, not with no terminal, not with another name', async () => {
  const root = await opened();
  for (const verb of ['accept', 'decline']) {
    const more = verb === 'decline' ? ['--reason', 'x'] : [];
    assert.match((await run(root, [verb, 'eng-0001', ...by, ...more], { io: { env: { CLAUDECODE: '1' } } })).text, /opened by an agent/);
    assert.equal((await run(root, [verb, 'eng-0001', ...by, ...more], { io: { interactive: false } })).code, 2);
  }
  assert.equal((await run(root, ['accept', 'eng-0001', '--by', 'Bo Verdi'])).code, 1);
  assert.equal((await run(root, ['accept', 'eng-0001'])).code, 1);
  assert.equal((await run(root, ['accept', 'eng-0001', ...by], { typed: 'yes' })).code, 1);
  assert.equal(at(root).status, 'proposed');
  const script = spawnSync(process.execPath, [path.join(CORE, 'scripts/engagement.mjs'), 'accept', 'eng-0001', ...by], { cwd: root, encoding: 'utf8', input: 'eng-0001\n', env: { ...process.env, CLAUDE_PROJECT_DIR: root, EMBERDOOR_PROJECT_DIR: root } });
  assert.equal(script.status, 2, script.stdout + script.stderr);
  assert.equal(at(root).status, 'proposed');
});

test('a step that does not follow names the state, and a record that changed meanwhile is not signed', async () => {
  const root = await opened();
  assert.match((await run(root, ['close', 'eng-0001', ...by])).text, /proposed/);
  const file = path.join(root, '.emberdoor/engagements/eng-0001.json');
  const r = await run(root, ['accept', 'eng-0001', ...by], { io: { ask: async () => { fs.writeFileSync(file, JSON.stringify({ ...at(root), title: 'Something else' })); return 'eng-0001'; } } });
  assert.deepEqual([r.code, at(root).status], [1, 'proposed']);
});

test('what was agreed changes only by the person; a new deliverable does not need them', async () => {
  const root = await opened({ deliverables: [{ id: 'list', kind: 'page' }] });
  await run(root, ['accept', 'eng-0001', ...by]);
  const file = (v) => put(root, 'change.json', v);
  assert.equal((await run(root, ['change', 'eng-0001', file({ deliverables: [{ id: 'list', kind: 'page' }, { id: 'note', kind: 'page' }] })])).code, 0);
  assert.equal((await run(root, ['change', 'eng-0001', file({ deliverables: [] })])).code, 2);
  assert.equal((await run(root, ['change', 'eng-0001', file({ budget: { tokens: 5 } })])).code, 2);
  assert.equal((await run(root, ['change', 'eng-0001', file({ budget: { tokens: 5 } }), ...by])).code, 0);
  assert.equal((await run(root, ['change', 'eng-0001', file({ status: 'closed' }), ...by])).code, 2);
  assert.equal((await run(root, ['change', 'eng-0001', file({ request: { text: 'x', decisionOwner: 'Bo Verdi' } }), ...by])).code, 2);
  assert.deepEqual([at(root).budget.tokens, at(root).deliverables.length], [5, 2]);
});

test('a request that meets no condition gets no record; each condition is named; an unknown agent is not measured', async () => {
  const root = project();
  const need = (p) => run(root, ['needed', put(root, 'plan.json', p)]);
  const none = await need(plan(['spring-engineer', 'Write the service.']));
  assert.deepEqual([none.code, none.text], [0, '']);
  const two = await need(plan(['spring-engineer', 'Write it.'], ['privacy-engineer', 'Read it.']));
  assert.equal(two.code, 1);
  assert.match(two.text, /departments: .*emberdoor-dev, emberdoor-legal/);
  assert.match((await need(plan(['spring-engineer', 'Deploy it to production.']))).text, /outward: .*t1/);
  assert.equal((await need(plan(['spring-engineer', 'Describe the pre-release notes format.']))).code, 0);
  assert.equal((await need(plan(['no-such-agent', 'Write it.']))).code, 2);
  for (const does of ['Metti in produzione il servizio.', 'Cancella i dati dei clienti.', 'Email all customers.', 'Rotate the production database.', 'Write the release notes and publish them.', 'Prepare the text, then email it.']) assert.match((await need(plan(['spring-engineer', does]))).text, /outward/, does);
  for (const tells of ['Write the release notes.', 'Describe how we delete old logs.', 'Scrivi le note di rilascio.', 'Validate the email field.', 'Read the production logs.']) assert.equal((await need(plan(['spring-engineer', tells]))).code, 0, tells);
  assert.equal((await run(root, ['needed', 'missing.json'])).code, 2);
  assert.equal((await need({ waves: [] })).code, 2);
  put(root, '.emberdoor/engagement-rules.json', { intake: 'off' });
  const off = await need(plan(['spring-engineer', 'Deploy it.']));
  assert.deepEqual([off.code, off.text], [0, '']);
  assert.ok(intake(plan(['emberdoor-legal:privacy-engineer', 'Read it.'])).met.some((m) => m.id === 'regulated'));
  const rules = { ...intakeRules(), regulated: { ...intakeRules().regulated, on: false } };
  assert.ok(Object.values(intakeRules()).every((c) => c.on === true), 'each condition has its switch, and ships on');
  assert.deepEqual(intake(plan(['emberdoor-legal:privacy-engineer', 'Read it.']), { rules }).met, []);
});

test('acceptance says what cannot be done here, unless the scope says so, and prints the reserved act', async () => {
  const missing = await opened({ departments: ['emberdoor-core', 'no-such-department'] });
  assert.match((await run(missing, ['check', 'eng-0001'])).text, /found: no-such-department is not a department/);
  const later = JSON.parse(fs.readFileSync(new URL('../data/departments.json', import.meta.url), 'utf8')).departments.find((d) => d.status === 'planned' && !fs.existsSync(new URL(`../../${d.id}`, import.meta.url)));
  const planned = await run(await opened({ departments: ['emberdoor-core', later.id] }), ['check', 'eng-0001']);
  assert.equal(planned.code, 1);
  assert.ok(planned.text.includes(`${later.id} is planned (${later.milestone})`), planned.text);
  const said = await opened({ departments: ['emberdoor-core', 'no-such-department'], scope: { out: ['what no-such-department would do'] } });
  assert.equal((await run(said, ['check', 'eng-0001'])).code, 0);
  const legal = { departments: ['emberdoor-legal'] };
  assert.match((await run(await opened(legal), ['check', 'eng-0001'])).text, /no boundary class declared/);
  const declared = await run(await opened({ ...legal, boundary: ['legal-advice'], jurisdictions: ['IT'] }), ['check', 'eng-0001']);
  assert.match(declared.text, /legal-advice: .*Reserved to/);
  const strict = await opened(legal, { scale: 'enterprise' });
  assert.equal((await run(strict, ['accept', 'eng-0001', ...by])).code, 1, 'at enterprise a gap stops the acceptance');
  assert.equal(at(strict).status, 'proposed');
});

test('the check before the acceptance can be switched off, and the person who accepts is told so', async () => {
  const root = project();
  put(root, '.emberdoor/engagement-rules.json', { acceptanceCheck: 'off' });
  await run(root, ['open', put(root, 'request.json', { title: 'T', request: { text: 'x', decisionOwner: PERSON }, departments: ['emberdoor-dev'] })]);
  let shown = '';
  const lines = [];
  const code = await engagementCommand(['accept', 'eng-0001', '--by', PERSON], { root, out: (s) => lines.push(s), errOut: (s) => lines.push(s), io: { env: {}, interactive: true, ask: async (q) => { shown = q; return 'eng-0001'; } } });
  assert.equal(code, 0, lines.join('\n'));
  assert.match(shown, /the check before the acceptance is switched off in this project/);
  assert.doesNotMatch(shown, /found:/);
});

test('a plan whose waves do not carry the name is a finding, and a plan that is not there is not measured', async () => {
  const root = await opened({ plan: 'plan.json' });
  assert.equal((await run(root, ['check', 'eng-0001'])).code, 2);
  put(root, 'plan.json', plan(['spring-engineer', 'Write it.']));
  assert.match((await run(root, ['check', 'eng-0001'])).text, /the wave build of the plan/);
});

test('the staffing proposal names the agents that are here, what is not, and what the manifest adds', async () => {
  const doc = { ...REQUEST, departments: ['emberdoor-legal', 'emberdoor-dev'] };
  const s = staffing(doc, { root: project(), enabled: new Set(['emberdoor-dev']), manifests: [{ departments: [{ department: 'marketing' }] }] });
  assert.ok(s.departments[0].agents.some((a) => a.name === 'spring-engineer' && a.class));
  assert.deepEqual(s.departments.map((d) => d.id), ['emberdoor-dev']);
  assert.match(s.unavailable[0].why, /disabled/);
  assert.deepEqual(s.notListed, ['emberdoor-marketing']);
  assert.match((await run(await opened(), ['staff', 'eng-0001'])).text, /could not measure: change-impact\.v1 is not available/);
  const root = await opened();
  put(root, '.emberdoor/blackboard/eng-0001.plan/impact.json', { schema: 'change-impact.v1', producedBy: 'x', departments: [{ department: 'marketing' }] });
  const more = await run(root, ['staff', 'eng-0001']);
  assert.equal(more.code, 1);
  assert.match(more.text, /absent from the engagement:\n {2}emberdoor-marketing/);
  assert.match((await run(await opened({ departments: ['emberdoor-core'] }), ['staff', 'eng-0001'])).text, /context-broker, [a-z-]+, [a-z]+/, 'its class and its model');
  assert.ok(agentsHere().length > 50);
});

test('the waves of an engagement are found by its name, and what no record says is unknown', async () => {
  const root = await opened();
  put(root, '.emberdoor/blackboard/eng-0001.analysis/risk-manager.json', { ...HANDOFF, status: 'awaiting-reply' });
  put(root, '.emberdoor/blackboard/eng-00010.build/risk-manager.json', HANDOFF);
  put(root, '.emberdoor/blackboard/scratch/risk-manager.json', HANDOFF);
  const s = JSON.parse((await run(root, ['status', 'eng-0001', '--json'])).text);
  assert.deepEqual(s.waves.map((w) => w.wave), ['eng-0001.analysis']);
  assert.deepEqual([s.handoffs.length, s.waiting.length, s.notAsked, s.spend], [1, 1, ['emberdoor-pmo'], null]);
  assert.match((await run(root, ['status', 'eng-0001'])).text, /spent: unknown/);
  put(root, '.emberdoor/metrics/events.jsonl', `${['eng-0001.analysis', 'eng-00010.build'].map((wave) => JSON.stringify({ kind: 'usage', source: 'transcript', session: wave, wave, input: 10, output: 5 })).join('\n')}\n`);
  assert.match((await run(root, ['status', 'eng-0001'])).text, /spent: 15 tokens from 1 usage record/);
  await run(root, ['accept', 'eng-0001', ...by]);
  const close = await run(root, ['close', 'eng-0001', ...by, '--nothing-learned', 'small work']);
  assert.equal(close.code, 1);
  assert.match(close.text, /awaiting-reply[\s\S]*waits for a person/);
  put(root, '.emberdoor/blackboard/eng-0001.analysis/broken.json', '{');
  assert.equal((await run(root, ['status', 'eng-0001'])).code, 2);
});

test('the sweep names what was forgotten, counts with the number of cases, with the limit we ship or the one of the project', async () => {
  const root = await opened();
  await run(root, ['accept', 'eng-0001', ...by]);
  const none = await run(root, ['sweep']);
  assert.equal(none.code, 2, 'nothing was counted, so nothing was measured');
  assert.match((await run(project(), ['sweep'])).text, /could not measure: this project has no engagement/);
  assert.match(none.text, /questions answered: none to count/);
  const wave = '.emberdoor/blackboard/eng-0001.build/';
  const old = (f, days) => { const t = new Date(NOW - days * 86_400_000); fs.utimesSync(f, t, t); };
  old(put(root, `${wave}spring-engineer.json`, { ...HANDOFF, producedBy: 'spring-engineer', to: ['emberdoor-legal'], status: 'awaiting-reply' }), 9);
  old(put(root, `${wave}risk-manager.json`, { ...HANDOFF, to: ['no-such-agent'], status: 'complete' }), 9);
  const signal = { schema: 'signal.v1', producedBy: 'spring-engineer.signals', id: 's1' };
  put(root, `${wave}spring-engineer.signals.json`, [signal]);
  put(root, '.emberdoor/engagement-rules.json', { overdueDays: 10 });
  const own = (await run(root, ['sweep'])).text;
  assert.doesNotMatch(own, /waited/);
  assert.doesNotMatch(own, /Emberdoor's own default/, 'the project chose its own');
  put(root, '.emberdoor/engagement-rules.json', {});
  const late = await run(root, ['sweep']);
  assert.equal(late.code, 1);
  for (const re of [/no-such-agent: there is no such/, /waited 9 days for emberdoor-legal \(limit 7\)/, /limit of 7 days is Emberdoor's own default: no requirement sets one\. To change it, write "overdueDays" in \.emberdoor\/engagement-rules\.json/, /signal s1 has no disposition/, /questions answered: 0 of 1/, /addressee that exists: 1 of 2/]) assert.match(late.text, re);
  assert.doesNotMatch(late.text, /%/);
  assert.match((await run(root, ['close', 'eng-0001', ...by, '--learned', 'x'])).text, /signal s1/);
  put(root, `${wave}privacy-engineer.json`, { schema: 'review.v1', producedBy: 'emberdoor-legal:privacy-engineer' });
  put(root, `${wave}spring-engineer.signals.json`, [{ ...signal, disposition: { outcome: 'discarded', by: 'x', reason: 'y' } }]);
  put(root, `${wave}risk-manager.json`, { ...HANDOFF, to: ['emberdoor-dev'], status: 'complete' });
  const done = await run(root, ['sweep']);
  assert.deepEqual([done.code, /questions answered: 1 of 1/.test(done.text)], [0, true], done.text);
});

test('a closed engagement comes back on its review day, until the person says what became of it', async () => {
  const root = await opened({ expectedResult: 'More orders', reviewOn: new Date(NOW.getTime() + 86_400_000 * 2).toISOString().slice(0, 10) });
  await run(root, ['accept', 'eng-0001', ...by]);
  assert.equal((await run(root, ['outcome', 'eng-0001', ...by, '--outcome', 'x'])).code, 1);
  await run(root, ['close', 'eng-0001', ...by, '--nothing-learned', 'small']);
  assert.equal((await run(root, ['sweep'])).code, 2, 'no hand-over, no signal and nothing due');
  const lines = [];
  const later = () => engagementCommand(['sweep'], { root, now: new Date(NOW.getTime() + 86_400_000 * 5), out: (s) => lines.push(s), errOut: (s) => lines.push(s) });
  assert.equal(await later(), 1);
  assert.match(lines.join('\n'), /eng-0001 is overdue by 3 days: its result was to be looked at on .*More orders/);
  assert.equal((await run(root, ['outcome', 'eng-0001', '--by', 'Bo Verdi', '--outcome', 'x'])).code, 1);
  assert.equal((await run(root, ['outcome', 'eng-0001', ...by, '--outcome', 'Ten more a week'])).code, 0);
  assert.equal(await later(), 2);
});

test('a regulated deliverable is stamped by the command, and without the notice the work does not close, at any scale', async () => {
  const fields = { boundary: ['legal-advice'], jurisdictions: ['IT'], deliverables: [{ id: 'note', kind: 'page', path: 'note.md' }] };
  for (const scale of ['solo', 'enterprise']) {
    const root = await opened(fields, { scale });
    put(root, 'note.md', '# Note\n\nThe text.\n');
    await run(root, ['accept', 'eng-0001', ...by]);
    const close = ['close', 'eng-0001', ...by, '--learned', 'a runbook'];
    assert.match((await run(root, close)).text, /note\.md does not show the notice of legal-advice/, scale);
    assert.equal((await run(root, ['stamp', 'eng-0001'])).code, 0);
    assert.match(fs.readFileSync(path.join(root, 'note.md'), 'utf8').split('\n')[0], /Notice/);
    const done = await run(root, close);
    assert.doesNotMatch(done.text, /notice/);
    if (scale === 'solo') assert.equal(done.code, 0, done.text);
  }
  const silent = await opened({ departments: ['emberdoor-legal'], deliverables: [{ id: 'opinion', kind: 'page', path: 'opinion.md' }] });
  put(silent, 'opinion.md', '# Opinion\n\nThe text.\n');
  await run(silent, ['accept', 'eng-0001', ...by]);
  const shut = await run(silent, ['close', 'eng-0001', ...by, '--learned', 'x']);
  assert.equal(shut.code, 1, 'legal work with no class declared would close with no notice');
  assert.match(shut.text, /emberdoor-legal: regulated department listed, no boundary class declared/);
  const none = await opened({ boundary: ['legal-advice'], jurisdictions: ['IT'] });
  await run(none, ['accept', 'eng-0001', ...by]);
  assert.match((await run(none, ['close', 'eng-0001', ...by, '--learned', 'x'])).text, /no deliverable is listed/);
  const csv = await opened({ ...fields, deliverables: [{ id: 'table', kind: 'table', path: 'a.csv' }] });
  put(csv, 'a.csv', 'a,b\n1,2\n');
  assert.equal((await run(csv, ['stamp', 'eng-0001'])).code, 2);
  assert.equal(fs.readFileSync(path.join(csv, 'a.csv'), 'utf8'), 'a,b\n1,2\n');
});

test('the ceremony of each scale is data, a project can change it, and a misspelled rule is named', async () => {
  for (const [key, row] of Object.entries(ceremonies())) for (const scale of shippedScales().order) assert.ok(row.choices.includes(row[scale]), `${key} ${scale}`);
  const root = project({ scale: 'enterprise' });
  assert.equal(loadRules(root).values.intake, 'require');
  put(root, '.emberdoor/engagement-rules.json', { intake: 'off', lern: 'gate', learn: 'maybe' });
  const { values, problems } = loadRules(root);
  assert.deepEqual([values.intake, values.learn, problems.length], ['off', 'gate', 2]);
  assert.match(problems.join('\n'), /unknown rule "lern"/);
  assert.equal((await run(root, ['rules'])).code, 2);
  put(root, '.emberdoor/engagement-rules.json', '{');
  assert.match(loadRules(root).problems.join(), /not JSON/);
  const strict = await opened({}, { scale: 'enterprise' });
  await run(strict, ['accept', 'eng-0001', ...by]);
  assert.match((await run(strict, ['close', 'eng-0001', ...by])).text, /keep what was learned/);
});

test('wrong use is answered 2, and nothing is written', async () => {
  const root = project();
  assert.equal((await run(root, ['open', put(root, 'r.json', { ...REQUEST, status: 'accepted' })])).code, 2);
  assert.equal((await run(root, ['open', put(root, 'r.json', { ...REQUEST, request: { text: 'x', decisionOwner: 'the team' } })])).code, 2);
  assert.equal(fs.existsSync(path.join(root, '.emberdoor/engagements')), false);
  for (const args of [[], ['toString'], ['status', 'eng-9999'], ['status', '../x'], ['accept', '--by'], ['open']]) assert.equal((await run(root, args)).code, 2, args.join(' '));
  assert.equal((await run(temp(), ['status'])).code, 2);
});

const resultOf = (root, name) => JSON.parse(fs.readFileSync(path.join(root, `.emberdoor/blackboard/checks/emberdoor-core.${name}.json`), 'utf8'));
const validResult = (r) => { assert.deepEqual([...validate(loadSchema('check-result.v1').schema, r), ...checkResultProblems(r)], []); return r; };

test('the check before the acceptance leaves one check result: pass, fail, or not measured', async () => {
  const good = await opened();
  assert.equal((await run(good, ['check', 'eng-0001'])).code, 0);
  assert.equal(validResult(resultOf(good, 'engagement-acceptance-eng-0001')).status, 'pass');
  const gap = await opened({ departments: ['emberdoor-core', 'no-such-department'] });
  assert.equal((await run(gap, ['check', 'eng-0001'])).code, 1);
  const failed = validResult(resultOf(gap, 'engagement-acceptance-eng-0001'));
  assert.deepEqual([failed.status, /no-such-department/.test(failed.evidence[0].excerpt)], ['fail', true]);
  put(good, '.emberdoor/engagements/eng-0001.json', '{');
  assert.equal((await run(good, ['check', 'eng-0001'])).code, 2);
  assert.equal(validResult(resultOf(good, 'engagement-acceptance-eng-0001')).status, 'could-not-measure', 'the old pass is not left there');
  assert.equal((await run(good, ['check', '../eng-0001'])).code, 2);
});

test('a department starts only on accepted work that says for whom, where and until when', async () => {
  const none = await run(project(), ['ready', 'emberdoor-tax']);
  assert.equal(none.code, 2);
  for (const field of ['requester', 'purpose', 'entity', 'jurisdictions', 'period', 'departments', 'intendedUsers', 'boundary']) assert.match(none.text, new RegExp(field));
  const full = { departments: ['emberdoor-tax'], request: { ...REQUEST.request, requester: 'Bo Verdi', purpose: 'To file the return' }, entity: 'Neri Srl', jurisdictions: ['IT'], period: '2026-Q4', intendedUsers: ['self'], boundary: ['tax-return-filing'] };
  const root = await opened(full);
  const waiting = await run(root, ['ready', 'tax']);
  assert.deepEqual([waiting.code, /eng-0001 is proposed/.test(waiting.text)], [2, true]);
  await run(root, ['accept', 'eng-0001', ...by]);
  assert.deepEqual([(await run(root, ['ready', 'tax'])).code, (await run(root, ['ready', 'emberdoor-tax'])).code], [0, 0]);
  assert.equal((await run(root, ['ready', 'emberdoor-legal'])).code, 2);
  assert.equal((await run(root, ['ready'])).code, 2);
  const nowhere = await opened({ ...full, jurisdictions: [] });
  await run(nowhere, ['accept', 'eng-0001', ...by]);
  const r = await run(nowhere, ['ready', 'emberdoor-tax']);
  assert.deepEqual([r.code, /jurisdictions/.test(r.text)], [1, true]);
  assert.equal((await run(nowhere, ['check', 'eng-0001'])).code === 0, false);
});
