/**
 * `emberdoor plan next|done` and the workflow over them (ROADMAP M93, REQ-SP-013). The agents are stand-ins; the command line, the
 * shell, the checks and the ledger are real. No model runs, so this says nothing about how well one follows the prompts.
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
import { nextTask, planLedger, proofOf } from '../lib/plan-ledger.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(CORE, 'bin', 'emberdoor.mjs');
const WORKFLOW = path.join(CORE, 'workflows', 'execute-plan.js');
const POSIX = process.platform !== 'win32';
const made = [];
after(() => { for (const r of made) fs.rmSync(r, { recursive: true, force: true }); });

const taskOf = (id, dependsOn = []) => ({ id, title: `Make ${id}`, dependsOn, files: { create: [`${id}.txt`], modify: [], test: [] }, steps: [{ kind: 'test', description: 'd' }, { kind: 'implement', description: 'd' }, { kind: 'verify', description: 'd', command: `test -f ${id}.txt`, expected: 'exit 0' }] });
function project(tasks = [taskOf('T1'), taskOf('T2', ['T1']), taskOf('T3', ['T2']), taskOf('T4', ['T3'])]) {
  const root = makeRoot({});
  made.push(root);
  fs.writeFileSync(path.join(root, 'plan.json'), JSON.stringify({ schema: 'plan.v2', producedBy: 'write-plan', goal: 'g', reuseSearch: [{ query: 'q', found: 'f', decision: 'build' }], tasks, closingChecks: [{ command: 'test -f T4.txt', expected: 'exit 0' }] }));
  return root;
}
const cli = (root, ...args) => { const r = spawnSync(process.execPath, [CLI, 'plan', ...args], { cwd: root, encoding: 'utf8' }); return { exitCode: r.status, output: r.stdout, err: r.stderr }; };
const entries = (root) => { const f = planLedger(root, path.join(root, 'plan.json')); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l).task) : []; };

/** An agent that does what the prompt says, in a real shell. `work(id)` says whether it makes the file of the task. */
function worker(root, { work = () => true, stopAfter = Infinity } = {}) {
  const did = [];
  const agent = async (prompt, { label }) => {
    if (label === 'ledger') return cli(root, 'next', 'plan.json', '--json');
    if (label === 'closing') return { passed: true, output: '' };
    if (did.length >= stopAfter) throw new Error('interrupted');
    const id = label.slice('task:'.length);
    did.push(id);
    if (work(id, did)) fs.writeFileSync(path.join(root, `${id}.txt`), 'x');
    const line = /\n {4}(\(.*)\n/.exec(prompt)[1].replace('&& emberdoor ', `&& "${process.execPath}" "${CLI}" `);
    const r = spawnSync('bash', ['-c', line], { cwd: root, encoding: 'utf8' });
    // It always claims success: the ledger must be what decides.
    return { finished: true, summary: `exit ${r.status}` };
  };
  return { agent, did };
}
const run = (root, agent, args = {}) => runWorkflow(WORKFLOW, { args: { plan: 'plan.json', ...args }, agent });

describe('the workflow', { skip: !POSIX && 'the fixture runs its checks in bash' }, () => {
  test('interrupted after two tasks, it goes on at the third from the ledger alone', async () => {
    const root = project();
    const first = worker(root, { stopAfter: 2 });
    await assert.rejects(run(root, first.agent), /interrupted/);
    assert.deepEqual(entries(root), ['T1', 'T2']);
    const second = worker(root);
    const out = await run(root, second.agent);
    assert.deepEqual(second.did, ['T3', 'T4']);
    assert.equal(out.status, 'complete');
    assert.match(out.next, /Nobody has reviewed/);
  });
  test('a task whose check fails has no entry, and the run stops after the attempts allowed', async () => {
    const root = project();
    const w = worker(root, { work: (id) => id !== 'T2' });
    const out = await run(root, w.agent, { attempts: 3 });
    assert.deepEqual(w.did, ['T1', 'T2', 'T2', 'T2']);
    assert.deepEqual([out.status, out.task, out.done], ['stopped', 'T2', ['T1']]);
    assert.deepEqual(entries(root), ['T1']);
  });
  test('a second attempt that passes goes on', async () => {
    const root = project();
    const w = worker(root, { work: (id, did) => id !== 'T2' || did.filter((d) => d === 'T2').length > 1 });
    assert.equal((await run(root, w.agent)).status, 'complete');
    assert.deepEqual(entries(root), ['T1', 'T2', 'T3', 'T4']);
  });
  test('no plan, or an answer that cannot be read, is not a success', async () => {
    assert.match((await runWorkflow(WORKFLOW, { args: {}, agent: async () => null })).error, /args\.plan/);
    assert.equal((await run(project(), async () => ({ exitCode: 2, output: '' }))).status, 'stopped');
  });
});

describe('plan next and plan done', () => {
  test('a task that waits is refused, one done twice is written once, a changed task is to be done again', () => {
    const root = project();
    assert.equal(cli(root, 'done', 'plan.json', 'T2').exitCode, 1);
    assert.match(cli(root, 'done', 'plan.json', 'T2').err, /T2 waits for T1/);
    assert.equal(cli(root, 'done', 'plan.json', 'T1').exitCode, 0);
    assert.match(cli(root, 'done', 'plan.json', 'T1').output, /already/);
    assert.deepEqual(entries(root), ['T1']);
    assert.match(cli(root, 'next', 'plan.json').output, /1 of 4 task\(s\) done\nnext: T2/);
    const plan = JSON.parse(fs.readFileSync(path.join(root, 'plan.json'), 'utf8'));
    plan.tasks[0].status = 'done';
    fs.writeFileSync(path.join(root, 'plan.json'), JSON.stringify(plan));
    assert.match(cli(root, 'next', 'plan.json').output, /next: T2/, 'a status is not a change of the task');
    plan.tasks[0].title = 'Another';
    fs.writeFileSync(path.join(root, 'plan.json'), JSON.stringify(plan));
    assert.match(cli(root, 'next', 'plan.json').output, /0 of 4 task\(s\) done\nnext: T1/);
  });
  test('stuck is exit 1, a broken ledger or no Emberdoor folder is exit 2', () => {
    const circle = project([taskOf('A', ['B']), taskOf('B', ['A'])]);
    assert.equal(cli(circle, 'next', 'plan.json').exitCode, 1);
    const bare = taskOf('A');
    bare.steps.pop();
    assert.match(cli(project([bare]), 'next', 'plan.json').output, /A has no command that proves it/);
    const root = project();
    cli(root, 'done', 'plan.json', 'T1');
    fs.appendFileSync(planLedger(root, path.join(root, 'plan.json')), '{');
    assert.equal(cli(root, 'next', 'plan.json').exitCode, 2);
    fs.rmSync(path.join(root, '.emberdoor'), { recursive: true });
    assert.equal(cli(root, 'done', 'plan.json', 'T1').exitCode, 2);
    assert.equal(cli(root, 'done', 'plan.json').exitCode, 2);
  });
  test('the finish line: what proves the task, a pipe that cannot hide a failure, a quoted path', () => {
    const task = { id: 'T 1', title: 't', files: { create: [], modify: [], test: [] }, steps: [{ kind: 'run', command: 'npm test' }, { kind: 'implement' }, { kind: 'run', command: 'npm test | tee o' }, { kind: 'verify', command: 'npm run lint' }] };
    assert.deepEqual(proofOf(task), ['npm test | tee o', 'npm run lint']);
    assert.equal(nextTask(project(), "a'b.json", { tasks: [task] }).finish, "( set -o pipefail; npm test | tee o ) && ( npm run lint ) && emberdoor plan done 'a'\\''b.json' 'T 1'");
  });
});
