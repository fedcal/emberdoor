/**
 * M98: what a rules file can never do. It cannot delay or hide a built-in rule, make a gate or a
 * command run without end, or be escaped through a link, a nested folder or a broken file. The gate
 * half spawns the real hooks; user-rules.test.mjs holds what a rule does.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeRoot, overrideFor, runHook, runShell, runWrite, outcome, GUARD_WRITE } from './shell-corpus.mjs';
import {
  GAVE_UP, outcomeOf, rulesProblems, readRulesFile, rulesInForce, countMatches, patternClock, matchesAny, matchWrite,
  MAX_GLOBS, MAX_GLOB_CHARS, MAX_RULES_BYTES,
} from '../lib/user-rules.mjs';
import { checkRules } from '../lib/user-rules-cli.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'emberdoor.mjs');
/** Well inside the 15 s a hook has, with room for a loaded machine. */
const ANSWER_MS = 8000;
const SLOW = '(x+x+)+y';
const links = { skip: process.platform === 'win32' && 'links need a privilege on Windows' };
const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });

const rule = (over) => ({ id: 'r', kind: 'path', action: 'block', message: 'Say it so.', reason: 'Because.', ...over });
const GENERATED = rule({ id: 'no-generated', paths: ['generated/**'] });
const text = (rules, over = {}) => JSON.stringify({ schema: 'rules.v1', ...over, rules });
function put(dir, content) {
  fs.mkdirSync(path.join(dir, '.emberdoor'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.emberdoor', 'rules.json'), content);
}
function project(content, opts) {
  const root = makeRoot(opts);
  roots.push(root);
  if (content !== null) put(root, typeof content === 'string' ? content : text(content));
  return root;
}
/** What the hook decided. A note lets the call run, so it is no decision. */
const decided = (result) => { const o = outcome(result); return o.decision ? o : { ...o, decision: 'none', rule: null }; };
const shell = async (root, command, opts) => decided(await runShell(root, command, opts));
const write = async (root, file, content) => decided(await runWrite(root, file, content));
const tool = async (cwd, tool_name, tool_input, root = cwd) => decided(await runHook(GUARD_WRITE, { cwd, hook_event_name: 'PreToolUse', tool_name, tool_input }, root));
const cli = (root, ...args) => spawnSync(process.execPath, [CLI, ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, EMBERDOOR_PROJECT_DIR: root, HOME: root, USERPROFILE: root } });
async function timed(run) {
  const started = performance.now();
  const answer = await run();
  return { ...answer, ms: performance.now() - started };
}

/** `count` globs of `length` characters that no name matches and every name keeps busy, 50 to a rule. */
const heavy = (count, length) => Array.from({ length: Math.ceil(count / 50) }, (_, i) => rule({
  id: `heavy-${i}`, action: 'warn',
  paths: Array.from({ length: Math.min(50, count - i * 50) }, (_u, j) => `${'**a'.repeat(100)}`.slice(0, length - 4) + `z${String(j).padStart(2, '0')}z`),
}));
/** The heaviest file that is still accepted. */
const HEAVIEST = heavy(Math.floor(MAX_GLOB_CHARS / 200), 200);
const targets = (n, length) => Array.from({ length: n }, (_, i) => `${'a'.repeat(length - 3)}${String(i).padStart(3, '0')}`).join(' ');

describe('a rules file never delays or hides a built-in rule', () => {
  test('850 globs of 297 characters: every built-in denial is given, and in time', async () => {
    const root = project(heavy(850, 297));
    const outer = project(null);
    const sub = path.join(outer, 'sub');
    put(sub, text(heavy(850, 297)));
    for (const command of [`touch ${targets(60, 100)}; rm -rf build`, `echo x > ${'a'.repeat(900)}; rm -rf build`]) {
      for (const [top, cwd] of [[root, root], [outer, sub]]) {
        const a = await timed(() => shell(top, command, { cwd }));
        assert.deepEqual([a.decision, a.rule], ['deny', 'rm-recursive-force']);
        assert.ok(a.ms < ANSWER_MS, `${a.ms} ms`);
      }
    }
  });

  test('the heaviest file that is accepted: the denial, the question and the plain call all come in time', async () => {
    assert.deepEqual(rulesProblems({ schema: 'rules.v1', rules: HEAVIEST }), []);
    const root = project(HEAVIEST);
    const long = `.github/workflows/${'a'.repeat(200)}/${'a'.repeat(200)}/ci.yml`;
    for (const [run, wanted] of [
      [() => shell(root, `touch ${targets(60, 240)}; rm -rf build`), ['deny', 'rm-recursive-force']],
      [() => write(root, long), ['ask', 'protected-path']],
      [() => shell(root, `touch ${targets(60, 240)}`), ['none', null]],
    ]) {
      const a = await timed(run);
      assert.deepEqual([a.decision, a.rule ?? null], wanted);
      assert.ok(a.ms < ANSWER_MS, `${a.ms} ms`);
    }
  });

  test('many slow patterns share one limit', async () => {
    const slow = Array.from({ length: 60 }, (_, i) => rule({ id: `slow-${i}`, kind: 'content', action: 'warn', pattern: SLOW }));
    const a = await timed(() => write(project(slow), 'src/new.js', 'x'.repeat(50_000)));
    assert.equal(a.decision, 'none');
    assert.ok(a.ms < ANSWER_MS, `${a.ms} ms`);
  });

  test('a broken file does not hide which built-in rule stopped a command', async () => {
    assert.equal((await shell(project('{'), 'rm -rf build')).rule, 'rm-recursive-force');
  });

  test('a block still comes before a question a person could answer yes to', async () => {
    const root = project([GENERATED, rule({ id: 'no-ci', paths: ['.github/**'] })], { config: { enforcement: 'warn' } });
    assert.equal((await shell(root, 'rm -rf generated')).rule, 'rule:no-generated');
    assert.equal((await shell(root, 'rm -rf build')).decision, 'ask');
    assert.equal((await write(root, '.github/workflows/ci.yml')).rule, 'rule:no-ci');
  });

  test('a block rule that runs out of time blocks, and a warn rule says it could not check', () => {
    const spent = patternClock(0);
    assert.equal(matchesAny(['src/**'], ['src/a'], spent), null);
    assert.equal(matchWrite(GENERATED, { names: ['generated/a'] }, spent), 'timeout');
  });
});

describe('bounds: a file above one counts as broken', () => {
  const problems = (rules) => rulesProblems({ schema: 'rules.v1', rules }).join('\n');
  const many = (count, glob) => Array.from({ length: Math.ceil(count / 50) }, (_, i) => rule({ id: `g-${i}`, paths: Array.from({ length: Math.min(50, count - i * 50) }, () => glob) }));

  test('the number of globs, their length one by one and together, the rules and the pattern', () => {
    // The guide states these numbers, and the time a call takes was measured with them.
    assert.deepEqual([MAX_GLOBS, MAX_GLOB_CHARS, MAX_RULES_BYTES], [500, 16_384, 131_072]);
    assert.equal(problems(many(MAX_GLOBS, 'a/**')), '');
    assert.match(problems(many(MAX_GLOBS + 1, 'a/**')), /globs/);
    assert.match(problems(many(MAX_GLOB_CHARS / 128 + 1, 'a'.repeat(128))), /characters/);
    assert.match(problems([rule({ paths: ['a'.repeat(201)] })]), /200/);
    assert.match(problems([rule({ kind: 'command', pattern: 'a'.repeat(1001) })]), /1000/);
    assert.match(problems(Array.from({ length: 201 }, (_, i) => rule({ id: `r-${i}`, paths: ['a'] }))), /200/);
  });

  test('a glob that can match no file of the project is refused with the reason', () => {
    for (const [glob, why] of [['~/.claude/**', /home folder/], ['~', /home folder/], ['$HOME/x', /home folder/], ['~user/x', /home folder[\s\S]*"\*\*\/~user\/x"/], ['%USERPROFILE%/x', /home folder/], ['${HOME}/x', /home folder/], ['$env:USERPROFILE/x', /home folder/], ['/etc/hosts', /not relative/], ['src//a', /no name; write "src\/a"/], ['src/./a', /no name; write "src\/a"/]]) assert.match(problems([{ ...GENERATED, paths: [glob] }]), why, glob);
    for (const glob of ['**/~draft/**', 'routes/$postId.tsx', '%name%.txt', 'src/~user/x', '$HOMEPAGE/**', '**/*~', '.claude/**']) assert.equal(problems([{ ...GENERATED, paths: [glob] }]), '', glob);
  });

  test('the size of the file, and the gate denies on it', async () => {
    const root = project(`${text([GENERATED])}${' '.repeat(MAX_RULES_BYTES)}`);
    assert.equal(readRulesFile(path.join(root, '.emberdoor', 'rules.json')).state, 'unreadable');
    const a = await shell(root, 'npm test');
    assert.equal(a.decision, 'deny');
    assert.match(a.reason, /larger than/);
  });

  test('files that are not read in time count as broken, never as absent', () => {
    const root = project([GENERATED]);
    assert.equal(rulesInForce([{ file: path.join(root, '.emberdoor', 'rules.json'), home: root }], undefined, patternClock(0)).broken.length, 1);
  });

  test('a denial repeats a little of a broken file, not all of it', async () => {
    const root = project(JSON.stringify({ schema: 'rules.v1', rules: [], ['x'.repeat(64_000)]: 1 }));
    const a = await shell(root, 'npm test');
    assert.equal(a.decision, 'deny');
    assert.match(a.reason, /unexpected property/);
    assert.ok(a.reason.length < 2000, `${a.reason.length} characters`);
  });
});

describe('"except" releases a file only when every name it has is outside the rule', () => {
  const OPEN = { paths: ['src/**'], except: ['src/open/**'] };

  test('a link inside the exception does not lead out of it', links, async () => {
    for (const over of [OPEN, { ...OPEN, kind: 'content', pattern: 'x' }, { kind: 'mode', mode: 'review', except: OPEN.except }]) {
      const root = project(text([rule({ ...over })], over.mode && { mode: 'review' }));
      fs.mkdirSync(path.join(root, 'src', 'open'), { recursive: true });
      fs.mkdirSync(path.join(root, 'src', 'core'));
      fs.symlinkSync(path.join('..', 'core'), path.join(root, 'src', 'open', 'l'));
      assert.equal((await write(root, 'src/open/l/a.js', 'x')).rule, 'rule:r', over.kind);
      assert.equal((await shell(root, 'echo x > src/open/l/a.js')).rule, 'rule:r', over.kind);
      assert.equal((await write(root, 'src/open/a.js', 'x')).decision, 'none', over.kind);
    }
  });

  test('a link inside the exception that leaves the project is not released', links, async () => {
    const root = project([rule(OPEN)]);
    const elsewhere = project(null);
    fs.mkdirSync(path.join(root, 'src', 'open'), { recursive: true });
    fs.symlinkSync(elsewhere, path.join(root, 'src', 'open', 'l'));
    assert.equal((await write(root, 'src/open/l/a.js', 'x')).rule, 'rule:r');
  });

  test('globs are read from the folder of their own file, wherever the session stands', async () => {
    const root = project([rule({ paths: ['sub/src/**'], except: ['src/open/**', 'sub/src/free/**'] })]);
    const sub = path.join(root, 'sub');
    put(sub, text([rule({ id: 'inner', paths: ['src/inner/**'] })]));
    const from = async (cwd, file) => (await tool(cwd, 'Write', { file_path: path.join(root, file), content: 'x' }, root));
    for (const cwd of [root, sub]) assert.equal((await from(cwd, 'sub/src/open/a.js')).rule, 'rule:r', cwd);
    for (const cwd of [root, sub]) assert.equal((await from(cwd, 'sub/src/free/a.js')).decision, 'none', cwd);
    assert.equal((await from(sub, 'sub/src/free/../inner/a.js')).decision, 'deny');
    assert.equal((await shell(root, 'echo x > src/open/a.js', { cwd: sub })).rule, 'rule:r');
  });
});

describe('nested folders: a rule is never lost', () => {
  const nested = (outer, inner, opts) => {
    const root = project(outer, opts);
    const sub = path.join(root, 'sub');
    fs.mkdirSync(path.join(sub, '.emberdoor'), { recursive: true });
    if (inner !== null) put(sub, inner);
    return { root, sub };
  };

  test('a broken file denies, in the inner folder and in the outer one', async () => {
    for (const { root, sub } of [nested([GENERATED], '{'), nested('{', text([]))]) {
      const a = await shell(root, 'npm test', { cwd: sub });
      assert.equal(a.decision, 'deny');
      assert.match(a.reason, /cannot be applied[\s\S]*not valid JSON/);
      assert.equal((await tool(sub, 'Write', { file_path: path.join(sub, 'a.js'), content: 'x' }, root)).decision, 'deny');
    }
  });

  test('an override for a rule counts only when every governing folder has it', async () => {
    const { root, sub } = nested([GENERATED], null);
    const entry = JSON.stringify({ overrides: [overrideFor('rule:no-generated')] });
    const go = async () => (await shell(root, 'echo x > ../generated/a.ts', { cwd: sub })).decision;
    fs.writeFileSync(path.join(sub, '.emberdoor', 'overrides.json'), entry);
    assert.equal(await go(), 'deny');
    fs.writeFileSync(path.join(root, '.emberdoor', 'overrides.json'), entry);
    assert.equal(await go(), 'none');
  });

  test('a command that writes more files than can be listed is asked', async () => {
    const root = project([GENERATED], { overrides: [overrideFor('protected-path')] });
    for (let i = 0; i < 300; i += 1) fs.mkdirSync(path.join(root, 'many', `d${i}`), { recursive: true });
    const a = await shell(root, 'cp notes.txt many/*/*/a.txt');
    assert.equal(a.decision, 'ask');
    assert.match(a.reason, /more write targets[\s\S]*than the gate can check/);
  });
});

describe('what a rule compares', () => {
  test('text taken out counts only for the tool that takes it out', async () => {
    const root = project([rule({ kind: 'content', pattern: 'console\\.log' })]);
    const edits = [{ old_string: 'console.log(1)', new_string: '' }];
    assert.equal((await tool(root, 'Write', { file_path: path.join(root, 'src/new.js'), content: 'console.log(1)', edits })).rule, 'rule:r');
    assert.equal((await tool(root, 'Write', { file_path: path.join(root, 'src/new.js'), content: 'console.log(1)', old_string: 'console.log(1)' })).rule, 'rule:r');
  });

  test('a pattern the engine gives up on is not one that ran out of time, and it could not be checked either', () => {
    const [pattern, long] = ['(a|b)*c', 'ab'.repeat(4_000_000)];
    assert.equal(countMatches({ pattern }, long, patternClock()), GAVE_UP);
    assert.equal(countMatches({ pattern }, long, patternClock(0)), null, 'no time left: the engine never ran');
    const content = rule({ kind: 'content', pattern });
    assert.equal(matchWrite(content, { names: [], added: long }), GAVE_UP);
    assert.deepEqual([outcomeOf(content, GAVE_UP), outcomeOf({ ...content, action: 'warn' }, GAVE_UP)], ['block', 'report']);
    const [seen] = checkRules({ state: 'ok', rules: [{ ...content, examples: { stops: [long] } }], problems: [], mode: null }, undefined, patternClock()).findings;
    assert.deepEqual([seen.kind, /stopped with an error/.test(seen.message), /time/.test(seen.message)], ['pattern-gives-up', true, false]);
  });
});

describe('the commands', () => {
  const examples = { stops: Array.from({ length: 10 }, () => 'x'.repeat(800)) };
  const SLOW_RULES = Array.from({ length: 12 }, (_, i) => rule({ id: `slow-${i}`, kind: 'content', pattern: SLOW, examples }));

  test('check and doctor have one time limit for everything, and exceeding it is could-not-measure', () => {
    const root = project(SLOW_RULES);
    for (const [args, says] of [[['rules', 'check'], /could-not-measure[\s\S]*time/], [['doctor'], /CNM[\s\S]*own rules/]]) {
      const started = performance.now();
      const r = cli(root, ...args);
      const took = Math.round(performance.now() - started);
      const said = `${args.join(' ')}: status ${r.status}, signal ${r.signal}, ${took} ms\n${r.stdout.slice(0, 2000)}\n${r.stderr.slice(0, 1000)}`;
      assert.match(r.stdout, says, said);
      if (args[0] === 'rules') assert.equal(r.status, 2, said);
      assert.doesNotMatch(r.stdout, /stopped with an error/, said);
      assert.ok(took < 20_000, said);
    }
    const seen = checkRules({ state: 'ok', rules: SLOW_RULES, problems: [], mode: null }, undefined, patternClock(0));
    assert.deepEqual([seen.code, seen.status], [2, 'could-not-measure']);
  });

  test('the last part of a millisecond is no time: what is not run then is no finding', (t) => {
    let now = 0;
    t.mock.method(performance, 'now', () => now);
    const clock = patternClock(5000);
    now = 4999.6; // where a pattern stopped by the last whole millisecond can leave the clock
    assert.equal(clock.left(), 0);
    const seen = checkRules({ state: 'ok', rules: SLOW_RULES, problems: [], mode: null }, undefined, clock);
    assert.deepEqual([seen.code, seen.findings], [2, []]);
  });

  test('gates report --rules on a file that cannot be read exits 2 and says so', () => {
    const root = project([GENERATED]);
    fs.mkdirSync(path.join(root, '.emberdoor', 'metrics'), { recursive: true });
    fs.writeFileSync(path.join(root, '.emberdoor', 'metrics', 'events.jsonl'), '{"kind":"gate_blocked","gate":"rule:no-generated"}\n');
    assert.equal(cli(root, 'gates', 'report', '--rules').status, 0);
    put(root, '{');
    for (const flags of [[], ['--json']]) {
      const r = cli(root, 'gates', 'report', '--rules', ...flags);
      assert.equal(r.status, 2);
      assert.match(r.stdout, /could-not-measure/);
      assert.doesNotMatch(r.stdout, /no longer in the file/);
    }
  });

  test('emberdoor security says when config.json cannot be read, and only then', () => {
    const root = project(null, { config: { enforcement: 'gate' } });
    assert.doesNotMatch(cli(root, 'security').stdout, /WARNING/);
    fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), '{ "enforcement": "warn", }');
    const r = cli(root, 'security');
    assert.equal(r.status, 0);
    assert.match(r.stdout, /WARNING +config\.json is there and cannot be read as JSON/);
    assert.ok(r.stdout.trimEnd().split('\n').length <= 24);
  });

  test('a mode that no rule has is noted, and list prints the reason of a rule', () => {
    const review = rule({ id: 'review-only', kind: 'mode', mode: 'review', examples: { stops: ['a'], passes: ['b'] }, except: ['b'] });
    const r = cli(project(text([review], { mode: 'reveiw' })), 'rules', 'check');
    assert.equal(r.status, 0);
    assert.match(r.stdout, /note: .*"reveiw"/);
    assert.match(cli(project([GENERATED]), 'rules', 'list').stdout, /Because\./);
  });
});
