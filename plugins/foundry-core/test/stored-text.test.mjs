/**
 * Issue #272 · foundry-config-write no longer refuses a command that only stores, looks for or
 * files text which names Foundry's configuration.
 *
 * A command passes only when lib/stored-text.mjs accounts for every part of it: each command is on
 * a short list, each path it writes is spelled out, and none is a configuration file. Everything
 * else is refused as before, and that is most of this file.
 *
 * Every hook runs as a real process on a command that is only asked about, never run.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { makeRoot, runShell, outcome, mapLimit, overrideFor } from './shell-corpus.mjs';
import { onlyStoresText, writtenPaths } from '../lib/stored-text.mjs';
import { writesSwitchboard } from '../lib/switchboard-write.mjs';

const PARALLEL = 8;
const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });
function root(options) {
  const dir = makeRoot(options);
  roots.push(dir);
  return dir;
}
const verdict = (out) => (out.decision === 'none' ? 'none' : `${out.decision}/${out.rule}`);
const DENIED = 'deny/foundry-config-write';

/** Text that names the configuration beside words the gate reads as commands. */
const NOTE = "Run `foundry init`, then look at .foundry/config.json again.\ncp example.json $OUT\nnode - x";
/** A heredoc beside a search: with `cat` alone the text was already left out (issue #166). */
const store = (opener, body = NOTE, end = 'EOF') => `grep -c a docs/readme.md; ${opener}\n${body}\n${end}`;

/** Refused before issue #272 was fixed. `{OUT}` stands for a directory outside the project. */
const PASSES = [
  ['cat > a file', store("cat > docs/notes.md <<'EOF'")],
  ['cat, heredoc first', store("cat <<'EOF' > docs/notes.md")],
  ['cat >> a file', store("cat >> docs/new.md <<'EOF'")],
  ['a bare redirection', store("> docs/notes.md <<'EOF'")],
  ['tee', store("tee docs/notes.md <<'EOF'")],
  ['tee -a, output hidden', store("tee -a docs/notes.md <<'EOF' > /dev/null")],
  ['a double-quoted end word', store('cat > docs/notes.md <<"EOF"')],
  ['an end word after a backslash', store('cat > docs/notes.md <<\\EOF')],
  ['a body with nothing the shell expands, unquoted end word', store('cat > docs/notes.md <<EOF', 'cp example.json x\nnode - .foundry/config.json')],
  ['tabs before the end word of <<-', store("cat > docs/notes.md <<-'EOF'", NOTE, '\tEOF')],
  ['a path held in a variable set by the call', store("S={OUT}\ncat > $S/list.json <<'EOF'")],
  ['the variable in braces and quotes', store("S={OUT}; cat > \"${S}/list.json\" <<'EOF'")],
  ['a variable built from another', store("S={OUT}; D=$S/data; mkdir -p $D && cat > $D/list.json <<'EOF'")],
  ['a variable set and used in one && list', store("cd {OUT} && S={OUT} && cat > $S/list.json <<'EOF'")],
  ['two files, a directory and a look at the result', `${store("mkdir -p {OUT}/new && cd {OUT}/new\ncat > a.json <<'EOF'")}\n${store("cat > b.test.mjs <<'EOF'")}\nls -la; wc -l a.json | tail -1; echo "done: $?"`],
  ['the scratch directory', store("cat > .foundry/scratch/notes.md <<'EOF'")],
  ['a text with backticks filed as an issue', 'gh issue create --title "False block" --body "\\`cp a.json x\\` was refused: it names .foundry/config.json"'],
  ['a fixture stored, then an issue filed', `${store("cat > {OUT}/case.json <<'EOF'")}\ngh issue comment 12 --body-file {OUT}/case.json`],
  ['a search for a quoted text', 'grep -rn "\\`.foundry/config.json\\`" docs | head -5'],
  ['a search written to a file named by a variable', "S={OUT}; grep -rn '.foundry/config.json' docs > $S/found.txt"],
  ['git grep, sorted and counted', 'git grep -h -o -P "\\`.foundry/config.json\\`" | sort | uniq -c | sort -rn | head -5'],
];

/** Refused before and after: the reading is not certain, or something in the call can act. */
const REFUSED = [
  // The text is code.
  ['a heredoc fed to python3', store("python3 - <<'EOF'")],
  ['a heredoc fed to node', store("node - <<'EOF'")],
  ['a heredoc fed to sh', store("sh <<'EOF'")],
  ['a script stored, then run', `${store("cat > {OUT}/run.mjs <<'EOF'")}\nnode {OUT}/run.mjs`],
  ['a file stored, then named to a program', `${store("cat > {OUT}/list.json <<'EOF'")}\nnode run.mjs {OUT}/list.json`],
  ['a file stored, then read as commands', `${store("cat > {OUT}/list.txt <<'EOF'")}\n. {OUT}/list.txt`],
  ['text piped to a shell', `cat <<'EOF' | sh\n${NOTE}\nEOF`],
  ['text piped to xargs', `cat <<'EOF' | xargs -n1 rm\n${NOTE}\nEOF`],
  ['a body the shell expands', store('cat > docs/notes.md <<EOF')],
  ['a program the list does not know', `${store("cat > docs/notes.md <<'EOF'")}\nmake docs`],
  ['a commit in the same call', `${store("cat > docs/notes.md <<'EOF'")}\ngit add docs && git commit -m notes`],
  // The file written is, or may be, a configuration file.
  ['the configuration itself', store("cat > .foundry/config.json <<'EOF'")],
  ['the overrides, with tee', store("tee .foundry/overrides.json <<'EOF'")],
  ['the approvals, after a file that is fine', store("tee docs/notes.md .foundry/approvals.json <<'EOF'")],
  ['by its absolute path', store("cat > {ROOT}/.foundry/config.json <<'EOF'")],
  ['in other capitals', store("cat > .Foundry/Config.json <<'EOF'")],
  ['after a cd', store("cd .foundry && cat > config.json <<'EOF'")],
  ['through a variable', store("S=.foundry; cat > $S/config.json <<'EOF'")],
  ['through two variables', store("S={ROOT}; D=$S/.foundry; cat > $D/config.json <<'EOF'")],
  ['through a directory link', store("cat > link/config.json <<'EOF'")],
  ['through a file link', store("cat > link.json <<'EOF'")],
  ['up from a directory', store("cat > docs/../.foundry/config.json <<'EOF'")],
  ['a glob', store("cat > .f*/config.json <<'EOF'")],
  ['a variable the call does not set', store("cat > $OUT/config.json <<'EOF'")],
  ['a variable set twice', store("S={OUT}; S=.foundry; cat > $S/config.json <<'EOF'")],
  ['a variable set only if a command fails', store("true || S={OUT}; cat > $S/config.json <<'EOF'")],
  ['a variable set only if a command works', store("false && S={OUT}; cat > $S/config.json <<'EOF'")],
  ['a variable set after a pipe and a new line', store("true |\nS={OUT}; cat > $S/config.json <<'EOF'")],
  ['a variable set in a subshell', store("(S={OUT}); cat > $S/config.json <<'EOF'")],
  ['a variable set in a pipe', store("S={OUT} | true; cat > $S/config.json <<'EOF'")],
  ['a variable set in the background', store("S={OUT} & cat > $S/config.json <<'EOF'")],
  ['a variable set after its use', `${store("cat > $S/config.json <<'EOF'")}\nS={OUT}`],
  ['a quoted assignment is a command', store("'S={OUT}'; cat > $S/config.json <<'EOF'")],
  ['a name the shell gives a meaning', store("PATH={OUT}; cat > docs/notes.md <<'EOF'")],
  ['a name zsh ties to PATH', store("path={OUT}; cat > docs/notes.md <<'EOF'")],
  ['a modifier after a variable', store("S={OUT}; cat > $S:h/config.json <<'EOF'")],
  ['a variable set by printf', store("S={OUT}; printf -v S .foundry; cat > $S/config.json <<'EOF'")],
  ['a file programs load by themselves', store("cat > .claude/settings.json <<'EOF'")],
  ['a hook of git', store("cat > .git/hooks/pre-commit <<'EOF'")],
  ['a shell script', store("cat > run.sh <<'EOF'")],
  ['a file with no extension', store("cat > Makefile <<'EOF'")],
  // The shell may read the call in another way than the gate.
  ['a quote inside a default value', `echo "\${v:-'}"; ${store("cat > docs/notes.md <<'EOF'")}`],
  ['a shift in $(( ))', `echo $((1<<2))\n${store("cat > docs/notes.md <<'EOF'")}`],
  ['a shift in (( ))', `((x=1<<2))\n${store("cat > docs/notes.md <<'EOF'")}`],
  ['a shift in let', `let x=1<<2\n${store("cat > docs/notes.md <<'EOF'")}\n2`],
  ['an end word quoted in part', store('cat > docs/notes.md <<E"O"F')],
  ['an end word quoted at its start', store("cat > docs/notes.md <<'E'OF")],
  ['an end word of escaped letters', store('cat > docs/notes.md <<\\E\\OF')],
  ['an end word with a colon', store('cat > docs/notes.md <<E:F', 'node x - .foundry/config.json', 'E:F')],
  ['a tab before the end word of <<', `${store("cat > docs/notes.md <<'EOF'", NOTE, '\tEOF')}\nEOF\nnode - .foundry/config.json`],
  ['a body with no end', `cat > docs/notes.md <<'EOF'\n${NOTE}`],
  ['a comment', `${store("cat > docs/notes.md <<'EOF'")}\n# .foundry`],
  ['a function', `cat() { sh; }\n${store("cat > docs/notes.md <<'EOF'")}`],
  ['a loop', `for f in a b; do ${store("cat > docs/$f.md <<'EOF'")}\ndone`],
  // Text the shell reads back.
  ['a substitution in quotes', `${store("cat > {OUT}/a.txt <<'EOF'")}\ntee "$(cat {OUT}/a.txt)"`],
  ['a substitution without quotes', `${store("cat > {OUT}/a.txt <<'EOF'")}\nmkdir $(cat {OUT}/a.txt)`],
  ['backticks', `${store("cat > {OUT}/a.txt <<'EOF'")}\ncd \`cat {OUT}/a.txt\``],
  ['a process substitution', `${store("cat > {OUT}/a.txt <<'EOF'")}\ngrep -f <(cat {OUT}/a.txt) x`],
  // An option that writes or starts a program.
  ['sort -o', "S={OUT}; sort -o $S/x.json .foundry/config.json"],
  ['a second operand of uniq', "S={OUT}; uniq a $S/x.json; grep '.foundry/config.json' docs"],
  ['git grep that opens a pager', 'git grep -O"sh -c x" "\\`.foundry/config.json\\`"'],
  ['git log that writes', 'git log --output=.foundry/config.json --format="\\`x\\`"'],
  ['git with a setting', 'git -c core.pager=sh log --format="\\`.foundry/config.json\\`"'],
  ['cat with a long option', 'cat --pager "sh -c \\`x\\`" .foundry/config.json'],
  ['an option from a variable', "S={OUT}; grep $X '.foundry/config.json' docs > $S/found.txt"],
  ['an option from a file name', "S={OUT}; grep '.foundry/config.json' *.md > $S/found.txt"],
  ['gh that checks out', `${store("cat > a.mjs <<'EOF'")}\ngh pr checkout 3`],
  ['a glued redirection to the configuration', 'echo "say \\"so\\"">.foundry/config.json'],
];

describe('#272 a command that only stores, looks for or files text passes', () => {
  let dir;
  let out;
  const fill = (command) => command.replaceAll('{OUT}', out.replace(/\\/g, '/')).replaceAll('{ROOT}', dir.replace(/\\/g, '/'));
  const results = new Map();
  const answers = async () => {
    if (results.size) return results;
    dir = root();
    out = root({ init: false });
    fs.writeFileSync(path.join(dir, '.foundry', 'config.json'), '{}\n');
    fs.symlinkSync(path.join(dir, '.foundry'), path.join(dir, 'link'), 'junction');
    try { fs.symlinkSync(path.join(dir, '.foundry', 'config.json'), path.join(dir, 'link.json')); } catch { /* Windows without the right to make file links: the name is then an ordinary one */ }
    const rows = [...PASSES, ...REFUSED];
    const outs = await mapLimit(rows, PARALLEL, async ([, command]) => outcome(await runShell(dir, fill(command))));
    rows.forEach(([name], i) => results.set(name, outs[i]));
    return results;
  };

  for (const [name, command] of PASSES) {
    test(`passes: ${name}`, async () => {
      const got = (await answers()).get(name);
      assert.equal(writesSwitchboard(fill(command), dir), true, 'the older rule alone refuses it, so the row tests this one');
      assert.equal(verdict(got), 'none', `${command}\n${got.reason}`);
    });
  }
  for (const [name, command] of REFUSED) {
    test(`refused: ${name}`, async (t) => {
      const got = (await answers()).get(name);
      if (name === 'through a file link' && !fs.existsSync(path.join(dir, 'link.json'))) { t.skip('could-not-measure: no right to make a file link here'); return; }
      assert.equal(verdict(got), DENIED, command);
    });
  }

  test('from inside the configuration directory, a relative name is that file', async () => {
    await answers();
    const inside = path.join(dir, '.foundry');
    assert.equal(verdict(outcome(await runShell(dir, store("cat > config.json <<'EOF'"), { cwd: inside }))), DENIED);
  });

  test('a quoted > is not a redirection', async () => {
    await answers();
    for (const c of ['echo "say \\"so\\" > .foundry/config.json"']) {
      assert.equal(writesSwitchboard(c, dir), true, c);
      assert.equal(onlyStoresText(c, dir), true, c);
    }
  });

  test('only an ordinary file, below no hidden directory, holds stored text', async () => {
    await answers();
    fs.writeFileSync(path.join(dir, 'one.json'), '{}');
    fs.linkSync(path.join(dir, 'one.json'), path.join(dir, 'two.json'));
    for (const [file, want] of [['docs/readme.md', true], ['new.md', true], ['.foundry/scratch/new.md', true], ['.claude/worktrees/w1/a.md', true],
      ['two.json', false], ['.vscode/tasks.json', false], ['.mcp.json', false], ['link/config.json', false], ['link/x.md', true], ['docs/../a.md', false], ['~/a.md', false]]) {
      assert.equal(onlyStoresText(`echo a > ${file}`, dir), want, file);
    }
  });

  test('PowerShell keeps the older rule', async () => {
    await answers();
    // A backslash escapes nothing there: the quotes close in other places, and the > is a redirection.
    const c = 'echo "a \\" > .foundry/config.json; echo "b \\"';
    assert.equal(onlyStoresText(c, dir), true, 'as Bash reads it');
    assert.equal(verdict(outcome(await runShell(dir, c, { shell: 'powershell' }))), DENIED);
  });

  test('the message says what to do with text and with a script', async () => {
    const { reason } = (await answers()).get('a heredoc fed to python3');
    assert.match(reason, /to create a file whose text only mentions one, use the Write tool/);
    assert.match(reason, /A script given to python3, node or a shell is code/);
  });
});

test('#272 no override reaches the rule, and the other rules still read the command', async () => {
  const dir = root({ overrides: [overrideFor('foundry-config-write')] });
  assert.equal(verdict(outcome(await runShell(dir, store("cat > .foundry/config.json <<'EOF'")))), DENIED);
  assert.equal(verdict(outcome(await runShell(dir, store("cat > .github/workflows/ci.yml <<'EOF'", 'on: push')))), 'ask/protected-path');
});

describe('the paths a command writes', () => {
  const cwd = '/work/project';
  const paths = (command) => writtenPaths(command, cwd);

  test('every path is absolute and in the order written', () => {
    assert.deepEqual(paths("mkdir -p a/b; cat > a/b/x.md <<'E'\nt\nE\ntee /tmp/y.json < a/b/x.md"), ['/work/project/a/b', '/work/project/a/b/x.md', '/tmp/y.json']);
    assert.deepEqual(paths('grep -rn "x > y" docs'), []);
  });

  test('after a cd a relative path is listed below both directories', () => {
    assert.deepEqual(paths('cd /tmp; echo a > x.md'), ['/work/project/x.md', '/tmp/x.md']);
  });

  test('null when a part of the command is not known, or the working directory is not', () => {
    for (const c of ['node x.mjs', 'echo a > x', 'echo $(date) > x.md', 'echo a > ~/x.md', 'cat -- x > y.sh', 'cd', 'cd a b', 'tee -i x.md', 'tee {a.md,b.md}', 'echo a > *.md', 'S=/a; echo a > new-$S/x.md', 'S=/a; echo a > "$S"x.md', '(S=/a; true); echo a > $S/x.md', 'S=/a; S=/b; echo a > $S/x.md', 'AB=/a; echo a > x.md',
      'cat "$(echo x)"', 'echo $(echo x)', 'mkdir -m 700 d', 'sort -o x.md y', 'uniq a b.md', 'grep -f x -O y', 'printf -v S x', 'S=/a T1=/b', '(echo a', 'a() { echo; }', 'gh issue create --web']) assert.equal(paths(c), null, c);
    assert.equal(writtenPaths('echo a > x.md', ''), null);
    assert.equal(writtenPaths('echo a > x.md', 'project'), null);
  });

  test('a long command is read in one pass', () => {
    const started = process.cpuUsage();
    const long = `cat > x.md <<'E'\n${'.foundry/config.json `node` $x "\n'.repeat(3000)}E`;
    assert.deepEqual(paths(long), ['/work/project/x.md']);
    const many = Array.from({ length: 3000 }, (_, i) => `echo a > d${i}.md`).join('\n');
    assert.equal(paths(many), null, 'more paths than are checked one by one');
    const { user, system } = process.cpuUsage(started);
    assert.ok(user + system < 2_000_000, `${user + system} microseconds of processor time`);
  });
});
