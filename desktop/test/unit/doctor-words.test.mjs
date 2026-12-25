import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import words from '../../src/parts/project/words.mjs';
import { HERE, inKernel } from '../repository.mjs';

/** The sentence beside the button, and the program of the plugin in this repository that the button stands for. */
test('the checks leave the index of the project memory as it was, and the words say so', (t) => {
  assert.match(words.en['doctor.explain'], /It does not rewrite the index of a project memory\.$/);
  assert.match(words.it['doctor.explain'], /Non riscrive l’indice della memoria del progetto\.$/);

  const root = mkdtempSync(path.join(os.tmpdir(), 'emberdoor-doctor-words-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const [project, home, nothing] = ['project', 'home', 'nothing'].map((name) => path.join(root, name));
  const index = path.join(project, HERE.folder, 'memory', 'INDEX.md');
  for (const directory of [path.join(project, '.git'), path.dirname(index), home, nothing]) mkdirSync(directory, { recursive: true });
  writeFileSync(index, 'stale\n');
  const before = statSync(index).mtimeMs;
  // Nothing on PATH: no Claude Code of this computer is started, and nothing of the person's home is read.
  const env = { PATH: nothing, HOME: home, USERPROFILE: home, SystemRoot: process.env.SystemRoot };
  const program = fileURLToPath(inKernel(`bin/${HERE.command}.mjs`));
  const said = spawnSync(process.execPath, [program, 'doctor'], { cwd: project, env, encoding: 'utf8', timeout: 60_000 });

  assert.match(said.stdout, /INDEX\.md is missing or does not match/, 'the checks did look at the index');
  assert.deepEqual([readFileSync(index, 'utf8'), statSync(index).mtimeMs], ['stale\n', before]);
});
