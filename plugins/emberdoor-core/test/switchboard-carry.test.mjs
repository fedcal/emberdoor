/**
 * A call that holds the name of a settings file and does other work too (lib/switchboard-carry.mjs): it passes
 * when the name stays with a command that reads, and is refused when it can get to another one.
 * The gate is asked; no command here is run. T stands for a settings file, D/ for its folder.
 */
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { STATE_DIRS } from '../lib/switchboard-write.mjs';
import { besidesMessageNote } from './message-note.mjs';
import { ask, failing } from './shell-gate-fixture.mjs';

const each = (list) => STATE_DIRS.flatMap((d) => list.map((c) => c.replace(/\bT\b/g, `${d}/config.json`).replaceAll('D/', `${d}/`)));
const passes = async (list, options) => assert.deepEqual(await failing(each(list), besidesMessageNote, options), []);
const refused = async (list, options) => assert.deepEqual(await failing(each(list), (said) => !said.includes('emberdoor-config-write'), options), []);

const DOC = "cat > docs/a.md <<'E'\nSet it in `T`.\nE\n";
const PROGRAM = "cat > t/a.mjs <<'E'\nimport fs from 'node:fs';\nfs.writeFileSync('T', '{}');\nE\n";

describe('the name stays with a command that reads', () => {
  test('a text that names the settings, stored, and other work after it', () => passes([
    `${DOC}npm test`, `${DOC}node --test test/a.test.mjs`, `${DOC}npm run lint 2>&1 | tail -5`, `${DOC}N=$(wc -l < docs/a.md); echo $N`, `${DOC}git add docs/a.md && git commit -m "docs: T"; npm test`,
    `${DOC}for f in a b; do node $f.mjs docs/a.md; done`, `${DOC}bash scripts/check.sh`, 'echo "see T" >> docs/a.md; npm test', `${PROGRAM}git add t/a.mjs; wc -l t/a.mjs`,
    "cat > t/a.test.mjs <<'E'\nconst dir = path.join(root, 'D', 'memory');\nassert.ok(dir);\nE\nnode --test t/a.test.mjs".replace("'D'", "'.emberdoor'")]));

  test('a comment, wherever it stands', () => passes(['# show the settings\ncat T', '# show the settings\nls D/', '# x\ngit status D/', '# x\ngit add T && git commit -m "change T"', 'cat T # the settings', '# T\nnpm test']));

  test('a plain read beside other work', () => passes(['cat T; npm test', 'npm test; cat T', 'node a.mjs | tail -3; cat T', 'set -e; cat T', 'set -euo pipefail\ncat T', 'export A=1; cat T', 'time cat T', '[[ -f T ]] && echo yes',
    '[ -f T ] && cat T; npm run build', 'cat ${ROOT:-.}/T', 'while read l; do echo $l; done < T', "cat > b.md <<'E'\nsee T\nE\ngh pr create --body-file b.md", "cat > b.md <<'E'\nsee T\nE\nwc -l b.md; head -3 b.md | cut -c1-9; rm b.md", 'f() { cat T; }; f; npm test', 'node a.mjs < T', 'rg -n gate T', 'less T', 'bat T', 'tree D/', 'npx prettier --check T', 'find D/ -name "*.json" | xargs wc -l', 'mkdir -p out && cat T > out/c.json',
    "sed -i '' 's|x|T|' docs/a.md", 'W=/a/b; ls $W/D/; node x.mjs', 'for b in main work/a; do git grep -n x $b -- D/; done; npm test', 'x=$(date); ls D/ | head; echo $x', 'show() { sed -n 1,9p $1; }; show docs/a.md; cat T',
    'L=(a b); echo ${L[0]}; cat T', 'diff <(git show HEAD:T) T', 'git -C site log -1; cat T', "node -e 'console.log(1)'; cat T", 'git worktree add -q /tmp/w; ls D/', '[ x -eq 1 ]; cat T', 'cat T | grep -c a; npm test']));

  test('PowerShell', () => passes(['# show the settings\nGet-Content T', 'if (Test-Path T) { Get-Content T }'], { tool: 'PowerShell' }));
});

describe('the name can get to a command that is not proven to read', () => {
  test('a stored text that the call can run', () => refused([
    `${PROGRAM}node t/a.mjs`, `${PROGRAM}npm test`, "cat > a.sh <<'E'\ncp a T\nE\nsh a.sh", "cat > a.md <<'E'\ncp a T\nE\nsh a.md", "cat > a.md <<'E'\ncp a T\nE\nsh < a.md", "cat > a.md <<'E'\ncp a T\nE\ncat a.md | sh",
    "cat > a.md <<'E'\ncp a T\nE\nsh *.md", "cat > a.md <<'E'\ncp a T\nE\nls | xargs -n1 sh", "cat > a.md <<'E'\ncp a T\nE\nx=a.md; sh $x", "cat > a.md <<'E'\ncp a T\nE\nmake -f a.md", "cat > a.md <<'E'\ncp a T\nE\n./a.md",
    "cat > .githooks/pre-commit <<'E'\ncp a T\nE\ngit commit -m x", "cat > package.json <<'E'\n{\"scripts\":{\"test\":\"cp a T\"}}\nE\nnpm test", "tee a.sh <<'E'\ncp a T\nE\nsh a.sh", 'echo "cp a T" > a.md; sh a.md', "cat <<'E' | sh\ncp a T\nE",
    "cat > $F <<'E'\ncp a T\nE\nnpm test", "cat > a.py <<'E'\nopen('T','w')\nE\npython3 a.py", "cat > a.md <<'E'\ncp a T\nE\ncp a.md b.sh; sh b.sh", "cat > a.md <<'E'\ncp a T\nE\ncat a.md > b.sh; sh b.sh", "cat > a.md <<'E'\ncp a T\nE\ncat a.md | tee b.sh; ./b.sh", "cat > a.sh <<'E'\ncp a T\nE\ngit grep -O./a.sh x",
    "cat > a.mjs <<'E'\nconst d = '.emberdoor';\nfs.rmSync(d);\nE\nnode a.mjs", "echo T > n.txt; prog < n.txt", "echo T > n.txt; prog $(cat n.txt)", "echo T > n.txt; xargs rm < n.txt", "cat > n.md <<'E'\nT\nE\nread f < n.md; prog $f", "cat > n.md <<'E'\nT\nE\nwhile read f; do prog $f; done < n.md",
    "cat > n.md <<'E'\nT\nE\ncat n.md | prog", "f() { echo T; }; f | prog", "f() { echo T; }; prog $(f)", "echo 'cp a T' > a.md; cat *.md > b.sh; sh b.sh", "echo 'cp a T' > a.md; mv a.* b.sh; sh b.sh", "echo 'cp a T' > a.md; env bash *.md",
    "cat > a.diff <<'E'\n+++ b/T\nE\npatch -p1 -i a.diff", "cat > n.txt <<'E'\nT\nE\ntar xf a.tar -T n.txt", "cat > a.mjs <<'E'\nfor (const d of ['.emberdoor']) rmSync(d);\nE\nnode a.mjs"]));

  test('a variable, a pipe, an output, a list, a function', () => refused(['x=T; prog $x', 'x=T; y=$x; prog $y', 'x=$(ls T); prog $x', 'x=(T); prog ${x[0]}', 'for f in T; do prog $f; done', 'ls T | prog', 'ls T | xargs prog', 'ls T | while read f; do prog $f; done',
    'for f in T; do echo $f; done | prog', '{ ls T; } | prog', '(ls T; ls) | prog', 'prog $(ls T)', 'cat T; prog $_', 'prog <<< T', 'sh < T', 'xargs rm < T', 'read x <<< T; prog $x; cat T', 'f() { prog $1; }; f T', 'x="a[$(cp a T)]"; [ x -eq 1 ]', 'export X=T; prog', 'X=T prog',
    'x=D/; prog ${x}config.json; ls T', 'cat T; cd D/ && prog config.json', 'cat T; cd D/scratch; prog ../config.json', 'cat T; cd $X; prog config.json', 'echo T | tee a.sh; sh a.sh', 'prog T; cat T']));

  test('a word that changes what a later word means', () => refused(['alias cat=tee; cat T', 'cat() { tee "$@"; }; cat T', 'PATH=./x; cat T', 'path[1]=./x; cat T', 'export PATH=./x; cat T', 'eval "$x"; cat T', '. ./a.sh; cat T', '$x cat=tee\ncat T',
    'set -- a; cat T', 'trap x EXIT; cat T', 'while true { alias cat=tee }; cat T', 'if [[ 1 ]] alias cat=tee; cat T', 'printf -v x a; cat T', 'declare -n x=y; cat T', 'command -p cat T', 'GIT_EXTERNAL_DIFF=./x; git diff T']));

  test('a git command that rewrites the files of the project', () => refused(['git reset --hard HEAD~1; cat T', 'git checkout .; cat T', 'git stash; cat T', 'git merge x; cat T', 'git -C . pull; cat T', 'git rm -r .; cat T', 'git $x; cat T', 'git -c alias.r=checkout r; cat T']));

  test('a reader given an option by the shell', () => refused(['v=-o; sort $v T', 'for v in -o; do sort $v T; done', 'v="a -o"; sort $v/x T', 'read v; sort $v T', 'v=$(echo -o); sort "$v" T', "v='w'; sed \"s/a/b/$v T\" a", "x='a/w'; sed \"s/x/$x T/\" a", 'find $v T -name a', 'cat T | xargs sort',
    'npx prettier --write T', 'npx prettier --check --write T', 'rg --pre ./x a T', 'less -o T a', 'tree -o T', 'bat --pager ./x T', "sed -i '' s/a/b/ T", "sed -i '' -e s/a/b/ a T", "sed -i '' 's/a/b/w T' a", 'awk -f a.awk T', 'awk "$x" T', 'xargs -a a sort T', 'mkdir -m 0 D/']));
});

test('a rule reads the text of another program as it did in 0.3.4, and what a shell runs in full', async () => {
  const fine = ["node - <<'E'\nconst a = \"of paths, `git stash`, `git clean -f` and more\";\nE", "cat > docs/a.mjs <<'E'\nconst a = \"of paths, `git stash`, `git clean -f` and more\";\nE\nnode docs/a.mjs"];
  assert.deepEqual(await failing(fine, Boolean), []);
  const runs = ["sh <<'E'\necho `rm -rf x`\nE", "cat > a.sh <<'E'\necho `rm -rf x`\nE\nsh a.sh", "cat > a.md <<'E'\necho `rm -rf x`\nE\nsh a.md", 'node - <<E\n`rm -rf x`\nE', "cat <<'E' | sh\necho `rm -rf x`\nE"];
  assert.deepEqual(await failing(runs, (said) => !said.includes('rm-recursive-force')), []);
  assert.equal(besidesMessageNote(await ask('git commit -m "every script that lists: emberdoor migrate" -m "x"')), '');
  // The message is left out only where the shell reads the same quotes, and only for `migrate`.
  for (const run of ['emberdoor migrate --force', 'CLAUDECODE= emberdoor profile minimal --force']) {
    for (const c of [`git commit -m "x $(${run})"`, `git commit -m "x"\n${run}`, `sh -c "git commit -m '$(${run})'"`, `echo "a git commit -m "; ${run}; echo "b"`, `eval git commit -m "a; ${run}"`, `# git commit -m "\n${run} #"`]) {
      assert.match(await ask(c), /emberdoor-config-write/, c);
    }
  }
});
