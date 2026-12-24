/** The skills keep-journal and close-period: what they say, and the seven descriptions they rest on. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { kernel } from '../lib/kernel.mjs';
import { PLUGIN } from './helpers.mjs';

const read = (...parts) => fs.readFileSync(path.join(PLUGIN, ...parts), 'utf8');
const skills = fs.readdirSync(path.join(PLUGIN, 'skills')).map((name) => read('skills', name, 'SKILL.md'));

test('the skills make none of the claims reserved to a profession', () => {
  assert.equal(skills.length, 2);
  for (const text of skills) assert.deepEqual(kernel.findClaims(text), []);
});

test('every script and register a skill names exists', () => {
  for (const text of skills) {
    for (const [, script] of text.matchAll(/scripts\/([a-z-]+\.mjs)/g)) assert.ok(fs.existsSync(path.join(PLUGIN, 'scripts', script)), script);
    for (const [, id] of text.matchAll(/register (?:show|example) ([a-z-]+)/g)) assert.ok(fs.existsSync(path.join(PLUGIN, 'registers', `${id}.json`)), id);
  }
});

test('every register carries a notice, and no field for money is a number', () => {
  const all = fs.readdirSync(path.join(PLUGIN, 'registers')).map((f) => JSON.parse(read('registers', f)));
  assert.equal(all.length, 7);
  for (const d of all) {
    assert.ok(kernel.noticesFor(d.regulated).length, d.id);
    const numbers = Object.entries(d.fields).filter(([, s]) => s.type === 'number').map(([name]) => name);
    assert.deepEqual(numbers.filter((name) => name !== 'decimals'), [], d.id);
  }
});
