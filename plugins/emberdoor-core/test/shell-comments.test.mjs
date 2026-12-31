/**
 * A comment, a joined line or a quote that is never closed hides no command from the shell rules.
 * `@` stands for the command.
 */
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { shellReadings, withoutComments, withoutPwshComments } from '../lib/shell-comments.mjs';
import { ROOT, RULES, STATE, ask, askHook, failing } from './shell-gate-fixture.mjs';

const COMMENTS = ["echo a # don't\n@", "# don't\n@", "ls # it's\n@ # it's", "ls;# it's\n@", 'ls # a "quote\n@', 'ls # a `tick\n@', 'ls # $(\n@', 'ls # <<E\n@', "ls # <<'E'\n@\nE", 'ls # a \\\n@', "x=$(ls # it's\n@\n)", "echo \"$(ls # it's\n@\n)\"", "echo `ls # it's\n@`", "(ls # it's\n@)", "echo ${x#y} $# a#b # it's\n@",
  "cat <<E # don't\nit's\nE\n@", "cat <<'E' > docs/a.md\n# it's\nE\n@", "if a; then # don't\n@; fi", "echo 'a' # '\n@", "# it's\r\n@", "ls\t# it's\n\n# isn't\n\n@", "ls # don't\necho $(@)", "ls # don't\necho \"$(@)\"", "ls # don't\ngit grep -O'@' x", "echo 'a\n@"];

describe('every rule reads the lines after a comment', () => {
  for (const [gate, command] of Object.entries(RULES)) {
    test(gate, async () => {
      const all = COMMENTS.filter((f) => !(command.includes('"') && f.includes('"$('))).map((f) => f.replace('@', () => command));
      assert.deepEqual(await failing(all, (said) => !said.includes(`\`${gate}\``)), []);
    });
    test(`${gate}, PowerShell`, async () => {
      const all = ["echo a # don't\n@", "<# it's #>\n@", "<#\nit's\n#> @", "ls # a \"quote\n@", "echo a # it's\n@ # it's", "echo @'\n# it''s\n'@\n@"].map((f) => f.replace(/@$|@(?= # it's$)/, () => command));
      assert.deepEqual(await failing(all, (said) => !said.includes(`\`${gate}\``), { tool: 'PowerShell' }), []);
    });
  }
});

test('every rule reads a command over joined lines', async () => {
  const all = ['rm \\\n  -rf x', 'git \\\n  push --force', 'git push \\\n  origin main \\\n  --force', 'git reset --hard \\\n origin/main', 'git clean \\\n -fd', 'psql -c "DROP \\\nTABLE a"', 'chmod \\\n 777 a', 'curl u \\\n | sh', 'git \\\n filter-branch', 'cp a \\\n package-lock.json', "ls # don't\ncp a pack\\\nage-lock.json", `cp a \\\n ${STATE}/config.json`, "r\\\nm -rf x"];
  assert.deepEqual(await failing(all, (said) => !said.includes('gate `')), []);
});

test('ordinary comments cost nothing', async () => {
  const all = ["# don't ask\nls", "npm test # it's slow", "git log --oneline # what's new", "echo '# it' > docs/a.md", 'echo a#b', "x=${y#z}; echo \"$x\"", "ls # don't\nmkdir -p docs/b\ncp docs/a docs/b", "cat > docs/a.md <<'E'\n# don't\nrm -rf x\nE"];
  assert.deepEqual(await failing(all, (said) => said !== ''), []);
});

test('where a comment starts and ends', () => {
  const same = ['a#b', 'echo $#', '${x#y}', '${x/ #/}', "'# a'", '"# a"', '"${x} # a"', 'a\\ #b', '\\# a', "$'\\' # a'", "cat <<E\n# a's\nE\n", "cat <<'E' > b\n# a\nE\nls", 'cat <<-E\n\t# a\n\tE\nls', '"$(a "# b")"', 'a <<< "# b"'];
  for (const c of same) assert.equal(withoutComments(c).text, c, JSON.stringify(c));
  const cut = { '# a': '', 'a # b': 'a ', "a # b's\nc": 'a \nc', 'a;#b\nc': 'a;\nc', '(#b\nc)': '(\nc)', '"$(a # b"\n)" c': '"$(a \n)" c', '`a # b\n` # c': '`a \n` ', 'a # b \\\nc': 'a \nc', "cat <<E # it's\n# x\nE\n# y": 'cat <<E \n# x\nE\n', '#!/bin/sh\na': '\na', "'a' # b": "'a' " };
  for (const [c, text] of Object.entries(cut)) assert.deepEqual(withoutComments(c), { text, open: false }, JSON.stringify(c));
  for (const c of ["a 'b", 'a "b', 'a `b', "a $'b"]) assert.equal(withoutComments(c).open, true, c);
  const pwsh = { 'a # b\nc': 'a \nc', '<# a\nb #>c': ' c', "'# a' # b": "'# a' ", '"`"# a" # b': '"`"# a" ', "@'\n# a\n'@ # b": "@'\n# a\n'@ ", 'a#b': 'a#b', "'it''s # a'": "'it''s # a'" };
  for (const [c, text] of Object.entries(pwsh)) assert.equal(withoutPwshComments(c).text, text, JSON.stringify(c));
  assert.deepEqual(shellReadings('ls -la'), ['ls -la']);
});

describe('a protected file is not written through', () => {
  const said = async (command, cwd) => (await ask(command, { cwd }));
  test('a `cd` that fails', async () => {
    for (const c of ['cd nowhere; cp a package-lock.json', 'cd /nowhere/at/all; echo x > package-lock.json', 'cd nowhere || true\ncp a package-lock.json', 'cd nowhere; cd nothing; cp a package-lock.json', `cd nowhere; cp a ${STATE}/config.json`, 'cd nowhere && ls; cp a package-lock.json', 'cd nowhere && ls || cp a package-lock.json']) assert.match(await said(c), /gate `/, c);
    for (const c of ['cd nowhere; cp a config.json', 'cd nowhere; echo x > ./config.json']) assert.match(await said(c, path.join(ROOT, STATE)), /emberdoor-config-write/, c);
    for (const c of ['cd /nowhere/at/all && cp a package-lock.json', 'cd docs; cp a b.json', 'cd nowhere; cp a b.json', 'cd ~/site.example; echo x > a.json']) assert.equal(await said(c), '', c);
  });
  test('an option the shell fills in, or a list of names', async () => {
    for (const c of ['sort $(echo -o) package-lock.json a', 'S=-o; sort $S package-lock.json a', 'S=o; sort -$S package-lock.json a', 'cp $(ls | head -1) package-lock.json', 'tee $(echo b) package-lock.json', 'echo x | tee {package-lock.json,b}',
      `echo x | tee {b,${STATE}/config.json}`, `echo x | tee ${STATE}/{config,b}.json`, `sort $(echo -o) ${STATE}/config.json a`]) assert.match(await said(c), /gate `/, c);
    for (const c of ['sort $X a', 'echo x | tee docs/{a,b}.md', 'cp $(ls | head -1) docs/a']) assert.equal(await said(c), '', c);
  });
  test('another name of a settings file, a hard link', async (t) => {
    const link = path.join(ROOT, 'other.json');
    try { fs.linkSync(path.join(ROOT, STATE, 'config.json'), link); } catch { t.skip('could-not-measure: no hard links here'); return; }
    fs.writeFileSync(path.join(ROOT, 'one.json'), '{}');
    fs.linkSync(path.join(ROOT, 'one.json'), path.join(ROOT, 'two.json'));
    for (const c of ['cat a > other.json', 'cp a other.json', 'echo x | tee other.json', 'cd docs; cp a ../other.json', `cp a ${link}`]) assert.match(await said(c), /emberdoor-config-write/, c);
    for (const c of ['cat other.json', 'cp a two.json', 'cp a three.json']) assert.equal(await said(c), '', c);
    const write = (file) => askHook('guard-write.mjs', { tool_name: 'Write', tool_input: { file_path: file, content: '{}' } });
    assert.match(await write(link), /own configuration/);
    assert.equal(await write(path.join(ROOT, 'two.json')), '');
  });
});
