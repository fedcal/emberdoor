/**
 * Plugins are installed apart from each other, so the library of the department scripts is copied into each one that
 * uses it. This test keeps the copies one file: a fix made in one place only would leave the others wrong.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PLUGINS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OF = 'emberdoor-procurement';

for (const file of ['lib/check.mjs', 'lib/kernel.mjs']) {
  test(`every copy of ${file} is the same file`, () => {
    const read = (plugin) => fs.readFileSync(path.join(PLUGINS, plugin, file), 'utf8');
    const copies = fs.readdirSync(PLUGINS).filter((p) => p !== OF && fs.existsSync(path.join(PLUGINS, p, 'lib/check.mjs')) && fs.readFileSync(path.join(PLUGINS, p, 'lib/check.mjs'), 'utf8').includes('export function createCheck('));
    assert.ok(copies.length > 1, 'no copy was found, so nothing was compared');
    for (const plugin of copies) assert.equal(read(plugin), read(OF), `${plugin}/${file}`);
  });
}
