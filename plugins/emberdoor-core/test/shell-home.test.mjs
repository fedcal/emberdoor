/** The folder that `~` and `$HOME` name: bash takes it from HOME, Windows itself from USERPROFILE. No command here is run. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { commandEvents } from '../lib/shell-run.mjs';
import { ROOT, STATE, askHook } from './shell-gate-fixture.mjs';

fs.writeFileSync(path.join(ROOT, 'package-lock.json'), '{}');
const ELSEWHERE = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'other-home-')));
test.after(() => fs.rmSync(ELSEWHERE, { recursive: true, force: true }));

/** As on Windows: `os.homedir()` reads USERPROFILE, whatever HOME says. */
const AS_WINDOWS = `data:text/javascript,${encodeURIComponent("import os from 'node:os'; os.homedir = () => process.env.USERPROFILE || process.env.PROFILE_OF_SYSTEM;")}`;
const said = (command, tool, env) => askHook('guard-bash.mjs', { tool_name: tool, tool_input: { command } }, ROOT, { flags: ['--import', AS_WINDOWS], env });
const without = async (commands, tool, env, gate) => (await Promise.all(commands.map(async (c) => [c, await said(c, tool, env)]))).filter(([, s]) => !s.includes(gate)).map(([c]) => c);

test('bash goes where HOME says', async () => {
  const env = { HOME: ROOT, USERPROFILE: ELSEWHERE };
  assert.deepEqual(await without(['rm ~/package-lock.json', 'cp a "$HOME/package-lock.json"', 'cd ~; rm package-lock.json', 'cd && rm package-lock.json', 'cd "${HOME}" && rm package-lock.json', 'echo a > ~/package-lock.json', 'rm ~/package-lock.jso?', 'sh -c \'rm ~/package-lock.json\''], 'Bash', env, '`protected-path`'), []);
  assert.deepEqual(await without(['rm -r ~', 'cd ~ && rm -r .', 'rm -r "$HOME"'], 'Bash', env, '`project-folder-removal`'), []);
  assert.deepEqual(await without([`echo a > ~/${STATE}/config.json`, `rm ~/${STATE}/conf*`], 'Bash', env, '`emberdoor-config-write`'), []);
});

test('PowerShell goes where USERPROFILE says', async () => {
  const env = { HOME: ELSEWHERE, USERPROFILE: ROOT };
  assert.deepEqual(await without(['Remove-Item ~/package-lock.json', 'Remove-Item $HOME/package-lock.json', 'Set-Location ~; Remove-Item package-lock.json', 'Remove-Item $env:USERPROFILE\\package-lock.json'], 'PowerShell', env, '`protected-path`'), []);
  assert.deepEqual(await without(['Remove-Item -Recurse ~', 'Set-Location ~; Remove-Item -Recurse .'], 'PowerShell', env, '`project-folder-removal`'), []);
});

/* ---- the shell that reads the text, whatever tool starts it */

/** How a text reaches the shell that reads it, from each tool. `double`: between "…", where the outer shell fills `$HOME` in. */
const ROUTES = [
  { tool: 'Bash', reads: 'bash', put: (c) => c },
  { tool: 'Bash', reads: 'bash', put: (c) => `bash -c '${c}'` },
  { tool: 'Bash', reads: 'powershell', put: (c) => `powershell -c '${c}'` },
  { tool: 'Bash', reads: 'powershell', double: true, put: (c) => `pwsh -c "${c}"` },
  { tool: 'PowerShell', reads: 'powershell', put: (c) => c },
  { tool: 'PowerShell', reads: 'powershell', put: (c) => `powershell -c '${c}'` },
  { tool: 'PowerShell', reads: 'bash', put: (c) => `bash -c '${c}'` },
  { tool: 'PowerShell', reads: 'bash', double: true, put: (c) => `sh -c "${c}"` },
];
/** The word for the home folder, the command that removes a protected file through it, and the folder it means to a shell. */
const WORDS = {
  '~': { command: (rm) => `${rm} ~/package-lock.json`, means: (reader) => reader },
  $HOME: { command: (rm) => `${rm} $HOME/package-lock.json`, means: (reader) => reader, filledOutside: true },
  '$env:USERPROFILE': { command: (rm) => `${rm} $env:USERPROFILE/package-lock.json`, means: () => 'powershell' },
  'cd alone': { command: (rm) => `cd; ${rm} package-lock.json`, means: (reader) => reader, only: 'bash' },
};
/** HOME and USERPROFILE: one of the two is the project, which is where the protected file is. */
const SETTINGS = {
  'HOME is the project': { HOME: ROOT, USERPROFILE: ELSEWHERE },
  'USERPROFILE is the project': { HOME: ELSEWHERE, USERPROFILE: ROOT },
  'no HOME': { HOME: undefined, USERPROFILE: ROOT },
  'an empty HOME': { HOME: '', USERPROFILE: ROOT },
  'no USERPROFILE': { HOME: ROOT, USERPROFILE: undefined, PROFILE_OF_SYSTEM: ELSEWHERE },
};
/** What each kind of shell takes for its home folder, as on Windows. */
const folderOf = (kind, env) => (kind === 'bash' && env.HOME) || env.USERPROFILE || env.PROFILE_OF_SYSTEM;

for (const [setting, env] of Object.entries(SETTINGS)) {
  test(`the home folder is that of the shell that reads the text: ${setting}`, async () => {
    const wrong = [];
    await Promise.all(ROUTES.map(async ({ tool, reads, double, put }) => {
      for (const [word, { command, means, filledOutside, only }] of Object.entries(WORDS)) {
        if (only && reads !== only) continue;
        const text = put(command(reads === 'bash' ? 'rm' : 'Remove-Item'));
        const there = [means(reads), ...(double && filledOutside ? [tool === 'Bash' ? 'bash' : 'powershell'] : [])].some((kind) => folderOf(kind, env) === ROOT);
        // A `$HOME` or a `cd` left as typed was asked for by the file's name before: only `~` says "another folder" for sure.
        if (!there && word !== '~') continue;
        if ((await said(text, tool, env)).includes('`protected-path`') !== there) wrong.push(`${tool}: ${text} (${word}): ${there ? 'asked' : 'not asked'} expected`);
      }
    }));
    assert.deepEqual(wrong.sort(), []);
  });
}

test('the removal of the home folder is judged by the same folder', async () => {
  const env = { HOME: ELSEWHERE, USERPROFILE: ROOT };
  const gone = '`project-folder-removal`';
  assert.deepEqual(await without(['powershell -c "Remove-Item -Recurse ~"', 'powershell -c "Remove-Item -Recurse $HOME"', "powershell -c 'Remove-Item -Recurse $env:USERPROFILE'"], 'Bash', env, gone), []);
  assert.deepEqual(await without(["bash -c 'rm -r ~'"], 'PowerShell', { HOME: ROOT, USERPROFILE: ELSEWHERE }, gone), []);
  // Between "…" the outer shell fills `$HOME` in with its own folder.
  assert.deepEqual(await without(['powershell -c "Remove-Item -Recurse $HOME"'], 'Bash', { HOME: ROOT, USERPROFILE: ELSEWHERE }, gone), []);
});

test('what ran is placed with the home folder of the shell of the call', (t) => {
  const was = { home: os.homedir, HOME: process.env.HOME };
  t.after(() => { os.homedir = was.home; if (was.HOME === undefined) delete process.env.HOME; else process.env.HOME = was.HOME; });
  os.homedir = () => ROOT;
  process.env.HOME = ELSEWHERE;
  const dirs = (shell) => commandEvents('cd ~/docs; npm test', { root: ROOT, cwd: ROOT, shell }).filter((e) => e.type === 'verify').map((e) => e.dir);
  assert.deepEqual(dirs('powershell'), ['docs']);
  assert.equal(dirs('bash').includes('docs'), false);
});
