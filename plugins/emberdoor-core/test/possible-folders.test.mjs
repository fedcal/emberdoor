/**
 * Where a command can be in more than one folder (lib/possible-folders.mjs), the names it writes count in each of them.
 * The commands here are texts that the gate judges: none is run.
 */
import { PRODUCT_NAMES } from '../lib/names.mjs';
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { judgeShellWrites } = await import('../lib/shell-writes.mjs');
const { changeFolder, startFolders } = await import('../lib/possible-folders.mjs');
const { startBudget, stopBudget } = await import('../lib/judge-budget.mjs');

const ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-folders-')));
after(() => fs.rmSync(ROOT, { recursive: true, force: true }));
const PACKAGES = 40;
for (const dir of ['src', 'docs', '.github/workflows', ...Array.from({ length: PACKAGES }, (_, i) => `packages/p${i}/src`)]) fs.mkdirSync(path.join(ROOT, dir), { recursive: true });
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
  const OTHER = `.${PRODUCT_NAMES[0]}`;
  assert.deepEqual([`mkdir ${OTHER}`, `pushd src; popd; mkdir ${OTHER}`, `cd src | cat; mkdir ${OTHER}`, `cd "$WHERE"; mkdir ${OTHER}`, `cd src; mkdir ${OTHER}`].map(second), [true, true, true, false, false]);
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
  const many = Array.from({ length: 140 }, (_, i) => `mkdir n${i}; cd n${i} && ls && cd ..; `).join('');
  each([`${many}rm ${FILE}`], 'ask');
  each([`${many}rm a.txt`, `${many}sh -c 'rm a.txt'`], 'wide');
  each([`${many}ls`, `${many}rm /tmp/a.txt`, `${many}npm test > /dev/null`], 'none');
});

describe('a script that goes through many packages', () => {
  const over = (line, head = '') => `${head}${Array.from({ length: PACKAGES }, (_, i) => line.replaceAll('N', i)).join('\n')}`;
  const scripts = [
    'pushd packages/pN; npm test > t.log; popd', 'pushd packages/pN > /dev/null && npm test > t.log && popd > /dev/null',
    'cd packages/pN && npm ci && rm -f x.log && cd ../..', 'cd packages/pN && npm install && rm -f xN.log && cd ../..', 'cd packages/pN || { echo no; exit 1; }\nnpm ci > l.txt\ncd -', 'cd packages/pN; npm ci > l.txt; cd - > /dev/null',
    '[ -d packages/pN ] && cd packages/pN && make > log.txt && cd ../..', 'cd packages/pN && cd src && make > log.txt; cd "$(git rev-parse --show-toplevel)"', 'cd packages/pN; npm ci > l.txt; cp a "$OLDPWD/bN"; cd "$OLDPWD"',
    'git clone https://example.com/rN.git; cd rN; make > log.txt; cd ..', 'mkdir -p newN; cd newN; npm init -y > l.txt; cd ..', 'mkdir -p newN && cd newN && npm init -y > l.txt && cd ..', 'mkdir -p logs/pN && cd packages/pN && npm test > t.log && cd ../..',
  ].map((line) => over(line));
  const named = [
    'OLD=$(pwd); cd packages/pN; npm ci > l.txt; cp a "$OLD/bN"; cd "$OLD"', 'OLDN=$(pwd); cd packages/pN; npm ci > l.txt; cp a "$OLDN/bN"; cd "$OLDN"', 'OLD=$PWD && cd packages/pN && npm ci > l.txt && cp a "$OLD/bN"; cd "$OLD"',
    'cd packages/pN; HERE=$PWD; cp a "$HERE/bN"; cd ../..',
  ].map((line) => over(line)).concat(over('cd "$ROOT/packages/pN"; npm ci > l.txt; cp a "$ROOT/bN"; cd "$ROOT"', 'ROOT=$PWD\n'), over('cd packages/pN; npm test >> "$LOG" 2>&1; cd ../..', 'LOG="$PWD/all.log"\n'));

  test('is not too much to check, and the names it writes are checked', () => {
    each([...scripts, ...named], 'none');
    each([...scripts, ...named].map((script) => `${script}\n${WRITE}`), 'ask');
  });

  test('a value made from the folder of the command keeps the folder it was made in', () => {
    each(['D=$PWD; cd ../src; rm "$D/workflows/ci.yml"', 'D=$PWD; cd ../src; E=$D; cd ../docs; rm "$E/workflows/ci.yml"', 'D=$PWD; E=$D; cd ../src; D=$PWD; rm "$E/workflows/ci.yml"', 'D=$PWD; cd ../src; false && D=$PWD; rm "$D/workflows/ci.yml"',
      'D=$PWD; cd ../src; if a; then D=$PWD; fi; rm "$D/workflows/ci.yml"', 'D=$PWD; cd ../src; D=$PWD true; rm "$D/workflows/ci.yml"', 'D=$PWD; cd ../src; (D=$PWD); rm "$D/workflows/ci.yml"', 'export D=$PWD; cd ../src; rm "$D/workflows/ci.yml"', 'for d in "$PWD/workflows"; do cd ../src; rm "$d/ci.yml"; done', 'D=$PWD; cd ../src; cd "$D"; rm workflows/ci.yml'], 'ask', below);
    each(['$D = $PWD; cd ../src; Remove-Item "$D/workflows/ci.yml"'], 'ask', { ...below, ...pwsh });
    each(['cd ../src; D=$PWD; rm "$D/workflows/ci.yml"', 'D=$PWD; cd ../src; D=$PWD; rm "$D/workflows/ci.yml"'], 'none', below);
  });

  test('a value that may not be there yet is no folder that the command surely went to', () => {
    each(['cd $D; D=$PWD; cp a.yml "$PWD/workflows/ci.yml"', 'D=../src; E=$F; cd "$E"; F=../src; cp a.yml "$PWD/workflows/ci.yml"', 'if a; then D=../src; fi; cd $D; rm "$PWD/workflows/ci.yml"'], 'ask', below);
    each(['D=../src; cd $D; rm "$PWD/workflows/ci.yml"'], 'none', below);
  });

  test('a branch can end in another folder than the one after it', () => {
    each(['if a; then cd .github; else cd src; fi; cp a.yml workflows/ci.yml', 'case $1 in a) cd .github;; b) cd docs;; *) cd src;; esac; cp a.yml workflows/ci.yml'], 'ask');
  });

  test('`popd` and `cd -` go back to the folder before the last change', () => {
    each(['pushd ../src; pushd ../docs; popd; popd; cp a.yml workflows/ci.yml', 'pushd ../nosuch; popd; cp a.yml workflows/ci.yml', 'pushd ../src; false && pushd ../docs; popd; cp a.yml workflows/ci.yml', 'pushd ../src; pushd ../nosuch; popd; cp a.yml workflows/ci.yml', 'pushd ../src; popd | cat; popd; cp a.yml workflows/ci.yml',
      'cd ../src; cd ../nosuch; cd -; cp a.yml workflows/ci.yml', 'cd ../src; cd -; cd -; cd -; cp a.yml workflows/ci.yml', 'cd ../src; cd "$OLDPWD"; cp a.yml workflows/ci.yml'], 'ask', below);
  });
});

test('the folders in which a name counts, each by itself', () => {
  // The session is in `s`. W writes z.txt where the command is, V where `$D` says; `.` is the project, for a folder that is not told. `s/n` is not there.
  const ALL = ['.', 's', 's/a', 's/b', 's/c', 's/a/b', 's/b/a', 's/n'];
  for (const dir of ALL) if (dir !== 's/n') fs.mkdirSync(path.join(ROOT, dir), { recursive: true });
  const countedIn = (command, dialect = 'bash') => ALL.filter((dir) => judgeShellWrites(command.replace(/\bW\b/g, 'touch z.txt').replace(/\bV\b/g, 'touch "$D/z.txt"'),
    { policy: { root: ROOT, chain: [ROOT], cfg: { protectedPaths: [path.posix.join(dir, 'z.txt')], secretScan: false } }, stateRoot: ROOT, cwd: path.join(ROOT, 's'), dialect }).protected).join(' ');
  for (const [command, folders] of [
    ['cd a; cd b; cd -; W', '. s/a'],
    ['cd a; cd -; W', '. s'],
    ['cd a; cd -; cd -; W', '. s/a'],
    ['cd a; cd no; cd -; W', '. s s/a'],
    ['cd a; cd $OLDPWD; cd a; W', '. s/a'],
    ['pushd a; cd ../c; popd; W', 's s/c'],
    ['pushd a; pushd b; popd; W', 's/a s/a/b'],
    ['pushd a; pushd b; popd; popd; W', 's s/a/b'],
    ['pushd a; popd +1; W', 's s/a'],
    ['pushd a; if x; then popd; fi; cd b; popd; W', 's s/b s/a/b'],
    ['if x; then pushd a; fi; cd b; popd; W', 's s/b s/a/b'],
    ['pushd a && popd; W', 's s/a'],
    ['pushd a; cd b && popd; W', 's s/a/b'],
    ['pushd a; (popd); popd; W', 's s/a'],
    ['pushd a; (popd); W', 's/a'],
    ['(pushd a); cd c; popd; W', 's s/c'],
    ['cd b; (pushd a; popd; cd ../c); W', 's/b'],
    ['cd a; (cd b); cd -; W', '. s'],
    ['pushd a; popd; cd b; W', 's/b s/a/b'],
    ['pushd a; popd; cd b; cd -; W', '. s'],
    ['cd -; cd a; W', '. s/a'],
    ['cd -; cd a; cd -; W', '. s'],
    ['cd a; popd; W', 's s/a'],
    ['pushd a; popd; cd -; W', '. s/a'],
    ['pushd a; ls && popd; cd -; W', '. s s/a'],
    ['if x; then cd a; else cd b; fi; W', 's s/a s/b s/a/b'],
    ['D=a; cd $D; W', '. s/a'],
    ['D=a; if x; then D=b; fi; cd $D; W', '. s/a s/b'],
    ['D=$(ls); cd $D; W', '. s'],
    ['D=a; D=$(ls); cd $D; W', '. s s/a'],
    ['for D in a b; do cd $D; W; done', '. s s/a s/b'],
    ['D=$PWD; cd a; V', '. s'],
    ['E=$PWD; D=$E; cd a; E=$PWD; V', '. s'],
    ['D=$PWD; cd a; if x; then D=$PWD; fi; V', '. s s/a'],
    ['D=$PWD; cd a; (D=$PWD; ls); V', '. s s/a'],
    ['for D in "$PWD"; do cd a; V; done', '. s'],
    ['D=($PWD); cd a; V', '. s s/a'],
    ['function done { ls; }; if x; then function done { ls; }; cd a; fi; W', 's s/a'],
    ['cd no; cd a; W', 's s/a'],
    ['cd no; W', 's'],
    ['cd a; cd c; W', 's/a'],
    ['mkdir n; cd n; cd a; W', 's s/a s/n'],
    ['if x; then cd a; function if { ls; }; cd ../b; fi; W', 's s/b'],
    ['pushd a; popd; (cd b); D=$PWD; V', '. s'],
    ['pushd a; popd; cd b; D=$PWD; V', '. s/b s/a/b'],
    ['pushd a; (pushd b); popd; W', 's s/a'],
    ['pushd .; popd; cd a || ls; W', 's s/a'],
    ['pushd a; pushd b; popd +1; W', 's s/a s/a/b'],
    ['if x; then cd a; fi; pushd b; ls && popd; W', 's s/a s/b s/a/b'],
    ['if x; then cd a; fi; pushd b; ls || popd; W', 's s/a s/b s/a/b'],
    ['pushd a; popd; cd c; W', 's/c'],
    ['cd no; mkdir n; cd n; W', 's s/n'],
    ['pushd a; pushd; popd; W', '. s s/a'],
    ['D=$E; E=$PWD; cd a; V', '. s'],
    ['D=$E; E=$PWD; cd a; D=($PWD); V', '. s s/a'],
    ['D=$PWD; cd a; if x; then ls; D=$PWD; fi; V', '. s s/a'],
    ['D=$PWD; E=($PWD); cd a; D=$E; V', '. s s/a'],
    ['D=$PWD; cd a; (D=$PWD); V', '. s s/a'],
    ['D=a; read D; cd $D; W', '. s s/a'],
  ]) assert.equal(countedIn(command), folders, command);
  assert.equal(countedIn('$D = $PWD; cd a; $D = $PWD; V', 'powershell'), '. s/a');
});

test('what each reader of the folders does on its own', () => {
  // The name behind `function` is no keyword, even when it is spelled like one.
  each([`if a; then function done { ls; }; cd src; fi; ${WRITE}`], 'ask');
  // Following a long name from many folders is counted as work, for each of them.
  const places = Array.from({ length: 100 }, (_, i) => `/p${i}`);
  const state = { ...startFolders('/', { places, many: false }, []), folders: null, known: new Set(), unsure: new Set() };
  const steps = (to) => {
    startBudget(() => {}, { maxSteps: Infinity, maxMs: Infinity });
    changeFolder({ name: 'cd', args: [to], operands: [to] }, { to: () => 'a', told: () => null, before: ';', after: ';', home: null, isFolder: () => true }, { ...state });
    return stopBudget();
  };
  assert.ok(steps('a'.repeat(1001)) - steps('a') >= 100 * 1000);
  // A long text is no more work than its length asks for: what is nowhere is not asked about again and again.
  const work = (command) => {
    startBudget(() => {}, { maxSteps: Infinity, maxMs: Infinity, diskMs: Infinity });
    judge(command);
    return stopBudget();
  };
  const long = (part, times) => Array.from({ length: times }, (_, i) => part.replaceAll('N', i).replaceAll('M', i % 8)).join('');
  for (const [part, times, most] of [['cd src | cat; ', 1000, 8e5], ['cd src; cd src; cd ..; ', 400, 3e6], ['cd nN; ', 1000, 4e6], ['if a; then DM=$PWD; cd "$DM/packages/pM"; fi; ', 200, 1e6]]) {
    assert.ok(work(long(part, times)) < most, part);
  }
  // `cd` with no folder goes to the home folder, in the reading that knows it.
  const before = process.env.HOME;
  process.env.HOME = path.join(ROOT, '.github');
  try { each(['cd; cp a.yml workflows/ci.yml', 'cd ../src; cd && cp a.yml workflows/ci.yml'], 'ask', { from: 'docs' }); } finally { process.env.HOME = before; }
});
