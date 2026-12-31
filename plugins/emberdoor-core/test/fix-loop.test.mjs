/**
 * The capped fix loop (ROADMAP M93, REQ-SP-019) and what finish-branch says of what it leaves. The agents are stand-ins; the
 * configuration, the contract check and review-status.mjs are real. No model runs here.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeRoot } from './shell-corpus.mjs';
import { runWorkflow } from './fixtures/run-workflow.mjs';
import { loadSchema, validate } from '../lib/emberdoor.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORKFLOW = path.join(CORE, 'workflows', 'fix-loop.js');
const STATUS = path.join(CORE, '..', 'emberdoor-workflow', 'scripts', 'review-status.mjs');
const HEAD = 'a'.repeat(40);
const made = [];
after(() => { for (const r of made) fs.rmSync(r, { recursive: true, force: true }); });

const finding = (id, more = {}) => ({ id, severity: 'high', title: 't', what: 'the total is wrong', where: 'src/total.js:4', ...more });
/** `reviews[i]` is what round i+1 finds; the last one repeats. The record is written to a real blackboard folder. */
function crew(root, reviews, repair = { fixed: [], disputed: [], summary: 's' }, bend = (r) => r) {
  const calls = [];
  const agent = async (prompt, { label, model }) => {
    calls.push({ label, model });
    if (label === 'limits') return { output: spawnSync(process.execPath, [path.join(CORE, 'bin', 'emberdoor.mjs'), 'config', 'show', '--json'], { cwd: root, encoding: 'utf8' }).stdout };
    if (label.startsWith('review:')) {
      const found = reviews[Math.min(Number(label.slice(7)), reviews.length) - 1];
      if (!found) return found;
      const record = `.emberdoor/blackboard/w-r${label.slice(7)}/code-reviewer.json`;
      save(root, record, { schema: 'review.v2', producedBy: 'code-reviewer', author: { kind: 'reviewer', name: 'code-reviewer' }, target: 't', base: 'b'.repeat(40), head: HEAD, dimension: 'correctness', mergeVerdict: found.length ? 'not-ready' : 'ready', findings: found.map(({ id, severity, title }) => ({ id, severity, title })), declinedToJudge: [], summary: 's' });
      return bend({ verdict: found.length ? 'findings' : 'clean', head: HEAD, findings: found, record });
    }
    if (label.startsWith('repair:')) return repair;
    if (label === 'dispositions') {
      const [, from, wave] = /Read the review in (\S+)\.\s[\s\S]*wave "([^"]+)"/.exec(prompt);
      const dispositions = JSON.parse(prompt.slice(prompt.indexOf('\n\n{') + 2));
      const to = `.emberdoor/blackboard/${wave}/dispositions.json`;
      save(root, to, { ...JSON.parse(fs.readFileSync(path.join(root, from), 'utf8')), ...dispositions });
      return { path: to };
    }
    const file = path.join(root, '.emberdoor', 'blackboard', 'w', 'adjudication.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, prompt.slice(prompt.indexOf('\n\n{') + 2));
    return { path: file };
  };
  return { agent, calls, of: (kind) => calls.filter((c) => c.label.startsWith(kind)) };
}
const save = (root, file, doc) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), JSON.stringify(doc)); };
/** What finish-branch asks, over every record that the loop left. */
const status = (root) => {
  const dir = path.join(root, '.emberdoor', 'blackboard');
  const files = fs.readdirSync(dir).filter((d) => /-r\d+$/.test(d)).flatMap((d) => fs.readdirSync(path.join(dir, d)).map((f) => path.join(dir, d, f)));
  return spawnSync(process.execPath, [STATUS, ...files], { encoding: 'utf8', cwd: root });
};
const project = (config = {}) => { const root = makeRoot({ config }); made.push(root); return root; };
const start = (agent, args = {}) => runWorkflow(WORKFLOW, { args: { base: 'main', branch: 'feat/x', wave: 'w', ...args }, agent });

describe('the fix loop', () => {
  test('stops at the configured cap and writes an adjudication record that is a valid handoff', async () => {
    const root = project({ disciplines: { fixRounds: 4, escalateRound: 2 } });
    const c = crew(root, [[finding('F1'), finding('F2')], [finding('F1')]], { fixed: [{ id: 'F2', test: 'keeps the cents' }], disputed: [{ id: 'F1', evidence: 'the test shows 4' }], summary: 's' });
    const out = await start(c.agent);
    assert.deepEqual([out.status, out.rounds, out.source], ['needs a person', 4, 'configuration']);
    assert.equal(c.of('review:').length, 4);
    assert.deepEqual(c.of('repair:').map((r) => r.model), ['sonnet', 'opus', 'opus'], 'no repair after the last review, and a stronger model from round 2');
    const record = JSON.parse(fs.readFileSync(out.adjudication, 'utf8'));
    const { schema, dir } = loadSchema('handoff.v2');
    assert.deepEqual(validate(schema, record, { schemaDir: dir }), []);
    assert.equal(record.status, 'awaiting-reply');
    assert.match(record.summary, /limit of 4 round\(s\) with 1 finding\(s\) open\. 1 of them came back/);
    assert.match(record.openQuestions[0], /^F1 \[high\] src\/total\.js:4/);
    assert.ok(record.openQuestions.some((q) => q.startsWith('F1 is disputed')));
    assert.equal(record.artifacts.length, 4);
    const left = status(root);
    assert.match(left.stdout, /open F1/);
    assert.doesNotMatch(left.stdout, /open F2/, 'what was closed on the way is recorded as closed');
  });
  test('a clean review ends it with no record; args win over the configuration', async () => {
    const root = project({ disciplines: { fixRounds: 1 } });
    const c = crew(root, [[finding('F1')], []], { fixed: [{ id: 'F1', test: 'total rounds' }], disputed: [], summary: 's' });
    const out = await start(c.agent, { rounds: 3, escalate: 3 });
    assert.deepEqual([out.status, out.rounds, out.source], ['clean', 2, 'args']);
    assert.equal(c.of('limits').length + c.of('adjudication').length, 0);
    const closed = status(root);
    assert.equal(closed.status, 0, closed.stdout + closed.stderr);
  });
  test('a finding that the next review no longer has: rejected with the evidence given, else a person decides', async () => {
    const root = project();
    const disputed = crew(root, [[finding('F1')], []], { fixed: [], disputed: [{ id: 'F1', evidence: 'line 4 is right' }], summary: 's' });
    assert.equal((await start(disputed.agent)).status, 'clean');
    assert.match(status(root).stdout, /rejected F1: line 4 is right/);
    for (const repair of [null, { fixed: [], disputed: [], summary: 's' }, { fixed: [{ id: 'F1', test: '' }], disputed: [], summary: 's' }]) {
      const other = project();
      const out = await start(crew(other, [[finding('F1')], []], repair).agent);
      assert.equal(out.status, 'needs a person');
      assert.match(out.record.openQuestions.join(), /F1[\s\S]*no test/);
      assert.equal(status(other).status, 1);
    }
  });
  test('the last word about a finding counts: a later dispute replaces an older repair, and the other way round', async () => {
    const fixed = { fixed: [{ id: 'F1', test: 'total rounds' }], disputed: [], summary: 's' };
    const disputed = { fixed: [], disputed: [{ id: 'F1', evidence: 'line 4 is right' }], summary: 's' };
    for (const [first, second, expected] of [[fixed, disputed, 'rejected'], [disputed, fixed, 'fixed']]) {
      const root = project();
      const c = crew(root, [[finding('F1')], [finding('F1')], []], null);
      const out = await start(async (p, o) => (o.label === 'repair:1' ? first : o.label === 'repair:2' ? second : c.agent(p, o)));
      assert.equal(out.status, 'clean');
      assert.deepEqual(Object.keys(out.dispositions), [expected]);
      assert.equal(status(root).status, 0);
    }
    const empty = crew(project(), [[finding('F1')], [finding('F1')], []], null);
    const out = await start(async (p, o) => (o.label === 'repair:1' ? fixed : o.label === 'repair:2' ? { ...disputed, disputed: [{ id: 'F1', evidence: ' ' }] } : empty.agent(p, o)));
    assert.equal(out.status, 'needs a person', 'a dispute with no evidence does not fall back on the older repair');
  });
  test('a review that contradicts itself, or has no commit or no record, is not a clean one', async () => {
    const wrong = [{ verdict: 'findings' }, { head: '' }, { head: 'feat/x' }, { record: ' ' }, { verdict: 'not-reviewable' }, { findings: null }];
    for (const more of wrong) {
      const out = await start(crew(project(), [[]], undefined, (r) => ({ ...r, ...more })).agent);
      assert.equal(out.status, 'not reviewed', JSON.stringify(more));
      const { schema, dir } = loadSchema('handoff.v2');
      assert.deepEqual(validate(schema, out.record, { schemaDir: dir }), [], JSON.stringify(more));
    }
    const said = await start(crew(project(), [[finding('F1')]], undefined, (r) => ({ ...r, verdict: 'clean' })).agent, { rounds: 1 });
    assert.equal(said.status, 'needs a person', 'what it lists is open, whatever it calls it');
  });
  test('dispositions that nobody wrote are said', async () => {
    const c = crew(project(), [[finding('F1')], []], { fixed: [{ id: 'F1', test: 't' }], disputed: [], summary: 's' });
    assert.equal((await start(async (p, o) => (o.label === 'dispositions' ? null : c.agent(p, o)))).status, 'clean, not recorded');
  });
  test('a review that could not be made is not a clean one; limits not read are said', async () => {
    const root = project();
    const c = crew(root, [null]);
    const out = await start(async (p, o) => (o.label === 'limits' ? null : c.agent(p, o)));
    assert.equal(out.status, 'not reviewed');
    assert.match(out.source, /not read/);
    assert.deepEqual(out.limits, { rounds: 5, escalate: 3 });
    assert.match((await runWorkflow(WORKFLOW, { args: { base: 'x' }, agent: c.agent })).error, /args\.branch/);
  });
});

describe('finish-branch', () => {
  test('its check fails on a finding with no disposition, and passes once it has one', () => {
    const root = project();
    const dir = path.join(root, 'blackboard', `feat-x-${HEAD.slice(0, 7)}`);
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, 'code-reviewer.json');
    const review = { schema: 'review.v2', producedBy: 'code-reviewer', author: { kind: 'reviewer', name: 'code-reviewer' }, target: 't', base: 'b'.repeat(40), head: HEAD, dimension: 'correctness', mergeVerdict: 'not-ready', findings: [finding('F1', { title: 't' })], declinedToJudge: [], summary: 's' };
    const status = (doc) => { fs.writeFileSync(file, JSON.stringify(doc)); return spawnSync(process.execPath, [STATUS, file], { encoding: 'utf8' }); };
    const open = status(review);
    assert.equal(open.status, 1, open.stdout + open.stderr);
    assert.match(open.stdout, /F1[\s\S]*no disposition/);
    const closed = status({ ...review, dispositions: { fixed: [{ findingId: 'F1', testName: 'total rounds' }] } });
    assert.equal(closed.status, 0, closed.stdout + closed.stderr);
    assert.match(fs.readFileSync(path.join(CORE, '..', 'emberdoor-workflow', 'skills', 'finish-branch', 'SKILL.md'), 'utf8'), /scripts\/review-status\.mjs"[\s\S]*Exit 1 means open\s+findings/);
  });
});
