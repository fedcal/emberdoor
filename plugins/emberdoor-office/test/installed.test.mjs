/** What is installed and whether it is intact, on a folder of plugins made for the test. */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { readInstalled } from '../lib/installed.mjs';
import { dataFolder } from './helpers.mjs';

const hash = (text) => crypto.createHash('sha256').update(text).digest('hex');
const HOOKS = { hooks: { Stop: [{ hooks: [{ type: 'command', command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/hooks/a.mjs'] }] }] } };

/** A plugin with one hook, with the list of its files that a release has, or without. */
function plugin(root, name, { pinned = true } = {}) {
  const dir = path.join(root, name);
  const texts = { 'hooks/a.mjs': 'process.exitCode = 0;\n', 'hooks/hooks.json': JSON.stringify(HOOKS) };
  for (const folder of ['.claude-plugin', 'hooks', 'agents', 'skills/one', 'skills/two']) fs.mkdirSync(path.join(dir, folder), { recursive: true });
  for (const [file, text] of Object.entries(texts)) fs.writeFileSync(path.join(dir, file), text);
  fs.writeFileSync(path.join(dir, 'agents', 'x.md'), '');
  fs.writeFileSync(path.join(dir, '.claude-plugin', 'plugin.json'), JSON.stringify({ name, version: '1.2.3' }));
  if (pinned) {
    const real = JSON.parse(fs.readFileSync(new URL('../hooks/integrity.json', import.meta.url), 'utf8'));
    const files = Object.fromEntries(Object.entries(texts).map(([f, text]) => [f, hash(text)]));
    fs.writeFileSync(path.join(dir, 'hooks', 'integrity.json'), JSON.stringify({ ...real, files }));
  }
  return dir;
}

test('a changed hook script is shown as drift by its name, and an untouched one is not', async (t) => {
  const root = dataFolder(t);
  plugin(root, 'emberdoor-whole');
  const changed = plugin(root, 'emberdoor-changed');
  fs.appendFileSync(path.join(changed, 'hooks', 'a.mjs'), '// one more line\n');
  const { plugins } = await readInstalled({ pluginsDir: root });
  const byName = Object.fromEntries(plugins.map((p) => [p.name, p]));
  assert.deepEqual([byName['emberdoor-changed'].integrity, byName['emberdoor-changed'].hooks], ['drift', [{ event: 'Stop', script: 'a.mjs', state: 'drift' }]]);
  const { version, agents, skills, drifted } = byName['emberdoor-whole'];
  assert.deepEqual({ version, agents, skills }, { version: '1.2.3', agents: 1, skills: 2 });
  assert.ok(!drifted.includes('hooks/a.mjs'));
});

test('a plugin without a list of its files is not called intact', async (t) => {
  const root = dataFolder(t);
  plugin(root, 'emberdoor-unpinned', { pinned: false });
  const [one] = (await readInstalled({ pluginsDir: root })).plugins;
  assert.notEqual(one.integrity, 'match');
  assert.notEqual(one.hooks[0].state, 'match');
});
