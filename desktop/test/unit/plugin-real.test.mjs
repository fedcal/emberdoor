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

test('a plugin built into Claude Code is one of the others, with no version and no marketplace to speak of', () => {
  const { list } = real.lists.oneProjectOn;
  const builtin = readPlugins(list, () => false).plugins.filter(({ origin }) => origin === 'builtin');
  assert.ok(builtin.length > 0 && builtin.every(({ ours, version, marketplace }) => !ours && version === null && marketplace === null));
});

test('a real update from an older version is the command that the app gives, and it ends with the newer one', () => {
  const { args, code, answer: { updateOutcome, oldVersion, newVersion } } = real.results.updated;
  assert.deepEqual([args.slice(0, 2), args.at(-1), code, updateOutcome, oldVersion, newVersion], [['plugin', 'update'], '--json', 0, 'updated', '0.3.9', '0.3.10']);
});

test('each sample of a result is the answer of the command that it is named after', () => {
  const verbs = { update: 'update', enable: 'enable', install: 'install', refresh: 'marketplace update', remove: 'uninstall', updated: 'update' };
  for (const [name, verb] of Object.entries(verbs)) assert.ok(real.results[name].args.join(' ').startsWith(`plugin ${verb} `), `${name}: ${real.results[name].args.join(' ')}`);
});
