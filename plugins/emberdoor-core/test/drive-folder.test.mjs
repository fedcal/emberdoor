/** One folder of Windows has many names, and the shell gates know it by each of them. Also run where there is no Windows. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { HERE, READY, WORK, real, startWindows } from './windows-paths.mjs';

const lib = (name) => import(new URL(`../lib/${name}.mjs`, import.meta.url).href);
const { COMMIT, REMOVAL, shellQuestions } = await lib('shell-questions');
const { placedCommands } = await lib('placed-commands');
const { judgeShellWrites } = await lib('shell-writes');
const { writesOwnConfig } = await lib('config-write-rule');
const { settingsHere } = await lib('hooks-off');
const { ALWAYS_PROTECTED, FOLD_CASE } = await lib('write-rules');
const { STATE_DIRS } = await lib('names');

const git = (dir, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, stdio: 'ignore' });
for (const [name, branch] of [['home', 'main'], ['other', 'side']]) {
  const dir = path.join(HERE, name);
  fs.mkdirSync(path.join(dir, 'docs'), { recursive: true });
  git(dir, 'init', '-q', '-b', branch);
  git(dir, 'commit', '-q', '--allow-empty', '-m', 'a');
  git(dir, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
  git(dir, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
}
const STATE = STATE_DIRS[0];
for (const dir of ['.claude', STATE, '.github/workflows']) fs.mkdirSync(path.join(HERE, 'home', dir), { recursive: true });
startWindows();

const HOME = `${WORK}\\home`;
const [letter, rest] = [HOME[0], HOME.slice(2)];
const slashed = rest.replaceAll('\\', '/');
/** The project's folder, or one below it, as Git Bash and as PowerShell take it. */
const inBash = (below = '') => [`/${letter.toLowerCase()}${slashed}${below}`, `"/${letter}${slashed}${below}"`, `//${letter}${slashed}${below}`, `/cygdrive/${letter.toLowerCase()}${slashed}${below}`,
  `/${letter}/../${letter}${slashed}${below}`, `${letter}:${slashed}${below}`, `${letter.toLowerCase()}:${slashed}${below}`,
  ...[`"${letter}:${rest}`, `'${letter}:${rest}`, `"${letter.toLowerCase()}:${rest}`].map((p) => p + below.replaceAll('/', '\\') + p[0]),
  `${letter}:${(rest + below.replaceAll('/', '\\')).replaceAll('\\', '\\\\')}`];
const inPwsh = (below = '') => [`${letter}:${rest}`, `"${letter}:${rest}`, `${letter.toLowerCase()}:${rest}`].map((p) => p + below.replaceAll('/', '\\') + (p[0] === '"' ? '"' : '')).concat(`${letter}:${slashed}${below}`);

const asked = (command, { cwd = HOME, pwsh = false } = {}) => shellQuestions(command, { cwd, roots: [HOME], commitLevel: 'ask', pwsh }).questions.map((q) => q.gate);
const policy = { root: HOME, chain: [HOME], cfg: { protectedPaths: [...ALWAYS_PROTECTED, '.claude/settings.json', '.github/workflows/**'], secretScan: false } };
/** What the gates on writes say: `own` for Emberdoor's settings, `claude` for those of Claude Code, else the rule that holds. */
function written(command, { cwd = HOME, pwsh = false } = {}) {
  const found = judgeShellWrites(command, { policy, stateRoot: HOME, cwd, dialect: pwsh ? 'powershell' : 'bash', watched: settingsHere({ cwd: HOME, projectDir: HOME }) });
  return writesOwnConfig(command, { cwd, pwsh }) ? 'own' : found.watched.length ? 'claude' : found.protected?.hit ?? null;
}
const each = (commands, says, wanted) => assert.deepEqual(commands.filter((c) => { const said = says(c); return JSON.stringify(said) !== JSON.stringify(wanted); }), []);

describe('a folder of Windows in each of its spellings', { skip: !READY && 'this Node cannot replace a module' }, () => {
  const pwsh = (says) => (c) => says(c, { pwsh: true });
  const elsewhere = (says) => (c) => says(c, { cwd: WORK });

  test('the settings of Claude Code are known after a change of folder', () => {
    each([...inBash().map((p) => `cd ${p} && echo x > .claude/settings.json`), ...inBash('/.claude').flatMap((p) => [`cd ${p} && echo x > settings.local.json`, `cd ${p}; cp /tmp/a settings.json`, `pushd ${p} && tee settings.json < a`])], elsewhere(written), 'claude');
    each(inBash().map((p) => `git -C ${p} checkout side -- .claude/settings.json`), elsewhere(written), 'claude');
    each([...inPwsh().map((p) => `cd ${p}; Set-Content .claude/settings.json x`), ...inPwsh('/.claude').flatMap((p) => [`Set-Location ${p}; Set-Content settings.json x`, `cd ${p}\n'x' > settings.json`])], (c) => written(c, { cwd: WORK, pwsh: true }), 'claude');
    each(inPwsh().map((p) => `git -C ${p} checkout side -- .claude/settings.json`), (c) => written(c, { cwd: WORK, pwsh: true }), 'claude');
  });
  test('also in a text for another shell', () => {
    each(inBash().slice(0, 7).map((p) => `bash -c 'cd ${p} && echo x > .claude/settings.json'`), (c) => written(c, { cwd: WORK, pwsh: true }), 'claude');
    each([`cd ${letter}:\\x; echo x > .claude/settings.json`, 'cd C:\\not\\there; echo x > .claude/settings.json'], written, 'claude');
  });
  test('and by their whole path', () => {
    each(inBash('/.claude/settings.json').flatMap((p) => [`echo x > ${p}`, `cp a ${p}`, `sed -i s/a/b/ ${p}`]), elsewhere(written), 'claude');
    each(inPwsh('/.claude/settings.json').map((p) => `Set-Content ${p} x`), (c) => written(c, { cwd: WORK, pwsh: true }), 'claude');
  });
  test('so are the settings of Emberdoor', () => {
    each([...inBash().map((p) => `cd ${p} && echo x > ${STATE}/config.json`), ...inBash(`/${STATE}`).flatMap((p) => [`cd ${p} && echo x > config.json`, `cd ${p}; rm overrides.json`, `git -C ${p} checkout side -- config.json`]), ...inBash(`/${STATE}/config.json`).map((p) => `echo x > ${p}`)], elsewhere(written), 'own');
    each([...inPwsh(`/${STATE}`).flatMap((p) => [`cd ${p}; Set-Content config.json x`, `git -C ${p} checkout side -- config.json`]), ...inPwsh(`/${STATE}/config.json`).map((p) => `Set-Content ${p} x`)], (c) => written(c, { cwd: WORK, pwsh: true }), 'own');
  });
  test('and the protected paths', () => {
    each([...inBash().flatMap((p) => [`cd ${p} && echo x > .github/workflows/ci.yml`, `git -C ${p} rm .github/workflows/ci.yml`]), ...inBash('/.github').map((p) => `cd ${p} && rm workflows/ci.yml`)], elsewhere(written), '.github/workflows/**');
    each(inPwsh('/.github').map((p) => `cd ${p}; Remove-Item workflows/ci.yml`), (c) => written(c, { cwd: WORK, pwsh: true }), '.github/workflows/**');
  });
  test('what is written elsewhere is not', () => {
    each([...inBash('/docs').flatMap((p) => [`cd ${p} && echo x > settings.json`, `cd ${p} && echo x > config.json`, `echo x > ${p}/a.md`]), 'echo x > docs/a.md', 'cd /d/work/home && echo x > .github/workflows/ci.yml', `echo "C:\\a" > docs/a.md`], written, null);
    each(inPwsh('/docs').map((p) => `cd ${p}; Set-Content settings.json x`), pwsh(written), null);
  });

  test('the removal or move of the project is asked about', () => {
    each([...inBash().flatMap((p) => [`rm -r ${p}`, `rm -rf ${p}/`, `mv ${p} /c/x`, `D=${p}; rm -r "$D"`]), `cd ${inBash()[0]}/.. && rm -r home`, `cd "${WORK}" && rm -r home`, `bash -c 'rm -r ${inBash()[0]}'`], elsewhere(asked), [REMOVAL]);
    each(inPwsh().flatMap((p) => [`Remove-Item -Recurse ${p}`, `cd ${p}; Remove-Item -Recurse .`]), (c) => asked(c, { cwd: WORK, pwsh: true }), [REMOVAL]);
    each([`cmd //c "rd /s /q ${HOME}"`, `cmd.exe /c rd /s /q "${HOME}"`, `cmd /d /c "rmdir /q /s ${inBash()[5]}"`, 'cmd //c "cd .. && rd /s/q home"', 'rd /s /q .', `rmdir /s /q ${inBash()[0]}`], asked, [REMOVAL]);
    each([`bash -c 'rm -rf ${inBash()[0]}'`], (c) => asked(c, { cwd: WORK, pwsh: true }), [REMOVAL]);
    each([`cmd /c rd /s /q ${HOME}`, `cmd /c "rmdir /s /q ${HOME}"`], pwsh(asked), [REMOVAL]);
  });
  test('a `cd` with no folder goes home, however HOME spells it', () => {
    const was = process.env.HOME;
    // `below` is HOME, in each spelling that a shell of Windows gives it, also with other capitals and a slash at the end.
    const homes = (below) => [`/${letter.toLowerCase()}${slashed}`, `/${letter}${slashed}`, `/cygdrive/${letter.toLowerCase()}${slashed}`, `//${letter}${slashed}`, `${letter}:${slashed}`, `${letter}:${rest}`, `${letter.toLowerCase()}:${slashed}`, ...(FOLD_CASE ? [`/${letter}${slashed.toUpperCase()}`] : [])]
      .flatMap((p) => [p + below, `${p}${below}/`]);
    const wrong = (below, commands, wanted, options) => homes(below).flatMap((home) => { process.env.HOME = home; return commands.filter((c) => JSON.stringify(asked(c, options)) !== JSON.stringify(wanted)).map((c) => `${home}: ${c}`); });
    try {
      assert.deepEqual(wrong('', ['cd; rm -r .', 'cd && rm -rf ../home', "bash -c 'cd; rm -r .'", 'cd; cd docs; rm -r ..'], [REMOVAL], { cwd: WORK }), []);
      // The mirror case: the command starts in the project, and the `cd` leaves it.
      for (const home of homes('')) { process.env.HOME = home; each(['cd && git commit -m a', 'cd; git commit -m a'], (c) => asked(c, { cwd: `${WORK}\\other` }), [COMMIT]); }
      assert.deepEqual(wrong('/docs', ['cd; rm -r .', 'cd && rm -rf build'], []), []);
      process.env.HOME = '/d/elsewhere';
      each(['cd; rm -r .', 'cd && rm -rf home'], asked, []);
      // PowerShell does not read HOME, and `cd` with no folder goes where the system says.
      assert.equal(placedCommands('cd; ls', 'C:/a', { pwsh: true }).at(-1).cwd, os.homedir().replaceAll('\\', '/'));
    } finally { if (was === undefined) delete process.env.HOME; else process.env.HOME = was; }
  });
  test('also when HOME is on a network share', { skip: real && 'asking Windows for a server that is not there takes long' }, () => {
    const was = process.env.HOME;
    const proj = '\\\\srv\\u\\p\\proj';
    const wrong = (homes, commands, wanted) => homes.flatMap((home) => { process.env.HOME = home; return commands.filter((c) => JSON.stringify(shellQuestions(c, { cwd: WORK, roots: [proj], commitLevel: 'ask' }).questions.map((q) => q.gate)) !== JSON.stringify(wanted)).map((c) => `${home}: ${c}`); });
    const spelled = (p) => [`//srv/u/${p}`, `//srv/u/${p}/`, `\\\\srv\\u\\${p.replaceAll('/', '\\')}`];
    try {
      assert.deepEqual(wrong(spelled('p'), ['cd; rm -r .', 'cd && rm -rf proj', "bash -c 'cd; rm -r .'"], [REMOVAL]), []);
      assert.deepEqual(wrong(spelled('p/proj'), ['cd; rm -r .', 'cd && rm -rf ../proj'], [REMOVAL]), []);
      assert.deepEqual(wrong(spelled('p'), ['cd; rm -r build', 'cd && rm -rf proj/build'], []), []);
      assert.deepEqual(wrong([...spelled('other'), '/srv/u/p'], ['cd; rm -r .', 'cd && rm -rf proj'], []), []);
    } finally { if (was === undefined) delete process.env.HOME; else process.env.HOME = was; }
  });
  test('that of another folder is not', () => {
    each([...inBash('/docs').map((p) => `rm -r ${p}`), 'rm -r /d/work/home', 'rm -r "D:\\work\\home"', 'rm -r /tmp/x', 'rd /s /q docs', 'rd /s /q', 'rmdir /s /q build', 'cmd //c "rd /s /q build"', 'cmd /c rd /s /q node_modules', `cmd //c "rd ${HOME}"`, 'cmd //c dir', `mv /c/x ${inBash()[0]}`, `echo "rm -r ${HOME}"`], asked, []);
    each([...inPwsh('/docs').map((p) => `Remove-Item -Recurse ${p}`), 'cmd /c rd /s /q dist'], pwsh(asked), []);
    assert.deepEqual(asked(`Remove-Item -Recurse /${letter}${slashed}`, { pwsh: true }), [], 'PowerShell knows no such name of a drive');
  });

  test('a commit on the default branch is asked about', () => {
    each(inBash().flatMap((p) => [`cd ${p} && git commit -m a`, `git -C ${p} commit -m a`, `cd "$X"; git -C ${p} commit -m a`]), elsewhere(asked), [COMMIT]);
    each(inPwsh().flatMap((p) => [`cd ${p}; git commit -m a`, `git -C ${p} commit -m a`]), (c) => asked(c, { cwd: WORK, pwsh: true }), [COMMIT]);
    const again = ['"..\\home"', "'.\\..\\home'", `"${WORK.replaceAll('\\', '/')}\\home"`, `$'${HOME.replaceAll('\\', '\\\\')}'`];
    each(again.flatMap((p) => [`cd ${p} && git commit -m a`, `git -C ${p} commit -m "a\\b"`]), (c) => asked(c, { cwd: `${WORK}\\other` }), [COMMIT]);
    each(['git commit -m "/c"', `git commit -m "${HOME}"`], asked, [COMMIT]);
  });
  test('one on a branch made in the same call is not, whichever way the folder is written', () => {
    for (const cwd of [HOME, letter.toLowerCase() + HOME.slice(1)]) {
      each(inBash().flatMap((p) => [`git switch -c f && cd ${p} && git commit -m a`, `git -C ${p} switch -c f && git commit -m a`, `git switch side; git -C ${p} commit -m a`]).filter((c) => !c.includes('side')), (c) => asked(c, { cwd }), []);
      each(inBash('/.claude/y').flatMap((p) => [`git worktree add -b y ${p} && cd ${p} && git commit -m a`, `git worktree add -b y .claude/y && git -C ${p} commit -m a`, `git worktree add -b y ${p} && cd .claude/y && git commit -m a`, `git init ${p} && cd ${p} && git commit -m a`]), (c) => asked(c, { cwd }), []);
    }
    each([`cd "${WORK}\\other" && git commit -m a`, `git -C '${WORK}\\other' commit -m a`], asked, []);
  });

  test('the text for another shell keeps its escapes', () => {
    each([`bash -c 'C:\\x; r\\m -r ../home'`, `eval 'C:\\x; r\\m -r .'`], asked, [REMOVAL]);
    each([`sh -c 'C:\\x a; git comm\\it -m a'`, `bash -c "C:\\x\\a.exe && git commit -m \\"a b\\""`], asked, [COMMIT]);
  });
  test('a path between quotes keeps its folders, and a backslash outside them is an escape', () => {
    const last = (c) => placedCommands(c, 'C:/a').at(-1);
    for (const c of ['rm -r "C:\\a b\\home"', "rm -r 'C:\\a b\\home'", 'rm -r "C:\\\\a b\\\\home"', 'D="C:\\a b\\home"; rm -r "$D"']) assert.deepEqual(last(c).args.map((a) => path.posix.normalize(a)), ['-r', 'C:/a b/home'], c);
    assert.equal(last('cd "C:\\a b" && rm -r home').cwd, 'C:/a b');
    assert.equal(last('cd "C:\\R & D;\\x" && ls').cwd, 'C:/R & D;/x');
    assert.deepEqual(last('rm -r /a\\ b').args, ['-r', '/a b']);
    assert.deepEqual(last("sed -n 's:\\(a\\):b:p' x").args[1], 's:(a):b:p');
  });
});
