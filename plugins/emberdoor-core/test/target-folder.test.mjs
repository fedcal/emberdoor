/** The folder a copy or a move is told with `-t`, in each way the option can be written. One reader for every gate. */
import './fixtures/own-home.mjs';
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { targetFolders } from '../lib/shell-tokens.mjs';
import { askHook, ROOT } from './shell-gate-fixture.mjs';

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

describe('through the shell gate', () => {
  const ON = '{"enabledPlugins":{"emberdoor-core@emberdoor":true}}';
  const at = (f) => path.join(ROOT, f);
  const said = (command) => askHook('guard-bash.mjs', { tool_name: 'Bash', tool_input: { command } }, ROOT, {});
  const others = async (list, wanted) => { const out = []; for (const c of list) if (!wanted.test(await said(c))) out.push(c); return out; };
  before(() => { fs.mkdirSync(at('.claude'), { recursive: true }); fs.writeFileSync(at('.claude/settings.json'), ON); });
  after(() => fs.rmSync(at('.claude/settings.json')));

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
