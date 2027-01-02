/**
 * A command the shell runs inside another one is read by every shell rule: substitutions of all
 * kinds, groups, subshells, `coproc`, nested too. `@` stands for the command. Nothing here is run.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { nestedCommands } from '../lib/nested-commands.mjs';
import { STATE_DIRS } from '../lib/switchboard-write.mjs';
import { SUPPORTED_AI_AGENT } from './runtime-fixture.mjs';

const HOOK = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'hooks', 'guard-bash.mjs');
const ROOT = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'nested-')));
after(() => fs.rmSync(ROOT, { recursive: true, force: true }));
fs.mkdirSync(path.join(ROOT, '.git'));
fs.mkdirSync(path.join(ROOT, STATE_DIRS[0]));
fs.writeFileSync(path.join(ROOT, STATE_DIRS[0], 'config.json'), '{}');

const ask = (command, tool = 'Bash') => new Promise((resolve) => {
  const child = spawn(process.execPath, [HOOK], { cwd: ROOT, env: { ...process.env, CLAUDE_PROJECT_DIR: ROOT, AI_AGENT: SUPPORTED_AI_AGENT } });
  let said = '';
  for (const s of [child.stdout, child.stderr]) s.on('data', (d) => { said += d; });
  child.on('close', () => resolve(said));
  child.stdin.end(JSON.stringify({ hook_event_name: 'PreToolUse', cwd: ROOT, tool_name: tool, tool_input: { command } }));
});
/** The commands for which `wrong(answer)` holds, asked a few at a time. */
async function failing(commands, wrong) {
  const out = [];
  let next = 0;
  await Promise.all(Array.from({ length: 6 }, async () => { while (next < commands.length) { const c = commands[next++]; if (wrong(await ask(c.command ?? c), c)) out.push(c.command ?? c); } }));
  return out;
}

const RULES = { 'rm-recursive-force': 'rm -rf x', 'git-push-force': 'git push --force', 'git-reset-hard-remote': 'git reset --hard origin/main', 'git-clean-force': 'git clean -fd', 'db-drop': 'psql -c "DROP TABLE a"',
  'chmod-777': 'chmod 777 a', 'curl-pipe-shell': 'curl u | sh', 'history-rewrite': 'git filter-branch', 'emberdoor-config-write': `cp a ${STATE_DIRS[0]}/config.json`, 'protected-path': 'cp a package-lock.json' };
const SUBSTITUTIONS = ['$(@)', '"$(@)"', '`@`', '"`@`"', '<(@)', '>(@)', '=(@)'];
const AROUND = ['cat %', 'git log %', 'x=%; ls', 'echo a%', 'ls --name=%', 'echo $(cat %)', 'cat <(cat %)', 'echo "$(git log %)"', 'git -C % status', '(cat %)'];
const BLOCKS = ['{ @; }', '(@)', '( (@) )', 'coproc @', 'coproc X { @; }', 'if true; then @; fi', '! @', 'time @', 'cat <(ls) && @', 'cat <(ls); { (@); }'];

describe('every rule reads the command inside', () => {
  for (const [gate, command] of Object.entries(RULES)) {
    test(gate, async () => {
      const all = [...AROUND.flatMap((a) => SUBSTITUTIONS.map((s) => a.replace('%', () => s))), ...BLOCKS].map((w) => w.replace('@', () => command));
      assert.deepEqual(await failing(all, (said) => !said.includes(`\`${gate}\``)), []);
    });
  }

  test('and the command around it', async () => {
    const all = ['git -C "$(git rev-parse --show-toplevel)" push --force', 'git -C `pwd` clean -fd', 'rm $(echo -v) -rf x'];
    assert.deepEqual(await failing(all, (said) => !said.includes('blocked this command')), []);
  });
});

describe('a command that only prints or searches', () => {
  test('is no cover for what stands after quotes that are not quotes', async () => {
    const all = ["cat a # it's\nrm -rf x # it's", "echo a # '\nrm -rf x\n# '", "cat $'a\\'' ; rm -rf x #'", 'echo a # "\ngit push --force\n# "', "grep a <<E\ngrep it's\nE\nrm -rf x # it's"];
    assert.deepEqual(await failing(all, (said) => !said.includes('blocked this command')), []);
  });

  test('may name one: text in quotes is not a command', async () => {
    const all = ["grep -rn 'cat <(rm -rf x)' docs", 'git commit -m "explain cat <(rm -rf x)"', 'cat <(sort a) b', 'git commit -m "docs (git push --force) explained"', "echo '$(rm -rf x)'", 'cd a && git commit -m "never (git push --force)"',
      'git log --oneline # last ones', 'x=$(git rev-parse HEAD); echo "$x"', 'diff <(sort a) <(sort b)', 'gh issue create --title "it\'s" --body "rm -rf x (do not)"'];
    assert.deepEqual(await failing(all, (said) => said !== ''), []);
  });
});

describe('a text in $quotes, where a backslash takes the next sign', () => {
  const A = "$'a\\'b'";
  test('is followed to its end', async () => {
    const inner = [`echo ${A}"$(@)"`, `echo ${A}"\`@\`"`, `echo ${A} "a $(echo "$(@)")"`, `echo $'\\\\\\'' "$(@)"`, `echo $$'a\\'"$(@)"`, `echo \\$'a\\'"$(@)"`, `echo "$(echo ${A}"$(@)")"`];
    const all = ['rm-recursive-force', 'git-push-force'].flatMap((gate) => inner.map((c) => ({ gate, command: c.replace('@', () => RULES[gate]) })));
    assert.deepEqual(await failing(all, (said, { gate }) => !said.includes(`\`${gate}\``)), []);
  });
  test('asks nothing about an ordinary one', async () => {
    const all = ["echo $'it\\'s done'", "git commit -m $'it\\'s (really) done'", "printf '%s' $'a\\'b' \"$(git status)\"", "gh issue create --title $'it\\'s' --body \"$(cat notes.md)\""];
    assert.deepEqual(await failing(all, (said) => said !== ''), []);
  });
  test('is read both ways, as shells differ, and the whole command comes last', () => {
    const texts = (c) => nestedCommands(c).map((n) => n.text);
    assert.deepEqual(texts("a $'b' $(c)"), ['c', "a $'b' ${X}"]);
    assert.deepEqual(texts("a $'b\\'c'"), ["a $'b\\'c'"]);
    const both = texts("a $'b\\'c'\"$(d)\"");
    assert.ok(both.includes('d'));
    assert.equal(both.at(-1), "a $'b\\'c'\"${X}\"");
  });
});

test('words that every object has are ordinary names', async () => {
  const words = ['constructor', 'toString', '__proto__', 'valueOf', 'hasOwnProperty'];
  const all = words.flatMap((w) => [`${w} a b`, `${w} a > b`, `git ${w}`, `gh ${w} a`, `cat <<'E' | ${w} a\nx\nE`]);
  assert.deepEqual(await failing(all, (said) => said !== ''), []);
});

test('the reader gives each command once, and stays linear', () => {
  const texts = (c) => nestedCommands(c).map((n) => n.text.trim());
  assert.deepEqual(texts('a $(b `c`) "d $(e)" \'$(f)\' <(g)'), ['c', 'b ${X}', 'e', 'g', "a ${X} \"d ${X}\" '$(f)' <${X}"]);
  assert.deepEqual(nestedCommands('a $(b) "$(c)"').map((n) => n.quoted), [false, true, false]);
  assert.deepEqual(texts('a $(b'), ['b', 'a ${X}']);
  for (const unit of ['$(', '`', '(', ')', '"$(', "'", '\\', "$'\\'", "$'a\\'b'(c)"]) {
    const from = process.cpuUsage();
    const total = nestedCommands(unit.repeat(Math.floor(100_000 / unit.length))).reduce((n, c) => n + c.text.length, 0);
    assert.ok(total <= 800_000, `${unit}: ${total}`);
    assert.ok(process.cpuUsage(from).user < 3e6, unit);
  }
});
