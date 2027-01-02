/** The folder that `~` and `$HOME` name: bash takes it from HOME, Windows itself from USERPROFILE. No command here is run. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { ROOT, STATE, askHook } from './shell-gate-fixture.mjs';

fs.writeFileSync(path.join(ROOT, 'package-lock.json'), '{}');
const ELSEWHERE = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'other-home-')));
test.after(() => fs.rmSync(ELSEWHERE, { recursive: true, force: true }));

/** As on Windows: `os.homedir()` reads USERPROFILE, whatever HOME says. */
const AS_WINDOWS = `data:text/javascript,${encodeURIComponent("import os from 'node:os'; os.homedir = () => process.env.USERPROFILE;")}`;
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
