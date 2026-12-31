/**
 * A command or a file name inside a text that another reader opens: zsh works out the numbers of `printf`, and a
 * shell started by a program opens a list in braces. The gate is asked; no command here is run.
 * D/ stands for the folder of the settings, N for its name without the dot.
 */
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { STATE_DIRS } from '../lib/switchboard-write.mjs';
import { optionCommands } from '../lib/run-options.mjs';
import { askInTime, failing } from './shell-gate-fixture.mjs';

const everywhere = (list) => STATE_DIRS.flatMap((d) => list.map((c) => c.replaceAll('D/', `${d}/`).replace(/\bN\b/g, d.slice(1)).replaceAll('@/', `${d.slice(2)}/`)));
const gate = (id) => (said) => !said.includes(id);

describe('a command in the number of a printf', () => {
  /** Ways to write the argument round a command `c`. */
  const FORMS = [(c) => `printf '%d' 'path[$(${c})]'`, (c) => `printf '%d' 'path[\`${c}\`]'`, (c) => `printf "%d\\n" 'path[$(${c})]=1'`, (c) => `printf '%5.2f' '1+path[$(${c})]'`, (c) => `printf '%x' "path[\\$(${c})]"`, (c) => `printf -- '%i' 'path[$(${c})]'`,
    (c) => `printf '%*s' 'path[$(${c})]' a`, (c) => `printf "$F" 'path[$(${c})]'`, (c) => `X=1 printf %u 'path[$(${c})]'`, (c) => `if true; then printf '%d' 'path[$(${c})]'; fi`, (c) => `ls && builtin printf '%d' 'path[$(${c})]'`, (c) => `echo "$(printf '%d' 'path[$(${c})]')"`,
    (c) => `>f printf '%d' 'path[$(${c})]'`, (c) => `exec printf '%d' 'path[$(${c})]'`, (c) => `command -p printf '%d' 'path[$(${c})]'`, (c) => `f() { printf '%d' 'path[$(${c})]'; }; f`, (c) => `$A printf '%d' 'path[$(${c})]'`, (c) => `> print printf '%d' 'path[$(${c})]'`, (c) => `P=printf; $P '%d' 'path[$(${c})]'`, (c) => `printf "x$F" 'path[$(${c})]'`,
    (c) => `printf '%n' 'path[$(${c})]'`, (c) => `printf -v D '%d' 'path[$(${c})]'`, (c) => `print -f "x$F" 'path[$(${c})]'`, (c) => `print -f%d 'path[$(${c})]'`, (c) => `printf '%d' "path['\\$(${c})']"`, (c) => `zsh -c "printf '%d' 'path[\\$(${c})]'"`, (c) => `eval "printf '%d' 'path[\\$(${c})]'"`, (c) => `zsh <<'E'\nprintf '%d' 'path[$(${c})]'\nE`,
    (c) => `print -f '%d' 'path[$(${c})]'`, (c) => `cat a; printf '%s %d' x 'path[$(${c})]'`, (c) => `printf '%d' 'path[$(ls)]' 'path[$(${c})]'`, (c) => `printf '%d' 'path[$(echo $(${c}))]'`];
  test('is read by the rules', async () => {
    assert.deepEqual(await failing(FORMS.map((f) => f('rm -rf src')), gate('rm-recursive-force')), []);
    assert.deepEqual(await failing(FORMS.map((f) => f('git push --force')), gate('git-push-force')), []);
  });
  test('is read by the rules about written files', async () => {
    assert.deepEqual(await failing(everywhere(FORMS.map((f) => f('cp a D/config.json'))), gate('-config-write')), []);
    assert.deepEqual(await failing(FORMS.map((f) => f('cp a yarn.lock')), gate('"permissionDecision":"ask"')), []);
  });
  test('and so is one in the lines given to a shell', async () => {
    assert.deepEqual(await failing(['zsh', 'bash', 'sh -s'].map((sh) => `${sh} <<'E'\necho "$(cp a yarn.lock)"\nE`), gate('"permissionDecision":"ask"')), []);
    assert.deepEqual(await failing(["bash <<'E'\necho \"$(cat yarn.lock)\"\nE", "cat <<'E' > docs/a.md\necho \"$(cp a yarn.lock)\"\nE"], (said) => said !== ''), []);
  });
  test('and nothing else of a printf is', () => {
    for (const c of ["printf '%s' 'path[$(rm -rf src)]'", "printf 'it is %s\\n' '`rm -rf src`'", "printf '%5s|%-3c|%q' '$(rm -rf src)'", "print 'path[$(rm -rf src)]'", "git commit -m \"printf '%d' '\\$(rm -rf src)'\"", "printf '%d' 5", "printf '100%% $(date)'"]) assert.deepEqual(optionCommands(c), [], c);
  });
  test('ordinary ones pass', async () => {
    assert.deepEqual(await failing([...everywhere(['cat D/config.json; printf "done $X\\n"']), "git -C \"$W\" commit -m 'no more `git push --force`' \"$f\"", "echo \"$A\" \"$B\" 'use $(rm -rf build)'", "echo \"$A\" \"$B\" 'use a[$(rm -rf build)]'",
      "printf '%d\\n' 5", 'printf "%05d" $((3+4))', "printf '%s\\n' \"$(date)\"", 'printf "%d files\\n" "$(ls | wc -l)"', "printf '%.2f\\n' \"$(echo 1)\"", "printf '%d %s\\n' 3 '$(date)'", "printf '%s' '$(git status)' > docs/a.md", "printf '%-20s %5d\\n' name 4"], (said) => said !== '' && !said.includes('could not tell whether a commit')), []);
  });
});

describe('a list in braces, in the text of a program', () => {
  test('that writes the settings is refused', async () => {
    assert.deepEqual(await failing(everywhere([
      "python3 -c \"import os; os.system('echo x > .{N,x}/config.json')\"", "python3 -c \"import os; os.system('cp a .{x,N}/config.json')\"", "node -e \"require('child_process').execSync('bash -c \\\"cp a D/{config,x}.json\\\"')\"", "ruby -e \"system('cp a D/{x,overrides}.json')\"",
      "python3 - <<'E'\nimport os\nos.system('echo x > .{N,x}/config.json')\nE", "perl -e 'system(\"cp a {.N,x}/config.json\")'", "python3 -c \"import os; os.system('cp a .{N,x}/{config,a}.json')\"", 'cp a .{N,x}/config.json',
      'cp a .{a..z}@/config.json', "python3 - <<'E'\nimport os\nos.system('cp a .{a..z}@/config.json')\nE",
    ]), gate('-config-write')), []);
  });
  test('that names something else passes', async () => {
    assert.deepEqual(await failing(["python3 -c \"import os; os.system('ls {src,docs}/a.md')\"", 'node -e "const {a,b}={a:1,b:2};console.log(a,b)"', "node -e 'const f=({x,y})=>({x,y,z:[1,2].map((n)=>n/2)});console.log(f({x:1,y:.5}))'", 'mkdir -p docs/{a,b}', 'mkdir -p {a..c}/b', 'touch docs/{1..3}.md', 'for i in {1..3}; do echo $i > docs/$i.md; done', 'cp docs/{a..c}.md /tmp/', "python3 -c \"print({'a':1,'b':.5}, 3/4)\"",
      'cp docs/a.{md,txt} /tmp/', 'node -e "console.log({a:{b:{c:{d:{e:{f:{g:{h:{i:1,j:2}}}}}}}}},3/4)"'], (said) => said !== ''), []);
  });
});

test('long texts are read in time', async () => {
  for (const part of ["printf '%d' '", "printf '%d' '$(", "printf %d 'a[$(b)]';", '.{a,', '{.a,b}/', "python3 -c '{a,b}/.{c,d}';", '.{a..z}', 'print $a ', "zsh <<'E'\nprintf '%d' 'a[$(b)]'\nE\n", "eval 'printf %d ' ", '$P a[$( ', 'bash -c "echo \\"$(ls)\\"";', 'bash -c "a $(', "bash <<'E'\necho \"$(ls)\"\nE\n"]) {
    assert.ok((await askInTime(part.repeat(Math.floor(90_000 / part.length)), 10_000)).ok, part);
  }
});
