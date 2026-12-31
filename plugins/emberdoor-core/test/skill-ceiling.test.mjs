// scripts/lib/skill-ceiling.mjs: the ceiling the validator prints for the discipline skills.
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkSkillCeiling, SKILL_BYTE_CEILING } from '../../../scripts/lib/skill-ceiling.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

test('every discipline skill is under the ceiling, and a lower ceiling is refused by name', () => {
  const real = checkSkillCeiling(REPO);
  assert.ok(real.checked > 0);
  assert.deepEqual(real.errors, []);
  const low = checkSkillCeiling(REPO, 10);
  assert.equal(low.errors.length, real.checked);
  assert.match(low.errors[0], /SKILL\.md: \d+ bytes, over the ceiling of 10$/);
});

test('the validator prints the ceiling', () => {
  const r = spawnSync(process.execPath, [path.join(REPO, 'scripts', 'validate-assets.mjs')], { encoding: 'utf8' });
  assert.match(r.stdout, new RegExp(`discipline skill ceiling: ${SKILL_BYTE_CEILING} bytes`), r.stdout + r.stderr);
});
