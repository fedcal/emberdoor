/**
 * What the released gate refused, this one refuses too (ROADMAP M95): the configuration layers add to
 * the rule for the project's own files and take nothing from it.
 *
 * fixtures/released-refusals.json holds the commands that the released kernel refused, recorded by
 * fixtures/released-refusals.mjs. A change that lets one of them pass fails this test: keep the refusal.
 */
import './fixtures/own-home.mjs';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { commandRulesText } from '../lib/heredoc-data.mjs';
import { writesLayer } from '../lib/layer-command.mjs';
import { commands, projectAt, teamRuleOf } from './fixtures/released-refusals.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { refused } = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'released-refusals.json'), 'utf8'));
const teamRule = await teamRuleOf(path.join(HERE, '..'));
const passes = (c, root) => !teamRule(c, root) && writesLayer(commandRulesText(c), root, { governing: [root] }) === false;

const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-replay-')));
after(() => fs.rmSync(base, { recursive: true, force: true }));

test(`${refused.length} commands the released gate refused are refused`, () => {
  const root = projectAt(base);
  assert.deepEqual(refused.filter((c) => passes(c, root)), []);
});

test('what is refused stays refused in its other spellings', () => {
  const root = projectAt(path.join(base, 'again'));
  const variants = refused.flatMap((c) => [`${c} # x`, c.replaceAll('.emberdoor', '.foun\u200ddry')]);
  assert.deepEqual(variants.filter((c) => passes(c, root)), []);
});

test('the recording is of the commands listed today', () => {
  const listed = new Set(commands());
  assert.deepEqual(refused.filter((c) => !listed.has(c)), [], 'record the fixture again');
});
