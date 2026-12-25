// What the project's own git settings name is not started, and a remote that needs it is could-not-measure.
import { test, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { hunksOf } from '../lib/diff.mjs';
import { createGit } from '../lib/git.mjs';
import { reconcile } from '../lib/reconcile.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { cleanTemps, tempDir } from './fixtures/project.mjs';
import { git, platform } from './fixtures/platform.mjs';
import { releaseFacts } from './fixtures/history.mjs';

let p;
afterEach(async () => { await p?.close(); p = null; });
after(cleanTemps);

/** A clone whose own settings hold `key`, which names a program that leaves a mark. */
async function withProgram(set) {
  p = await platform({ releases: { 'r-7': releaseFacts() } });
  const root = p.clone();
  const mark = path.join(tempDir(), 'ran');
  const program = path.join(tempDir(), 'program.sh');
  fs.writeFileSync(program, `#!/bin/sh\necho x > "${mark}"\n`, { mode: 0o755 });
  set(root, program);
  return { r: await reconcile(p.ctx(root), { release: 'r-7' }), ran: fs.existsSync(mark) };
}

for (const key of ['core.sshCommand', 'credential.helper', 'credential.https://example.org.helper', 'remote.origin.uploadpack', 'core.gitProxy']) {
  test(`${key} in the repository: exit 2 with the reason, nothing started, nothing recorded`, async () => {
    const { r, ran } = await withProgram((root, program) => git(root, ['config', key, program]));
    assert.deepEqual([r.exitCode, r.verdict, ran], [2, 'could-not-measure', false], JSON.stringify(r));
    assert.match(r.reason, /name a program/);
    assert.deepEqual(p.record(), {});
  });
}

test('comparing two versions of a file starts no filter, no text converter and no other diff program', () => {
  const root = tempDir();
  git(root, ['init', '-q']);
  const mark = path.join(tempDir(), 'ran');
  const program = path.join(tempDir(), 'program.sh');
  fs.writeFileSync(program, `#!/bin/sh\necho x > "${mark}"\n`, { mode: 0o755 });
  const save = (body) => { fs.writeFileSync(path.join(root, 'a.txt'), body); git(root, ['add', '.']); return git(root, ['rev-parse', ':a.txt']); };
  fs.writeFileSync(path.join(root, '.gitattributes'), '* diff=x filter=x\n');
  const [one, two] = [save('1\n2\n'), save('1\n3\n')].map(String).map((s) => s.trim());
  for (const key of ['diff.external', 'diff.x.command', 'diff.x.textconv', 'filter.x.clean', 'filter.x.smudge', 'core.fsmonitor', 'core.pager']) git(root, ['config', key, program]);
  assert.deepEqual(hunksOf(createGit({ root, kernel }), one, two), [{ old: { start: 2, count: 1 }, now: { start: 2, count: 1 } }]);
  assert.equal(hunksOf(createGit({ root, kernel }), one, 'a.txt'), null);
  assert.equal(fs.existsSync(mark), false);
});

test('a hook and a file monitor of the repository are not started, and the record is written', async () => {
  const { r, ran } = await withProgram((root, program) => {
    fs.mkdirSync(path.join(root, '.git', 'hooks'), { recursive: true });
    for (const hook of ['pre-push', 'reference-transaction', 'post-index-change']) fs.copyFileSync(program, path.join(root, '.git', 'hooks', hook));
    git(root, ['config', 'core.fsmonitor', program]);
  });
  assert.deepEqual([r.exitCode, r.subjects[0].state, ran], [0, 'live', false], JSON.stringify(r));
});
