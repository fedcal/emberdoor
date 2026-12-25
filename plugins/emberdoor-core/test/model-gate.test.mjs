import './fixtures/own-home.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadModelRules, checkModelDeclaration } from '../../../scripts/lib/model-gate.mjs';
import { REGISTRY_FILE } from '../lib/models.mjs';

const { rules } = loadModelRules(REGISTRY_FILE, '2026-11-30');
const ROOT = path.dirname(fileURLToPath(import.meta.url));

test('accepted aliases and efforts derive from the registry', () => {
  assert.ok(ROOT);
  for (const m of ['sonnet', 'opus', 'haiku', 'fable', 'inherit']) assert.ok(rules.models.includes(m));
  assert.deepEqual(checkModelDeclaration(rules, 'opus', 'xhigh'), { errors: [], warnings: [] });
});
test('invalid alias and effort are errors', () => {
  assert.equal(checkModelDeclaration(rules, 'gpt', 'ultra').errors.length, 2);
});
test('retired, deprecated and unregistered pinned ids warn without failing', () => {
  const r = checkModelDeclaration(rules, 'claude-sonnet-4-5-20250929', 'medium');
  assert.equal(r.errors.length, 0);
  assert.match(r.warnings[0], /retired/);
  assert.match(checkModelDeclaration(rules, 'claude-opus-4-5-20251101', 'high').warnings[0], /deprecated/);
  assert.match(checkModelDeclaration(rules, 'claude-zzz-1', 'high').warnings[0], /no entry/);
  assert.deepEqual(checkModelDeclaration(rules, 'claude-opus-5-5', 'high').warnings, []);
});
test('a missing registry is an error result', () => {
  assert.ok(loadModelRules('/nonexistent/models.json').error);
});
