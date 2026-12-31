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

const finding = (id, more = {}) => ({ id, severity: 'high', what: 'the total is wrong', where: 'src/total.js:4', ...more });
/** `reviews[i]` is what round i+1 finds; the last one repeats. The record is written to a real blackboard folder. */
function crew(root, reviews, repair = { fixed: [], disputed: [], summary: 's' }) {
  const calls = [];
  const agent = async (prompt, { label, model }) => {
    calls.push({ label, model });
    if (label === 'limits') return { output: spawnSync(process.execPath, [path.join(CORE, 'bin', 'emberdoor.mjs'), 'config', 'show', '--json'], { cwd: root, encoding: 'utf8' }).stdout };
    if (label.startsWith('review:')) {
      const found = reviews[Math.min(Number(label.slice(7)), reviews.length) - 1];
      return found && { verdict: found.length ? 'findings' : 'clean', head: HEAD, findings: found, record: `.emberdoor/blackboard/w-r${label.slice(7)}/code-reviewer.json` };
    }
    if (label.startsWith('repair:')) return repair;
    const file = path.join(root, '.emberdoor', 'blackboard', 'w', 'adjudication.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, prompt.slice(prompt.indexOf('\n\n{') + 2));
    return { path: file };
  };
  return { agent, calls, of: (kind) => calls.filter((c) => c.label.startsWith(kind)) };
}
const project = (config = {}) => { const root = makeRoot({ config }); made.push(root); return root; };
const start = (agent, args = {}) => runWorkflow(WORKFLOW, { args: { base: 'main', branch: 'feat/x', wave: 'w', ...args }, agent });

describe('the fix loop', () => {
  test('stops at the configured cap and writes an adjudication record that is a valid handoff', async () => {
    const root = project({ disciplines: { fixRounds: 4, escalateRound: 2 } });
    const c = crew(root, [[finding('F1'), finding('F2')], [finding('F1')]], { fixed: ['F2'], disputed: [{ id: 'F1', evidence: 'the test shows 4' }], summary: 's' });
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
  });
  test('a clean review ends it with no record; args win over the configuration', async () => {
    const root = project({ disciplines: { fixRounds: 1 } });
    const c = crew(root, [[finding('F1')], []]);
    const out = await start(c.agent, { rounds: 3, escalate: 3 });
    assert.deepEqual([out.status, out.rounds, out.source], ['clean', 2, 'args']);
    assert.equal(c.of('limits').length + c.of('adjudication').length, 0);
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
