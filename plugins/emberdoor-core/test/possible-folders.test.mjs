/**
 * Where a command can be in more than one folder (lib/possible-folders.mjs), the names it writes count in each of them.
 * The commands here are texts that the gate judges: none is run.
 */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { judgeShellWrites } = await import('../lib/shell-writes.mjs');

const ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-folders-')));
after(() => fs.rmSync(ROOT, { recursive: true, force: true }));
for (const dir of ['src', 'docs', '.github/workflows']) fs.mkdirSync(path.join(ROOT, dir), { recursive: true });
const policy = { root: ROOT, chain: [ROOT], cfg: { protectedPaths: ['.github/workflows/**'], secretScan: false } };
/** 'ask' for a protected file, 'wide' when there is too much to check, else 'none'. */
const judge = (command, { from = '.', dialect = 'bash' } = {}) => {
  const { protected: hit, unchecked } = judgeShellWrites(command, { policy, stateRoot: ROOT, cwd: path.join(ROOT, from), dialect });
  return hit ? 'ask' : unchecked ? 'wide' : 'none';
};
const each = (commands, wanted, options) => assert.deepEqual(commands.filter((c) => judge(c, options) !== wanted), []);

const FILE = '.github/workflows/ci.yml';
const WRITE = `cp a.yml ${FILE}`;
const below = { from: '.github' };
const pwsh = { dialect: 'powershell' };

describe('a name after a change of folder', () => {
  test('counts in the folder before it too, when the change may not have happened', () => {
    each([
      `cd nosuch; ${WRITE}`, `cd nosuch; cd src; ${WRITE}`, `cd src || true; ${WRITE}`, `false && cd src; ${WRITE}`, `true || cd src; ${WRITE}`, `true || cd src && ${WRITE}`, `false && cd src; cd docs; cd ..; ${WRITE}`,
      `if false; then cd src; fi; ${WRITE}`, `if false; then cd src; fi && ${WRITE}`, `if [ -d src ]; then cd src; else ${WRITE}; fi`, `if a; then cd src; elif b; then ${WRITE}; fi`,
      `while false; do cd src; done; ${WRITE}`, `for d in $LIST; do cd src; done; ${WRITE}`, `case $1 in a) cd src;; esac; ${WRITE}`, `case $1 in a) cd src;; b) ${WRITE};; esac`,
      `go() { cd src; }; ${WRITE}`, `function go { cd src; }; ${WRITE}`, `{ false && cd src; }; ${WRITE}`, `if a; then function go { ls; }; cd src; fi; ${WRITE}`,
    ], 'ask');
    each(['cd "$WHERE"; cp a.yml workflows/ci.yml', 'cd ../nosuch/.. || true; cp a.yml workflows/ci.yml'], 'ask', below);
  });

  test('counts in the folder before it too, when another shell changed its folder', () => {
    each([`cd src | cat; ${WRITE}`, `ls | cd src; ${WRITE}`, `cd src & ${WRITE}`, `cd src && ls & ${WRITE}`, `{ cd src; ls; } | cat; ${WRITE}`, `{ cd src; } & ${WRITE}`, `(cd src); ${WRITE}`,
      'cd src | cat; cd .github; cp a.yml workflows/ci.yml', 'cd src | cat; cd "$PWD/.github"; cp a.yml workflows/ci.yml'], 'ask');
  });

  test('counts in the folders before it, when the command goes back', () => {
    each([`pushd src; ls; popd; ${WRITE}`, `pushd src; popd && ${WRITE}`, `pushd src; pushd; ${WRITE}`, `cd src; cd -; ${WRITE}`, `cd src; cd ..; ${WRITE}`], 'ask');
    each(['pushd ../src; cd ../docs; pushd; cp a.yml workflows/ci.yml', 'pushd ../src; popd; cp a.yml workflows/ci.yml', 'cd ../src; cd - && cp a.yml workflows/ci.yml'], 'ask', below);
  });

  test('counts so for every way to write a file, and in a text that another shell runs', () => {
    each(['rm FILE', 'echo on > FILE', 'sed -i s/a/b/ FILE', 'git checkout side -- FILE', 'git -C .github checkout side -- workflows/ci.yml', 'cp ci.yml .github/workflows/', 'cat a | tee FILE', `bash -c 'rm FILE'`, 'D=.github; rm $D/workflows/ci.yml', '(rm FILE)']
      .map((write) => `cd src | cat; ${write.replace('FILE', FILE)}`), 'ask');
    each([`cd src; sh -c 'rm ${FILE}'; cd ..; cd src | cat; sh -c 'rm ${FILE}'`], 'ask');
  });

  test('counts in one folder only, where the command says which', () => {
    each([
      `cd src && ${WRITE}`, `cd src; ${WRITE}`, `(cd src; ${WRITE})`, `cd src || exit 1; ${WRITE}`, `cd src || exit 1\n${WRITE}`, `if [ -d src ]; then cd src; ${WRITE}; fi`, `{ cd src; ${WRITE}; }`, `cd nosuch && ${WRITE}`, `false && cd src && ${WRITE}`,
      `cd nosuch; cd "${ROOT}/src"; ${WRITE}`, `false && cd docs; cd "${ROOT}/src"; ${WRITE}`, `pushd src; ${WRITE}; popd`, '(cd nosuch; ls); rm a.txt', '(cd src | cat; cd .github; ls); cp a.yml workflows/ci.yml', 'cd .github/workflows; cat ci.yml; cd -; touch a.md', 'cd src | cat; cp a.yml b.yml', 'pushd src; npm test; popd; rm -f out.txt',
    ], 'none');
    each(['cd ..; cp a.yml workflows/ci.yml', 'cd ../src && cp a.yml workflows/ci.yml'], 'none', below);
  });

  test('in PowerShell', () => {
    each(['cd src; cd ..', 'Push-Location src; Pop-Location', 'if ($no) { cd src }', 'if ($no) { cd src } else { ls }', '1..2 | ForEach-Object { cd src }', '1..2 | ForEach-Object { ls; cd src }', 'cd nosuch'].map((go) => `${go}; Set-Content ${FILE} a`), 'ask', pwsh);
    each([`cd src; Set-Content ${FILE} a`, 'if ($no) { cd src }; Set-Content a.txt b'], 'none', pwsh);
  });
});

test('a second state folder is named where the folder is known, and not after a change to one that is not told', () => {
  const second = (command) => Boolean(judgeShellWrites(command, { policy, stateRoot: ROOT, cwd: ROOT }).second);
  fs.mkdirSync(path.join(ROOT, '.emberdoor'));
  assert.deepEqual(['mkdir .foundry', 'pushd src; popd; mkdir .foundry', 'cd src | cat; mkdir .foundry', 'cd "$WHERE"; mkdir .foundry', 'cd src; mkdir .foundry'].map(second), [true, true, true, false, false]);
  fs.rmdirSync(path.join(ROOT, '.emberdoor'));
});

describe('the folder of the command by its name', () => {
  test('is read however it is written', () => {
    each(['"$PWD/F"', '"${PWD}/F"', '"${PWD%/}/F"', '"$(pwd)/F"', '`pwd`/F', '"$(pwd -P)/F"', '~+/F'].map((word) => `cp a.yml ${word.replace('F', 'workflows/ci.yml')}`), 'ask', below);
    each(['"$PWD/F"', '"$pwd/F"', '"${pwd}/F"', '$pwd\\F', '"$($pwd.Path)/F"', '"$(Get-Location)/F"'].map((word) => `Set-Content ${word.replace('F', 'workflows/ci.yml')} a`), 'ask', { ...below, ...pwsh });
  });

  test('is read in a text that another shell runs, also in pieces', () => {
    each(["bash -c 'cp a.yml $P'WD/workflows/ci.yml", "sh <<< 'cp a.yml $P'WD/workflows/ci.yml", "env A=1 sh -c 'cp a.yml $P'WD/workflows/ci.yml", "bash -c $'cp a.yml \\x24\\x50WD/workflows/ci.yml'", 'bash -c \'cp a.yml "$PWD/workflows/ci.yml"\''], 'ask', below);
  });

  test('is each folder that the command can be in, and the one a value was made in', () => {
    each(['cd nosuch; rm "$PWD/workflows/ci.yml"', 'pushd ../src; popd; rm "$PWD/workflows/ci.yml"', 'cd ../src || true; rm "$PWD/workflows/ci.yml"', 'cd "$WHERE"; rm "$PWD/workflows/ci.yml"', 'D="$PWD/workflows"; rm "$D/ci.yml"', 'D=$(pwd); cd ../src; rm "$D/workflows/ci.yml"',
      'git -C workflows rm "$PWD/workflows/ci.yml"'], 'ask', below);
    each(['cd ../src && rm "$PWD/workflows/ci.yml"', 'rm "$PWD/ci.yml"', 'D=$PWD; cd ../src; rm "$D/a.txt"', 'cat "$(pwd)/workflows/ci.yml"'], 'none', below);
  });
});

test('many names are each checked in each folder, and only too many of them are asked about', () => {
  const names = (n, before = '') => Array.from({ length: n }, (_, i) => `"${before}f${i}"`).join(' ');
  each([`rm ${names(64)}`, `rm ${names(64, '$PWD/')}`, `cd nosuch; rm ${names(64)}`, `pushd src; popd; rm ${names(64)}`], 'none');
  each([`rm ${names(65)}`, `cd nosuch; rm ${names(65)}`], 'wide');
  each([`cd nosuch; rm ${names(63)} ${FILE}`, `rm ${names(63, '$PWD/')} "$PWD/${FILE}"`], 'ask');
  // With too many folders to follow, a name that depends on them is asked about, and a whole path is not.
  const many = Array.from({ length: 20 }, (_, i) => `cd n${i}; `).join('');
  each([`${many}rm ${FILE}`], 'ask');
  each([`${many}rm a.txt`, `${many}sh -c 'rm a.txt'`], 'wide');
  each([`${many}ls`, `${many}rm /tmp/a.txt`, `${many}npm test > /dev/null`], 'none');
});
