/**
 * The judgement of a command has one limit for all its work (lib/judge-budget.mjs): a long command is answered
 * well before the time limit of the hook, and past the limit the answer is a refusal. The gate is asked; no
 * command here is run.
 */
import { after, test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { DISK_MS, MAX_MS, MAX_STEPS, refuseTooLarge, startBudget, step, stepDisk, stepsUsed as stepsUsedNow, stopBudget } from '../lib/judge-budget.mjs';
import * as call from '../lib/decide-call.mjs';
import { queue } from '../lib/decisions.mjs';
import { ON, cleanUp, project } from './helpers/decision-project.mjs';
import { judgeShellWrites } from '../lib/shell-writes.mjs';
import { tokenize } from '../lib/switchboard-write.mjs';
import { valuesOf } from '../lib/shell-values.mjs';
import { NO_CLOCK, ROOT, STATE, askHook, askInTime, askWithWork, failing } from './shell-gate-fixture.mjs';
import { actuationsIn, settingsStartedBy } from '../lib/actuation-words.mjs';
import { placedFolders } from '../lib/placed-folders.mjs';
import { protectedInCommand, protectedSets } from '../lib/protected-data.mjs';
import { isRelease } from '../lib/release-decisions.mjs';
import { bashShapes, many, pwshShapes, wordShapes } from './large-command-shapes.mjs';

after(cleanUp);
const WRITE = `echo x > ${STATE}/config.json`;
/** Processor time, so that a busy machine does not fail the test. More than MAX_MS, so it holds on a slow one too. */
const LIMIT = 6000;
/** What a hook may take on the clock, from hooks/hooks.json. */
const HOOK_MS = 15_000;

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

describe('the rules that read programs and words', () => {
  const data = fs.mkdtempSync(path.join(ROOT, 'data-'));
  fs.mkdirSync(path.join(data, 'patients')); fs.mkdirSync(path.join(data, STATE)); fs.mkdirSync(path.join(data, '.git'));
  fs.writeFileSync(path.join(data, 'patients', 'a.csv'), 'x');
  fs.writeFileSync(path.join(data, STATE, 'config.json'), JSON.stringify({ industry: { protectedDataPaths: ['patients'] } }));
  const judges = {
    'commands that reach a machine': (t) => actuationsIn(t, { declared: true, own: ['move arm'] }),
    'commands of a setting': (t) => settingsStartedBy(t),
    'releases': (t) => isRelease(t),
    'declared data': (t) => protectedInCommand({ texts: [t], cwd: data, sets: protectedSets({ root: data, chain: [data] }) }),
  };
  /** The least processor time of a few turns, in ms: what the machine does beside it only adds. */
  const cost = (work) => Math.min(...[1, 2, 3].map(() => { const at = process.cpuUsage(); work(); const { user, system } = process.cpuUsage(at); return (user + system) / 1000; }));
  const [SMALL, TIMES] = [4_000, 8];
  for (const [rule, judge] of Object.entries(judges)) {
    test(`${rule}: a command ${TIMES} times as long takes about ${TIMES} times the work`, () => {
      const small = wordShapes(SMALL);
      const wrong = [];
      for (const [name, large] of Object.entries(wordShapes(SMALL * TIMES))) {
        const [a, b] = [cost(() => judge(small[name])), cost(() => judge(large))];
        if (b > Math.max(a, 2) * TIMES * 3) wrong.push(`${name}: ${a.toFixed(1)} ms, then ${b.toFixed(1)} ms`);
      }
      assert.deepEqual(wrong, []);
    });
  }
  test(`folders that are moved: ${TIMES} times as many take about ${TIMES} times the work`, () => {
    for (const unit of ['a ', 'a# ']) for (const name of ['move', 'cp']) {
      const [a, b] = [12_000, 12_000 * TIMES].map((size) => { const args = many(unit, size).trim().split(' '); return cost(() => placedFolders({ name, args, operands: args }, { cwd: null })); });
      assert.ok(b <= Math.max(a, 2) * TIMES * 3, `${name} ${unit}: ${a.toFixed(1)} ms, then ${b.toFixed(1)} ms`);
    }
  });
  test('every one of these loops is counted', () => {
    try {
      for (const [rule, judge] of Object.entries(judges)) for (const [name, text] of Object.entries(wordShapes(30_000))) {
        startBudget(() => {}, { now: () => 0 });
        judge(text);
        assert.ok(stepsUsedNow() >= text.length, `${rule}, ${name}: ${stepsUsedNow()} steps for ${text.length} characters`);
      }
    } finally { stopBudget(); }
  });
  test('a machine command, a settings write and a declared file behind a long command are still answered, in time', async () => {
    for (const [name, long] of Object.entries({ ...wordShapes(30_000), 'folders, one in the other': many('cd d#;', 97_000), 'one program many times, only printing': `${many('make ', 60_000)}--help flash`, 'programs that start another': many('npx ', 97_000), 'questions to git': many('git show;git show a#;', 12_000) })) {
      await Promise.all([[ROOT, 'west flash', /physical-actuation|config-write|too large to judge/], [data, 'cat patients/a.csv', /protected-data-path|too large to judge/], [data, WRITE, /config-write|too large to judge/]].map(async ([cwd, last, answer]) => {
        const { said, took } = await askWithWork(`${long}\n${last}`, { cwd });
        assert.match(said, answer, `${name}, then ${last}`);
        assert.ok(took <= LIMIT, `${name}, then ${last}: ${Math.round(took)} ms`);
      }));
    }
  });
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
