// The hook timings are taken on every leg and published with the release (ROADMAP M100). This reads
// the two workflows; only a run of them on GitHub shows that they work.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

const workflow = (name) => fs.readFileSync(new URL(`../../../.github/workflows/${name}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const job = (text, name) => new RegExp(`^  ${name}:\\n(?:(?:    .*|\\s*)\\n)+`, 'm').exec(text)?.[0] ?? '';

test('every leg of the test matrix times the measured hooks and keeps the file, with no budget', () => {
  const legs = job(workflow('validate.yml'), 'test');
  const step = /- name: Time the hooks[\s\S]*?(?=\n      - )/.exec(legs)?.[0] ?? '';
  assert.match(step, /bench hooks --n 50/);
  // The one condition allowed: once for each system and Node line, on its first part (test-parts.test.mjs holds
  // that each of them has one).
  assert.deepEqual(step.match(/^\s+if:.*$/gm)?.map((l) => l.trim()), ['if: matrix.part == 1'], 'no system or Node line is left out');
  assert.doesNotMatch(step, /--threshold|--budget|bench compare/);
  assert.match(legs, /upload-artifact@[0-9a-f]{40}/);
});

test('the release takes the files of the tagged commit and attaches them', () => {
  const release = job(workflow('release.yml'), 'release');
  assert.match(release, /gh run download "\$run"[^\n]*bench-hooks-\*/);
  assert.match(release, /cp "\$RUNNER_TEMP"\/bench\/\*\/bench-hooks-\*\.json "\$RUNNER_TEMP\/assets\/"/);
  assert.match(release, /gh release create "\$TAG" "\$\{assets\[@\]\}"/);
});
