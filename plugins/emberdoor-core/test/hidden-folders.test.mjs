/**
 * A command inside another one runs in the folder where it stands: between double quotes, in backticks there, in the
 * body of a heredoc that the shell fills in, and in the text of an option. The commands here are judged as text: none is run.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';

import { startBudget, stepsUsed, stopBudget } from '../lib/judge-budget.mjs';
import { innerPlaces } from '../lib/nested-commands.mjs';
import { partsOf } from '../lib/lifted-heredocs.mjs';
import { judgeShellWrites } from '../lib/shell-writes.mjs';

const ROOT = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'hidden-')));
after(() => fs.rmSync(ROOT, { recursive: true, force: true }));
for (const dir of ['src/deep', 'docs']) fs.mkdirSync(path.join(ROOT, dir), { recursive: true });
const policy = { root: ROOT, chain: [ROOT], cfg: { protectedPaths: ['package-lock.json'], secretScan: false } };
/** 'ask' for the protected file, 'wide' when there is too much to check, else 'none'. */
const judge = (command, { dialect = 'bash', from = '' } = {}) => {
  const { protected: hit, unchecked } = judgeShellWrites(command, { policy, stateRoot: ROOT, cwd: path.join(ROOT, from), dialect });
  return hit ? 'ask' : unchecked ? 'wide' : 'none';
};
const each = (commands, wanted, options) => assert.deepEqual(commands.filter((c) => judge(c, options) !== wanted), []);

const HERE = 'rm package-lock.json';
const UP = 'rm ../package-lock.json';
const UP2 = 'rm ../../package-lock.json';
const SAID = [`echo "$(${UP})"`, `echo "a \`${UP}\`"`, `X="$(${UP})"`, `cat <<E\n$(${UP})\nE`, `cat <<E\nit's \`${UP}\`\nE`, `echo "$(echo a > ../package-lock.json)"`, `echo "\${X:-$(${UP})}"`, `git -c core.pager='${UP}' log`, `echo "$(bash <<'F'\n${UP}\nF\n)"`];

describe('a command inside another one is judged in the folder where it stands', () => {
  test('after every way to change the folder', () => {
    for (const go of ['cd src && ', 'cd src; ', 'cd src\n', 'cd src && ls && ', 'cd nosuch || cd src; ', 'pushd src; ', 'cd src; pushd deep; popd; ', 'D=src; cd $D; ', 'D=src; cd "$D" && ', 'cd docs; cd ../src; ', 'cd "$PWD/src"; ', 'if [ -d src ]; then cd src; fi; ', 'cd src; (cd deep); ']) each(SAID.map((said) => go + said), 'ask');
  });
  test('and in every place where it can stand', () => {
    each([`(cd src; echo "$(${UP})")`, `echo $(cd src; echo "$(${UP})")`, `echo "$(cd src; ${UP})"`, `echo "$(cd src; echo "$(${UP})")"`, `cd src; echo "$(cd deep; echo "$(${UP2})")"`, `cd src; cd deep; echo "$(${UP2})"`, `cd src; echo "$(echo "$(echo "$(echo "$(${UP})")")")"`,
      `cd src; bash -c 'echo "$(${UP})"'`, `bash -c 'cd src; echo "$(${UP})"'`, `cat <<E\n$(cd src; echo "$(${UP})")\nE`, `cd src; cat <<E\n$(cat <<F\n$(${UP})\nF\n)\nE`, `cd src; bash <<E\necho "\\$(${UP})"\nE`,
      `cd src; echo "$(${UP})" | cat`, `cd src; cat <(echo "$(${UP})")`, `for d in src; do cd $d; echo "$(${UP})"; cd ..; done`, `f() { cd src; echo "$(${UP})"; }; f`, `cd src\necho $(( 1 << 2\n+ 1 ))\n${UP}`, `cd src; echo "$(rm "$PWD/../package-lock.json")"`,
      `cd src && cat <<A <<B\na\nA\n$(${UP})\nB`, `cd src; ls; echo "$(ls)" "$(${UP})"`, 'F=package-lock.json; cd src; echo "$(rm ../$F)"',
      `c''d src; echo "$(${UP})"`, `cd src; cd deep && ls & echo "$(${UP})"`, `cd src; X="$(echo "a; cd deep; b")"; echo "$(${UP})"`, `cd src; echo "a\\"; cd deep; \\"b"; echo "$(${UP})"`, `cd src; X="$(echo "a\\"; cd deep; \\"b")"; echo "$(${UP})"`], 'ask');
    each(['cd src; powershell -Command "rm ../package-lock.json"', 'cd src; cmd /c "del ..\\package-lock.json"'], 'ask', { dialect: 'powershell' });
    each(['cd src; Write-Output "a `"b`" (rm ../package-lock.json)"'], 'none', { dialect: 'powershell' });
  });
  test('where the shell may have stayed in the folder before, in both', () => {
    for (const go of ['cd nosuch; ', 'cd src || true; ', 'cd src | cat; ', 'cd "$WHERE"; ']) each([`${go}echo "$(${HERE})"`, `${go}cat <<E\n$(${HERE})\nE`], 'ask');
    each([`cd src; cd .. | cat; echo "$(${UP})"`], 'ask'); // the plain reading is back where it began, the shell is not
    each([`cd ../docs | cat; echo "$(${UP})"`, `cd "$WHERE"; echo "$(${UP})"`], 'ask', { from: 'src' });
  });
  test('before the change of folder that it is a part of', () => {
    each([`cd "$(${HERE}; echo src)"`, `cd src; cd "$(${UP}; echo deep)"`, `cd src; cd deep <<E\n$(${UP})\nE`, `cd src; pushd "$(${UP}; echo deep)"`], 'ask');
  });
});

test('a change of folder inside it stays inside it', () => {
  each([`echo "$(cd src; ls)"; ${HERE}`, `echo \`cd src; ls\`; ${HERE}`, `echo "\`cd src\`"; ${HERE}`, `cat <<E\n$(cd src)\nE\n${HERE}`, `cd src; echo "$(cd deep; ls)"; echo "$(${UP})"`, `cd src; cat <<E\n$(cd deep)\nE\necho "$(${UP})"`], 'ask');
  each([`cat <<'E'\n$(cd src; echo "$(${UP})")\nE`, `echo "$(cd src; ls)" "$(${UP})"`, `(cd src); echo "$(${UP})"`, `cat <<E\n$(cd src)\nE\necho "$(${UP})"`], 'none');
});

test('what no shell runs, and what goes to another file, asks nothing', () => {
  for (const go of ['cd src; ', 'cd src && ', 'pushd src; ']) each([`echo '$(${UP})'`, `cat <<'E'\n$(${UP})\nE`, `echo "\\$(${UP})"`, `git commit -m "never ${UP}; it's (${UP}) > ../package-lock.json"`, `cat > a.md <<E\nnever ${UP}, it's (${UP}) > ../package-lock.json\nE`,
    'X="$(cat ../package-lock.json)"; echo "$(git rev-parse HEAD)" > a.txt', 'echo "$(rm ../docs/a.txt)"', 'echo "$(rm ../../package-lock.json)"', 'cp "$(git rev-parse --show-toplevel)/a.txt" b.txt'].map((said) => go + said), 'none');
});

test('each part is known by its place, and so is what runs inside it', () => {
  const inner = (text, options) => innerPlaces(text, options).map(([from, to]) => text.slice(from, to));
  assert.deepEqual(inner('a "$(b "$(c)") `d`" $(e "$(f)") \'$(g)\' "$(h'), ['b "$(c)"', 'd', 'f', 'h']);
  assert.deepEqual(inner("$'a\\'b' \"$(c)\""), ['c']);
  assert.deepEqual(inner("it's $(a \"$(b)\") `c`", { body: true }), ['a "$(b)"', 'c']);
  const { meta, hidden } = partsOf(`a && b "$(c; cat <<'E'\nx\nE\n)" | d <<F; e\n$(f)\nF\ng`);
  assert.deepEqual(meta.map((_, i) => hidden(i)), [{ part: 'a ', commands: [] }, { part: ` b "$(c; cat  <<'E' \nx\nE\n)" `, commands: ["c; cat  <<'E' \nx\nE\n"] }, { part: ' d  <<F \n$(f)\nF\n', commands: ['f'] }, { part: ' e', commands: [] }, { part: 'g', commands: [] }]);
  assert.deepEqual(partsOf('a "`t$(b)"', { pwsh: true }).hidden(0).commands, []);
});

test('a long script in another folder costs no more than its length asks for', () => {
  const shapes = { parts: 'echo "$(ls a)"; ', bodies: 'cat <<E\n$(ls a)\nE\n', walks: 'cd nosuch; echo "$(ls a)"; ', quotes: `echo "$(echo "$(echo "$(ls)")")"\n` };
  for (const [name, unit] of Object.entries(shapes)) {
    const most = { walks: 40 }[name] ?? 300;
    startBudget(() => { throw new Error(`${name}: too large`); }, { maxMs: Infinity, diskMs: Infinity });
    try { assert.equal(judge(`cd src; ${unit.repeat(most)}`), 'none', name); } finally { stopBudget(); }
    assert.ok(stepsUsed() < 4e6, `${name}: ${stepsUsed()}`);
  }
});
