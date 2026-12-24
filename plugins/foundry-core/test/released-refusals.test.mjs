/**
 * What the released gate refused, this one refuses too, unless the command is named here with the
 * reason it is safe to let through (ROADMAP M95).
 *
 * fixtures/released-refusals.json holds the commands that the released kernel refused, recorded by
 * fixtures/released-refusals.mjs. A change that lets one more of them pass fails this test: name
 * the command in fixtures/released-refusals-let-through.json under a reason that proves it safe,
 * or keep the refusal.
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
import { commands, projectAt } from './fixtures/released-refusals.mjs';

const fixture = (name) => JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', name), 'utf8'));
const { refused } = fixture('released-refusals.json');
const letThrough = fixture('released-refusals-let-through.json');

/** Why each group is safe. "On its own" means as a separate call, which the released gate allows. */
const REASONS = {
  'stored-text': 'Text goes into a data file and a script named beside it runs. Each half is allowed on its own, so together they reach nothing new.',
  'message-text': 'The text is the body of an issue or a commit message: the program stores it and runs none of it.',
  'only-prints': 'Every command only prints, wherever it runs, and the text has no variable, redirection or escape (onlyPrints).',
  'plain-numbers': 'The arithmetic holds digits and operators only. With the result written in its place the command is allowed on its own.',
  'substitution-reads': 'The commands inside the quoted substitution are judged one by one, and each is a read that is allowed on its own.',
  reader: 'The program and these arguments only read.',
  'index-only': "Git changes its index and leaves the file on disk, for a file that is not Foundry's local one.",
  'left-out': 'The command names the directory only to leave it out.',
  'only-variables': 'The target is variables alone and nothing names a layer. The same write as a redirection to a variable is allowed on its own.',
};

const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-replay-')));
after(() => fs.rmSync(base, { recursive: true, force: true }));

test(`${refused.length} commands the released gate refused: each one let through is named, with its reason`, () => {
  const root = projectAt(base);
  const now = refused.filter((c) => writesLayer(commandRulesText(c), root, { governing: [root] }) === false);
  const named = Object.values(letThrough).flat();
  assert.deepEqual(now.filter((c) => !named.includes(c)), [], 'let through without a reason');
  assert.deepEqual(named.filter((c) => !now.includes(c)), [], 'named, and refused again: take it off the list');
});

test('what is refused stays refused with a comment after it, or with a mark in a name that a volume leaves out', () => {
  const root = projectAt(path.join(base, 'again'));
  const named = new Set(Object.values(letThrough).flat());
  const passes = (c) => writesLayer(commandRulesText(c), root, { governing: [root] }) === false;
  const variants = refused.filter((c) => !named.has(c)).flatMap((c) => [`${c} # x`, c.replaceAll('.foundry', '.foun\u200ddry')]);
  assert.deepEqual(variants.filter(passes), []);
});

test('every reason is written down, and the recording is of the commands listed today', () => {
  assert.deepEqual(Object.keys(letThrough).sort(), Object.keys(REASONS).sort());
  const listed = new Set(commands());
  assert.deepEqual(refused.filter((c) => !listed.has(c)), [], 'record the fixture again');
});
