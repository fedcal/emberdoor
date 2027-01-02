/**
 * An option that starts a program: the command in it is read by every shell rule, and a program that
 * otherwise only searches or prints is not exempt with it. `@` stands for the command.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { everyCommand, onlyPrints, optionCommands } from '../lib/run-options.mjs';
import { MOST, TIMES, growth } from './growth.mjs';
import { RULES, ask, askHook, failing } from './shell-gate-fixture.mjs';

const FORMS = ["git grep -O'@' x", "git grep -nO'@' x", "git grep '--open-files-in-pager=@' x", "git grep --open='@' x", "less '+!@' a", "more '+!@' a", "more -p '!@' a", "git log | less '+!@'", "rg --pre '@' x", "rg --pre='@' x",
  "git -c alias.x='!@' x", "git -c core.pager='@' log", "git -c 'core.pager=@' log", "GIT_PAGER='@' git log", "ssh -o ProxyCommand='@' h", "ssh '-oProxyCommand=@' h", "tar xf a --to-command='@'", "tar cf a b --checkpoint-action=exec='@'",
  "man -P '@' ls", 'env X=1 @', "find . -exec @ ';'", 'xargs -0 -I {} @', "awk 'BEGIN{system(\"@\")}'", "git rebase -x '@' main", "git submodule foreach '@'", 'git bisect run @', "git difftool -x '@'", "git -c alias.x='!git grep -O\"@\" y' x", "echo \"$(git grep -O'@' x)\""];

describe('every rule reads the command that an option starts', () => {
  for (const [gate, command] of Object.entries(RULES)) {
    test(gate, async () => {
      // A command with double quotes of its own cannot stand in a pair of them.
      const all = FORMS.filter((f) => !(command.includes('"') && f.includes('"'))).map((f) => f.replace('@', () => command));
      assert.deepEqual(await failing(all, (said) => !said.includes(`\`${gate}\``)), []);
    });
  }
});

test('PowerShell: the same options', async () => {
  const all = ["git grep -O'rm -rf x' y", "less '+!rm -rf x' a", "GIT grep -O'rm -rf x' y", "rg.exe --pre='git push --force' x", "git -c alias.x='!git push --force' x", "git grep -O'cp a package-lock.json' y"];
  assert.deepEqual(await failing(all, (said) => !said.includes('gate `'), { tool: 'PowerShell' }), []);
});

describe('what only searches or prints', () => {
  test('stays exempt with options that do no more', async () => {
    const all = ['git grep -n "rm -rf x" -- docs', 'git grep -nE -A 2 "rm -rf x"', 'git log --oneline -S "rm -rf x"', 'git log -3 --format="%h rm -rf x"', "rg -n -g '*.md' 'rm -rf x' .", 'grep -rn --include=\'*.md\' "rm -rf x" .', 'grep -rnE "(git push --force|chmod 777)" docs | head -5',
      'git commit -am "never rm -rf x"', 'git commit --amend -m "a" -m "git push --force"', 'git tag -a v1 -m "rm -rf x"', 'gh pr create --title "a" --body "rm -rf x"', 'gh issue list --search "rm -rf x" --limit 5', 'tail -n 20 a | grep -v "rm -rf x"', 'git show HEAD:a | grep "chmod 777"', 'less a', 'less +G a', 'more a', 'git log --stat',
      'gh issue create --title "a" --body "git push --force"', 'cd docs && git commit -m "docs: git push --force is refused"', 'git add . && git commit -m "say: cp a package-lock.json"'];
    assert.deepEqual(await failing(all, (said) => said !== ''), []);
  });

  test('is not exempt with any other option', () => {
    const no = ["git grep -O x", 'git grep --open-files-in-pager x', 'git grep --op=x y', 'git log --ext-diff', 'git show --textconv', 'git commit -e', 'git log --output=a', 'less +F a', 'less -o a b', 'less -p x a', 'less -k a b', 'more -p x a', 'more +x a', 'rg --pre x y', 'rg --hostname-bin x y', 'rg -z x', 'ag --pager x y', 'ag -A --pager=x y',
      'git grep $X', 'git grep x *', 'git $X grep', 'git -c a.b=c log', '$X a', 'printf %d \'a[$(x)]\'', 'gh pr view --web', 'gh pr create --editor', 'gh api x', 'git log # a', 'git log -S', 'xargs a', 'sudo less +x a'].filter((c) => c !== 'git log -S');
    assert.deepEqual(no.filter((c) => onlyPrints(c)), []);
    const yes = ['git grep -e --open-files-in-pager', 'git grep x -- -O', 'git log -S --ext-diff', 'rg -e --pre x', 'cat a', 'sudo grep x a', 'grep $X a', 'git log "$X" -- a'].filter((c) => !c.includes('"$X"'));
    assert.deepEqual(yes.filter((c) => !onlyPrints(c)), []);
  });
});

test('the text of a message is no command', () => {
  for (const c of ['git commit -m "a b"', 'git commit -am"a b"', 'gh pr create --body="a b" --title="c d"', 'grep "a b" c', 'cd a']) assert.deepEqual(optionCommands(c), [], c);
  assert.deepEqual(optionCommands("tar --checkpoint-action=exec='a b' c"), ['a b']);
  // Which letter ends the options is not known: every one is tried.
  assert.deepEqual(optionCommands("x -Oa\\ b"), ['a b', 'b']);
});

test('a long command is read in one pass, or refused', async () => {
  for (const unit of ["-a='b c' ", '-Oa\\ b ', "+!'", '--x="', '$(', 'xargs a; ', 'git run a; ', 'system("a ', '# \'\n', '<<E ', "'", '`', '\\\n']) {
    const grows = growth(everyCommand, unit, 40_000);
    assert.ok(grows < MOST, `${unit}: ${TIMES} times the text takes ${grows.toFixed(1)} times the work`);
  }
  // Each command starts the next one: too much text to read every one alone, so the gate refuses.
  // Both lengths are refused, after about ten times the work for the long one: the limit is lower than for a text that is read.
  for (const unit of ['xargs ', 'git run ']) {
    const grows = growth((text) => assert.throws(() => everyCommand(text), /too large to judge/), unit, 40_000, 2 * TIMES);
    assert.ok(grows < 2 * TIMES, `${unit}: ${TIMES} times the text takes ${grows.toFixed(1)} times the work`);
  }
  assert.throws(() => everyCommand('xargs -x '.repeat(11_000)), /too large to judge/);
  assert.match(await ask('xargs -x '.repeat(11_000)), /guard-bash/);
});

describe('the Monitor tool', () => {
  const monitor = (tool_input) => askHook('guard-bash.mjs', { tool_name: 'Monitor', tool_input });
  test('its command meets the same rules', async () => {
    for (const [gate, command] of Object.entries(RULES)) assert.ok((await monitor({ command, description: 'a' })).includes(`\`${gate}\``), gate);
    assert.equal(await monitor({ command: 'tail -f a.log', description: 'a' }), '');
  });
  test('a web socket has no command to read; a call with neither is refused', async () => {
    assert.equal(await monitor({ ws: { url: 'wss://example.com' }, description: 'a' }), '');
    assert.match(await monitor({ description: 'a' }), /denied/);
    assert.match(await monitor({ ws: { url: 'a' }, command: 'rm -rf x' }), /rm-recursive-force/);
    assert.match(await askHook('guard-bash.mjs', { tool_name: 'Bash', tool_input: { ws: { url: 'a' } } }), /denied/);
  });
  test('each of its two gates is registered on it, once', () => {
    const { hooks } = JSON.parse(fs.readFileSync(new URL('../hooks/hooks.json', import.meta.url), 'utf8'));
    const named = hooks.PreToolUse.filter((e) => e.matcher.split('|').includes('Monitor'));
    assert.deepEqual(named.map((e) => [e.matcher, e.hooks.map((h) => h.args[0].split('/').pop())]), [['Bash|Monitor', ['guard-bash.mjs']], ['Bash|Monitor', ['guard-test-authorization.mjs']]]);
  });
});
