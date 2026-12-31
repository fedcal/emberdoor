// This plugin's copies of names.mjs: what is recognised as ours under each name the product has had.
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import * as own from '../lib/names.mjs';
import * as skill from '../skills/ai-spend-report/scripts/lib/names.mjs';

for (const [where, names] of [['lib', own], ['the skill', skill]]) {
  describe(where, () => {
    const [before, now] = names.PRODUCT_NAMES;

    test('a plugin of ours, and the same plugin under the other name', () => {
      assert.equal(names.ownPlugin(`${now}-dev`), 'dev');
      assert.equal(names.ownPlugin(before), '');
      assert.equal(names.ownPlugin(`my-${now}`), null);
      assert.equal(names.pluginNamed(now, ''), now);
      assert.deepEqual(names.pluginAliases(`${now}-dev`), [`${before}-dev`]);
      assert.deepEqual(names.pluginAliases('other'), []);
      assert.equal(names.isOwnPluginKey(`${before}-core@${now}`), true);
      assert.equal(names.isOwnPluginKey(`${now}-core@somebody`), false);
      assert.equal(names.isOwnPluginKey(`${now}-core@${now}@x`), false);
    });

    test('the same MCP tool in the form it was written in', () => {
      assert.deepEqual(names.toolAliases(`mcp__plugin_${before}-core_${before}__memory_search`), [`mcp__plugin_${now}-core_${now}__memory_search`]);
      assert.deepEqual(names.toolAliases(`mcp__${now}__x`), [`mcp__${before}__x`]);
      assert.deepEqual(names.toolAliases('Bash'), []);
      assert.equal(names.mentionsNameOf(`run ${before.toUpperCase()}`, `mcp__${before}__x`), true);
      assert.equal(names.mentionsNameOf('run', `mcp__${before}__x`), false);
    });

    test('the newest environment variable and profile settings win', () => {
      assert.deepEqual(names.envNames('X'), [`${now.toUpperCase()}_X`, `${before.toUpperCase()}_X`]);
      assert.equal(names.envValue({ [`${before.toUpperCase()}_X`]: 'old' }, 'X'), 'old');
      assert.equal(names.envValue({ [`${before.toUpperCase()}_X`]: 'old', [`${now.toUpperCase()}_X`]: 'new' }, 'X'), 'new');
      assert.deepEqual(names.profileConfig({ [`${before}Config`]: { a: 1, b: 1 }, [`${now}Config`]: { b: 2 } }), { a: 1, b: 2 });
      assert.equal(names.profileConfig(undefined), null);
    });

    test('identifiers are renamed where the name stands alone, never in a path', () => {
      assert.equal(names.idNamed(now, `${before}-dev:review`), `${now}-dev:review`);
      assert.equal(names.idNamed(now, `.${before}/x`), `.${before}/x`);
      assert.deepEqual(names.idAliases(`${now}-wave`), [`${before}-wave`]);
      assert.equal(names.memoryFolderNamed(now, `${before}-dev-${before}-reviewer`), `${now}-dev-${now}-reviewer`);
      assert.equal(names.memoryFolderNamed(now, 'other-dev-x'), null);
    });

    test('a permission rule is carried over only when it is about us', () => {
      const rule = (r, o) => names.ruleNamed(now, r, o);
      assert.equal(rule(`Bash(${before} scan:*)`), `Bash(${now} scan:*)`);
      assert.equal(rule(`Bash(${before}-prod deploy)`), `Bash(${before}-prod deploy)`);
      assert.equal(rule(`Skill(${before}-dev:tdd)`), `Skill(${now}-dev:tdd)`);
      assert.equal(rule(`Skill(${before}-casting)`), `Skill(${before}-casting)`);
      assert.equal(rule(`mcp__plugin_${before}-core_${before}__x`), `mcp__plugin_${now}-core_${now}__x`);
      assert.equal(rule(`mcp__${before}__x`), `mcp__${before}__x`);
      assert.equal(rule(`mcp__${before}__x`, { server: true }), `mcp__${now}__x`);
      assert.equal(rule('Read(./src/**)'), 'Read(./src/**)');
    });
  });
}
