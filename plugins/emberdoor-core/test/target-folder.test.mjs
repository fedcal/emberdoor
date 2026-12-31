/** The folder a copy or a move is told with `-t`, in each way the option can be written. One reader for every gate. */
import './fixtures/own-home.mjs';
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { parse, pwshCopyTargets, targetFolders, tokenize } from '../lib/shell-tokens.mjs';
import { askHook, ROOT, STATE } from './shell-gate-fixture.mjs';

const of = (command) => { const [name, ...args] = command.split(' '); return targetFolders({ name, args }); };

test('the option is read alone, joined to its value, after other letters, in full and cut short', () => {
  for (const c of ['cp -t d a', 'cp a -t d', 'cp -td a', 'cp -ft d a', 'cp -rftd a', 'mv -vt d a', 'install -Dt d a', 'ln -st d a', 'cp --target-directory=d a', 'cp --target-directory d a', 'cp --target=d a', 'cp --t d a']) assert.deepEqual(of(c), ['d'], c);
  assert.deepEqual(of('cp -t d -ft e a'), ['d', 'e']);
});

test('a letter that is not this option is left alone', () => {
  // `-S` and `-m` take the rest of the word; in rsync and scp `-t` is another option; after `--` there are names only.
  for (const c of ['cp -St a b', 'install -m644 a b', 'install -gstaff a b', 'rsync -t a b', 'rsync -rt a b', 'scp -t a b', 'cp -- -t a', 'cp --strip-trailing-slashes a b', 'cp -r a b', 'cp a b', 'cp -t']) assert.deepEqual(of(c), [], c);
  assert.deepEqual(targetFolders({ name: 'mv', args: [null, '-t', null, 'a'] }), [null], 'a word that is not told stays not told');
});

test('in PowerShell a word that begins the name of a parameter is that one, and none of its letters is the option', () => {
  const pwsh = (command) => { const [name, ...args] = command.split(' '); return targetFolders({ name, args, pwsh: true }); };
  for (const c of ['cp -Path a d', 'cp -LiteralPath a d', 'cp -Filter *.txt a d', 'mv -Path a d', 'cp a d -Destination', 'cp -Recurse a d', 'cp -PassThru a d', 'cp -dest:t a', 'cp -Exclude t a', 'cp -ToSession s a', 'cp -to s a', 'cp -pat a d', 'cp -OutBuffer 1 a d']) assert.deepEqual(pwsh(c), [], c);
  // No parameter begins so: on Linux `cp` in PowerShell is the GNU program.
  for (const c of ['cp -t d a', 'cp -td a', 'cp -ft d a', 'cp -rft d a', 'mv -vt d a', 'cp --target-directory=d a']) assert.deepEqual(pwsh(c), ['d'], c);
  assert.deepEqual(of('cp -Path a d'), ['h'], 'the other shells read the letters');
});

test('in PowerShell the destination is read where it stands, cut short or after a colon', () => {
  const [seg] = tokenize('Copy-Item -Destination d -Path a').segments;
  assert.deepEqual(pwshCopyTargets(parse(seg, { pwsh: true })), ['d']);
  assert.deepEqual(pwshCopyTargets(parse(seg)), [], 'another shell has no such parameter');
  const read = (args) => pwshCopyTargets({ name: 'cp', args, operands: args.filter((a) => !a.startsWith('-')) });
  assert.deepEqual([read(['a', '-Dest', 'd', '-Force']), read(['-Destination:d', 'a']), read(['a', 'd', '-Filter', '*.x'])], [['d'], ['d'], ['d', '*.x']]);
  assert.deepEqual(pwshCopyTargets({ name: 'tar', args: ['-Destination', 'd'], operands: ['d'] }), []);
});

describe('through the shell gate', () => {
  const ON = '{"enabledPlugins":{"emberdoor-core@emberdoor":true}}';
  const at = (f) => path.join(ROOT, f);
  const said = (command, tool_name = 'Bash') => askHook('guard-bash.mjs', { tool_name, tool_input: { command } }, ROOT, {});
  const others = async (list, wanted, tool) => { const out = []; for (const c of list) if (!wanted.test(await said(c, tool))) out.push(c); return out; };
  const RULES = at(`${STATE}/rules.json`);
  before(() => {
    fs.writeFileSync(RULES, JSON.stringify({ schema: 'rules.v1', rules: [{ id: 'no-generated', kind: 'path', action: 'block', paths: ['generated/**'], message: 'm', reason: 'r' }] }));
    fs.mkdirSync(at('.claude'), { recursive: true }); fs.writeFileSync(at('.claude/settings.json'), ON);
  });
  after(() => { fs.rmSync(at('.claude/settings.json')); fs.rmSync(RULES); });

  const COPIES = ['cp -Path a DEST', 'cp -LiteralPath a DEST', 'cp -Filter *.x a DEST', 'cp -Path a -Destination DEST', 'cp -Destination DEST -Path a', 'cp -Destination:DEST a', 'Copy-Item -Path a DEST', 'Copy-Item a -Dest DEST -Force', 'Copy-Item a DEST -Exclude *.md', 'mv -Path a DEST', 'Move-Item -Destination DEST -Path a', 'cp a DEST'];
  const to = (dest) => COPIES.map((c) => c.replace('DEST', dest));
  test('PowerShell: a rule about the files of a project holds for a copy with named parameters', async () => {
    assert.deepEqual(await others([...to('generated/a.ts'), 'mv -Path generated/a.ts old', 'mv -LiteralPath generated/a.ts old', 'cp a -t generated'], /rule:no-generated/, 'PowerShell'), []);
    assert.deepEqual(await others(['cp a generated/a.ts', 'cp -ft generated a', 'mv -t generated a'], /rule:no-generated/), [], 'and in Bash');
  });

  test('PowerShell: a settings file put in place with named parameters is asked about', async () => {
    assert.deepEqual(await others(to('.claude/settings.json'), /`hooks-off`/, 'PowerShell'), []);
  });

  test('PowerShell: ordinary copies are left alone', async () => {
    assert.deepEqual(await others([...to('docs/a.md'), 'cp -Path generated/a.ts -Destination docs/a.ts', 'Copy-Item -Destination /tmp/x -Path .claude/settings.json'], /^(?!.*(?:permissionDecision|blocked))/s, 'PowerShell'), []);
  });

  test('a settings file put in place this way is asked about', async () => {
    assert.deepEqual(await others(['cp -ft .claude a/settings.json', 'cp -rt . a/.claude', 'mv -ft .claude a/settings.json', 'install -Dt .claude a/settings.json', 'cp --target=.claude a/settings.json', 'rsync -t a/settings.json .claude/', 'rsync -rt a/settings.json .claude/settings.json'], /`hooks-off`/), []);
  });

  test('the state folder moved away or filled this way is stopped', async () => {
    assert.deepEqual(await others(['mv -ft /tmp/x .emberdoor', 'mv -t /tmp/x .emberdoor', 'cp -ft .emberdoor a/config.json', 'cp -rt . a/.emberdoor', 'rsync -t a/config.json .emberdoor/'], /"permissionDecision":"(?:deny|ask)"|blocked this command/), []);
  });

  test('ordinary copies are left alone', async () => {
    const stopped = [];
    for (const c of ['cp -ft docs a.md', 'cp -t /tmp/x .claude/settings.json', 'cp -ft /tmp/x .claude/settings.json', 'mv -vt docs a.md b.md', 'rsync -rt docs/ /tmp/docs', 'install -m644 a.md docs/a.md']) {
      const s = await said(c);
      if (/permissionDecision|blocked/.test(s)) stopped.push([c, s.slice(0, 200)]);
    }
    assert.deepEqual(stopped, []);
  });
});
