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
  assert.doesNotMatch(step, /^\s+if:/m, 'no leg is left out');
  assert.doesNotMatch(step, /--threshold|--budget|bench compare/);
  assert.match(legs, /upload-artifact@[0-9a-f]{40}/);
});

test('the Windows legs time the first start of each hook before anything else starts one (M85)', () => {
  const legs = job(workflow('validate.yml'), 'test');
  const step = /- name: Time the first start[\s\S]*?(?=\n      - )/.exec(legs)?.[0] ?? '';
  assert.match(step, /if: runner\.os == 'Windows'\n/);
  assert.match(step, /^\s+continue-on-error: true$/m, 'a figure that is no gate cannot turn the leg red');
  assert.match(step, /bench hooks --cold/);
  assert.match(step, /--out "bench-hooks-cold-/);
  assert.ok(legs.indexOf(step) < legs.indexOf('- name: Unit tests'), 'the unit tests start every hook');
  assert.match(legs, /path: bench-hooks-\*\.json/);
});

test('the release takes the files of the tagged commit and attaches them', () => {
  const release = job(workflow('release.yml'), 'release');
  assert.match(release, /gh run download "\$run"[^\n]*bench-hooks-\*/);
  assert.match(release, /cp "\$RUNNER_TEMP"\/bench\/\*\/bench-hooks-\*\.json "\$RUNNER_TEMP\/assets\/"/);
  assert.match(release, /gh release create "\$TAG" "\$\{assets\[@\]\}"/);
});
