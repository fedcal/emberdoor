/** The end-to-end tests are run in parts on Windows: every file in one part, once, and every part in CI. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { NAMED, partsOf } from '../../scripts/e2e-part.mjs';

const text = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const names = readdirSync(new URL('../e2e/', import.meta.url));

test('the parts together are every file that `npm run test:e2e` runs, each one once', () => {
  assert.equal(JSON.parse(text('../../package.json')).scripts['test:e2e'], 'node --test --test-timeout=600000 --test-concurrency=1 "test/e2e/*.test.mjs"');
  assert.match(text('../../scripts/e2e-part.mjs'), /\['--test', '--test-timeout=600000', '--test-concurrency=1', \.\.\.files\]/, 'a part runs its files as the whole does');
  const all = Object.values(partsOf(names)).flat();
  assert.deepEqual(all.toSorted(), names.filter((name) => name.endsWith('.test.mjs')).toSorted());
  assert.equal(new Set(all).size, all.length);
  assert.deepEqual(partsOf(names).a, [...NAMED], 'a file that is named is there');
  assert.deepEqual(partsOf(['later.test.mjs', 'launch.mjs']), { a: [], b: ['later.test.mjs'] });
});

test('Windows runs each part, and the job of the usual name waits for all of them', () => {
  const workflow = text('../../../.github/workflows/desktop.yml');
  const parts = /^ +part: \[(.+)\]$/m.exec(workflow)[1].split(', ');
  assert.deepEqual(parts, ['unit', ...Object.keys(partsOf(names)).map((part) => `e2e-${part}`), 'package']);
  for (const part of Object.keys(partsOf(names))) assert.match(workflow, new RegExp(`if: matrix\\.part == 'e2e-${part}'\\n +run: .*node scripts/e2e-part\\.mjs ${part}\\n`));
  assert.match(workflow, /name: Build and test, unsigned \(windows-latest\)\n +needs: windows\n +if: always\(\)\n/);
});
