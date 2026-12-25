/**
 * guard-bash on the `PowerShell` tool: statements, hidden commands and blind spots (M05 review).
 *
 * The review found that a benign reader chained to a destructive command (`Get-Content a &
 * Remove-Item …`) was exempted from every rule, and that `-EncodedCommand`, `Start-Process pwsh`,
 * splatting, a pipe into `Remove-Item -Force` and `.Delete($true)` got no opinion. Every case here
 * goes through the shipped hook end to end, plus unit tests of the scanner it relies on.
 *
 * [UNVERIFIED] PowerShell grammar below (PS 7 `&` as background operator, `&&`/`||` pipeline
 * chains, here-string terminators, `-e`/`-ec` aliases) is from documentation recall; no pwsh was
 * available to run these commands. The tests pin the gate's reading, which is the safe one.
 *
 * Every spawn uses `process.execPath` and `path.join`, with no shell.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { hookResult } from './hook-wire.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { ensureDirs } from '../lib/emberdoor.mjs';
import { scanPwsh, decodeEncodedCommand, encodedFlag, stripBackticks } from '../lib/pwsh-scan.mjs';
import { isPwshMentionOnly, normalisePwsh } from '../lib/shell-pwsh.mjs';

const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const GUARD = path.join(PLUGIN, 'hooks', 'guard-bash.mjs');

const tmpRoots = [];
after(() => { for (const r of tmpRoots) fs.rmSync(r, { recursive: true, force: true }); });

function initRoot(config) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-pwsh-stmt-'));
  fs.mkdirSync(path.join(root, '.git'));
  tmpRoots.push(root);
  ensureDirs(root);
  if (config) fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify(config));
  return root;
}

function runGuard(root, command, event = 'PreToolUse') {
  const input = { hook_event_name: event, tool_name: 'PowerShell', tool_input: { command }, cwd: root };
  if (event === 'PreSkillShellCommand') input.command_name = 'acme-tools:setup';
  const { stdout, stderr, status, error } = spawnSync(process.execPath, [GUARD], {
    input: JSON.stringify(input), encoding: 'utf8', cwd: root,
  });
  const out = hookResult({ stdout, stderr, status, error }, 'guard-bash');
  return out ? out.hookSpecificOutput : null;
}

let shared;
const root = () => (shared ??= initRoot());

function assertDecision(command, gate, decision = 'deny', at = root()) {
  const out = runGuard(at, command);
  assert.ok(out, `expected ${decision} for ${JSON.stringify(command)}, got silence`);
  assert.equal(out.permissionDecision, decision, JSON.stringify(command));
  assert.match(out.permissionDecisionReason, new RegExp(`\`${gate}\``), `${JSON.stringify(command)} must name ${gate}`);
}
const assertSilent = (command) => assert.equal(runGuard(root(), command), null, `blocked: ${JSON.stringify(command)}`);
const enc = (text) => Buffer.from(text, 'utf16le').toString('base64');

const READER = 'Get-Content .\\notes.txt';
const RM = 'Remove-Item .\\build -Recurse -Force';
const PUSH = 'git push --force origin main';
const SEPARATORS = { ';': '; ', '&': ' & ', '&&': ' && ', '||': ' || ', 'LF': '\n', 'CRLF': '\r\n', 'CR': '\r' };

describe('a reader chained to a destructive command is judged statement by statement', () => {
  for (const [name, sep] of Object.entries(SEPARATORS)) {
    test(`separator ${name}: reader then Remove-Item -Recurse -Force`, () => {
      assertDecision(READER + sep + RM, 'rm-recursive-force');
    });
    test(`separator ${name}: reader then git push --force`, () => {
      assertDecision(READER + sep + PUSH, 'git-push-force');
    });
    test(`separator ${name}: git log then Remove-Item -Recurse -Force`, () => {
      assertDecision(`git log -1${sep}${RM}`, 'rm-recursive-force');
    });
  }

  test('a separator inside quotes, a here-string or after a backtick does not split', () => {
    assertDecision("Remove-Item -Recurse 'a;b' -Force", 'rm-recursive-force');
    assertDecision('Remove-Item "a`";b" -Recurse -Force', 'rm-recursive-force');
    assertDecision("Remove-Item 'it''s;here' -Recurse -Force", 'rm-recursive-force');
  });

  test('readers whose separators are quoted, escaped or a redirection stay exempt', () => {
    for (const benign of [
      "Get-Content x | Select-String 'a&b'",
      "Select-String -Pattern 'Remove-Item -Recurse -Force; git push --force' -Path *.ps1",
      'Get-Content x 2>&1',
      "Write-Output @'\nRemove-Item x -Recurse -Force & git push --force\n'@",
      "Write-Output 'Remove-Item x -Recurse -Force' | Select-String Remove",
    ]) {
      assert.equal(isPwshMentionOnly(benign), true, benign);
      assertSilent(benign);
    }
  });

  test('a quote inside a comment, after --% or in ${…} cannot swallow a separator into the exemption', () => {
    for (const command of [
      "Get-Content a # '\nRemove-Item x -Recurse -Force # '",
      "Get-Content a <# ' #>; Remove-Item x -Recurse -Force; echo <# ' #>",
      "git log --% '\ncmd /c rd /s /q build --% '",
      "Get-Content ${a'}; Remove-Item x -Recurse -Force; echo ${b'}",
    ]) {
      assert.equal(isPwshMentionOnly(command), false, command);
      assertDecision(command, 'rm-recursive-force');
    }
  });

  test('an unclosed quote or a typographic quote is never exempt', () => {
    assert.equal(isPwshMentionOnly("Get-Content 'x & Remove-Item y -Recurse -Force"), false);
    assert.equal(isPwshMentionOnly('Get-Content \u2018x\u2019 & Remove-Item y -Recurse -Force'), false);
    assertDecision('Get-Content \u2018x & Remove-Item y -Recurse -Force', 'rm-recursive-force');
  });
});

describe('-EncodedCommand is decoded and judged; what cannot be decoded is denied', () => {
  test('every spelling of the flag reveals the payload to the rm twin', () => {
    for (const flag of ['-EncodedCommand', '-encodedcommand', '-enc', '-ec', '-e', '-en', '/enc', '\u2013enc']) {
      assertDecision(`pwsh ${flag} ${enc(RM)}`, 'rm-recursive-force');
    }
    assertDecision(`powershell.exe -NoProfile -EncodedCommand ${enc(RM)}`, 'rm-recursive-force');
    assertDecision(`C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe -enc:${enc(RM)}`, 'rm-recursive-force');
  });

  test('a decoded payload reaches the Bash rules too (git push --force)', () => {
    assertDecision(`pwsh -enc ${enc(PUSH)}`, 'git-push-force');
    assert.match(normalisePwsh(`pwsh -enc ${enc(PUSH)}`), /\ngit push --force origin main/);
  });

  test('nested encoding is unwrapped', () => {
    assertDecision(`pwsh -enc ${enc(`powershell -enc ${enc(RM)}`)}`, 'rm-recursive-force');
  });

  test('a variable, an expression, garbage or a missing payload is denied as unreadable', () => {
    for (const command of [
      'pwsh -enc $payload',
      'pwsh -EncodedCommand (Get-Content p.txt)',
      'powershell -e NOTBASE64!!',
      'pwsh -enc QUJD',            // valid base64, odd byte count: not UTF-16LE
      'pwsh -NoProfile -enc',
    ]) assertDecision(command, 'curl-pipe-shell');
  });

  test('nesting deeper than the unwrap limit is denied, not allowed', () => {
    let payload = 'Get-Date';
    for (let i = 0; i < 7; i += 1) payload = `pwsh -enc ${enc(payload)}`;
    assertDecision(payload, 'curl-pipe-shell');
  });

  test('a command glued to punctuation is still found', () => {
    for (const command of [
      `&pwsh -enc ${enc(RM)}`,
      `&{pwsh -enc ${enc(RM)}}`,
      `if(1){pwsh -enc ${enc(RM)}}`,
      `$r=pwsh -enc ${enc(RM)}`,
      'if(1){Remove-Item x -Recurse -Force}',
      '$null=Remove-Item x -Recurse -Force',
    ]) assertDecision(command, 'rm-recursive-force');
  });

  test('a -e after -Command or -File belongs to the command, not to the shell', () => {
    assertSilent('pwsh -Command "docker run -e A=1 img"');
    assertSilent('pwsh -c docker run -e A=1 img');
    assertSilent('pwsh -File .\\run.ps1 -e prod');
    assertDecision(`pwsh -c pwsh -enc ${enc(RM)}`, 'rm-recursive-force');
  });

  test('a benign encoded command, and -ExecutionPolicy, get no opinion', () => {
    assertSilent(`pwsh -NoProfile -EncodedCommand ${enc('Get-Date')}`);
    assertSilent('pwsh -ExecutionPolicy Bypass -File .\\build.ps1');
    assertSilent('pwsh -ex Bypass -File .\\build.ps1');
  });

  test('under enforcement "warn" an unreadable payload asks, never allows', () => {
    assertDecision('pwsh -enc $payload', 'curl-pipe-shell', 'ask', initRoot({ enforcement: 'warn' }));
  });
});

describe('Start-Process of a shell is judged by its argument list', () => {
  test('arguments split across strings are rejoined', () => {
    assertDecision("Start-Process pwsh -ArgumentList '-Command','Remove-Item','x','-Recurse','-Force'", 'rm-recursive-force');
    assertDecision("saps powershell -Args '-NoProfile', '-Command', 'git push --force origin main'", 'git-push-force');
    assertDecision("Start-Process -FilePath cmd.exe -ArgumentList '/c','rd','/s','/q','C:\\build'", 'rm-recursive-force');
  });

  test('an encoded argument is decoded, and a variable one is unreadable', () => {
    assertDecision(`Start-Process pwsh -ArgumentList '-enc','${enc(RM)}'`, 'rm-recursive-force');
    assertDecision("Start-Process powershell -ArgumentList '-enc',$p", 'curl-pipe-shell');
  });

  test('a benign child shell gets no opinion', () => {
    assertSilent("Start-Process pwsh -ArgumentList '-NoProfile','-Command','Get-Date' -Wait");
    assertSilent('Start-Process notepad.exe');
  });
});

describe('Remove-Item that cannot be read precisely is treated as a recursive forced delete', () => {
  test('splatted parameters', () => {
    assertDecision('$p = @{ Recurse = $true; Force = $true }; Remove-Item .\\build @p', 'rm-recursive-force');
    assertDecision('ri @args', 'rm-recursive-force');
    assertDecision('$p = @{}; Remove-Item @p', 'rm-recursive-force', 'ask', initRoot({ enforcement: 'warn' }));
  });

  test('piped input into Remove-Item -Force', () => {
    assertDecision('Get-ChildItem -Recurse | Remove-Item -Force', 'rm-recursive-force');
    assertDecision('gci . -r | ri -fo', 'rm-recursive-force');
    assertDecision('Get-ChildItem | ForEach-Object { Remove-Item $_ -Force }', 'rm-recursive-force');
  });

  test('.NET recursive deletes', () => {
    assertDecision('(Get-Item .\\build).Delete($true)', 'rm-recursive-force');
    assertDecision('$d = Get-Item x; $d.Delete( $True )', 'rm-recursive-force');
    assertDecision('[IO.Directory]::Delete((Join-Path $pwd build), $true)', 'rm-recursive-force');
    assertDecision("[System.IO.Directory]::Delete('C:\\x', 1)", 'rm-recursive-force');
    assertDecision("[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory('x', 'DeleteAllContents')", 'rm-recursive-force');
  });

  test('the precise, harmless forms stay silent', () => {
    for (const benign of [
      'Remove-Item -Force .\\file.txt',
      'Remove-Item -Recurse .\\dist',
      '(Get-Item .\\a.txt).Delete()',
      "[IO.Directory]::Delete('C:\\empty')",
      '@(1, 2) | ForEach-Object { $_ * 2 }',
      'Get-ChildItem | Remove-Item -WhatIf',
    ]) assertSilent(benign);
  });
});

describe('scanner units', () => {
  const shape = (src) => scanPwsh(src).statements.map((st) => st.map((s) => s.raw.trim()));

  test('statements and stages', () => {
    assert.deepEqual(shape('a | b; c && d || e & f'), [['a', 'b'], ['c'], ['d'], ['e'], ['f']]);
    assert.deepEqual(shape('& b x | & c'), [['& b x', '& c']]);
    assert.deepEqual(shape('a 2>&1'), [['a 2>&1']]);
  });

  test('quotes, escapes and here-strings hide separators', () => {
    assert.deepEqual(shape("a 'x;y' \"p|q\" r`;s"), [["a 'x;y' \"p|q\" r`;s"]]);
    assert.deepEqual(shape('a "$(b "c;d")" ; e'), [['a "$(b "c;d")"'], ['e']]);
    assert.deepEqual(shape("a @'\nx; y\n'@ ; b"), [["a @'\nx; y\n'@"], ['b']]);
    assert.equal(scanPwsh("a 'open").ok, false);
    assert.equal(scanPwsh("a @'\nnever closed").ok, false);
  });

  test('stripBackticks removes escapes but never creates structure', () => {
    assert.equal(stripBackticks('Remove-It`em x'), 'Remove-Item x');
    assert.equal(stripBackticks('a`;b `"c'), 'a_b _c');
    assert.equal(stripBackticks("'lit`eral'"), "'lit`eral'");
    assert.equal(stripBackticks('a `\nb'), 'a  b');
  });

  test('encodedFlag and decodeEncodedCommand are strict', () => {
    assert.ok(encodedFlag('-e') && encodedFlag('-ec') && encodedFlag('-EncodedCommand') && encodedFlag('/enc'));
    assert.equal(encodedFlag('-ex'), null);
    assert.equal(encodedFlag('-ExecutionPolicy'), null);
    assert.equal(encodedFlag('-Command'), null);
    assert.equal(decodeEncodedCommand(enc('Get-Date')), 'Get-Date');
    for (const bad of ['', 'abc', 'QUJD', '!!!!', 'R2V0LURhdGU', `${enc('x')}\n`]) assert.equal(decodeEncodedCommand(bad), null, bad);
  });
});
