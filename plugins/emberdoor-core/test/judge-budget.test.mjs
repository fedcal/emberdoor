/**
 * The judgement of a command has one limit for all its work (lib/judge-budget.mjs): a long command is answered
 * well before the time limit of the hook, and past the limit the answer is a refusal. The gate is asked; no
 * command here is run.
 */
import { after, test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { DISK_MS, MAX_MS, MAX_STEPS, refuseTooLarge, startBudget, step, stepDisk, stopBudget } from '../lib/judge-budget.mjs';
import * as call from '../lib/decide-call.mjs';
import { queue } from '../lib/decisions.mjs';
import { ON, cleanUp, project } from './helpers/decision-project.mjs';
import { judgeShellWrites } from '../lib/shell-writes.mjs';
import { tokenize } from '../lib/switchboard-write.mjs';
import { valuesOf } from '../lib/shell-values.mjs';
import { NO_CLOCK, ROOT, STATE, askHook, askInTime, askWithWork, failing } from './shell-gate-fixture.mjs';
import { bashShapes, many, pwshShapes } from './large-command-shapes.mjs';

after(cleanUp);
const WRITE = `echo x > ${STATE}/config.json`;
/** Time of the judgement itself (askInTime), so that a busy machine does not fail the test. More than MAX_MS, so it holds on a slow one too. */
const LIMIT = 6000;
/** What a hook may take on the clock, from hooks/hooks.json. */
const HOOK_MS = 15_000;
/** About three texts stand in each `bash -c` below, and a walk makes some fifteen maps. */
const MAPS_FOR_A_TEXT = 80;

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

describe('the steps end a judgement, not the clock', () => {
  const shapes = bashShapes(WRITE);
  const HEAVY = ['walks with a shell', 'walks in an output', 'texts with commands in quotes', 'cuts for another shell', 'find: folders times names', 'sort: options and files'];
  test('a command with too much work is refused for its steps, with the clock standing still', async () => {
    for (const name of HEAVY) {
      const { said, steps, took } = await askWithWork(shapes[name], { load: [NO_CLOCK] });
      assert.match(said, /config-write|too large to judge as one command/, name);
      assert.ok(steps > 1_000_000 && took <= LIMIT, `${name}: ${steps} steps, ${Math.round(took)} ms`);
    }
  });
  test('and it is answered in less than half the time a hook has', async () => {
    for (const name of HEAVY) {
      const { clock } = await askWithWork(shapes[name]);
      assert.ok(clock < HOOK_MS / 2, `${name}: ${Math.round(clock)} ms`);
    }
  });
  // Windows reads a backslash in up to three ways and a quote in two, and each inner text came back in every one of them:
  // 37,539 walks for 5,778 texts, and 6.5 s on a runner of CI (2026-12-31). Counted here by the maps a walk makes.
  test('an inner text is walked once, however many readings the whole command has', () => {
    const [platform, set] = [Object.getOwnPropertyDescriptor(process, 'platform'), WeakMap.prototype.set];
    const policy = { root: ROOT, chain: [ROOT], cfg: { protectedPaths: [] } };
    const texts = 200;
    let maps = 0;
    try {
      Object.defineProperty(process, 'platform', { ...platform, value: 'win32' });
      WeakMap.prototype.set = function count(...pair) { maps += 1; return Reflect.apply(set, this, pair); };
      judgeShellWrites(Array.from({ length: texts }, (_, i) => `bash -c "echo \\"$(ls > a${i})\\""; `).join(''), { policy, stateRoot: ROOT, cwd: ROOT });
    } finally {
      Object.defineProperty(process, 'platform', platform);
      WeakMap.prototype.set = set;
    }
    assert.ok(maps > texts && maps < MAPS_FOR_A_TEXT * texts, `${maps} maps for ${texts} inner texts`);
  });
  // `cd a; echo > b; ` again and again is judged in up to 129 folders at each part: 780,000 times a folder before the steps were
  // over, at about one step each. On a slow runner of CI that took the whole time there is (5.3 s, 2027-01-02).
  test('a part is counted for each folder it can run in', () => {
    const where = { policy: { root: ROOT, chain: [ROOT], cfg: { protectedPaths: [] } }, stateRoot: ROOT, cwd: ROOT };
    const stepsOf = (command) => { startBudget(() => {}, { now: () => 0 }); judgeShellWrites(command, where); return stopBudget(); };
    const [folders, parts] = [100, 200];
    const more = (before) => (stepsOf(before + 'echo a; '.repeat(parts * 2)) - stepsOf(before + 'echo a; '.repeat(parts))) / parts;
    const changes = Array.from({ length: folders }, (_, i) => `cd a${i}; `).join('');
    const counted = (more(changes) - more('')) / folders;
    assert.ok(counted >= 4, `${counted} steps for a folder`);
  });
  test('the words of a command are not copied again for each of them', () => {
    const { segments, meta } = tokenize(many('rm a# '));
    let copied = 0;
    const slice = { value(...at) { const out = Array.prototype.slice.apply(this, at); copied += out.length; return out; } };
    for (const words of segments) Object.defineProperty(words, 'slice', slice);
    valuesOf(segments, meta);
    assert.equal(segments.length, 1);
    assert.ok(copied <= segments[0].length, `${copied} words copied of ${segments[0].length}`);
  });
});

test('the refusal says what to do, also when the machine is busy with others', async () => {
  const large = [`find ${many('d# ', 9000)}${many('-name x# ', 9000)}-delete`, `sort ${many('$a ')}`, `sort ${many('$b ', 90_000)}`];
  const wrong = await failing([...large, ...large], (said) => !/too large to judge (?:as one command|in the time a gate has)\.\n[\s\S]*Split it: run its parts in separate calls/.test(said));
  assert.deepEqual(wrong, []);
});

test('ordinary long commands pass, with less than half the steps there are', async () => {
  const text = many('A line of text that says what the change does, and why. #\n', 60_000);
  const code = many("export const a# = (b) => b.map((c) => c.x ?? 'y').filter(Boolean); // $# { a: [1, 2] }\n", 90_000);
  for (const command of [
    `cat > docs/a.md <<'EOF'\n${text}EOF`, `git commit -m '${text}'`, many('ls docs/a#; ', 60_000), `git add ${many('docs/a#.md ', 60_000)}`,
    `find ${many('d# ', 12)}${many('-name a# ', 60)}-delete`, `sort ${many('docs/a#.md ', 60_000)}`,
    `cat > docs/a.mjs <<'EOF'\n${code}EOF`, many('grep -n "a#" "$PWD/docs/a#.md" | head -5 && echo "done: a#"; ', 60_000),
  ]) {
    const { said, steps } = await askWithWork(command);
    assert.equal(said, '', command.slice(0, 60));
    assert.ok(steps > 0 && steps < MAX_STEPS / 2, `${steps} steps: ${command.slice(0, 60)}`);
  }
});

test('a gate whose time is over refuses a long command and still judges a short one', async () => {
  const late = `data:text/javascript,${encodeURIComponent(`const now = performance.now.bind(performance); performance.now = () => now() + ${MAX_MS};`)}`;
  const askLate = (command) => askHook('guard-bash.mjs', { tool_name: 'Bash', tool_input: { command } }, ROOT, { flags: ['--import', late] });
  assert.match(await askLate(many('ls docs/a#; ', 60_000)), /too large to judge in the time a gate has/);
  assert.equal(await askLate('ls docs'), '');
  assert.match(await askLate(WRITE), /config-write/, 'past 5 s a question to the disk is still answered');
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
  const limits = (more) => { const said = []; startBudget((past) => said.push(past), { now: () => 0, ...more }); return said; }; // the clock stands still unless a test moves it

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
    for (const h of own) assert.ok(h.timeout * 1000 === HOOK_MS && HOOK_MS >= 3 * MAX_MS, `${h.timeout} s`);
  });
});

describe('what is not counted in steps', () => {
  afterEach(() => stopBudget());
  const refusals = (now, work) => {
    const seen = [];
    startBudget((past) => seen.push(past), { now, maxMs: 100, diskMs: 200 });
    try { work(); } catch (err) { assert.match(err.message, /too large to judge/); }
    return seen;
  };

  test('F6: the clock is asked at each question to the disk, within the one budget', () => {
    let at = 0;
    assert.deepEqual(refusals(() => at, () => { stepDisk(); at = 201; step(1); }), [], 'a step that asks nothing does not ask the clock');
    at = 0;
    assert.deepEqual(refusals(() => at, () => { stepDisk(); at = 200; stepDisk(); }), [], 'past the time of the steps, not yet past that of the disk');
    at = 0;
    assert.deepEqual(refusals(() => at, () => { stepDisk(); at = 201; stepDisk(); }), ['time']);
    assert.ok(DISK_MS === 10_000 && DISK_MS > MAX_MS && DISK_MS < HOOK_MS);
  });

  test('F6: on a disk that takes 100 ms a question, the gate refuses soon after its time is over', async () => {
    const slow = `data:text/javascript,${encodeURIComponent(`import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module';
      const now = performance.now.bind(performance); let lost = 0; performance.now = () => now() + lost;
      const slowly = (of, name) => { const real = of[name]; of[name] = Object.assign((...a) => { lost += 100; return real(...a); }, real); };
      for (const name of ['statSync', 'existsSync', 'opendirSync', 'realpathSync']) slowly(fs, name);
      slowly(fs.realpathSync, 'native'); syncBuiltinESMExports();
      process.on('exit', () => process.stderr.write('lost=' + lost + ' '));`)}`;
    const command = Array.from({ length: 20 }, (_, i) => `echo x > docs/a${i}.md`).join('; ');
    const said = await askHook('guard-bash.mjs', { tool_name: 'Bash', tool_input: { command } }, ROOT, { flags: ['--import', slow] });
    assert.match(said, /too large to judge in the time a gate has/);
  });

  test('F2: the lookup of the waiting decisions gets what is left of the time, never over 3 s, or none', () => {
    for (const [left, limit] of [[5000, 3000], [3000, 3000], [1200.7, 1200], [100, 100], [99, 0], [0, 0], [-500, 0]]) {
      startBudget(() => {}, { now: () => 0, maxMs: left });
      assert.equal(call.lookupLimit(), limit, `${left} ms left`);
    }
  });

  test('F2: with no time left the person is asked without the question, and with time, with it', () => {
    const root = project({ sign: true });
    const { id } = queue(root, ON).items[0];
    startBudget(() => {}, { now: () => 100, maxMs: 100 });
    const late = call.decideReason({ id, choice: 'sign' }, root);
    assert.doesNotMatch(late, /May we publish/);
    assert.match(late, /records the decision of a person[\s\S]*could not be read in time[\s\S]*answer: sign/);
    startBudget(() => {}, { now: () => 0, maxMs: 60_000 });
    assert.match(call.decideReason({ id, choice: 'sign' }, root), /May we publish/);
  });
});
