/** What the app reads from what Claude Code really printed (test/fixtures): the same modules, no stand-in of its answers. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { canRun, isOurSource, stepsOf } from '../../src/core/plugin-actions.mjs';
import { readPlugins } from '../../src/core/plugin-list.mjs';

const real = JSON.parse(await readFile(new URL('../fixtures/claude-code-2.1.358-plugins.json', import.meta.url), 'utf8'));
const core = ({ folder, list }) => readPlugins(list, (other) => path.posix.resolve(other) === folder).plugins.find(({ name }) => name === 'emberdoor-core');
const what = (listing) => { const { scope, state, foreign = false } = core(listing); return [scope, state, foreign]; };

test('each real list is read as the installation that a command in that folder can reach', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(real.lists).map(([name, listing]) => [name, what(listing)])), {
    oneProjectOn: ['project', 'on', false], oneProjectOff: ['project', 'off', false], otherFolderOnly: ['project', 'elsewhere', true],
    twoFolders: ['local', 'on', false], projectAndUser: ['user', 'on', false], onBySharedSettingsOnly: ['project', 'on', true],
  });
});

test('for an installation of another folder nothing runs, and the real marketplace entry is ours', () => {
  const plugin = core(real.lists.onBySharedSettingsOnly);
  assert.deepEqual(Object.values(stepsOf(plugin)).filter((step) => canRun(step, plugin, true)), []);
  assert.deepEqual(real.marketplaces.filter(isOurSource).map(({ name }) => name), ['emberdoor']);
});

test('the real help offers to keep the data, and a removal with it says that they were kept', () => {
  assert.match(real.uninstallHelp ?? '', /--keep-data/);
  assert.equal(real.results.remove.answer.keptData, true);
});
