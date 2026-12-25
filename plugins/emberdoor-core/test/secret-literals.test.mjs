/**
 * Issue #180 · Emberdoor's own kernel and tests hold no string a secret detector matches.
 *
 * The secret scan used to skip `plugins/emberdoor-core/hooks/` because the kernel quoted credential
 * shapes as test data. It skips no directory now, so the test data must not exist as literals:
 * a test that needs a credential-shaped value assembles it at run time (`['AKIA', '…'].join('')`),
 * as `shell-corpus.mjs` does. This test fails when a literal comes back, in the kernel's hooks,
 * libraries and CLI and in every plugin's tests. The vendor documentation values allowlisted by
 * value in `lib/secrets.mjs` are the one exception, as they are for the gate.
 */
import './fixtures/own-home.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { SECRETS, DOCUMENTED_EXAMPLES } from '../lib/secrets.mjs';
import { findSecret } from '../lib/write-rules.mjs';

const PLUGINS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const KERNEL = path.join(PLUGINS, 'emberdoor-core');
const SKIPPED = new Set(['node_modules', '.git']);

function files(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIPPED.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files(full, out); else out.push(full);
  }
  return out;
}

const scanned = [
  ...['hooks', 'lib', 'bin', 'mcp', 'data'].flatMap((d) => files(path.join(KERNEL, d))),
  ...fs.readdirSync(PLUGINS, { withFileTypes: true }).filter((e) => e.isDirectory()).flatMap((e) => files(path.join(PLUGINS, e.name, 'test'))),
];

test('the scan covers the kernel and the tests of every plugin', () => {
  assert.ok(scanned.length > 100, `only ${scanned.length} files found`);
  assert.ok(scanned.some((f) => f.endsWith(path.join('hooks', 'guard-write.mjs'))));
  assert.ok(scanned.some((f) => f.endsWith(path.join('test', 'shell-corpus.mjs'))));
});

test('no kernel file and no test file holds a literal a secret detector matches', () => {
  const hits = [];
  for (const file of scanned) {
    const text = fs.readFileSync(file, 'utf8');
    if (!findSecret(text)) continue;
    // Every detector that matches, so one run names all there is to fix in the file.
    const ids = SECRETS.filter((s) => [...text.matchAll(new RegExp(s.re.source, `${s.re.flags.replace('g', '')}g`))]
      .some((m) => !DOCUMENTED_EXAMPLES.some((example) => m[0].includes(example)))).map((s) => s.id);
    hits.push(`${path.relative(PLUGINS, file).split(path.sep).join('/')}: ${ids.join(', ')}`);
  }
  assert.deepEqual(hits, [], 'assemble the value at run time instead of writing it out');
});
