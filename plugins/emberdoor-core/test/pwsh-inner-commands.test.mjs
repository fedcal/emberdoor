/** PowerShell runs a `$( … )` in a string between double quotes: the write check reads it as it reads one without quotes. No command here is run. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { commandsInStrings } from '../lib/pwsh-scan.mjs';
import { MOST, TIMES, growth } from './growth.mjs';
import { ROOT, failing } from './shell-gate-fixture.mjs';

const PWSH = { tool: 'PowerShell' };
fs.writeFileSync(path.join(ROOT, 'package-lock.json'), '{}');
const RM = 'Remove-Item package-lock.json';

test('a command that runs inside a string is judged', async () => {
  const all = [RM, `Write-Output $(${RM})`, `Write-Output "$(${RM})"`, `"a $(${RM}) b"`, `$x = "$(rm package-lock.json)"`, `"$(Get-Date) $(${RM})"`, `"$("$(${RM})")"`, `"it's $(Remove-Item "package-lock.json")"`, `@"\na "b" $(${RM})\n"@`,
    `"$(Set-Content package-lock.json 'a')"`, `"$('a' > package-lock.json)"`, `"$(Remove-It\`em package-lock.json)"`, `"a \`"b\`" $(${RM})"`, `"$(ls; if (1) { ${RM} })"`, `Set-Location docs; "$(Remove-Item ../package-lock.json)"`];
  assert.deepEqual(await failing(all, (said) => !said.includes('`protected-path`'), PWSH), []);
});

test('a text that nothing runs asks nothing', async () => {
  const all = [`'$(${RM})'`, `"\`$(${RM})"`, `@'\n$(${RM})\n'@`, `"(${RM})"`, `"Use ${RM}"`, '"$(Get-Content package-lock.json)"', '"$(Get-Date -Format "yyyy") a > package-lock.json"', 'git commit -m "feat: $(Get-Content -Raw docs/m.txt)"', 'Write-Output "$(git rev-parse HEAD)" > docs/a.txt'];
  assert.deepEqual(await failing(all, (said) => said !== '', PWSH), []);
});

test('each command of a string, the outer ones first', () => {
  assert.deepEqual(commandsInStrings('"a $(b "$(c)") `$(d)" \'$(e)\' "$(f \')\')"'), ['b "$(c)"', "f ')'"]);
  assert.deepEqual(commandsInStrings('"$(a "b'), ['a "b']);
  assert.deepEqual(commandsInStrings('“$(a)” "it’s $(b ’c’)"').sort(), ['a', 'b ’c’', 'b ’c’']); // as typographic quotes, and as signs like any other
  for (const unit of ['"$(a "b")" ', '"$(a ', '"$(a) $(b) ', "$(a '"]) assert.ok(growth((text) => commandsInStrings(text), unit, 24_000, MOST, (n) => unit.repeat(Math.ceil(n / unit.length))) < MOST, `${TIMES} times ${unit}`);
});
