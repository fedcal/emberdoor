/**
 * On Windows some names stand for another file. The gates on writes trust plain names only, and ask about the others.
 * The commands here are texts that the gates judge: none is run. Also run where there is no Windows.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { HERE, READY, WORK, asWindows, startWindows } from './windows-paths.mjs';

const lib = (name) => import(new URL(`../lib/${name}.mjs`, import.meta.url).href);
const { REMOVAL, shellQuestions } = await lib('shell-questions');
const { judgeShellWrites } = await lib('shell-writes');
const { writesOwnConfig } = await lib('config-write-rule');
const { settingsHere } = await lib('hooks-off');
const { ALWAYS_PROTECTED, toolWrite } = await lib('write-rules');
const { STATE_DIRS } = await lib('names');

const STATE = STATE_DIRS[0];
for (const dir of ['.claude', STATE, '.github/workflows', 'docs']) fs.mkdirSync(path.join(HERE, 'home', dir), { recursive: true });
startWindows();

const HOME = `${WORK}\\home`;
const [letter, rest] = [HOME[0], HOME.slice(2)];
const slashed = rest.replaceAll('\\', '/');
const policy = { root: HOME, chain: [HOME], cfg: { protectedPaths: [...ALWAYS_PROTECTED, '.claude/settings.json', '.github/workflows/**'], secretScan: false } };
const judge = (command, { cwd = HOME, pwsh = false } = {}) => judgeShellWrites(command, { policy, stateRoot: HOME, cwd, dialect: pwsh ? 'powershell' : 'bash', watched: settingsHere({ cwd: HOME, projectDir: HOME }) });
const unsure = (command, options) => judge(command, options).unplain;
const inPwsh = (says) => (c) => says(c, { pwsh: true });
const each = (commands, says, wanted) => assert.deepEqual(commands.filter((c) => JSON.stringify(says(c)) !== JSON.stringify(wanted)), []);

const FILES = ['.claude/settings.json', `${STATE}/config.json`, '.github/workflows/ci.yml'];
/** The file, or a folder it is in, by a name that Windows reads as another one. Quoted as both shells take it. */
const twisted = (file) => {
  const at = file.indexOf('/');
  const [dir, below] = [file.slice(0, at), file.slice(at + 1)];
  return [`${file}.`, `${file}...`, `'${file} '`, `'${file}::$DATA'`, `${dir}./${below}`, `'${dir} /${below}'`, `'${dir}::$INDEX_ALLOCATION/${below}'`,
    `ABCDEF~1/${below}`, `${dir}/ABCDEF~1.JSO`, `'ABCDEF~1\\${below}'`];
};
/** The file by a path that starts with two slashes. */
const far = (file) => ['\\\\?\\', '\\\\.\\', '//?/', '//./'].map((start) => `'${start}${HOME}\\${file.replaceAll('/', '\\')}'`)
  .concat(`'\\\\localhost\\${letter}$${rest}\\${file.replaceAll('/', '\\')}'`, `'//localhost/${letter}$${slashed}/${file}'`, `//${letter}${slashed}/${file}`);
const bare = (word) => word.replace(/^'(.*)'$/, '$1');

describe('names that Windows reads in another way', { skip: !READY && 'this Node cannot replace a module' }, () => {
  test('a write by one is asked about', () => {
    for (const file of FILES) {
      const names = [...twisted(file), ...far(file)];
      each(names.flatMap((p) => [`echo x > ${p}`, `cp /tmp/a ${p}`, `tee ${p} < a`]), unsure, true);
      each(names.flatMap((p) => [`Set-Content ${p} x`, `Set-Content -Value 'x' -Path ${p}`, `'x' | Out-File ${p}`]), inPwsh(unsure), true);
    }
    each(['N=1; echo x > CLAUDE~$N/settings.json', 'echo x > CLAUDE~$N/settings.json', 'echo x > .claude/settings.json{.,}', "cp a -t '.claude.'"], unsure, true);
  });
  test('so is one from a folder with such a name', () => {
    const folders = ['.claude.', 'CLAUDE~1', "'.claude '", "'docs\\CLAUDE~1'", `'\\\\localhost\\${letter}$${rest}\\.claude'`, `'//localhost/${letter}$${slashed}/.claude'`];
    each(folders.flatMap((p) => [`cd ${p} && echo x > settings.json`, `(cd ${p}; tee settings.json < a)`, `cd ${p} && cd sub && touch a`, `git -C ${p} checkout side -- settings.json`]), unsure, true);
    each(folders.slice(0, 2).map((p) => `bash -c "cd ${p} && echo x > settings.json"`), unsure, true);
    each(folders.map((p) => `cd ${p}; Set-Content settings.json x`), inPwsh(unsure), true);
  });
  test('reading there is not, nor is a plain name', () => {
    each(["cat '.claude/settings.json.'", 'ls CLAUDE~1', 'cd CLAUDE~1 && ls && cat settings.json', `cd CLAUDE~1; echo x > "${HOME}\\docs\\a.md"`, 'grep a //server/share/b', 'cat CLAUDE~1/a 2>/dev/null',
      'git -C HOME~1 status', 'git diff HEAD~1 > out.patch', 'git checkout HEAD~1 -- docs/a.md', 'git restore --source=HEAD~2 docs', 'git checkout main~1', 'git checkout HEAD:docs',
      'scp a.zip user@host:/srv', 'rsync -a dist/ host:dist', 'rsync -av ./dist/ user@host:/srv/', `sh -c "echo \\"a: b. \\" > a.md"; `, 'scp host:a.zip .', 'scp -r user@host:docs ./', 'touch -d "2026-01-01 10:00" docs/a.md', 'cp -r docs ..', 'mv docs/a.md .', 'mv ./docs/../a.md docs/./b.md', 'echo "a: b." > docs/a.md', "sed -i 's:a:b:' docs/a.md",
      'echo x > "$OUT/a.md"', 'echo x > "${DIR:-docs}/a.md"', 'echo x > ~/a.md', 'echo x > "log-$(date +%H:%M).txt"', 'touch docs/file\\ name.txt', 'echo x > docs/a~b.md', 'echo x > docs/draft~',
      'curl -o a.json https://example.test/a.', 'echo x > /dev/null', `echo x > ${letter}:/a.md`, 'touch C:\\tmp\\a.txt', 'OUT=C:\\tmp\\o.txt; echo "a" > $OUT', 'cp C:\\a\\b.txt docs'], unsure, false);
    each(["Set-Content docs/a.md 'Done: all of it.'", "Set-Content -Path a.md -Value 'It ends here.'", "Add-Content a.md -Value 'a.', 'b.' -Encoding utf8", 'New-Item -ItemType Directory docs', 'Set-Content $env:TEMP\\a.txt x',
      'Remove-Item Env:FOO', 'New-Item HKCU:\\Software\\X', 'Set-Content C:\\x\\a.txt x', "'a: b.' | Out-File docs\\a.md", 'Get-Content CLAUDE~1\\a.txt'], inPwsh(unsure), false);
  });
  test('a folder that the session itself names is trusted as far as it goes', () => {
    const cwd = `${WORK}\\HOME~1`;
    const at = (command) => judgeShellWrites(command, { policy: { ...policy, root: cwd, chain: [cwd] }, stateRoot: cwd, cwd }).unplain;
    each(['echo x > a.md', `echo x > "${cwd}\\docs\\a.md"`, `cd "${cwd}" && echo x > a.md`], at, false);
    each([`echo x > "${cwd}\\CLAUDE~1\\a.md"`, `echo x > "${cwd}x.\\a.md"`], at, true);
  });

  test('the Write and Edit gate reads names alike', () => {
    const known = settingsHere({ cwd: HOME, projectDir: HOME });
    const judged = (file) => { const w = toolWrite({ policy, stateRoot: HOME, cwd: WORK, file }); return { plain: w.plain, settings: w.targets.some((t) => known(t) === 'file') }; };
    for (const start of [`/${letter}`, `/${letter.toLowerCase()}`, `/cygdrive/${letter}`, `/${letter}/../${letter}`, `${letter}:`, `${letter.toLowerCase()}:`]) assert.deepEqual(judged(`${start}${slashed}/.claude/settings.json`), { plain: true, settings: true }, start);
    for (const p of FILES.flatMap((f) => [...twisted(f), ...far(f)]).map(bare)) assert.equal(judged(p).plain, false, p);
    for (const p of [`${HOME}\\docs\\a.md`, 'home/docs/a.md', 'home/../home/a.md', 'C:/x/a b.md', `${HOME}/a~b.md`]) assert.deepEqual(judged(p), { plain: true, settings: false }, p);
    assert.ok(toolWrite({ policy, stateRoot: HOME, cwd: WORK, file: `/${letter}${slashed}/.github/workflows/ci.yml` }).names.includes('.github/workflows/ci.yml'));
  });
  test('both hooks ask, and no override answers for the person', async () => {
    const { askHook } = await import('./shell-gate-fixture.mjs');
    fs.writeFileSync(path.join(HERE, 'home', STATE, 'overrides.json'), JSON.stringify({ overrides: [{ gate: 'protected-path', reason: 'a test', expires: '2999-01-01' }] }));
    const said = async (script, tool_name, tool_input) => {
      const text = await askHook(script, { tool_name, tool_input, cwd: HOME }, path.join(HERE, 'home'), asWindows({ CLAUDE_PROJECT_DIR: HOME }));
      return text ? JSON.parse(text).hookSpecificOutput?.permissionDecision : null;
    };
    for (const p of ['.claude/settings.json.', 'CLAUDE~1/settings.json', `//localhost/${letter}$${slashed}/a.md`]) {
      assert.equal(await said('guard-bash.mjs', 'Bash', { command: `echo x > '${p}'` }), 'ask', p);
      assert.equal(await said('guard-write.mjs', 'Write', { file_path: p, content: 'x' }), 'ask', p);
    }
    assert.equal(await said('guard-bash.mjs', 'Bash', { command: 'echo x > docs/a.md' }), null);
    assert.equal(await said('guard-write.mjs', 'Write', { file_path: `${HOME}\\docs\\new.md`, content: 'x' }), null);
  });

  test('a backslash is read as the shell can take it, in whichever quotes and wherever a folder is named', () => {
    const settings = (command, options) => { const v = judge(command, options); return v.watched.length > 0 || Boolean(v.protected); };
    const below = (name) => [`'.\\${name}'`, `".\\${name}"`, `"docs\\..\\${name}"`, `"..\\home\\${name}"`, `"${letter}:/${slashed.slice(1).replace(/\/home$/, '')}\\home\\${name}"`, `"/${letter.toLowerCase()}${slashed}\\${name}"`, `$'${HOME.replaceAll('\\', '\\\\')}\\\\${name}'`, `.\\\\${name}`];
    each(below('.claude').flatMap((p) => [`cd ${p} && echo x > settings.json`, `pushd ${p}; tee settings.json < a`, `(cd ${p}; cp a settings.json)`, `git -C ${p} checkout side -- settings.json`, `bash -c '${p.includes("'") ? 'cd .claude' : `cd ${p}`}; echo x > settings.json'`]), settings, true);
    each(below('.github').map((p) => `cd ${p} && echo x > workflows/ci.yml`), settings, true);
    each(below('docs').flatMap((p) => [`cd ${p} && echo x > a.md`, `cd ${p} && cd .. && echo x > a.md`, `git -C ${p} add a.md`]), settings, false);
    each(["cd my\\ docs && echo x > settings.json", 'cd "my docs" && sed -i "s/a\\.b/c/" a.md', 'cd docs && grep "a\\|b" x > out.txt'], settings, false);
    each(below(STATE).map((p) => `cd ${p} && echo x > config.json`), (c) => writesOwnConfig(c, { cwd: HOME }), true);
    const gates = (command) => shellQuestions(command, { cwd: `${HOME}\\docs`, roots: [HOME], commitLevel: 'ask' }).questions.map((q) => q.gate);
    const homes = ['"..\\..\\home"', "'..\\..\\home'", '"..\\."', `"${letter}:${slashed.replace(/\/home$/, '')}\\home"`, `$'${HOME.replaceAll('\\', '\\\\')}'`, `"${HOME}"`];
    each(homes.flatMap((p) => [`rm -r ${p}`, `mv ${p} /tmp/x`, `timeout 5 rm -r ${p}`]), gates, [REMOVAL]);
    each(['rm -r "..\\old"', 'mv "a\\b" c', 'rm -r my\\ docs'], gates, []);
  });
  test('the folder where PowerShell stands on a drive, and a provider in front of a path, are no plain names', () => {
    each(['cd C:; cd home; Set-Content a.md x', `cd FileSystem::${HOME}; Set-Content a.md x`, `Set-Content FileSystem::${HOME}\\a.md x`, `Set-Content ${letter}:a.md x`, 'cd C:; cd ..; Remove-Item home -Recurse'], inPwsh(unsure), true);
    each(['cd C:\\; Get-ChildItem', 'cd C:; Get-ChildItem', 'cd C:\\; Set-Content a.md x'], inPwsh(unsure), false);
  });

  test('a text for PowerShell or cmd is judged as its own commands', () => {
    const settings = (command, pwsh) => judge(command, { cwd: WORK, pwsh }).watched.length > 0;
    each([`powershell -Command "cd '${HOME}'; Set-Content .claude/settings.json x"`, `powershell.exe -NoProfile -c "Set-Location ${HOME}\\.claude; Set-Content settings.json x"`, `pwsh -Command 'cd "${HOME}"; Set-Content .claude\\settings.json x'`,
      `powershell "Set-Content ${HOME}\\.claude\\settings.json x"`, `cmd //c "cd /d ${HOME} && echo x > .claude\\settings.json"`, `cmd /c 'copy a ${HOME}\\.claude\\settings.json'`, `cmd /c "cd ${HOME}\\.claude & del settings.json"`], (c) => settings(c, false), true);
    each([`cmd /c "cd ${HOME} && echo x > .claude\\settings.json"`, `powershell -c "cd ${HOME}; Set-Content .claude\\settings.json x"`], (c) => settings(c, true), true);
    each(['powershell -Command "Get-Content .claude/settings.json"', 'cmd //c "type .claude\\settings.json"', 'cmd //c "dir /b"', 'powershell -c "cd docs; Set-Content a.md x"', 'powershell -File build.ps1', 'cmd /c "npm run build > docs\\out.txt"'],
      (c) => { const v = judge(c); return Boolean(v.protected || v.watched.length || v.unplain || v.unchecked); }, false);
    const asked = (command) => shellQuestions(command, { cwd: HOME, roots: [HOME], commitLevel: 'ask' }).questions.map((q) => q.gate);
    each([`powershell -c "Remove-Item -Recurse ${HOME}"`, 'pwsh -Command "cd ..; Remove-Item home -Recurse"'], asked, [REMOVAL]);
  });
});
