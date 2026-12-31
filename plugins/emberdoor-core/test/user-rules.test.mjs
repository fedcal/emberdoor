/**
 * M98: a project's own rules, enforced. The gate half spawns the real hooks and reads the wire;
 * the file half and the matcher are tested directly.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeRoot, overrideFor, runHook, runShell, runWrite, outcome, metricEvents, SECRET_FIXTURES, GUARD_WRITE } from './shell-corpus.mjs';
import { rulesProblems, readRulesFile, countMatches, patternClock, matchWrite, matchCommand, exampleFailures, PATTERN_LIMIT_MS, globMatches } from '../lib/user-rules.mjs';
import { globMatch } from '../lib/write-rules.mjs';
import { EXAMPLE, checkRules, countRuleEvents } from '../lib/user-rules-cli.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'emberdoor.mjs');
const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });

const rule = (over) => ({ id: 'r', kind: 'path', action: 'block', message: 'Say it so.', reason: 'Because.', ...over });
const GENERATED = rule({ id: 'no-generated', paths: ['generated/**'], message: 'Files under generated/ are written by the build.' });
const PUBLISH = rule({ id: 'no-publish', kind: 'command', pattern: '\\bnpm\\s+publish\\b' });
const CONSOLE = rule({ id: 'no-console', kind: 'content', paths: ['src/**'], pattern: 'console\\.log\\(' });
const REVIEW = rule({ id: 'review-only', kind: 'mode', mode: 'review', except: ['docs/reviews/**'] });
const SLOW = '(x+x+)+y';

/** A project whose rules file holds `rules` (or, for a string, exactly that text). */
function project(rules, { mode, ...opts } = {}) {
  const root = makeRoot(opts);
  roots.push(root);
  const text = typeof rules === 'string' ? rules : JSON.stringify({ schema: 'rules.v1', ...(mode && { mode }), rules });
  fs.writeFileSync(path.join(root, '.emberdoor', 'rules.json'), text);
  return root;
}
const shell = async (root, command, opts) => outcome(await runShell(root, command, opts));
const write = async (root, file, content) => outcome(await runWrite(root, file, content));
const tool = async (root, tool_name, tool_input) => outcome(await runHook(GUARD_WRITE, { cwd: root, hook_event_name: 'PreToolUse', tool_name, tool_input }, root));
const noteOf = (result) => result?.hookSpecificOutput?.additionalContext ?? '';
const cli = (root, ...args) => spawnSync(process.execPath, [CLI, ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, EMBERDOOR_PROJECT_DIR: root, HOME: root, USERPROFILE: root } });

describe('rules.v1: what makes a file impossible to apply', () => {
  const problems = (rules) => rulesProblems({ schema: 'rules.v1', rules }).join('\n');

  test('one valid rule of each kind is accepted, and each kind without its field is not', () => {
    assert.equal(problems([GENERATED, PUBLISH, CONSOLE, REVIEW]), '');
    for (const [kind, field] of [['path', 'paths'], ['command', 'pattern'], ['content', 'pattern'], ['mode', 'mode']]) {
      assert.match(problems([rule({ kind })]), new RegExp(`kind "${kind}" needs "${field}"`));
    }
  });

  test('there is no way to write a rule that allows', () => {
    assert.match(problems([{ ...GENERATED, action: 'allow' }]), /must be one of/);
    assert.match(problems([{ ...GENERATED, allow: true }]), /unexpected property "allow"/);
  });

  test('a glob that can never match is refused, with what to write instead', () => {
    for (const [glob, says] of [['generated/', /generated\/\*\*/], ['./src/**', /relative to the project/], ['/etc/**', /relative/],
      ['src\\**', /backslash/], ['src/*.{js,ts}', /braces/], ['!src/**', /except/], ['../x', /leaves the project/]]) {
      assert.match(problems([rule({ paths: [glob] })]), says, glob);
    }
  });

  test('a field the kind does not use, a repeated id and a broken pattern are refused', () => {
    assert.match(problems([{ ...PUBLISH, paths: ['src/**'] }]), /"paths" has no effect on kind "command"/);
    assert.match(problems([GENERATED, GENERATED]), /written twice/);
    assert.match(problems([{ ...PUBLISH, pattern: '(' }]), /not a valid regular expression/);
  });

  test('a link in place of the file is not followed', { skip: process.platform === 'win32' && 'links need a privilege on Windows' }, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-m98-'));
    roots.push(dir);
    fs.writeFileSync(path.join(dir, 'real.json'), JSON.stringify({ schema: 'rules.v1', rules: [] }));
    fs.symlinkSync(path.join(dir, 'real.json'), path.join(dir, 'rules.json'));
    assert.equal(readRulesFile(path.join(dir, 'rules.json')).state, 'unreadable');
    assert.equal(readRulesFile(path.join(dir, 'none.json')).state, 'absent');
  });
});

describe('a path rule', () => {
  test('denies a Write, an Edit and every shell form of a write, and is counted by its id', async () => {
    const root = project([GENERATED]);
    fs.mkdirSync(path.join(root, 'generated'));
    fs.writeFileSync(path.join(root, 'generated', 'a.ts'), 'old\n');
    const file = path.join(root, 'generated', 'a.ts');
    const answers = [
      await write(root, 'generated/a.ts'),
      await tool(root, 'Edit', { file_path: file, old_string: 'old', new_string: 'new' }),
      ...await Promise.all(['echo x > generated/a.ts', 'cd generated && echo x > a.ts', 'cp README.md generated/b.ts', "sed -i 's/old/new/' generated/a.ts",
        'tee generated/a.ts < README.md', 'rm -r generated', 'mv generated old', 'sh -c "echo x > generated/a.ts"', 'cat > generated/a.ts <<EOF\nx\nEOF'].map((c) => shell(root, c))),
    ];
    for (const a of answers) assert.deepEqual([a.decision, a.rule], ['deny', 'rule:no-generated'], a.reason);
    assert.match(answers[0].reason, /A rule of this project \(\.emberdoor\/rules\.json\) says: Files under generated\/ are written by the build\./);
    const blocked = metricEvents(root).filter((e) => e.kind === 'gate_blocked' && e.gate === 'rule:no-generated');
    assert.equal(blocked.length, answers.length);

    const report = cli(root, 'gates', 'report', '--rules');
    assert.equal(report.status, 0, report.stderr);
    assert.match(report.stdout, new RegExp(`rule:no-generated +${answers.length} +0 +0`));
    assert.ok(!cli(root, 'gates', 'report').stdout.includes('no-generated'), 'the plain report is pasted in public and keeps to built-in ids');
  });

  test('holds in PowerShell, and for a command a skill injects', async () => {
    const root = project([GENERATED]);
    for (const c of ['Set-Content generated/a.ts x', "'x' | Out-File generated\\a.ts"]) assert.equal((await shell(root, c, { shell: 'powershell' })).rule, 'rule:no-generated', c);
    assert.equal((await shell(root, 'echo x > generated/a.ts', { event: 'PreSkillShellCommand' })).rule, 'rule:no-generated');
  });

  test('leaves alone a read, another folder and what "except" names', async () => {
    const root = project([rule({ paths: ['generated/**'], except: ['generated/README.md'] })]);
    for (const c of ['cat generated/a.ts', 'ls generated > /dev/null', 'echo x > src/generated.ts', 'echo x > generated/README.md']) {
      assert.equal((await shell(root, c)).decision, 'none', c);
    }
    assert.equal((await write(root, 'src/new.ts')).decision, 'none');
  });

  test('applies from a folder below, and under every governing directory', async () => {
    const root = project([GENERATED]);
    const sub = path.join(root, 'packages', 'app');
    fs.mkdirSync(path.join(sub, '.emberdoor'), { recursive: true });
    fs.writeFileSync(path.join(sub, '.emberdoor', 'rules.json'), JSON.stringify({ schema: 'rules.v1', rules: [] }));
    assert.equal((await shell(root, 'echo x > ../../generated/a.ts', { cwd: sub })).decision, 'deny', 'an inner empty file removes no outer rule');
  });
});

describe('command, content and mode rules', () => {
  test('a command rule stops the command, not a sentence about it', async () => {
    const root = project([PUBLISH]);
    for (const c of ['npm publish', 'cd pkg && npm  publish --tag next', 'bash -c "npm publish"', 'n\\pm publish']) assert.equal((await shell(root, c)).rule, 'rule:no-publish', c);
    for (const c of ['git commit -m "docs: how to npm publish"', 'grep -rn "npm publish" docs', 'npm pack', "cat > notes.md <<'EOF'\nnpm publish\nEOF"]) assert.equal((await shell(root, c)).decision, 'none', c);
    assert.equal((await shell(root, 'npm publish', { shell: 'powershell' })).rule, 'rule:no-publish');
    assert.equal((await shell(root, 'npm publish', { event: 'PreSkillShellCommand' })).rule, 'rule:no-publish');
  });

  test('a rule about a command that only mentions things still reaches its unquoted words', async () => {
    const root = project([rule({ id: 'no-merge', kind: 'command', pattern: '\\bgh\\s+pr\\s+merge\\b' })]);
    assert.equal((await shell(root, 'gh pr merge 12 --squash')).rule, 'rule:no-merge');
    assert.equal((await shell(root, 'gh pr comment 12 --body "do not gh pr merge yet"')).decision, 'none');
  });

  test('a content rule counts what a call adds, by tool and by shell', async () => {
    const root = project([CONSOLE]);
    const file = path.join(root, 'src', 'a.js');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'console.log(1);\n');
    const edit = (old_string, new_string) => tool(root, 'Edit', { file_path: file, old_string, new_string });
    assert.equal((await write(root, 'src/b.js', 'console.log(1)\n')).rule, 'rule:no-console');
    assert.equal((await edit('1', 'x); console.log(2')).rule, 'rule:no-console');
    assert.notEqual((await edit('console.log(1);', 'console.log(2);')).rule, 'rule:no-console', 'an old line that is only touched is not one more');
    assert.equal((await shell(root, "echo 'console.log(1)' >> src/a.js")).rule, 'rule:no-console');
    assert.equal((await write(root, 'docs/b.js', 'console.log(1)\n')).decision, 'none');
  });

  test('a mode rule stops every file write while its mode is on, and none while it is off', async () => {
    const on = project([REVIEW], { mode: 'review' });
    const off = project([REVIEW]);
    assert.equal((await write(on, 'src/new.js')).rule, 'rule:review-only');
    assert.equal((await shell(on, 'echo x > src/new.js')).rule, 'rule:review-only');
    assert.equal((await shell(on, 'echo x > "$OUT"')).rule, 'rule:review-only', 'a target known only at run time is a write');
    assert.equal((await write(on, 'docs/reviews/one.md')).decision, 'none');
    assert.equal((await shell(on, 'npm test 2>/dev/null | head')).decision, 'none');
    assert.equal((await write(off, 'src/new.js')).decision, 'none');
  });

  test('an expired rule does not apply, and the check says so', async () => {
    const root = project([{ ...GENERATED, expires: '2020-01-01' }]);
    assert.equal((await write(root, 'generated/a.ts')).decision, 'none');
    const r = cli(root, 'rules', 'check');
    assert.equal(r.status, 1);
    assert.match(r.stdout, /rule-expired/);
  });
});

describe('a rule only restricts: no built-in gate is loosened', () => {
  const WARN = [{ ...GENERATED, id: 'w-path', action: 'warn', paths: ['**'] }, { ...PUBLISH, id: 'w-cmd', action: 'warn', pattern: '.' }];

  test('a warn rule adds its note only when every built-in check had nothing to say', async () => {
    const root = project(WARN);
    assert.equal((await shell(root, 'rm -rf build')).rule, 'rm-recursive-force');
    assert.equal((await shell(root, 'echo x > .github/workflows/ci.yml')).rule, 'protected-path');
    assert.equal((await write(root, '.github/workflows/ci.yml')).rule, 'protected-path');
    assert.equal((await write(root, '.emberdoor/overrides.json', '{}')).decision, 'ask');
    assert.equal((await write(root, 'src/k.js', SECRET_FIXTURES['aws-access-key'])).rule, 'secret');
    const run = await runShell(root, 'npm test');
    assert.equal(run.hookSpecificOutput.permissionDecision, undefined, 'the call runs');
    assert.match(noteOf(run), /rule:w-cmd[\s\S]*Say it so\./);
    assert.ok(metricEvents(root).some((e) => e.kind === 'gate_warned' && e.gate === 'rule:w-cmd'));
  });

  test('a block rule outranks a question a person could answer yes to', async () => {
    const root = project([rule({ id: 'no-ci', paths: ['.github/**'] })]);
    assert.equal((await write(root, '.github/workflows/ci.yml')).rule, 'rule:no-ci');
    assert.equal((await shell(root, 'echo x > .github/workflows/ci.yml')).rule, 'rule:no-ci');
  });

  test('a block after a warn in the file still blocks', async () => {
    assert.equal((await write(project([...WARN, GENERATED]), 'generated/a.ts')).rule, 'rule:no-generated');
  });

  test('"warn" does not soften a rule; "off" and an active override release it, an expired one does not', async () => {
    const at = async (opts) => (await write(project([GENERATED], opts), 'generated/a.ts')).decision;
    assert.equal(await at({ config: { enforcement: 'warn' } }), 'deny');
    assert.equal(await at({ config: { enforcement: 'off' } }), 'none');
    assert.equal(await at({ overrides: [overrideFor('rule:no-generated')] }), 'none');
    assert.equal(await at({ overrides: [overrideFor('rule:no-generated', '2020-01-01')] }), 'deny');
  });

  test('an agent cannot take a rule away: a change to the rules file is asked, or denied from the shell', async () => {
    const root = project([GENERATED]);
    assert.equal((await write(root, '.emberdoor/rules.json', '{}')).decision, 'ask');
    for (const c of ['rm .emberdoor/rules.json', 'echo {} > .emberdoor/rules.json', 'cd .emberdoor && mv rules.json old.json', 'git checkout HEAD~1 -- .emberdoor/rules.json']) {
      assert.equal((await shell(root, c)).rule, 'emberdoor-config-write', c);
    }
    assert.equal((await shell(root, 'cat .emberdoor/rules.json')).decision, 'none');
  });
});

describe('a file that cannot be applied fails closed', () => {
  test('the gates deny with the parse error, also under "warn", and the correction can be proposed', async () => {
    for (const [text, says] of [['{ "schema": "rules.v1", ', /not valid JSON/], [JSON.stringify({ schema: 'rules.v1', rules: [rule({})] }), /needs "paths"/]]) {
      const root = project(text, { config: { enforcement: 'warn' } });
      for (const a of [await write(root, 'src/x.js'), await shell(root, 'npm test')]) {
        assert.equal(a.decision, 'deny');
        assert.match(a.reason, says);
        assert.match(a.reason, /\.emberdoor\/rules\.json/);
      }
      assert.equal((await write(root, '.emberdoor/rules.json', '{}')).decision, 'ask');
    }
  });

  test('with "off", and before emberdoor init, a broken file stops nothing', async () => {
    assert.equal((await write(project('{', { config: { enforcement: 'off' } }), 'src/x.js')).decision, 'none');
  });
});

describe('a pattern that takes too long', () => {
  const text = 'x'.repeat(50_000);

  test('is stopped at the limit, whatever the text', () => {
    const started = performance.now();
    assert.equal(countMatches({ pattern: SLOW }, text), null);
    assert.ok(performance.now() - started < PATTERN_LIMIT_MS * 8, 'the expression was interrupted');
    assert.equal(countMatches({ pattern: 'a' }, 'aaa', patternClock(0)), null, 'an exhausted budget is a timeout, not a zero');
  });

  test('follows the declared policy, and is reported', async () => {
    const slow = (over) => project([rule({ id: 'slow', kind: 'content', pattern: SLOW, ...over })]);
    const blocked = await write(slow({}), 'src/x.js', text);
    assert.deepEqual([blocked.decision, blocked.rule], ['deny', 'rule:slow']);
    assert.match(blocked.reason, /ran out of time/);
    for (const root of [slow({ onTimeout: 'report' }), slow({ action: 'warn' })]) {
      const r = await runWrite(root, 'src/x.js', text);
      assert.match(noteOf(r), /could not check this call/);
      assert.ok(metricEvents(root).some((e) => e.kind === 'gate_warned' && e.gate === 'rule:slow'));
    }
  });
});

describe('emberdoor rules', () => {
  test('the starting file is valid, covers the four kinds, and its examples hold', () => {
    assert.deepEqual(rulesProblems(EXAMPLE), []);
    assert.deepEqual([...new Set(EXAMPLE.rules.map((r) => r.kind))].sort(), ['command', 'content', 'mode', 'path']);
    assert.deepEqual(EXAMPLE.rules.flatMap((r) => exampleFailures(r)), []);
  });

  test('check answers 0, 1 and 2', () => {
    assert.equal(cli(project([{ ...GENERATED, examples: { stops: ['generated/a'], passes: ['src/a'] } }]), 'rules', 'check').status, 0);
    const wrong = cli(project([{ ...GENERATED, examples: { stops: ['src/a'], passes: ['generated/a'] } }]), 'rules', 'check');
    assert.equal(wrong.status, 1);
    assert.equal(wrong.stdout.match(/example-does-not-hold/g).length, 2);
    const invalid = cli(project([rule({})]), 'rules', 'check');
    assert.equal(invalid.status, 1);
    assert.match(invalid.stdout, /the gates deny every write/);
    assert.equal(cli(project('{'), 'rules', 'check').status, 2);
    const none = makeRoot(); roots.push(none);
    assert.equal(cli(none, 'rules', 'check').status, 2);
    assert.equal(cli(none, 'rules', 'nonsense').status, 1);
  });

  test('list says in words what each rule does and whether it is in force', () => {
    const r = cli(project([GENERATED, REVIEW]), 'rules', 'list');
    assert.equal(r.status, 0);
    assert.match(r.stdout, /blocks writes to generated\/\*\*\n {2}in force/);
    assert.match(r.stdout, /not in force: the mode is not set/);
  });

  test('a rule with no example is noted, and does not fail the check', () => {
    const r = checkRules({ state: 'ok', rules: [GENERATED], problems: [] });
    assert.deepEqual([r.code, r.notes.length], [0, 1]);
  });

  test('the report shows an id only when a rule of the project has it', () => {
    const line = (gate, kind = 'gate_blocked') => JSON.stringify({ kind, gate });
    const { rules, former } = countRuleEvents([line('rule:a'), line('rule:gone'), line('rule:a', 'gate_warned'), line('rm-recursive-force'), 'broken'], new Set(['a']));
    assert.deepEqual(rules, [{ id: 'rule:a', blocked: 1, warned: 1, overrideUsed: 0 }]);
    assert.equal(former, 1);
  });
});

describe('globs', () => {
  test('mean what they mean in protectedPaths', () => {
    const globs = ['src/**', '**/*.lock', '**/a/**/b.js', 'a*b?.js', '**', '*', 'src/*/x', 'x/**/y', '**.md', 'a+b/(c).js'];
    const names = ['src', 'src/a', 'src/a/x', 'yarn.lock', 'p/yarn.lock', 'a/b.js', 'q/a/b.js', 'q/a/r/s/b.js', 'aXYbZ.js', 'ab/c.js', 'x/y', 'x/1/2/y', 'xy', 'docs/a.md', 'a+b/(c).js', 'aab/c.js', ''];
    for (const g of globs) for (const n of names) assert.equal(globMatches(g, n, false), globMatch(g, n, false), `${g} on ${n}`);
    assert.equal(globMatches('SRC/**', 'src/a', true), true);
    assert.equal(globMatches('SRC/**', 'src/a', false), false);
  });

  test('take a bounded time, whatever is written', () => {
    const started = performance.now();
    for (const g of [`${'**/'.repeat(90)}x`, `${'*a'.repeat(140)}b`, `${'**a'.repeat(90)}b`]) assert.equal(globMatches(g, `${'a/'.repeat(100)}${'a'.repeat(200)}c`), false);
    assert.ok(performance.now() - started < 2000, `${performance.now() - started} ms`);
  });
});

test('matchers: a content rule with no paths speaks about every file, one with paths only about them', () => {
  const clock = patternClock();
  const added = 'console.log(1)';
  assert.equal(matchWrite({ ...CONSOLE, paths: undefined }, { names: [], added }, clock), 'hit');
  assert.equal(matchWrite(CONSOLE, { names: [], added }, clock), null);
  assert.equal(matchCommand(PUBLISH, ['echo', 'npm publish'], clock), 'hit');
});
