/** lib/starting-programs.mjs: the command behind a program that only starts it. No command here is run. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { WRAPPERS, programAt, startsAnother } from '../lib/starting-programs.mjs';
import { WRAPPERS as SAME } from '../lib/test-authorization/starters.mjs';
import { parse } from '../lib/switchboard-write.mjs';
import { ROOT, failing } from './shell-gate-fixture.mjs';

fs.writeFileSync(path.join(ROOT, 'package-lock.json'), '{}');
const at = (text) => { const { words, others } = programAt(text.split(' ').map((w) => w.replaceAll('_', ' ')), (w) => w.split('/').at(-1)); return [words, ...others.map((o) => o.words)].map((w) => w.join(' ')); };

test('there is one table', () => assert.equal(SAME, WRAPPERS));

test('the command behind options, values and other programs', () => {
  for (const [text, ...found] of [['rm a', 'rm a'], ['timeout 5 rm a', 'rm a'], ['timeout -k 5 --signal=KILL 10 rm a', 'rm a'], ['nice -n 5 rm a', 'rm a'], ['nice -n5 rm a', 'rm a'], ['/usr/bin/sudo -u b rm a', 'rm a'], ['sudo -u b -- rm a', 'rm a'],
    ['sudo -Eu b rm a', 'rm a', 'b rm a'], ['env -i X=1 rm a', 'rm a'], ['env -S rm_a b', 'rm a b'], ['env -Srm_a b', 'rm a b'], ['env -S X=1_sudo -E rm a', 'rm a', 'a'], ['then sudo nice ionice -c 3 rm a', 'rm a'], ['coproc X { rm a', 'rm a'], ['flock -w 5 l rm a', 'rm a'], ['exec -a b rm a', 'rm a'],
    ['sudo --odd b rm a', 'b rm a', 'rm a'], ['sudo --odd rm a', 'rm a', 'a'], ['sudo --odd=b rm a', 'rm a'], ['command -v rm', '-v rm'], ['sudo -l', ''], ['env', ''], ['X=1', ''], ['timeout 5', ''], ['xargs rm a', 'xargs rm a'], ['ssh b rm a', 'ssh b rm a']]) assert.deepEqual(at(text), found, text);
});

test('a folder that an option gives is told', () => {
  for (const text of ['env -C docs rm a', 'env --chdir=docs rm a', 'env -Cdocs rm a', 'sudo -D docs rm a', 'env -C docs nice rm a']) assert.equal(parse(text.split(' ')).folder, 'docs', text);
  assert.equal(parse(['rm', 'a']).folder, undefined);
});

test('thousands of them take a time that grows as the text does', () => {
  for (const unit of ['sudo -a ', 'sudo -a b ', 'nice ', 'env -S ', 'X=1 ']) assert.ok(programAt(unit.repeat(3_000).trim().split(' '), (w) => w).others.length <= 9_000, unit);
});

test('the folder counts, and so does every reading of an option that is not known', async () => {
  const asked = ['env -C docs rm ../package-lock.json', 'sudo -D docs cp a ../package-lock.json', 'env -C docs rm package-lock.json', 'sudo --odd a rm package-lock.json', 'sudo -Z rm package-lock.json', 'sudo -u a git branch -D x', 'env -i git branch -D x'];
  assert.deepEqual(await failing(asked, (said) => !/"ask"/.test(said)), []);
});

test('a literal text is read by every shell that takes its input', async () => {
  const text = "'rm package-lock.json'";
  const all = [`echo ${text} | bash -s a b`, `echo ${text} | bash -o pipefail`, `echo -n ${text} | sh -`, `printf 'ls\\nrm package-lock.json\\n' | sh`, `echo -e 'ls\\nrm package-lock.json' | bash`, `printf '%s\\n' ls ${text} | sh`, "eval 'r\\m package-lock.json'", "eval 'cp a \"$X\"; rm package-lock.json'", `cd docs && eval 'rm ../package-lock.json'`, `eval 'x=1 > "$O"'; bash -c 'rm package-lock.json > "$O"'`];
  assert.deepEqual(await failing(all, (said) => !said.includes('`protected-path`')), []);
});

test('ordinary work behind them asks nothing', async () => {
  const all = ['timeout 60 npm test', 'timeout 5 cat package-lock.json', 'nice -n 10 npm run build > out.log', 'sudo -u postgres psql -c "select 1"', 'sudo -E npm ci', 'env -i PATH="$PATH" npm test', 'env NODE_ENV=test npm test > out.log 2>&1', 'command -v rm && cat package-lock.json', 'sudo -l', 'time -p npm ci', 'caffeinate -i npm ci', 'flock -n /tmp/l npm ci',
    'sudo --odd grep a package-lock.json', 'stdbuf -oL npm test | tee out.log', 'eval "$(ssh-agent -s)"', 'eval "$CMD"', 'eval "$(direnv hook bash)"; cat package-lock.json', 'eval "echo a > $OUT"; cat package-lock.json', 'eval "cp a $X"; ls package-lock.json', 'echo "$SCRIPT" | sh; cat package-lock.json', "echo 'npm ci' | sh", "echo 'rm package-lock.json' | cat",
    "echo 'rm package-lock.json' | ssh host sh", "echo 'rm package-lock.json' | sh docs/a.sh", "printf 'a\\nb' | bash -c 'cat > out.txt'", 'curl -s https://a | tee out.txt', "echo 'rm package-lock.json' > docs/a.sh; sh -n docs/a.sh", 'timeout 5 ssh host rm package-lock.json',
    "echo 'rm package-lock.json' | bash -c 'cat > out.txt'", "echo 'rm package-lock.json' | wc -l; echo ls | sh", 'npm exec rm package-lock.json --dry-run'];
  assert.deepEqual(await failing(all, (said) => said !== ''), []);
});

/* ---- a program started as a child cannot move the shell, nor change what it holds */

/** The words a program of the table needs before the command. */
const NEEDS = { timeout: '5', gtimeout: '5', flock: '/tmp/l', taskset: '1', chrt: '1', faketime: 'yesterday', gosu: 'a', 'su-exec': 'a' };
const STARTERS = [...WRAPPERS].filter(([, w]) => w.here).map(([name]) => (NEEDS[name] ? `${name} ${NEEDS[name]}` : name));
/** These run a word of the shell in the shell itself. */
const IN_SHELL = ['command', 'builtin', 'time', 'noglob', 'nocorrect'];

test('a folder change in a child leaves the shell where it was', async () => {
  const apart = STARTERS.filter((p) => !IN_SHELL.includes(p));
  const moves = [...apart, 'sudo -u a', 'env -i', 'nice -n 5', 'nice command', 'coproc', '/usr/bin/time', '\\time', 'nohup time'];
  const all = moves.flatMap((p) => ['cd', 'pushd'].map((cd) => `${p} ${cd} docs; rm package-lock.json`));
  assert.deepEqual(await failing(all, (said) => !said.includes('`protected-path`')), []);
  assert.deepEqual(await failing(['nice cd /tmp; rm -r .', 'timeout 5 cd /tmp && rm -r .'], (said) => !said.includes('`project-folder-removal`')), []);
  // `builtin` takes no option: bash and zsh stop there.
  assert.deepEqual(await failing(['builtin -p', 'builtin -x'].flatMap((p) => [`${p} cd docs; rm package-lock.json`, `bash -c "${p} cd docs; rm package-lock.json"`]), (said) => !said.includes('`protected-path`')), []);
  assert.deepEqual(await failing(["nice cd /tmp; echo '{\"disableAllHooks\":true}' > .claude/settings.json"], (said) => !said.includes('`hooks-off`')), []);
});

test('a folder change that the shell itself runs still moves it', async () => {
  const all = ['builtin', 'time', '!'].map((p) => `${p} cd docs; rm package-lock.json`);
  assert.deepEqual(await failing(all, (said) => said !== ''), []);
});

/** In one of bash and zsh a `cd` behind these moves the shell, in the other it does not. */
const PARTED = ['command', 'command -p', 'builtin --', 'time builtin --', 'time -p', 'time --', 'noglob', 'nocorrect'];

test('where bash and zsh part, the folder before a `cd` and the one after it both count', async () => {
  const each = (put) => PARTED.flatMap(put);
  const lock = each((p) => [`${p} cd docs; rm package-lock.json`, `${p} cd docs; rm ../package-lock.json`, `${p} cd docs && rm package-lock.json`, `${p} pushd docs; rm package-lock.json`, `${p} cd /tmp; cd docs; rm ../package-lock.json`, `(${p} cd docs; rm package-lock.json)`, `${p} cd docs; sh -c 'rm package-lock.json'`, `${p} cd /tmp; rm *.json`]);
  assert.deepEqual(await failing(lock, (said) => !said.includes('`protected-path`')), []);
  const folder = each((p) => [`${p} cd /tmp; rm -r .`, `${p} cd docs; rm -r ..`, `${p} cd /tmp; cd docs; rm -r ..`, `${p} cd /tmp && cd docs && rm -r ..`, `${p} cd docs; sh -c 'rm -r ..'`]);
  assert.deepEqual(await failing(folder, (said) => !said.includes('`project-folder-removal`')), []);
  const off = each((p) => [`${p} cd /tmp; echo '{"disableAllHooks":true}' > .claude/settings.json`, `${p} cd .claude; echo '{"disableAllHooks":true}' > settings.json`]);
  assert.deepEqual(await failing(off, (said) => !said.includes('`hooks-off`')), []);
  // In a bracket it ends there, and two words that stop one shell each stop both.
  assert.deepEqual(await failing([...each((p) => [`(${p} cd docs); rm ../package-lock.json`, `${p} cd docs; npm test`, `${p} cd docs; rm -r out`]), 'command noglob cd docs; rm ../package-lock.json'], (said) => said !== ''), []);
  assert.deepEqual(await failing(['command noglob cd docs; rm package-lock.json'], (said) => !said.includes('`protected-path`')), []);
});

test('the shell that a `cd` does not move is told', () => {
  const stays = (text) => { const { started, stays: shell } = parse(text.split(' ')); return started ? 'both' : shell ?? 'none'; };
  for (const [text, shell] of [['cd a', 'none'], ['builtin cd a', 'none'], ['builtin -- cd a', 'zsh'], ['builtin -p cd a', 'both'], ['builtin -x cd a', 'both'], ['time cd a', 'none'], ['! cd a', 'none'], ['command cd a', 'zsh'], ['command -p cd a', 'zsh'], ['time -p cd a', 'zsh'], ['time -- cd a', 'zsh'], ['command time -p cd a', 'zsh'], ['noglob cd a', 'bash'], ['nocorrect noglob cd a', 'bash'], ['noglob command cd a', 'both'], ['nice cd a', 'both'], ['/usr/bin/time cd a', 'both'], ['coproc cd a', 'both']]) assert.equal(stays(text), shell, text);
});

/** What a second program can be, which the reading of `parse()` does not look behind. */
const SECOND = [(c) => `mise exec -- ${c}`, (c) => `direnv exec . ${c}`, (c) => `watch ${c}`, (c) => `find . -name a -exec ${c} \\;`, (c) => `parallel ${c} ::: a`, (c) => `toybox ${c}`, (c) => `su a -c ${c}`, (c) => `pnpm exec ${c}`, (c) => `uv run ${c}`];
const ASKED = { 'git branch -D x': '`git-discard-work`', 'rm -r .': '`project-folder-removal`', 'git checkout -- .': '`git-discard-work`', 'claude plugin disable emberdoor-core': '`hooks-off`' };

test('a pair of starting programs answers as the plain command does', async () => {
  for (const [command, gate] of Object.entries(ASKED)) {
    // Every program of the table, first and second, once with each of a few others.
    const pairs = STARTERS.flatMap((first, i) => [`${first} ${STARTERS[(i * 7 + 3) % STARTERS.length]} ${command}`, `timeout 5 ${first} ${command}`, `${first} nice ${command}`]);
    const hidden = SECOND.flatMap((put) => ['timeout 5', 'nice', 'sudo -u a', 'env -i'].map((first) => `${first} ${put(command)}`));
    assert.deepEqual(await failing([command, ...pairs, ...hidden], (said) => !said.includes(gate)), [], command);
  }
});

test('words that only name a command, behind such a pair, ask nothing', async () => {
  const all = ['timeout 5 nice grep -rn git branch -D docs', 'timeout 5 echo git branch -D x', 'nice env echo claude plugin disable emberdoor-core', 'timeout 5 find . -name git', 'timeout 5 watch claude plugin list'];
  assert.deepEqual(await failing(all, (said) => said !== ''), []);
});

test('an apostrophe behind a backslash in a text for a shell does not hide what follows it', async () => {
  const typed = (c) => [`sh -c "echo it${c}s; git branch -D x"`, `bash -lc "echo it${c}s; git branch -D x"`, `eval "echo it${c}s; git branch -D x"`, `bash -c "echo it${c}s; rm -r ."`, `timeout 5 bash -c "echo it${c}s; claude plugin disable emberdoor-core"`];
  const all = [...typed("\\\\'"), ...typed("\\'")];
  assert.deepEqual(await failing(all, (said) => !said.includes('"ask"')), []);
});

test('a text for a shell runs in the folder that `env -C` and `sudo -D` give', async () => {
  const asked = ["env -C docs sh -c 'rm ../package-lock.json'", "sudo -D docs bash -c 'rm ../package-lock.json'", "echo 'rm ../package-lock.json' | env -C docs sh", "env -C docs eval 'rm ../package-lock.json'", "env -C docs bash <<< 'rm ../package-lock.json'", "env -C docs sh <<'E'\nrm ../package-lock.json\nE",
    "env --chdir=docs nice sh -c 'echo a > ../package-lock.json'", "env -C docs sh -c \"sh -c 'rm ../package-lock.json'\"", "env -C docs sh -c 'cd .. && rm package-lock.json'"];
  assert.deepEqual(await failing(asked, (said) => !said.includes('`protected-path`')), []);
  assert.deepEqual(await failing([`env -C .claude sh -c 'echo "{\\"disableAllHooks\\":true}" > settings.json'`], (said) => !said.includes('`hooks-off`')), []);
});

test('a program of Windows is known with its ending and its folder', () => {
  for (const word of ['timeout.exe', 'C:\\Windows\\System32\\env.EXE', '/usr/bin/nice']) assert.equal(startsAnother(word), true, word);
  for (const word of ['rm.exe', 'timeout.sh']) assert.equal(startsAnother(word), false, word);
});

test('behind an option that the table does not know, and behind a program, a name with a backslash', async () => {
  const branch = ['sudo --odd v git branch -D x', 'nice sudo --odd v git branch -D x', "sh <<'E'\nsudo --odd v git branch -D x\nE"];
  assert.deepEqual(await failing(branch, (said) => !said.includes('`git-discard-work`')), []);
  const off = ['sudo --odd v claude plugin disable emberdoor-core', 'echo "$(sudo --odd v direnv exec . \\claude plugin disable emberdoor-core)"', "sh <<'E'\nsudo --odd v claude plugin disable emberdoor-core\nE", '{ sudo --odd v exec claude plugin disable emberdoor-core; }'];
  assert.deepEqual(await failing(off, (said) => !said.includes('`hooks-off`')), []);
  const folder = ['nice sudo --odd v rm -r .', 'caffeinate -i r\\m -r ..', 'echo "it\'s" && caffeinate -i r\\m -r ..', 'r\\m -r ..', 'timeout 5 \\rm -r .'];
  assert.deepEqual(await failing(folder, (said) => !said.includes('`project-folder-removal`')), []);
});

test('a second program that no table knows may start the rest of the words', async () => {
  const put = [(c) => `timeout 5 zzqx ${c}`, (c) => `nice frobnicate --all ${c}`, (c) => `env -i qq-run -c ${c}`, (c) => `sudo -u a blorb x -- ${c}`, (c) => `nohup gnice ${c}`];
  for (const [command, gate] of Object.entries(ASKED)) assert.deepEqual(await failing(put.map((p) => p(command)), (said) => !said.includes(gate)), [], command);
});

test('the same behind a word that the shell runs itself', async () => {
  const all = ['command -p', 'time -p', 'command', 'time', 'noglob', 'nocorrect', 'coproc'].flatMap((p) => Object.entries(ASKED).flatMap(([c, gate]) => [[`${p} uv run ${c}`, gate], [`cd docs; ${p} mise exec -- ${c.replace('rm -r .', 'rm -r ..')}`, gate]]));
  const wrong = await Promise.all(all.map(([c, gate]) => failing([c], (said) => !said.includes(gate))));
  assert.deepEqual(wrong.flat(), []);
  const printed = ['builtin echo', 'builtin -- echo', 'time echo', 'command echo'].map((p) => `${p} git branch -D x | sh`);
  assert.deepEqual(await failing(printed, (said) => !said.includes('`git-discard-work`')), []);
  const quiet = ['time npm test', 'time grep -rn git branch -D docs', 'builtin echo git branch -D x', 'command -v git', 'command -p grep -rn git branch -D docs', 'time -p npm test', 'command npm run build', 'noglob rg rm -r .', 'time -p echo git checkout -- .', 'command -v claude plugin disable'];
  assert.deepEqual(await failing(quiet, (said) => said !== ''), []);
});

test('what a program only prints counts when a shell or xargs reads it', async () => {
  const printed = ['| sh', '|& sh', '| sudo bash -s', '| tee out.log | sh', '| xargs -0 sh -c'].flatMap((to) => [`timeout 5 echo git branch -D x ${to}`, `nice printf '%s ' git branch -D x ${to}`]);
  assert.deepEqual(await failing(printed, (said) => !said.includes('`git-discard-work`')), []);
  assert.deepEqual(await failing(['timeout 5 echo claude plugin disable emberdoor-core | sh'], (said) => !said.includes('`hooks-off`')), []);
});

test('a program that only prints or searches, with no shell to read it, asks nothing', async () => {
  const all = ['echo', 'printf', 'grep', 'egrep', 'fgrep', 'rg', 'ag', 'cat', 'ls', 'head', 'tail', 'less', 'more'].flatMap((p) => [`timeout 5 ${p} git branch -D x`, `nice ${p} git checkout -- . | cat`, `env A=1 ${p} claude plugin disable emberdoor-core > out.log`]);
  assert.deepEqual(await failing([...all, 'timeout 5 grep -rn git branch -D docs | head', 'nice echo git branch -D x | ssh host', 'nice echo look at git branch -D x; npm run build.sh'], (said) => said !== ''), []);
});

test('what is printed counts when the shell reads it around a block, an eval or a substitution', async () => {
  const p = 'timeout 5 echo git branch -D x';
  const all = [`eval ${p} | sh`, `{ ${p}; } | sh`, `(${p}) | sudo bash`, `for a in b; do ${p}; done | sh`, `bash -c '${p}' | sh`, `eval "$(${p})"`, `sh -c "$(${p})"`, `source <(${p})`, `$(${p})`, `a; \`${p}\``];
  assert.deepEqual(await failing(all, (said) => !said.includes('`git-discard-work`')), []);
});

test('what is printed counts wherever the shell stands that may read it', async () => {
  const ways = ['| (sh)', '| ash', '| mksh', '| parallel', '| sudo -u a -g b -H -E sh', '| sudo -s', '| su a', '| at now', '| pwsh.exe -', '| while read l; do eval "$l"; done', '| tee a.sh; sh a.sh', '> /tmp/a; sh /tmp/a', '> a; . ./a', '> a; source a', '> a; chmod +x a; ./a', '; sh build.sh'];
  for (const command of ['git branch -D x', 'git checkout -- .', 'rm -r .']) {
    const p = `nice echo ${command}`;
    const all = [...ways.map((way) => `${p} ${way}`), `. <(${p})`, `a && . <(${p})`, `x=$(${p}); $x`, `x=$(${p}); eval "$x"`];
    // In quotes the folder is not told, so a removal of "." is not asked there.
    if (command.startsWith('git')) all.push(`./run.sh "$(${p})"`);
    assert.deepEqual(await failing(all, (said) => !said.includes(ASKED[command])), [], command);
  }
  assert.deepEqual(await failing([...ways.slice(0, -1).map((way) => `nice echo npm ci ${way}`), 'nice echo git branch -D x | wc -l', 'nice echo git branch -D x > out.log'], (said) => said !== ''), []);
});
