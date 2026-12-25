/**
 * The judgement of a command has one limit for all its work (lib/judge-budget.mjs): a long command is answered
 * well before the time limit of the hook, and past the limit the answer is a refusal. The gate is asked; no
 * command here is run.
 */
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { MAX_MS, MAX_STEPS, refuseTooLarge, startBudget, step, stopBudget } from '../lib/judge-budget.mjs';
import { judgeShellWrites } from '../lib/shell-writes.mjs';
import { ROOT, STATE, askHook, askInTime, failing } from './shell-gate-fixture.mjs';
import { bashShapes, many, pwshShapes } from './large-command-shapes.mjs';

const WRITE = `echo x > ${STATE}/config.json`;
/** Processor time, so that a busy machine does not fail the test. The hook has 15 s on the clock. */
const LIMIT = 6000;

describe('each loop that grows with the command', () => {
  for (const [tool, shapes] of [['Bash', bashShapes(WRITE)], ['PowerShell', pwshShapes(`Set-Content ${STATE}/config.json x`)]]) {
    for (const [name, command] of Object.entries(shapes)) {
      test(`${tool}, ${name}: refused in time`, async () => {
        const { said, ok, took } = await askInTime(command, LIMIT, { tool });
        assert.match(said, /config-write|too large to judge|rm-recursive-force|curl-pipe-shell/);
        assert.ok(ok, `${Math.round(took)} ms`);
      });
    }
  }
});

test('the refusal says what to do, also when the machine is busy with others', async () => {
  const large = [`find ${many('d# ', 9000)}${many('-name x# ', 9000)}-delete`, `sort ${many('$a ')}`, `sort ${many('$b ', 90_000)}`];
  const wrong = await failing([...large, ...large], (said) => !/too large to judge (?:as one command|in the time a gate has)\.\n[\s\S]*Split it: run its parts in separate calls/.test(said));
  assert.deepEqual(wrong, []);
});

test('ordinary long commands pass', async () => {
  const text = many('A line of text that says what the change does, and why. #\n', 60_000);
  assert.deepEqual(await failing([
    `cat > docs/a.md <<'EOF'\n${text}EOF`, `git commit -m '${text}'`, many('ls docs/a#; ', 60_000), `git add ${many('docs/a#.md ', 60_000)}`,
    `find ${many('d# ', 12)}${many('-name a# ', 60)}-delete`, `sort ${many('docs/a#.md ', 60_000)}`,
  ], (said) => said !== ''), []);
});

test('a gate whose time is over refuses a long command, and still judges a short one', async () => {
  const late = `data:text/javascript,${encodeURIComponent(`const now = performance.now.bind(performance); performance.now = () => now() + ${MAX_MS};`)}`;
  const askLate = (command) => askHook('guard-bash.mjs', { tool_name: 'Bash', tool_input: { command } }, ROOT, { flags: ['--import', late] });
  assert.match(await askLate(many('ls docs/a#; ', 60_000)), /too large to judge in the time a gate has/);
  assert.equal(await askLate('ls docs'), '');
  assert.match(await askLate(WRITE), /config-write/);
});

test('patterns in a folder of many files are answered in time', async () => {
  const dir = path.join(ROOT, 'docs', 'full');
  fs.mkdirSync(dir);
  for (let i = 0; i < 4000; i += 1) fs.writeFileSync(path.join(dir, `file-${i}.txt`), '');
  for (const unit of ['echo > docs/full/f*#*; ', 'cp a docs/*/*#*; ', 'cat .emberdoor/config.json > docs/full/*#; ']) {
    const { said, ok, took } = await askInTime(`${many(unit)}\n${WRITE}`, LIMIT);
    assert.match(said, /config-write|too large to judge/, unit);
    assert.ok(ok, `${unit} ${Math.round(took)} ms`);
  }
});

describe('the budget', () => {
  afterEach(() => { stopBudget(); });
  const limits = (more) => { const said = []; startBudget((past) => said.push(past), more); return said; };

  test('without a start nothing is counted', () => {
    assert.doesNotThrow(() => step(MAX_STEPS * 2));
    assert.equal(stopBudget(), 0);
  });
  test('refuses past the steps, once, and goes no further', () => {
    const said = limits({ maxSteps: 10 });
    step(10);
    assert.throws(() => step(1), /too large/);
    assert.deepEqual(said, ['steps']);
    assert.doesNotThrow(() => step(100));
  });
  test('refuses when the time is over, and never a short command for the time alone', () => {
    const said = limits({ now: () => MAX_MS + 1 });
    step(50_000);
    assert.deepEqual(said, []);
    assert.throws(() => step(60_000), /too large/);
    assert.deepEqual(said, ['time']);
  });
  test('a limit of the caller has the same answer', () => {
    const said = limits();
    assert.throws(() => refuseTooLarge(), /too large/);
    assert.deepEqual(said, ['steps']);
  });
  test('ends while a folder is counted: the command is refused, whatever the folder holds', () => {
    const inside = path.join(ROOT, STATE, 'scratch', 'counted');
    fs.mkdirSync(inside, { recursive: true });
    const where = { policy: { root: ROOT, chain: [ROOT], cfg: { protectedPaths: [] } }, stateRoot: ROOT, cwd: ROOT };
    const judge = () => judgeShellWrites(`echo x > "${STATE}/scratch/counted/n-$X"`, where);
    limits();
    judge();
    const before = stopBudget();
    let files = 0;
    for (const upTo of [1000, 4001]) { // the second is more than a folder may hold to be listed
      for (; files < upTo; files += 1) fs.writeFileSync(path.join(inside, `f${files}`), '');
      const said = limits({ maxSteps: before + 500 });
      assert.throws(judge, /too large/, `${upTo} files`);
      assert.deepEqual(said, ['steps'], `${upTo} files`);
      limits({ maxSteps: before + 10_000 });
      assert.doesNotThrow(judge);
    }
  });
  test('ends well before the hook does', () => {
    const { hooks } = JSON.parse(fs.readFileSync(new URL('../hooks/hooks.json', import.meta.url), 'utf8'));
    const own = Object.values(hooks).flat().flatMap((entry) => entry.hooks).filter((h) => JSON.stringify(h).includes('guard-bash.mjs'));
    assert.ok(own.length > 0);
    for (const h of own) assert.ok(h.timeout * 1000 >= 2 * MAX_MS, `${h.timeout} s`);
  });
});
