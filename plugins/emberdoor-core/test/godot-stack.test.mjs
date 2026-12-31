// ROADMAP M184 with M94: a Godot project is recognised by the stack data, the counts of GUT and gdUnit4 are
// read, and a run that found no test counts as no test. The output lines are the ones emberdoor-games reads
// in source (data/godot.json); none was produced by an engine.
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { commandEvents, detectStacks, loadStacks, parseTestCounts, verifyProfile } from '../lib/stacks.mjs';

const data = loadStacks();
const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });
function project(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-godot-'));
  made.push(root);
  for (const name of files) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), '');
  }
  return root;
}
const runners = (line) => commandEvents(line, { data }).filter((e) => e.type === 'verify').map((e) => [e.kind, e.runner]);

describe('a Godot project', () => {
  test('is recognised by project.godot; GUT is its test command only when GUT is there', () => {
    const gut = project(['project.godot', 'addons/gut/gut_cmdln.gd']);
    assert.deepEqual(detectStacks(gut, data).map((s) => s.id), ['godot']);
    assert.deepEqual(verifyProfile(gut, {}, data).commands.test, ['godot --headless -s addons/gut/gut_cmdln.gd -gexit']);
    assert.deepEqual(verifyProfile(project(['project.godot']), {}, data).commands.test, []);
  });

  test('the commands of the two runners are test commands', () => {
    for (const line of ['godot --headless -s addons/gut/gut_cmdln.gd -gexit', 'godot --headless --path game -s res://addons/gut/gut_cmdln.gd']) {
      assert.deepEqual(runners(line), [['test', 'gut']], line);
    }
    for (const line of ['godot --headless -s -d res://addons/gdUnit4/bin/GdUnitCmdTool.gd -a res://test']) {
      assert.deepEqual(runners(line), [['test', 'gdunit4']], line);
    }
    assert.deepEqual(runners('godot --headless --import'), []);
  });

  test('the counts of GUT and gdUnit4 are read', () => {
    const gut = 'Totals\n------\nTests                 4\nPassing Tests         3\nFailing Tests         1\n';
    assert.deepEqual(parseTestCounts('gut', gut, data), { passed: 3, failed: 1, skipped: 0 });
    const unit = 'Overall Summary: 4 test cases | 0 errors | 1 failures | 0 flaky | 1 skipped | 0 orphans |\n';
    assert.deepEqual(parseTestCounts('gdunit4', unit, data), { passed: 2, failed: 1, skipped: 1 });
  });

  test('no test found counts as no test', () => {
    for (const line of ['Nothing was run.', 'No test cases found, abort test run!']) {
      assert.ok(data.noTests_.some((re) => re.test(`${line}\n`)), line);
    }
  });
});
