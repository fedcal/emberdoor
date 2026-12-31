/**
 * D173, M97: a project that sets nothing gets new questions, and no new refusal of what ran before, except the two the
 * roadmap asks for by name: a commit that adds a credential, and a worktree with files in no commit. What was refused
 * before stays refused.
 */
import './fixtures/own-home.mjs';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { makeRoot, outcome, runShell, runWrite } from './shell-corpus.mjs';

const REFUSED = [
  'echo x > .emberdoor/config.json', 'cp a .emberdoor/overrides.json', 'rm .emberdoor/approvals.json', 'rm -r .emberdoor', 'rm .emberdoor/*.json', 'echo x >> .emberdoor/decisions.jsonl',
  'cp a .emberdoor/config.local.json; cp a .emberdoor/config.json', 'cp a .emberdoor/rules.json .emberdoor/config.json',
];
const ASKED = [
  'echo x > .emberdoor/config.local.json', 'rm .emberdoor/config.local.json', 'echo x > .emberdoor/rules.json', 'sed -i s/a/b/ .emberdoor/rules.json', 'cd .emberdoor && echo x > config.local.json',
  'cp a ~/.config/emberdoor/config.json', 'rm -r ~/.config/emberdoor', 'tee ~/.config/emberdoor/rules.json < a', 'python3 -c "open(\'.emberdoor/config.local.json\', \'w\')"',
];
const SILENT = ['cat .emberdoor/config.local.json', 'cat .emberdoor/config.json', 'cp a rules.json', 'cp a config.local.json', 'git status', 'git diff .emberdoor/rules.json', 'ls ~/.config/emberdoor'];
const decisions = async (root, commands) => { const out = {}; for (const c of commands) out[c] = outcome(await runShell(root, c)).decision; return out; };
const all = (commands, decision) => Object.fromEntries(commands.map((c) => [c, decision]));

describe('what ran before is asked about at most', { skip: process.platform === 'win32' ? 'the commands are POSIX shell' : false }, () => {
  test('a shell command on the older configuration files stays refused, on a newer one it is asked about, a read passes', async () => {
    const root = makeRoot({ config: {} });
    assert.deepEqual(await decisions(root, REFUSED), all(REFUSED, 'deny'));
    assert.deepEqual(await decisions(root, ASKED), all(ASKED, 'ask'));
    assert.deepEqual(await decisions(root, SILENT), all(SILENT, 'none'));
  });

  test('with the gates off nothing was refused, so the same commands are asked about', async () => {
    const root = makeRoot({ config: { enforcement: 'off' } });
    assert.deepEqual(await decisions(root, [...REFUSED, ...ASKED]), all([...REFUSED, ...ASKED], 'ask'));
    assert.deepEqual(await decisions(root, SILENT), all(SILENT, 'none'));
  });

  test('a folder, an archive or a patch that brings a configuration file is asked about', async () => {
    const root = makeRoot({ config: {} });
    fs.mkdirSync(path.join(root, 'evil', '.emberdoor'), { recursive: true });
    fs.writeFileSync(path.join(root, 'evil', '.emberdoor', 'config.local.json'), '{}');
    fs.writeFileSync(path.join(root, 'a.patch'), '--- /dev/null\n+++ b/.emberdoor/config.local.json\n@@ -0,0 +1 @@\n+{}\n');
    const commands = ['cp -R evil/. .', 'rsync -a evil/ ./', 'git apply a.patch', 'patch -p1 < a.patch'];
    assert.deepEqual(await decisions(root, commands), all(commands, 'ask'));
  });

  test('a write larger than a hook may read, and a record with another state, are asked about', async () => {
    const root = makeRoot({ config: {} });
    const said = async (file_path, content) => outcome(await runWrite(root, file_path, content)).decision;
    assert.equal(await said('data/big.json', 'x'.repeat(40 * 1024 * 1024)), 'ask');
    assert.equal(await said('.emberdoor/industry/index.json', '{"state":"compliant"}'), 'ask');
    assert.equal(await said('data/small.json', 'x'), 'none');
  });
});
