/**
 * M101: bounded loops (lib/orchestration/loop.mjs, contract loop.v1). The shipped CLI is spawned: a
 * loop ends in a named state at its bound, also when it is killed and resumed, or run twice at once.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { spawnSync } from './bounded-spawn.mjs';
import { cleanUp, PLUGIN, project } from './fixtures/orchestration.mjs';
import { artifactProblems } from '../lib/contract-rules.mjs';
import { loadSchema } from '../lib/emberdoor.mjs';
import { loopState } from '../lib/orchestration/loop.mjs';

after(cleanUp);

const CLI = path.join(PLUGIN, 'bin', 'emberdoor.mjs');
const envOf = (root) => ({ ...process.env, EMBERDOOR_PROJECT_DIR: root });
const loop = (root, ...args) => {
  const r = spawnSync(process.execPath, [CLI, 'orchestration', 'loop', ...args], { cwd: root, encoding: 'utf8', env: envOf(root) });
  return { code: r.status, out: r.stdout + r.stderr };
};
const folder = (root) => path.join(root, '.emberdoor', 'blackboard', 'loops');
const recordOf = (root, name = 'fix') => JSON.parse(fs.readFileSync(path.join(folder(root), `${name}.loop.json`), 'utf8'));
const problems = (doc) => artifactProblems('loop.v1', loadSchema('loop.v1', path.join(PLUGIN, 'schemas')), doc);
const started = (...limits) => { const root = project(); assert.equal(loop(root, 'start', 'fix', '--goal', 'the tests pass', ...limits).code, 0); return root; };

/** A loop as someone would write one: ask, work, record. It does not count for itself. */
const SCRIPT = `
const { spawnSync } = require('node:child_process');
const run = (...a) => spawnSync(process.execPath, [${JSON.stringify(CLI)}, 'orchestration', 'loop', ...a], { encoding: 'utf8' });
for (let i = 0; i < 50; i += 1) {
  const next = run('next', 'fix');
  if (next.status !== 0) process.exit(next.status);
  const n = /iteration (\\d+)/.exec(next.stdout)[1];
  console.log('granted ' + n);
  run('done', 'fix', n, '--outcome', 'reverted', '--tokens', '100');
}
process.exit(9);`;
const runner = (root) => {
  const child = spawn(process.execPath, ['-e', SCRIPT], { cwd: root, env: envOf(root), stdio: ['ignore', 'pipe', 'ignore'] });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  return { child, granted: () => [...out.matchAll(/granted (\d+)/g)].map((m) => Number(m[1])), done: new Promise((r) => { child.on('close', (code) => r(code)); }) };
};

describe('a loop ends in a named state at its bound', () => {
  test('iterations: the third of three is the last, and the record validates', async () => {
    const root = started('--max-iterations', '3');
    const r = runner(root);
    assert.equal(await r.done, 1);
    assert.deepEqual(r.granted(), [1, 2, 3]);
    const doc = recordOf(root);
    assert.deepEqual([doc.status, doc.endState, doc.iterations.length, doc.tokens], ['ended', 'iteration-limit', 3, 300]);
    assert.deepEqual(problems(doc), []);
  });

  test('tokens: the iteration that crosses the bound is the last', async () => {
    const root = started('--max-tokens', '250');
    const r = runner(root);
    assert.equal(await r.done, 1);
    assert.deepEqual([r.granted().length, recordOf(root).endState, recordOf(root).tokens], [3, 'token-limit', 300]);
  });

  test('a token bound is not passed over an iteration that did not say what it used', () => {
    const root = started('--max-tokens', '250');
    assert.equal(loop(root, 'next', 'fix').code, 0);
    const again = loop(root, 'next', 'fix');
    assert.equal(again.code, 2);
    assert.match(again.out, /iteration 1 has not said how many tokens/);
    assert.equal(loop(root, 'done', 'fix', '1', '--outcome', 'failed').code, 1, 'and it must say');
    assert.equal(loop(root, 'done', 'fix', '1', '--outcome', 'failed', '--tokens', '9').code, 0);
    assert.equal(loop(root, 'next', 'fix').code, 0);
  });

  test('the goal met, given up, failed: named, and nothing starts after', () => {
    for (const [args, state] of [
      [['done', 'fix', '1', '--outcome', 'kept', '--measure', '12 of 12', '--goal-met'], 'goal-met'],
      [['end', 'fix', '--state', 'gave-up', '--reason', 'no progress'], 'gave-up'],
      [['end', 'fix', '--state', 'failed'], 'failed'],
    ]) {
      const root = started();
      loop(root, 'next', 'fix');
      assert.equal(loop(root, ...args).code, 0);
      assert.equal(recordOf(root).endState, state);
      assert.deepEqual(problems(recordOf(root)), []);
      assert.equal(loop(root, 'next', 'fix').code, 1);
      assert.equal(loop(root, 'end', 'fix', '--state', 'failed').code, 1, 'an end is not replaced');
      assert.equal(recordOf(root).endState, state);
    }
  });

  test('with no --max-iterations it has none, and its record says that no limit was set', () => {
    const root = started();
    for (let n = 1; n <= 12; n += 1) assert.match(loop(root, 'next', 'fix').out, new RegExp(`iteration ${n}, no limit was set`));
    const doc = recordOf(root);
    assert.equal(doc.limits.maxIterations, null);
    assert.match(doc.limits.stated, /no limit was set on the number of iterations/);
    assert.equal(doc.status, 'running');
    const journal = Array.from({ length: 5000 }, (_, i) => JSON.stringify({ kind: 'begin', id: `b${i}` }));
    assert.equal(loopState([JSON.stringify({ kind: 'start', id: 's', goal: 'x' }), ...journal].join('\n')).iterations.length, 5000, 'no hidden ceiling');
  });
});

describe('killed, resumed and run twice at once', () => {
  test('killed in the middle and started again, it never passes its bound', async () => {
    const root = started('--max-iterations', '6');
    const all = [];
    for (const ms of [250, 400, 550]) {
      const r = runner(root);
      setTimeout(() => r.child.kill('SIGKILL'), ms);
      await r.done;
      all.push(...r.granted());
    }
    const last = runner(root);
    assert.equal(await last.done, 1);
    all.push(...last.granted());
    assert.equal(new Set(all).size, all.length, 'no number is granted twice');
    assert.ok(all.length <= 6);
    const doc = recordOf(root);
    assert.deepEqual([doc.endState, doc.iterations.length], ['iteration-limit', 6]);
    assert.deepEqual(problems(doc), []);
  });

  test('four at once share the bound, and the record left is that of the journal', async () => {
    const root = started('--max-iterations', '5');
    const all = Array.from({ length: 4 }, () => runner(root));
    for (const r of all) assert.equal(await r.done, 1);
    assert.deepEqual(all.flatMap((r) => r.granted()).sort(), [1, 2, 3, 4, 5]);
    const doc = recordOf(root);
    assert.deepEqual([doc.endState, doc.iterations.filter((i) => i.outcome === 'reverted').length], ['iteration-limit', 5]);
  });

  test('an iteration at work when the bound is reached still counts: its tokens, and the goal if it met it', () => {
    for (const [flag, state] of [[[], 'iteration-limit'], [['--goal-met'], 'goal-met']]) {
      const root = started('--max-iterations', '1');
      loop(root, 'next', 'fix');
      assert.equal(loop(root, 'next', 'fix').code, 1);
      assert.equal(recordOf(root).endState, 'iteration-limit');
      assert.equal(loop(root, 'done', 'fix', '1', '--outcome', 'kept', '--tokens', '7', ...flag).code, 0);
      assert.deepEqual([recordOf(root).endState, recordOf(root).tokens, loop(root, 'next', 'fix').code], [state, 7, 1]);
    }
  });

  test('three starts with one name at once: one loop, one winner', async () => {
    const root = project();
    const start = () => new Promise((r) => {
      spawn(process.execPath, [CLI, 'orchestration', 'loop', 'start', 'fix', '--goal', 'x', '--max-iterations', '2'], { cwd: root, env: envOf(root), stdio: 'ignore' }).on('close', r);
    });
    assert.deepEqual((await Promise.all([start(), start(), start()])).sort(), [0, 1, 1]);
  });

  test('a line cut in half by a kill grants nothing until it is repaired', () => {
    const root = started('--max-iterations', '2');
    fs.appendFileSync(path.join(folder(root), 'fix.jsonl'), '\n{"kind":"begin","id":"x');
    assert.equal(loop(root, 'next', 'fix').code, 2);
    const file = path.join(folder(root), 'fix.jsonl');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('{"kind":"begin","id":"x', ''));
    assert.match(loop(root, 'next', 'fix').out, /iteration 1 of 2/);
  });
});

describe('refusals', () => {
  test('usage is 1; a loop that is not there and a project without state are 2, and nothing is created', () => {
    const root = project();
    for (const args of [[], ['start', 'fix'], ['start', '../x', '--goal', 'g'], ['start', 'fix', '--goal', 'g', '--max-iterations', '0'],
      ['start', 'fix', '--goal', 'g', '--max-iterations', 'many'], ['next'], ['toString', 'fix']]) assert.equal(loop(root, ...args).code, 1, args.join(' '));
    for (const verb of ['next', 'status']) assert.equal(loop(root, verb, 'fix').code, 2);
    assert.equal(fs.existsSync(folder(root)), false);
    const none = project({ init: false });
    assert.equal(loop(none, 'start', 'fix', '--goal', 'g').code, 2);
    assert.equal(fs.existsSync(path.join(none, '.emberdoor')), false);
  });

  test('a name is used once; an iteration is recorded once', () => {
    const root = started();
    assert.equal(loop(root, 'start', 'fix', '--goal', 'g').code, 1);
    loop(root, 'next', 'fix');
    assert.equal(loop(root, 'done', 'fix', '1', '--outcome', 'kept', '--tokens', '5').code, 0);
    assert.equal(loop(root, 'done', 'fix', '1', '--outcome', 'kept', '--tokens', '5').code, 1);
    assert.equal(recordOf(root).tokens, 5);
  });

  test('a record that ended without a name, or at a bound nobody set, is not a loop.v1', () => {
    const doc = recordOf(started());
    assert.deepEqual(problems(doc), []);
    assert.ok(problems({ ...doc, status: 'ended' }).length);
    assert.ok(problems({ ...doc, status: 'ended', endState: 'ran-out' }).length);
    assert.ok(problems({ ...doc, status: 'ended', endState: 'iteration-limit' }).length);
  });
});
