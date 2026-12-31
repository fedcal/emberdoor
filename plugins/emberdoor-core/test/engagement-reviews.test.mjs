/** Who must review what before the work closes, what a person answers, and what is kept (ROADMAP M111, M114). */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { decide, queue } from '../lib/decisions.mjs';
import { directory } from '../lib/departments.mjs';
import { engagementCommand } from '../lib/engagement-cli.mjs';
import { keepGate } from '../lib/engagement-gates.mjs';
import { agentsHere } from '../lib/engagement-intake.mjs';
import { loadRules, reviewMatrix, rowProblems } from '../lib/engagement-rules.mjs';
import { today } from '../lib/registers.mjs';
import { ADR, HANDOFF, cleanUp, put, temp } from './helpers/decision-project.mjs';

after(cleanUp);
const PERSON = 'Ada Neri';
const DAY = 86_400_000;
const T0 = Date.now() - 20 * DAY;
const RULES = '.emberdoor/engagement-rules.json';
const PATHS = { securityPaths: ['src/auth/**'], interfacePaths: ['web/**'] };
const DEPARTMENTS = ['dev', 'legal', 'quality', 'research', 'ops', 'economics', 'business', 'ai'];

async function run(root, args, now = new Date()) {
  const lines = [];
  const code = await engagementCommand(args, { root, now, out: (s) => lines.push(s), errOut: (s) => lines.push(s), io: { env: {}, interactive: true, ask: async () => args[1] } });
  return { code, text: lines.join('\n') };
}
function commit(root, files, at) {
  const date = new Date(at).toISOString();
  const git = (...a) => execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...a], { cwd: root, stdio: 'pipe', env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } });
  if (!fs.existsSync(path.join(root, '.git'))) git('init', '-q');
  for (const [f, text] of Object.entries(files)) { put(root, f, text); git('add', '--', f); }
  git('commit', '-q', '-m', 'x');
}
/** An accepted engagement in a repository, with the departments on and the plan of `tasks`. */
async function accepted({ scale = 'sme', tasks = ['Write it.'], rules = PATHS, off = [], root = temp('rev-'), id = 'eng-0001', ...fields } = {}) {
  put(root, '.emberdoor/config.json', { scale });
  put(root, RULES, rules);
  put(root, '.claude/settings.json', { enabledPlugins: Object.fromEntries(DEPARTMENTS.map((d) => [`emberdoor-${d}@x`, !off.includes(d)])) });
  put(root, 'plan.json', { schema: 'plan.v1', producedBy: 'x', goal: 'Do it', waves: [{ id: `${id}.build`, gate: {}, tasks: tasks.map((description, i) => ({ id: `t${i}`, agent: 'spring-engineer', description })) }] });
  if (!fs.existsSync(path.join(root, '.git'))) commit(root, { 'a.txt': '1' }, T0);
  const request = { title: 'Login', request: { text: 'Add a login.', decisionOwner: PERSON }, departments: ['emberdoor-dev'], plan: 'plan.json', ...fields };
  assert.equal((await run(root, ['open', put(root, 'request.json', request)], new Date(T0))).code, 0);
  const r = await run(root, ['accept', id, '--by', PERSON], new Date(T0 + 1000));
  assert.equal(r.code, 0, r.text);
  return root;
}
const REVIEW = { schema: 'review.v1', target: 'src', dimension: 'security', verdict: 'pass', findings: [], summary: 'Read it all.' };
/** An artifact of `producer`, written `at`, that a hook saw `observed` writing. */
function artifact(root, producer, doc, at, { observed = producer.replace(/\.review$/, ''), wave = 'eng-0001.build', name = producer } = {}) {
  const file = `${wave}/${name.replace(/[:]/g, '-')}.json`;
  const full = put(root, `.emberdoor/blackboard/${file}`, Array.isArray(doc) ? doc.map((d) => ({ ...d, producedBy: producer })) : { ...doc, producedBy: producer });
  fs.utimesSync(full, new Date(at), new Date(at));
  if (observed) {
    const log = path.join(root, '.emberdoor/metrics/events.jsonl');
    fs.mkdirSync(path.dirname(log), { recursive: true });
    fs.appendFileSync(log, `${JSON.stringify({ ts: new Date(at).toISOString(), kind: 'artifact_written', file, observed, sha256: crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex') })}\n`);
  }
}
async function row(root, id) {
  const lines = [];
  const code = await engagementCommand(['check', 'eng-0001', '--json'], { root, out: (s) => lines.push(s), errOut: (s) => lines.push(s), io: { env: {} } });
  assert.match(lines[0] ?? '', /^\[/, lines.join('\n'));
  return { code, ...JSON.parse(lines[0]).find((r) => r.id === id) };
}

test('a change to a security file asks for a review; a later change makes it old; at solo scale it is said and does not stop', async () => {
  const root = await accepted();
  assert.deepEqual([(await row(root, 'SO-01')).state, (await row(root, 'SO-01')).code], ['not-required', 0]);
  commit(root, { 'src/auth/login.js': '1' }, T0 + DAY);
  assert.deepEqual([(await row(root, 'SO-01')).state, (await row(root, 'SO-01')).code], ['missing', 1]);
  artifact(root, 'spring-engineer', REVIEW, T0 + 2 * DAY);
  assert.equal((await row(root, 'SO-01')).state, 'missing', 'not a listed agent');
  artifact(root, 'security-architect', REVIEW, T0 + 2 * DAY);
  assert.equal((await row(root, 'SO-01')).state, 'missing', 'it signs a review only as .review');
  artifact(root, 'emberdoor-dev:appsec-reviewer', REVIEW, T0 + 2 * DAY);
  assert.deepEqual([(await row(root, 'SO-01')).state, (await row(root, 'SO-01')).code], ['satisfied', 0]);
  commit(root, { 'src/auth/login.js': '2' }, T0 + 3 * DAY);
  assert.equal((await row(root, 'SO-01')).state, 'stale');
  put(root, '.emberdoor/config.json', { scale: 'solo' });
  const solo = await run(root, ['check', 'eng-0001']);
  assert.equal(solo.code, 0);
  assert.match(solo.text, /SO-01 stale .*said at the closing[\s\S]*not an assurance opinion/);
});

test('a no stands, a serious finding needs a later pass, and nobody trusts a name that no hook saw', async () => {
  const root = await accepted();
  commit(root, { 'src/auth/login.js': '1' }, T0 + DAY);
  artifact(root, 'appsec-reviewer', { ...REVIEW, verdict: 'block' }, T0 + 2 * DAY);
  artifact(root, 'security-architect.review', REVIEW, T0 + 3 * DAY);
  assert.equal((await row(root, 'SO-01')).state, 'blocked');
  artifact(root, 'appsec-reviewer', REVIEW, T0 + 4 * DAY, { name: 'again' });
  assert.deepEqual([(await row(root, 'SO-01')).state, (await row(root, 'SO-01')).firstPass], ['satisfied', false]);
  artifact(root, 'appsec-reviewer', { schema: 'finding.v1', id: 'F1', severity: 'high', title: 't', summary: 's', failureScenario: 'f', confidence: 1 }, T0 + 5 * DAY, { name: 'finding' });
  assert.equal((await row(root, 'SO-01')).state, 'blocked');
  artifact(root, 'appsec-reviewer', REVIEW, T0 + 6 * DAY, { name: 'third', observed: 'spring-engineer' });
  assert.match((await row(root, 'SO-01')).why, /no hook saw who wrote the later pass/);
  const other = await accepted();
  commit(other, { 'src/auth/login.js': '1' }, T0 + DAY);
  artifact(other, 'appsec-reviewer', REVIEW, T0 + 2 * DAY, { observed: 'spring-engineer' });
  assert.deepEqual([(await row(other, 'SO-01')).state, (await row(other, 'SO-01')).code], ['unverified producer', 1]);
});

test('who took part in the work does not sign it, and for the whole work not even who found something', async () => {
  const root = await accepted({ tasks: ['Deploy it to production.'] });
  commit(root, { 'src/auth/login.js': '1' }, T0 + DAY);
  artifact(root, 'security-architect', { ...ADR, date: '2026-12-01' }, T0 + 2 * DAY);
  artifact(root, 'security-architect.review', REVIEW, T0 + 3 * DAY);
  assert.match((await row(root, 'SO-01')).why, /reviewer took part: security-architect/);
  assert.equal((await row(root, 'SO-10')).state, 'missing');
  artifact(root, 'evidence-verifier.review', REVIEW, T0 + 4 * DAY);
  assert.equal((await row(root, 'SO-10')).state, 'satisfied');
  artifact(root, 'evidence-verifier', { schema: 'finding.v1', id: 'F1', severity: 'low', title: 't', summary: 's', failureScenario: 'f', confidence: 1 }, T0 + 2 * DAY);
  assert.match((await row(root, 'SO-10')).why, /took part/);
  const wave = 'eng-0001.quality-review';
  artifact(root, 'engagement-quality-reviewer', { schema: 'finding.v1', id: 'Q1', severity: 'low', title: 't', summary: 's', failureScenario: 'f', confidence: 1 }, T0 + 5 * DAY, { wave, name: 'finding' });
  artifact(root, 'emberdoor-business:engagement-quality-reviewer', REVIEW, T0 + 6 * DAY, { wave });
  assert.equal((await row(root, 'SO-10')).state, 'satisfied', 'its own findings belong to its review');
});

test('checks of a control: a no blocks, an open one is undetermined, and only the last word on each control counts', async () => {
  const root = await accepted({ touches: ['new-personal-data-field'] });
  const control = (controlId, status) => ({ schema: 'compliance-check.v1', controlId, status, jurisdiction: 'EU', instrument: 'GDPR', requirement: 'r', rationale: 'r', assessedOn: '2026-12-01', disclaimer: 'Not legal advice.' });
  const say = (at, name, ...all) => artifact(root, 'privacy-engineer', all.map(([c, s]) => control(c, s)), at, { name });
  assert.equal((await row(root, 'SO-03')).state, 'missing');
  say(T0 + DAY, 'one', ['a', 'compliant'], ['b', 'not-applicable'], ['c', 'undetermined']);
  assert.equal((await row(root, 'SO-03')).state, 'undetermined');
  say(T0 + 2 * DAY, 'two', ['c', 'non-compliant']);
  assert.equal((await row(root, 'SO-03')).state, 'blocked');
  say(T0 + 3 * DAY, 'three', ['c', 'compliant']);
  assert.equal((await row(root, 'SO-03')).state, 'satisfied');
});

test('what cannot be read is not measured: no paths, no plan and no ledger, a department that is off', async () => {
  const root = await accepted({ rules: {}, off: ['quality', 'research', 'business'], tasks: ['Send it to the customers.'] });
  assert.deepEqual([(await row(root, 'SO-01')).state, (await row(root, 'SO-01')).code], ['could-not-measure', 2]);
  assert.match((await row(root, 'SO-04')).why, /department not enabled: emberdoor-quality/);
  assert.equal((await row(root, 'SO-10')).state, 'could-not-measure');
  const bare = await accepted({ plan: undefined });
  assert.match((await row(bare, 'SO-04')).why, /no plan, and no action ledger/);
  put(bare, '.emberdoor/audit/actions.jsonl', `${JSON.stringify({ ts: new Date(T0 - DAY).toISOString(), class: 'irreversible' })}\n`);
  assert.equal((await row(bare, 'SO-04')).state, 'not-required', 'done before this work was accepted');
  put(bare, '.emberdoor/audit/actions.jsonl', `${JSON.stringify({ ts: new Date(T0 + DAY).toISOString(), class: 'irreversible' })}\n`);
  assert.equal((await row(bare, 'SO-04')).state, 'missing');
});

test('a review is waived by a person, with a reason and a last day, and only for the state they saw', async () => {
  const root = await accepted();
  commit(root, { 'src/auth/login.js': '1' }, T0 + DAY);
  const find = () => queue(root).waiting.find((i) => i.subject === 'eng-0001 SO-01');
  const { id } = find();
  assert.match((await run(root, ['needed', 'eng-0001'])).text, new RegExp(`${id} .*--choose waive.*--expires`.replace(' ', '[\\s\\S]*')));
  const io = { interactive: true, now: new Date(), ask: async () => id };
  const expires = today(new Date(Date.now() + 30 * DAY));
  assert.notEqual((await decide(root, id, { choose: 'waive', by: PERSON, expires }, io)).code, 0);
  assert.notEqual((await decide(root, id, { choose: 'waive', by: PERSON, reason: 'small' }, io)).code, 0);
  assert.equal((await decide(root, id, { choose: 'waive', by: PERSON, reason: 'small', expires }, io)).code, 0);
  assert.deepEqual([(await row(root, 'SO-01')).state, (await row(root, 'SO-01')).code, find()], ['waived', 0, undefined]);
  artifact(root, 'appsec-reviewer', { ...REVIEW, verdict: 'block' }, T0 + 2 * DAY);
  assert.equal((await row(root, 'SO-01')).state, 'blocked', 'the person did not see this state');
  assert.ok(find());
});

test('a budget is asked about when it is passed, not when it is reached, and again at each further one', async () => {
  const root = await accepted({ budget: { tokens: 100 } });
  const used = (n) => put(root, '.emberdoor/metrics/events.jsonl', `${JSON.stringify({ kind: 'usage', source: 'transcript', session: 's', wave: 'eng-0001.build', input: n })}\n`);
  const find = () => queue(root).waiting.find((i) => i.kind === 'budget');
  used(100);
  assert.equal(find(), undefined);
  used(101);
  const first = find();
  assert.match((await run(root, ['close', 'eng-0001', '--by', PERSON, '--learned', 'x'])).text, /waits for a person: eng-0001 has used more/);
  assert.equal((await decide(root, first.id, { choose: 'continue', by: PERSON }, { interactive: true, now: new Date(), ask: async () => first.id })).code, 0);
  used(200);
  assert.equal(find(), undefined);
  used(201);
  assert.match(find().question, /2 times its budget/);
});

test('a proposal waits in the same queue, and is answered only with its own command', async () => {
  const root = temp('rev-');
  fs.mkdirSync(path.join(root, '.emberdoor'));
  await run(root, ['open', put(root, 'request.json', { title: 'T', request: { text: 'x', decisionOwner: PERSON }, departments: ['emberdoor-dev'] })]);
  const r = await run(root, ['needed']);
  assert.deepEqual([r.code, / accept eng-0001/.test(r.text)], [1, true], r.text);
  const { id, command } = queue(root).waiting[0];
  const [, script] = /^node "([^"]+)" accept eng-0001 --by "Ada Neri"$/.exec(command) ?? [];
  assert.ok(script && fs.existsSync(script), `a command that this version has: ${command}`);
  assert.equal((await decide(root, id, { answer: 'yes', by: PERSON }, { interactive: true, now: new Date(), ask: async () => id })).code, 2);
  assert.equal((await run(await accepted(), ['needed'])).code, 0);
});

test('closing keeps the files, the reviews, the waivers and the causes; and it reads them back when the waves are gone', async () => {
  const root = await accepted({ scale: 'solo', deliverables: [{ id: 'a', kind: 'text', path: 'a.txt' }], budget: { tokens: 100 } });
  commit(root, { 'src/auth/login.js': '1' }, T0 + DAY);
  artifact(root, 'spring-engineer', { ...HANDOFF, wave: 'eng-0001.build', to: ['emberdoor-dev'], status: 'complete', artifacts: [{ schema: 'plan.v1', path: 'plan.json' }] }, T0 + DAY);
  artifact(root, 'risk-manager', { ...HANDOFF, status: 'done', to: ['emberdoor-dev'] }, T0 + DAY);
  const close = ['close', 'eng-0001', '--by', PERSON, '--learned', 'fact-0050'];
  assert.match((await run(root, close)).text, /risk-manager\.json is not a valid handoff\.v2/);
  artifact(root, 'risk-manager', { ...HANDOFF, status: 'complete', artifacts: [{ schema: 'plan.v1', path: 'plan.json' }], to: ['emberdoor-dev'] }, T0 + DAY);
  put(root, '.emberdoor/metrics/usage.jsonl', '');
  const figures = await run(root, ['status', 'eng-0001', '--indicators']);
  assert.match(figures.text, /agents that left an artifact: could not measure[\s\S]*budget used: could not measure/);
  assert.match(figures.text, /reviews passed the first time: could not measure \(none to count/);
  const done = await run(root, close);
  assert.equal(done.code, 0, done.text);
  const kept = JSON.parse(fs.readFileSync(path.join(root, '.emberdoor/engagements/eng-0001.closure.json'), 'utf8'));
  assert.equal(kept.artifacts.length, 2);
  assert.match(kept.artifacts[0].sha256, /^[0-9a-f]{64}$/);
  assert.deepEqual([kept.unreviewed, kept.causes], [['SO-01'], ['review not done: SO-01']]);
  assert.ok(kept.commits.from && kept.commits.to && kept.commits.from !== kept.commits.to);
  fs.renameSync(path.join(root, '.emberdoor/blackboard'), path.join(root, 'gone'));
  assert.match((await run(root, ['status', 'eng-0001'])).text, /from the record kept[\s\S]*wave eng-0001\.build: 2 artifacts/);
});

test('a cause is listed when enough closed engagements have it, and a closing record that is gone is not measured', async () => {
  const root = await accepted({ scale: 'solo' });
  const close = async (id) => assert.equal((await run(root, ['close', id, '--by', PERSON, '--nothing-learned', 'small'])).code, 0);
  commit(root, { 'src/auth/login.js': '1' }, T0 + DAY);
  await accepted({ scale: 'solo', root, id: 'eng-0002' });
  await close('eng-0001');
  const unset = await run(root, ['causes']);
  assert.equal(unset.code, 2);
  assert.match(unset.text, /could not measure: recurrence threshold not set/);
  assert.match(unset.text, /1 closed engagements read\. Closed with nothing learned: 1 of 1/);
  put(root, RULES, { ...PATHS, recurrence: 2 });
  assert.equal((await run(root, ['causes'])).code, 0);
  assert.match((await run(root, ['rules'])).text, /recurrence/);
  put(root, '.emberdoor/engagements/eng-0002.json', { ...JSON.parse(fs.readFileSync(path.join(root, '.emberdoor/engagements/eng-0001.json'), 'utf8')), id: 'eng-0002' });
  assert.equal((await run(root, ['causes'])).code, 2);
  const kept = JSON.parse(fs.readFileSync(path.join(root, '.emberdoor/engagements/eng-0001.closure.json'), 'utf8'));
  put(root, '.emberdoor/engagements/eng-0002.closure.json', { ...kept, engagement: 'eng-0002' });
  const two = await run(root, ['causes']);
  assert.deepEqual([two.code, /review not done: SO-01: 2 of 2 .*eng-0001, eng-0002/.test(two.text)], [1, true], two.text);
});

test('the matrix ships valid, names agents that exist, and a project changes it only in sight', () => {
  const matrix = reviewMatrix();
  assert.deepEqual(matrix.rows.flatMap(rowProblems), []);
  const here = new Set(agentsHere().map((a) => `${a.plugin}:${a.name}`));
  const ids = new Set(directory({ root: temp() }).rows.map((r) => r.id));
  const named = matrix.rows.flatMap((r) => r.reviewers.flatMap(Object.keys));
  assert.deepEqual(named.filter((a) => !here.has(a)), []);
  assert.deepEqual(named.filter((a) => !ids.has(a.split(':')[0])), []);
  const root = temp('rev-');
  const own = (reviews) => { put(root, RULES, { reviews }); return loadRules(root); };
  const extra = { id: 'SO-01', about: 'all', when: { paths: ['**'] }, domain: 'security', reviewers: [{ 'emberdoor-dev:appsec-reviewer': 'native' }] };
  assert.match(own({ add: [extra] }).problems.join(), /remove it first/);
  const changed = own({ add: [extra], remove: ['SO-01', 'SO-10'] });
  assert.deepEqual([changed.problems, changed.removed, changed.matrix.rows.length], [[], ['SO-01', 'SO-10'], 9]);
  assert.equal(own({ remove: ['SO-99'], add: [{ id: 'SO-50' }] }).problems.length, 4);
});

test('the proposal lists each review that is needed, who does it, and who no longer can', async () => {
  const root = await accepted({ departments: ['emberdoor-dev'] });
  commit(root, { 'src/auth/login.mjs': 'export {};' }, T0 + 2 * DAY);
  const before = JSON.parse((await run(root, ['staff', 'eng-0001', '--json'])).text).signOffs.find((s) => s.id === 'SO-01');
  const names = (s, ok) => s.reviewers.flat().filter((r) => (r.why === null) === ok).map((r) => r.agent);
  assert.ok(before.reviewers.flat().some((r) => r.department === 'emberdoor-dev'));
  assert.ok(names(before, true).includes('appsec-reviewer'));
  assert.match((await run(root, ['staff', 'eng-0001'])).text, /\n {2}SO-01[^\n]*\n {4}emberdoor-dev: [^\n]*appsec-reviewer/);
  artifact(root, 'emberdoor-dev:appsec-reviewer', { ...HANDOFF, producedBy: 'appsec-reviewer' }, T0 + 3 * DAY);
  const after = JSON.parse((await run(root, ['staff', 'eng-0001', '--json'])).text).signOffs.find((s) => s.id === 'SO-01');
  assert.ok(names(after, false).includes('appsec-reviewer'), 'it took part');
});

test('each line of the review table leaves a check result of its own', async () => {
  const root = await accepted({ departments: ['emberdoor-dev'] });
  commit(root, { 'src/auth/login.mjs': 'export {};' }, T0 + 2 * DAY);
  await run(root, ['check', 'eng-0001']);
  const read = (id) => JSON.parse(fs.readFileSync(path.join(root, `.emberdoor/blackboard/checks/emberdoor-core.engagement-review-eng-0001-${id}.json`), 'utf8'));
  assert.deepEqual([read('so-01').status, read('so-01').exitCode, /missing/.test(read('so-01').evidence[0].excerpt)], ['fail', 1, true]);
  assert.equal(fs.readdirSync(path.join(root, '.emberdoor/blackboard/checks')).filter((f) => f.includes('engagement-review-')).length, 10);
});

test('a gate that failed is a cause, even when it passed later, and engagements with no gate are counted as such', async () => {
  const root = await accepted({ scale: 'solo', rules: { ...PATHS, recurrence: 2 } });
  await accepted({ scale: 'solo', root, id: 'eng-0002', rules: { ...PATHS, recurrence: 2 } });
  const gate = (id, state) => keepGate(root, `${id}.build`, [{ key: 'tests_pass', state, why: 'x' }, { key: 'reviewed', state: 'could-not-measure', why: 'x' }]);
  for (const id of ['eng-0001', 'eng-0002']) { gate(id, 'fail'); gate(id, 'pass'); }
  keepGate(root, 'some-wave', [{ key: 'tests_pass', state: 'fail', why: 'x' }]);
  assert.equal(fs.readFileSync(path.join(root, '.emberdoor/engagements/gates.jsonl'), 'utf8').trim().split('\n').length, 4, 'a wave of no engagement is not kept');
  for (const id of ['eng-0001', 'eng-0002']) assert.equal((await run(root, ['close', id, '--by', PERSON, '--nothing-learned', 'small'])).code, 0);
  const r = await run(root, ['causes']);
  assert.equal(r.code, 1);
  assert.match(r.text, /gate failed: tests_pass: 2 of 2 .*eng-0001, eng-0002/);
  assert.doesNotMatch(r.text, /gate failed: reviewed/, 'not measured is not failed');
  assert.match(r.text, /A gate was looked at in 2 of 2/);
  const bare = await accepted({ scale: 'solo', rules: { ...PATHS, recurrence: 2 } });
  await run(bare, ['close', 'eng-0001', '--by', PERSON, '--nothing-learned', 'small']);
  assert.match((await run(bare, ['causes'])).text, /A gate was looked at in 0 of 1/);
});

test('the record of the gates that cannot be read stops the closing: a failed gate would be missing with nobody told', async () => {
  const root = await accepted({ scale: 'solo' });
  put(root, '.emberdoor/engagements/gates.jsonl', 'broken\n');
  const r = await run(root, ['close', 'eng-0001', '--by', PERSON, '--nothing-learned', 'small']);
  assert.equal(r.code, 2);
  assert.match(r.text, /gates\.jsonl/);
  assert.match((await run(root, ['status', 'eng-0001'])).text, /accepted/);
});

test('a review that is missing stops the closing where the scale gates it, and is listed where it warns', async () => {
  for (const [scale, code] of [['enterprise', 1], ['solo', 0]]) {
    const root = await accepted({ scale, deliverables: [{ id: 'a', kind: 'text', path: 'a.txt' }] });
    commit(root, { 'src/auth/login.js': '1' }, T0 + DAY);
    const r = await run(root, ['close', 'eng-0001', '--by', PERSON, '--nothing-learned', 'small']);
    assert.equal(r.code, code, r.text);
    if (code) assert.match(r.text, /SO-01.*missing/);
  }
});

test('an engagement past its review day says by how many days, on the day that is asked for', async () => {
  const root = await accepted({ scale: 'solo', expectedResult: 'More orders', reviewOn: '2030-12-01' });
  assert.equal((await run(root, ['close', 'eng-0001', '--by', PERSON, '--nothing-learned', 'small'])).code, 0);
  const on = (day) => run(root, ['sweep', '--on', day]);
  const late = await on('2030-12-02');
  assert.equal(late.code, 1);
  assert.match(late.text, /eng-0001 is overdue by 1 day: its result was to be looked at on 2030-12-01: More orders/);
  assert.match((await on('2030-12-11')).text, /overdue by 10 days/);
  assert.match((await on('2030-12-01')).text, /its result is to be looked at today/);
  assert.doesNotMatch((await on('2030-11-30')).text, /eng-0001/);
  for (const wrong of ['tomorrow', '2030-13-01', '2030-02-30']) assert.equal((await on(wrong)).code, 2);
  assert.equal((await run(root, ['status', '--on', '2030-12-02'])).code, 2, 'only the sweep takes a day');
});
