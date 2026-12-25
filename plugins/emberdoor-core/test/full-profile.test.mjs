// The `full` profile holds what its own description says, read from the manifests.
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const json = (...p) => JSON.parse(fs.readFileSync(path.join(REPO, ...p), 'utf8'));

test('full holds every stable plugin and emberdoor-workflow, and no other incubating one', () => {
  const status = (name) => json('plugins', name, '.claude-plugin', 'plugin.json').metadata?.emberdoor?.status;
  const all = json('.claude-plugin', 'marketplace.json').plugins.map((p) => p.name);
  const expected = all.filter((name) => status(name) === 'stable' || name === 'emberdoor-workflow');
  assert.ok(expected.length > 2, 'the manifests declare no stable plugin');
  assert.deepEqual([...json('plugins', 'emberdoor-core', 'profiles', 'full.json').plugins].sort(), expected.sort());
});
