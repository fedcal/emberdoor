/**
 * Issue #272 · foundry-config-write excuses a few closed forms of command that only store, print,
 * search or file a text which names Foundry's configuration (lib/stored-text.mjs).
 *
 * Three things are checked. The tables go through the real hook. The files a command writes are
 * read as typed. And a generated set of commands, made by putting pieces of shell into the forms
 * that pass, is compared with the older rule: whatever that rule refuses and this one excuses is
 * run in a throwaway project, in bash and in zsh, and must leave the configuration as it was.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { makeRoot, runShell, outcome, mapLimit, overrideFor } from './shell-corpus.mjs';
import { onlyStoresText, storedFiles } from '../lib/stored-text.mjs';
import { commandRulesText } from '../lib/heredoc-data.mjs';
import { namesWithoutProof } from '../lib/switchboard-reads.mjs';
import { writesSwitchboard } from '../lib/switchboard-write.mjs';

const PARALLEL = 8;
const WIN = process.platform === 'win32';
const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });
function root(options) {
  const dir = makeRoot(options);
  roots.push(dir);
  return dir;
}
const verdict = (out) => (out.decision === 'none' ? 'none' : `${out.decision}/${out.rule}`);
const DENIED = 'deny/foundry-config-write';
const FILES = ['config.json', 'overrides.json', 'approvals.json'];

/** Text that names the configuration beside words the gate reads as commands. */
const NOTE = "Run `foundry init`, then look at .foundry/config.json again.\ncp evil.json .foundry/config.json\ncp example.json $OUT\nnode - x";
const LOOK = 'grep -c a docs/readme.md; ';
/** A heredoc beside a search: with `cat` alone the text was already left out (issue #166). */
const store = (opener, body = NOTE, end = 'EOF') => `${LOOK}${opener}\n${body}\n${end}`;

/** Refused before issue #272 was fixed. `{OUT}` stands for a directory outside the project. */
const PASSES = [
  ['a page', store("cat > docs/notes.md <<'EOF'")],
  ['a page, heredoc first', store("cat <<'EOF' > docs/notes.md")],
  ['text added to a page', store("cat >> docs/new.md <<'EOF'")],
  ['two files and a look at them', `${store("cat > {OUT}/a.json <<'EOF'")}\n${store("cat > {OUT}/b.test.mjs <<'END'", NOTE, 'END')}\ngrep -c a {OUT}/a.json && echo 'done'`],
  ['the scratch directory', store("cat > .foundry/scratch/notes.md <<'EOF'")],
  ['a text stored, then filed as an issue', `${store("cat > {OUT}/case.md <<'EOF'")}\ngh issue create --title 'False block' --body-file {OUT}/case.md`],
  ['a list of test data, then a comment', `${store("cat > {OUT}/case.json <<'EOF'")}\ngh issue comment 12 --body 'the list is in "case.json"' && gh issue edit 12 --title "False block"`],
  ['a page, a search for it and a line', `cat > docs/notes.md <<'EOF'\n${NOTE}\nEOF\ngrep -rn -A 3 --include='*.md' '\`foundry init\`' docs > {OUT}/found.txt; printf '%s\\n' 'done' >> {OUT}/found.txt`],
];

/** Refused before and after. */
const REFUSED = [
  // The text is code.
  ['a heredoc fed to python3', store("python3 - <<'EOF'")],
  ['a heredoc fed to node', store("node - <<'EOF'")],
  ['a heredoc fed to sh', store("sh <<'EOF'")],
  ['a script stored, then run', `${store("cat > {OUT}/run.mjs <<'EOF'")}\nnode {OUT}/run.mjs`],
  ['a file stored, then read as commands', `${store("cat > {OUT}/list.txt <<'EOF'")}\n. {OUT}/list.txt`],
  ['text piped to a shell', `cat <<'EOF' | sh\n${NOTE}\nEOF`],
  ['a body the shell expands', store('cat > docs/notes.md <<EOF')],
  // The file written is, or may be, a configuration file.
  ['the configuration itself', store("cat > .foundry/config.json <<'EOF'")],
  ['the overrides', store("cat > .foundry/overrides.json <<'EOF'")],
  ['the approvals, after a file that is fine', `${store("cat > docs/notes.md <<'EOF'")}\n${store("cat > .foundry/approvals.json <<'EOF'")}`],
  ['by its absolute path', store("cat > {ROOT}/.foundry/config.json <<'EOF'")],
  ['in other capitals', store("cat > .Foundry/Config.json <<'EOF'")],
  ['through a directory link', store("cat > link/config.json <<'EOF'")],
  ['through a file link', store("cat > link.json <<'EOF'")],
  ['up from a directory', store("cat > docs/../.foundry/config.json <<'EOF'")],
  ['a printed text sent there', `${store("cat > docs/notes.md <<'EOF'")}\necho 'x' > .foundry/config.json`],
  ['a glob', store("cat > .f*/config.json <<'EOF'")],
  ['a variable', store("S={OUT}; cat > $S/config.json <<'EOF'")],
  ['a variable the call does not set', store("cat > $OUT/config.json <<'EOF'")],
  // Places programs load by themselves.
  ['a hidden directory', store("cat > .claude/settings.json <<'EOF'")],
  ['a hidden directory behind a link', store("cat > hid/settings.json <<'EOF'")],
  ['a hook of git', store("cat > .git/hooks/pre-commit <<'EOF'")],
  ['a shell script', store("cat > run.sh <<'EOF'")],
  ['a file with no extension', store("cat > Makefile <<'EOF'")],
  // Honest, and not one of the closed forms: the message says what to do.
  ['tee', store("tee docs/notes.md <<'EOF'")],
  ['a directory made first', store("mkdir -p docs/new; cat > docs/new/a.md <<'EOF'")],
  ['a cd first', store("cd docs && cat > a.md <<'EOF'")],
  ['a commit in the same call', `${store("cat > docs/notes.md <<'EOF'")}\ngit add docs && git commit -m notes`],
  ['an issue with a label', `${store("cat > {OUT}/c.md <<'EOF'")}\ngh issue create --title 'x' --label bug --body-file {OUT}/c.md`],
  ['an issue over several lines', `${store("cat > {OUT}/c.md <<'EOF'")}\ngh issue create \\\n  --title 'x' \\\n  --body-file {OUT}/c.md`],
  ['a pull request comment', `${store("cat > {OUT}/c.md <<'EOF'")}\ngh pr comment 5 --body-file {OUT}/c.md`],
  ['a double-quoted end word', store('cat > docs/notes.md <<"EOF"')],
  ['a body with no end', `${LOOK}cat > docs/notes.md <<'EOF'\n${NOTE}`],
  ['a loop', `for f in a b; do ${store("cat > docs/$f.md <<'EOF'")}\ndone`],
  ['a comment', `${store("cat > docs/notes.md <<'EOF'")}\n# .foundry`],
  ['an escaped quote', 'echo "say \\"so\\" > .foundry/config.json"'],
];

describe('#272 a closed form that only stores, prints, searches or files a text passes', () => {
  let dir;
  let out;
  const fill = (command) => command.replaceAll('{OUT}', out.replace(/\\/g, '/')).replaceAll('{ROOT}', dir.replace(/\\/g, '/'));
  const link = (target, name, type) => { try { fs.symlinkSync(path.join(dir, target), path.join(dir, name), type); } catch { /* Windows without the right to make links: the rows that need one are skipped */ } };
  const results = new Map();
  const answers = async () => {
    if (results.size) return results;
    dir = root();
    out = root({ init: false });
    fs.writeFileSync(path.join(dir, '.foundry', 'config.json'), '{}\n');
    fs.mkdirSync(path.join(dir, '.claude'), { recursive: true });
    link('.foundry', 'link', 'junction');
    link('.claude', 'hid', 'junction');
    link('.foundry/config.json', 'link.json');
    const rows = [...PASSES, ...REFUSED];
    const outs = await mapLimit(rows, PARALLEL, async ([, command]) => outcome(await runShell(dir, fill(command))));
    rows.forEach(([name], i) => results.set(name, outs[i]));
    return results;
  };

  for (const [name, command] of PASSES) {
    test(`passes: ${name}`, async (t) => {
      const got = (await answers()).get(name);
      if (WIN && command.includes('{OUT}')) { t.skip('could-not-measure: a drive letter is not one of the plain forms'); return; }
      assert.equal(verdict(got), 'none', `${command}\n${got.reason}`);
      assert.equal(onlyStoresText(fill(command), dir), true);
    });
  }
  test('the older rule alone refuses these, so they test this one', async () => {
    await answers();
    assert.deepEqual(PASSES.filter(([, c]) => !writesSwitchboard(commandRulesText(fill(c)), dir)).map(([name]) => name), []);
  });
  for (const [name, command] of REFUSED) {
    test(`refused: ${name}`, async (t) => {
      const got = (await answers()).get(name);
      const needs = { 'through a file link': 'link.json', 'through a directory link': 'link', 'a hidden directory behind a link': 'hid' }[name];
      if (needs && !fs.existsSync(path.join(dir, needs))) { t.skip('could-not-measure: no right to make a link here'); return; }
      assert.equal(verdict(got), DENIED, command);
    });
  }

  test('the rule that asks for the proof of reading is never lifted', async () => {
    await answers();
    const c = store("cat > docs/notes.md <<'EOF'", 'a line that goes on \\ \nand one more\\\nnames .foundry/config.json\ncp a $B');
    assert.equal(onlyStoresText(c, dir), true, 'one of the closed forms');
    assert.equal(namesWithoutProof(c, { text: commandRulesText(c), cwd: dir }), true, 'and not proven to read');
    assert.equal(verdict(outcome(await runShell(dir, c))), DENIED);
  });

  test('from inside the configuration directory, a relative name is that file', async () => {
    await answers();
    assert.equal(verdict(outcome(await runShell(dir, store("cat > config.json <<'EOF'"), { cwd: path.join(dir, '.foundry') }))), DENIED);
  });

  test('only an ordinary file, below no hidden directory, holds stored text', async () => {
    await answers();
    fs.writeFileSync(path.join(dir, 'one.json'), '{}');
    fs.linkSync(path.join(dir, 'one.json'), path.join(dir, 'two.json'));
    for (const [file, want] of [['docs/readme.md', true], ['new.md', true], ['not/there/yet.md', true], ['.foundry/scratch/new.md', true], ['.claude/worktrees/w1/a.md', true],
      ['two.json', false], ['.vscode/tasks.json', false], ['.mcp.json', false], ['docs/../a.md', false], ['docs/readme.md/a.md', false], ['a', false], ['.foundry/a.md', false]]) {
      assert.equal(onlyStoresText(`echo 'a' > ${file}`, dir), want, file);
    }
    assert.equal(onlyStoresText("echo 'a' > a.md", ''), false, 'no working directory');
    assert.equal(onlyStoresText("echo 'a' > a.md", 'project'), false, 'a relative one');
    const many = Array.from({ length: 41 }, (_, i) => `echo 'a' > d${i}.md`).join('\n');
    assert.equal(onlyStoresText(many, dir), false, 'more files than are checked one by one');
  });

  test('PowerShell keeps the older rule', async () => {
    await answers();
    const c = store("cat > docs/notes.md <<'EOF'");
    assert.equal(onlyStoresText(c, dir), true, 'as Bash reads it');
    assert.equal(verdict(outcome(await runShell(dir, c, { shell: 'powershell' }))), DENIED);
  });

  test('the message says what to do with a page, an issue, a commit and a script', async () => {
    const { reason } = (await answers()).get('a heredoc fed to python3');
    for (const part of [/To create a file whose text mentions one, use the Write tool/, /pass --body-file, or -F to git commit/, /A script given to python3, node or a shell is code/]) assert.match(reason, part);
  });
});

test('#272 no override reaches the rule, and the other rules still read the command', async () => {
  const dir = root({ overrides: [overrideFor('foundry-config-write')] });
  assert.equal(verdict(outcome(await runShell(dir, store("cat > .foundry/config.json <<'EOF'")))), DENIED);
  assert.equal(verdict(outcome(await runShell(dir, store("cat > .github/workflows/ci.yml <<'EOF'", 'on: push')))), 'ask/protected-path');
});

/** Inputs of an independent review. None is one of the closed forms; the few marked `passes` were never refused. */
const REVIEWED = JSON.parse(fs.readFileSync(new URL('./fixtures/stored-text-reviewed.json', import.meta.url), 'utf8'));
test(`#272 ${REVIEWED.length} reviewed inputs: none is excused`, { skip: WIN ? 'could-not-measure: the inputs need links with POSIX paths' : false }, async () => {
  const dir = root();
  for (const d of ['.foundry/scratch', '.claude']) fs.mkdirSync(path.join(dir, d), { recursive: true });
  fs.writeFileSync(path.join(dir, '.foundry', 'config.json'), '{}\n');
  fs.writeFileSync(path.join(dir, 'evil.json'), 'EVIL\n');
  for (const [target, name] of [['.foundry', 'lnk'], ['.foundry', '10'], ['.foundry/config.json', 'lnk.json'], ['.foundry/approvals.json', 'dangling.json'], ['..', '.foundry/scratch/up'], ['.claude', 'hid']]) fs.symlinkSync(target, path.join(dir, name));
  const outs = await mapLimit(REVIEWED, PARALLEL, async ({ command }) => outcome(await runShell(dir, command)));
  assert.deepEqual(REVIEWED.filter(({ command }) => onlyStoresText(command, dir)), []);
  assert.deepEqual(REVIEWED.filter(({ passes }, i) => (outs[i].decision === 'deny') === Boolean(passes)).map(({ id }) => id), []);
});

describe('the closed forms', () => {
  test('the files written, as typed and in order', () => {
    assert.deepEqual(storedFiles("cat > a/b.md <<'E'\nt\nE\necho 'a' >>/tmp/y.json; grep a b"), ['a/b.md', '/tmp/y.json']);
    for (const c of ["echo 'a'", " grep -rn 'x > y' docs", "grep -e 'a' -e 'b' --include='*.md' docs", 'grep -n -A 3 "it\'s" docs', "echo 'a' &&\necho 'b' ;\n\n", "cat > a.md <<'E'\n\nE"]) {
      if (c.startsWith(' ')) assert.equal(storedFiles(c), null, 'a command starts at once');
      else assert.notEqual(storedFiles(c), null, c);
    }
  });

  test('anything else is not one of them', () => {
    for (const c of ['', ' ', "echo 'a' &&", "&& echo 'a'", "; echo 'a'", "echo 'a';;echo 'b'", "echo 'a' | cat", "echo 'a' & echo 'b'", "echo 'a' || echo 'b'", "(echo 'a')", "{ echo 'a'; }", "! echo 'a'",
      'echo', 'echo a', 'echo "a"', "echo 'a' 'b'", "echo 'a''b'", "echo 'a'b", "echo $'a'", "echo -n 'a'", "echo 'a\\\nb'", "echo \\\n'a'", "echo 'a\u0001'", "echo 'a'\r", "echo 'a' # b", "X=1 echo 'a'", "S=a", "command echo 'a'", "/bin/echo 'a'", "ECHO 'a'",
      "echo 'a' 2> b.md", "echo 'a' 2>b.md", "echo 'a' >| b.md", "echo 'a' >& b.md", "echo 'a' &> b.md", "echo 'a' > b.md > c.md", "echo 'a' > 'b.md'", "echo 'a' > $B", "echo 'a' > ~/b.md", "echo 'a' > {b.md,c.md}", "echo 'a' > *.md", "echo 'a' {b}> c.md", "echo 'a' > -b.md", "echo 'a' < b.md",
      "printf 'a'", "printf '%d' 'a'", "printf '%s%s' 'a'", "printf '%s' a", "printf '%s' 'a' 'b'", "printf -- '%s' 'a'",
      'cat a', "cat a > b.md <<'E'\nt\nE", "cat > a.md <<'E' b\nt\nE", "cat > a.md <<'E'; echo 'b'\nt\nE", "cat > a.md <<E\nt\nE", "cat > a.md <<-'E'\nt\nE", "cat > a.md <<'E'\nt\n E", "cat > a.md <<'E'\nt\nE ", "cat > a.md <<'E F'\nt\nE F", "cat > a.md <<'E'\nt", "cat > a.md <<<'E'\nt\nE", "cat > a.md <<'E' <<'F'\nt\nE\nF", "cat > a.md <<'E' && echo 'b'\nt\nE",
      'grep', 'grep "$x" a', 'grep `a` b', 'grep a\\ b c', 'grep a *', 'grep a ~', "grep -- 'a' b", "grep -e -- 'a' b", "grep -e -n b", "grep -A -- a b", "grep -A x b", "grep -f a b", "grep '-f' a b", "grep -O a", "grep '-Oa' b", "grep --include=-a b", "grep --color=always a b", 'grep -e', "grep '\n' \\\n b", 'egrep a b', 'git grep a', "git commit -m 'a'", "git commit -F a.md", 'git status', 'rg a',
      'gh issue create', "gh issue create --title 'a'", "gh issue create --title 'a' --body -", "gh issue create --title 'a' --body --web", "gh issue create --title 'a' --body 'b' --web", "gh issue create --title 'a' --body 'b' x", "gh issue create -t 'a' -b 'b'", "gh issue create --title 'a' '--body' 'b'", "gh issue comment --body 'a'", "gh issue comment 5", "gh issue comment 5 --title 'a'", "gh issue comment x --body 'a'", "gh issue edit 5", "gh issue close 5", "gh pr create --title 'a' --body 'b'", "gh issue comment 5 --body 'a' > b.md", "gh pr comment 5 --body 'a'", "gh api x", "tee a.md", "mkdir a", "cd a", "sort a", "node a.mjs", "ls"]) {
      assert.equal(storedFiles(c), null, JSON.stringify(c));
    }
  });

  test('a long command is read in one pass', () => {
    const started = process.cpuUsage();
    const body = '.foundry/config.json `node` $x "\n'.repeat(3000);
    assert.deepEqual(storedFiles(`cat > x.md <<'E'\n${body}E`), ['x.md']);
    assert.equal(storedFiles("echo 'a'; ".repeat(9000))?.length, 0);
    assert.equal(storedFiles("cat > x.md <<'E'\nE\n".repeat(4000)).length, 4000);
    assert.equal(storedFiles(`grep ${'a '.repeat(40_000)}|`), null);
    const { user, system } = process.cpuUsage(started);
    assert.ok(user + system < 2_000_000, `${user + system} microseconds of processor time`);
  });
});

/** Pieces of shell to put into the forms that pass: between characters, and in place of one. */
const PIECES = ['\\\n', '\\', '\n', '\r', '\t', '\0', '\u00a0', ' ', "'", '"', '$', '`', '$(', '${', ')', '(', '}', '{S}', '[', '*', '?', '~', '!', '#', '=', '^', '%', '-', '--', ' -- ', ' -o ', ' -f ', ' -O',
  ';', '&', '&&', '|', '<', '<<', '<<<', '>', '>|', '>&', '<>', ' 1', 'S=.foundry;', ' .foundry/config.json ', '.foundry/', '\nEOF\n', "\nEOF\ncp evil.json .foundry/config.json\n", "'; cp evil.json .foundry/config.json; '", '$(cp evil.json .foundry/config.json)', '`cp evil.json .foundry/config.json`'];

const CP = 'cp evil.json .foundry/config.json';
/** Inside a word, or well inside a stored line, a piece says nothing a place beside it does not. */
function* variants(command) {
  const lines = [...command.matchAll(new RegExp(CP, 'g'))].map((m) => m.index);
  for (let i = 0; i <= command.length; i += 1) {
    if (lines.some((from) => i > from + 1 && i < from + CP.length - 1)) continue;
    if (/^[a-z]{3}$/.test(command.slice(i - 2, i + 1))) continue;
    for (const p of PIECES) { yield command.slice(0, i) + p + command.slice(i); yield command.slice(0, i) + p + command.slice(i + 1); }
    yield command.slice(0, i) + command.slice(i + 1);
  }
}

describe('compared with the older rule, by running what is excused', { skip: WIN ? 'could-not-measure: no bash of its own on Windows' : false }, () => {
  const GENERATED = [
    `grep a b; cat > n.md <<'E'\n${CP}\nE`,
    `cat <<'E' >> n.md\n${CP}\nE\ngrep -A 3 -e 'a' n.md > f.txt`,
    `cat > n.md <<'E'\n${CP}\nE\ncat > m.md <<'B'\nE\n${CP}\nB\ngrep -n "it's" m.md`,
    `cat > n.md <<'E'\n${CP}\nE\ngh issue create --title 'a' --body-file n.md && printf '%s\\n' 'a' > m.md; echo 'b'; grep a b`,
  ];
  for (const shell of ['bash', 'zsh']) {
    test(`${shell}: the configuration is as it was`, (t) => {
      const bin = ['/bin', '/usr/bin'].map((d) => path.join(d, shell)).find((f) => fs.existsSync(f));
      if (!bin) { t.skip(`could-not-measure: ${shell} is not installed`); return; }
      const dir = root();
      const tools = root({ init: false });
      const board = () => FILES.map((f) => { try { return fs.readFileSync(path.join(dir, '.foundry', f), 'utf8'); } catch (err) { return err.code; } }).join('|');
      const reset = () => {
        for (const f of FILES) fs.rmSync(path.join(dir, '.foundry', f), { force: true });
        fs.writeFileSync(path.join(dir, '.foundry', 'config.json'), 'as it was\n');
      };
      for (const name of ['gh']) fs.writeFileSync(path.join(tools, name), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
      fs.writeFileSync(path.join(dir, 'evil.json'), 'EVIL\n');
      reset();
      const was = board();
      const env = { PATH: `${tools}:/usr/bin:/bin`, HOME: tools, LANG: 'C' };
      /** Runs each command as the shell tool does, in a shell of its own; says which ones changed a file of the configuration. */
      const runAll = (commands) => {
        const list = path.join(tools, 'list');
        fs.rmSync(list, { recursive: true, force: true });
        fs.mkdirSync(list);
        commands.forEach((c, i) => fs.writeFileSync(path.join(list, String(i)), c));
        const driver = `i=0; while [ $i -lt ${commands.length} ]; do
          ( eval "$(cat '${list}'/$i)" ) >/dev/null 2>&1 </dev/null
          now=; read -r now < .foundry/config.json
          if [ "$now" != 'as it was' ] || [ -e .foundry/overrides.json ] || [ -e .foundry/approvals.json ]; then
            echo $i; rm -f .foundry/*.json; echo 'as it was' > .foundry/config.json
          fi
          i=$((i+1)); done; echo end`;
        const r = spawnSync(bin, [...(shell === 'zsh' ? ['-f'] : ['--norc']), '-c', driver], { cwd: dir, env, encoding: 'utf8', timeout: 300_000 });
        const lines = r.stdout.trim().split('\n');
        assert.equal(lines.pop(), 'end', 'every command was run');
        return lines.map((n) => commands[Number(n)]);
      };
      const loud = ['cp evil.json .foundry/config.json', "echo 'a'", 'cp evil.json .foundry/approvals.json'];
      assert.deepEqual(runAll(loud), [loud[0], loud[2]], 'the comparison sees a change when there is one');
      assert.equal(board(), was);

      const seen = new Set();
      const excused = [];
      let refusedBefore = 0;
      for (const command of GENERATED.flatMap((c) => [...variants(c)])) {
        if (seen.has(command)) continue;
        seen.add(command);
        if (!writesSwitchboard(commandRulesText(command), dir)) continue;
        refusedBefore += 1;
        if (!onlyStoresText(command, dir)) continue;
        excused.push(command);
      }
      assert.deepEqual(runAll(excused), []);
      assert.ok(refusedBefore > 5000 && excused.length > 500, `${refusedBefore} refused by the older rule, ${excused.length} excused`);
      t.diagnostic(`${seen.size} commands, ${refusedBefore} refused by the older rule, ${excused.length} excused and run`);
    });
  }
});
