/** Every register a plugin ships: valid, unique, tied to a requirement, and with an example that keeps its rules. */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { loadPluginConfigKeys } from '../lib/plugin-config.mjs';
import { checkExample, loadDescriptions } from '../lib/registers.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const pluginsDir = path.join(REPO, 'plugins');
const loaded = loadDescriptions({ pluginsDir, enabled: null });

test('every shipped description loads', () => {
  assert.deepEqual(loaded.problems, []);
  assert.ok(loaded.registers.size > 0, 'at least one register is shipped');
});

for (const [id, { d, plugin }] of loaded.registers) {
  test(`${plugin}: ${id}`, () => {
    assert.deepEqual(checkExample(d), [], 'the example must keep its own rules');
    const known = fs.readdirSync(path.join(REPO, 'docs', 'requirements')).filter((f) => f.endsWith('.md'))
      .map((f) => fs.readFileSync(path.join(REPO, 'docs', 'requirements', f), 'utf8')).join('\n');
    const words = new Set(known.match(/REQ-[A-Z0-9]+(?:-[A-Z0-9]+)*-\d+/g));
    assert.deepEqual(d.requirements.filter((r) => !words.has(r)), [], 'requirement ids that no register of requirements holds');
    const refs = [
      ...Object.values(d.fields).map((s) => (s.type === 'list' ? s.of : s)).filter((s) => s.type === 'ref').map((s) => s.to),
      ...d.rules.filter((r) => r.kind === 'covered').map((r) => r.register),
    ];
    assert.deepEqual(refs.filter((r) => !loaded.registers.has(r)), [], 'it points at a register nobody ships');
    const { namespaces } = loadPluginConfigKeys({ pluginsDir });
    for (const s of Object.values(d.settings ?? {})) {
      const [ns, key] = s.key.split('.');
      assert.ok(namespaces[ns]?.keys[key], `${s.key} must be declared in data/config-keys.json, or emberdoor doctor calls it unknown`);
    }
  });
}
