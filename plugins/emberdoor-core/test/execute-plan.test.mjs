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
import { maskedBy, nextTask, planLedger, proofOf } from '../lib/plan-ledger.mjs';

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
const entries = (root) => { const f = planLedger(root, path.join(root, 'plan.json')); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((r) => r.checks).map((r) => r.task) : []; };
const passed = (root, id, code = '0') => cli(root, 'ran', 'plan.json', id, '1', code);

/** An agent that does what the prompt says, in a real shell. `work(id)` says whether it makes the file of the task. */
function worker(root, { work = () => true, stopAfter = Infinity, closing = 0 } = {}) {
  const did = [];
  const agent = async (prompt, { label }) => {
    if (label === 'ledger') return cli(root, 'next', 'plan.json', '--json');
    if (label === 'closing') return closing === null ? null : { results: [{ exitCode: closing, output: '' }] };
    if (did.length >= stopAfter) throw new Error('interrupted');
    const id = label.slice('task:'.length);
    did.push(id);
    if (work(id, did)) fs.writeFileSync(path.join(root, `${id}.txt`), 'x');
    const line = /\n {4}(\{ .*)\n/.exec(prompt)[1].replaceAll(/(; |&& )emberdoor /g, `$1"${process.execPath}" "${CLI}" `);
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
  test('a closing check that fails, or that nobody ran, is not a complete plan', async () => {
    const root = project();
    assert.equal((await run(root, worker(root, { closing: 1 }).agent)).status, 'closing checks failed');
    const dead = await run(root, worker(root, { closing: null }).agent);
    assert.equal(dead.status, 'closing checks not run');
    const two = JSON.parse(fs.readFileSync(path.join(root, 'plan.json'), 'utf8'));
    two.closingChecks.push({ command: 'false; echo ok', expected: 'exit 0' });
    fs.writeFileSync(path.join(root, 'plan.json'), JSON.stringify(two));
    const masked = await run(root, worker(root).agent);
    assert.equal(masked.status, 'closing checks not run');
    assert.match(masked.reason, /false; echo ok/);
    delete two.closingChecks;
    fs.writeFileSync(path.join(root, 'plan.json'), JSON.stringify(two));
    assert.equal((await run(root, worker(root).agent)).status, 'complete, not checked as a whole');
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
    passed(root, 'T1');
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
    passed(root, 'T1');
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
    assert.equal(nextTask(project(), "a'b.json", { tasks: [task] }).finish, "{ ( set -o pipefail; npm test | tee o ); emberdoor plan ran 'a'\\''b.json' 'T 1' 1 $?; } && { ( npm run lint ); emberdoor plan ran 'a'\\''b.json' 'T 1' 2 $?; } && emberdoor plan done 'a'\\''b.json' 'T 1'");
  });
  test('done needs the recorded result of its check: none, a failure, or a check that ran for another text is refused', () => {
    const root = project();
    const done = () => cli(root, 'done', 'plan.json', 'T1');
    assert.match(done().err, /no recorded result of .*test -f T1\.txt/);
    assert.equal(passed(root, 'T1', '1').exitCode, 1);
    assert.match(done().err, /ended with 1/);
    assert.equal(passed(root, 'T1').exitCode, 0);
    assert.equal(passed(root, 'T1', '7').exitCode, 1);
    assert.match(done().err, /ended with 7/, 'the last result is the one that counts');
    passed(root, 'T1');
    const plan = JSON.parse(fs.readFileSync(path.join(root, 'plan.json'), 'utf8'));
    plan.tasks[0].steps[2].command = 'test -f other.txt';
    fs.writeFileSync(path.join(root, 'plan.json'), JSON.stringify(plan));
    assert.match(done().err, /no recorded result/);
    assert.deepEqual(entries(root), []);
    for (const args of [['T1', '2', '0'], ['T1', '1', 'x'], ['T1', '1', '-1'], ['T9', '1', '0'], ['T1', '1'], ['T1', '0', '0']]) assert.notEqual(cli(root, 'ran', 'plan.json', ...args).exitCode, 0, args.join(' '));
  });
  test('a check whose exit code is hidden closes nothing, and the lint names it', () => {
    const hidden = ['false; echo x', 'false || true', 'false & wait', 'false\ntrue', 'npm test # quick', "bash -c 'npm test; echo ok'", 'eval "npm test"', '( false; true )', 'set +e && npm test'];
    for (const command of hidden) {
      assert.ok(maskedBy(command), command);
      const task = taskOf('T1');
      task.steps[2].command = command;
      const root = project([task]);
      const next = cli(root, 'next', 'plan.json');
      assert.equal(next.exitCode, 1, command);
      assert.match(next.output, /exit code/, command);
      passed(root, 'T1');
      assert.equal(cli(root, 'done', 'plan.json', 'T1').exitCode, 1, command);
      assert.match(cli(root, 'lint', 'plan.json').output, /T1 {2}check-masked/, command);
    }
    for (const command of ['! npm test', 'cd a && ! npm test', '( ! npm test )', 'npm run build && ! node --test', 'time ! npm test', 'cd a && time -p ! npm test']) assert.match(maskedBy(command) ?? '', /`!`/, command);
    for (const command of ['! grep -rn TODO src', 'npm test && ! git grep -q console.log', '[ ! -f a ]', 'test ! -e a', '! test -e a', 'time npm test', 'time ! grep -q x f']) assert.equal(maskedBy(command), null, command);
    for (const command of ['npm test', 'cd a && npm test', 'npm test | tee out', 'npm test 2>&1 | tail -5', 'npm test &> log', "grep -q 'a; b || c # d' f", 'node -e "a(); b()"', '! grep -q x f', 'node --test a#b.mjs', 'echo a\\;b']) assert.equal(maskedBy(command), null, command);
  });
});
