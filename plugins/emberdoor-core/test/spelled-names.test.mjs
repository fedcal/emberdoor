/** A program's name in every way the shell lets it be written, in every place a command can stand: each rule answers as to the plain name. No command here is run. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { gatePolicy } from '../lib/emberdoor.mjs';
import { nestedCommands } from '../lib/nested-commands.mjs';
import { onlyPrints } from '../lib/run-options.mjs';
import { judgeShellWrites } from '../lib/shell-writes.mjs';
import { spelledOut } from '../lib/spelled-words.mjs';
import { ROOT, RULES, STATE, failing } from './shell-gate-fixture.mjs';

const coded = (text, base, mark) => [...text].map((c) => `\\${mark}${c.charCodeAt(0).toString(base).padStart(base === 8 ? 3 : 2, '0')}`).join('');
/** The first letter of the name, and the rest. */
const split = (put) => (name) => put(name[0], name.slice(1));
const SPELLINGS = {
  'a backslash inside': split((a, b) => `${a}\\${b}`), 'a backslash before': (n) => `\\${n}`, 'a backslash before each letter': (n) => n.replace(/./g, '\\$&'),
  'single quotes': (n) => `'${n}'`, 'double quotes': (n) => `"${n}"`, 'pieces': split((a, b) => `${a}'${b}'`), 'pieces, double': split((a, b) => `"${a}"${b}`),
  'codes, hexadecimal': (n) => `$'${coded(n, 16, 'x')}'`, 'codes, octal': (n) => `$'${coded(n, 8, '')}'`, 'codes, unicode': split((a, b) => `$'${coded(a, 16, 'u00')}${b}'`), 'codes in a piece': split((a, b) => `${a}$'${coded(b, 16, 'x')}'`),
  'translated': (n) => `$"${n}"`, 'an empty string': split((a, b) => `${a}''${b}`), 'an empty string before': (n) => `""${n}`, 'empty codes': split((a, b) => `${a}$''${b}`), 'two lines': split((a, b) => `${a}\\\n${b}`),
  'a default value': (n) => `\${X:-${n}}`, 'one in quotes': (n) => `"\${X:-${n}}"`, 'one when not set': (n) => `\${X-${n}}`, 'one that is kept': (n) => `\${X:=${n}}`, 'one for a piece': split((a, b) => `${a}\${X:-${b}}`), 'one with a backslash': split((a, b) => `\${X:-${a}\\${b}}`),
  'a path': split((a, b) => `/usr/bin/${a}\\${b}`), 'a path in codes': (n) => `$'/usr/bin/${coded(n, 16, 'x')}'`,
};
const single = (c) => c.replaceAll("'", "'\\''");
const PLACES = {
  'the line': (c) => c, 'after another': (c) => `a && ${c}`, 'below another': (c) => `a\n${c}`, 'a pipe': (c) => `a | ${c}`, 'sudo': (c) => `sudo ${c}`, 'env': (c) => `env A=1 ${c}`, 'a value before': (c) => `A=1 ${c}`, 'exec': (c) => `exec ${c}`,
  'xargs': (c) => `echo a | xargs ${c}`, 'xargs with options': (c) => `echo a | xargs -n 1 ${c}`, 'find': (c) => `find . -name a -exec ${c} \\;`, 'a substitution': (c) => `echo $(${c})`, 'one in quotes': (c) => `echo "$(${c})"`,
  'backticks': (c) => `echo \`${c.replace(/[\\`]/g, '\\$&')}\``, 'backticks in quotes': (c) => `echo "\`${c.replace(/[\\`]/g, '\\$&').replaceAll('"', '\\"')}\`"`, 'bash -c': (c) => `bash -c '${single(c)}'`, 'bash -c, double quotes': (c) => `bash -c "${c.replace(/[$"\\`]/g, '\\$&')}"`,
  'a shell in a shell': (c) => `bash -c "sh -c '${single(c).replace(/[$"\\`]/g, '\\$&')}'"`, 'a heredoc to a shell': (c) => `sh <<'E'\n${c}\nE`, 'one that is filled in': (c) => `sh <<E\n${c.replace(/[$\\`]/g, '\\$&')}\nE`, 'a substitution in a body': (c) => `cat <<E\n$(${c})\nE`,
  'a block': (c) => `{ ${c}; }`, 'a condition': (c) => `if true; then ${c}; fi`, 'a function': (c) => `f() { ${c}; }; f`, 'a case': (c) => `case a in a) ${c};; esac`, 'xargs in a shell': (c) => `bash -c 'echo a | xargs ${single(c)}'`,
  'eval': (c) => `eval '${single(c)}'`, 'eval, words': (c) => `eval ${c}`, 'echo to a shell': (c) => `echo '${single(c)}' | sh`, 'printf to a shell': (c) => `printf '%s\\n' '${single(c)}' | sudo bash -s`, 'a text for a shell': (c) => `bash <<< '${single(c)}'`, 'through cat': (c) => `echo '${single(c)}' | cat | sh -x`, 'a heredoc through cat': (c) => `cat <<'E' | bash\n${c}\nE`,
  ...Object.fromEntries(['timeout 5', 'timeout -k 5 --signal=KILL 10s', 'nice -n 5', 'nice -5', 'sudo -u a', 'sudo -Eu a', 'sudo -u a --', 'doas -u a', 'env -i A=1', 'env -u HOME', 'nohup', 'time -p', 'stdbuf -oL', 'setsid -f', 'ionice -c 3', 'command -p', 'exec -a n', 'flock /tmp/l', 'caffeinate -i', 'sudo --odd', 'sudo --odd value', 'sudo nice -n 5 timeout 5'].map((start) => [start, (c) => `${start} ${c}`])),
};
const WRITES = { rm: 'package-lock.json', cp: 'a package-lock.json', tee: '.github/workflows/ci.yml', sed: '-i s/a/b/ package-lock.json', git: 'mv package-lock.json b' };

test('the write check, for every spelling in every place', (t) => {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'spelled-names-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const dir of ['.git', STATE]) fs.mkdirSync(path.join(root, dir));
  const policy = gatePolicy(root);
  const asks = (c) => Boolean(judgeShellWrites(c, { policy, stateRoot: root, cwd: root }).protected);
  const missed = [];
  for (const [name, rest] of Object.entries(WRITES)) for (const [place, put] of Object.entries(PLACES)) {
    assert.ok(asks(put(`${name} ${rest}`)), `${name}, ${place}`);
    for (const [how, spell] of Object.entries(SPELLINGS)) if (!asks(put(`${spell(name)} ${rest}`))) missed.push(`${name}, ${how}, ${place}`);
  }
  assert.deepEqual(missed, []);
});

describe('the other rules', () => {
  const HOW = ['a backslash inside', 'codes, hexadecimal', 'a default value'].map((how) => SPELLINGS[how]);
  const TO_SHELL = { backticks: PLACES.backticks, 'backticks in quotes': PLACES['backticks in quotes'], 'a text printed to a shell': (c) => `echo '${single(c)}' | sh`, 'one printed with its errors': (c) => `echo '${single(c)}' |& sh`, 'one printed by printf': (c) => `printf '%s' '${single(c)}' | sudo bash` };
  for (const [gate, command] of Object.entries(RULES).filter(([name]) => name !== 'curl-pipe-shell' && name !== 'emberdoor-config-write' && name !== 'protected-path')) {
    test(gate, async () => {
      const [name, rest] = [command.slice(0, command.indexOf(' ')), command.slice(command.indexOf(' ') + 1)];
      const all = Object.values(TO_SHELL).flatMap((put) => HOW.map((spell) => put(`${spell(name)} ${rest}`)));
      assert.deepEqual(await failing(all, (said) => !said.includes(`\`${gate}\``)), []);
    });
  }
});

test('the shell takes one level of backslashes out of backticks', () => {
  const inner = (text) => nestedCommands(text).slice(0, -1).map((n) => n.text);
  assert.deepEqual(inner('echo `a \\\\b \\$c \\d`'), ['a \\\\b \\$c \\d', 'a \\b $c \\d']);
  assert.deepEqual(inner('echo "`a \\"b\\"`" `a \\"b\\"`'), ['a \\"b\\"', 'a "b"', 'a \\"b\\"']);
  assert.deepEqual(inner('echo $(a \\\\b)'), ['a \\\\b']);
});

test('what is only printed, or read by another program, stays a text', async () => {
  assert.deepEqual(spelledOut("echo 'r\\m -rf x' | cat", { harmless: onlyPrints }), []);
  assert.deepEqual(spelledOut(`echo 'a "b" c' > docs/a; echo 'd "e" f' | sh`), ['d e f']);
  const all = ["echo 'a \\`b\\` c' > docs/a.md", 'echo "`date +%F`" \'a\\b\'', "printf 'a\\tb\\n' | sort", "echo 'ls \"a b\"' | sh", 'V=`node -p "1"`; echo "$V"', "grep -rn 'c\\p a package-lock.json' docs", "git commit -m 'why c\\p a package-lock.json is asked'", "cp 'a b' docs/c\\ d.txt",
    "ssh host 'sed -i \"s/a/b/\" .github/workflows/ci.yml'", "docker exec c sh -c 'rm \"package-lock.json\"'", "ssh host 'cd /srv && r\\m package-lock.json'", "ssh host <<'E'\n\"rm\" package-lock.json\nE"]; // the last ones write on another machine
  assert.deepEqual(await failing(all, (said) => said !== ''), []);
  assert.ok(ROOT);
});
