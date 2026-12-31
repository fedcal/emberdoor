// ROADMAP M184 with M94: a Godot project is recognised by the stack data, the counts of GUT and gdUnit4 are
// read, and a run that found no test counts as no test. The output lines were written from the runners' own
// source, colours included, read on 2026-12-31; none was produced by an engine:
//   gdUnit4 v6.2.3  addons/gdUnit4/src/reporters/console/GdUnitConsoleTestReporter.gd (_print_summary)
//                   addons/gdUnit4/src/core/writers/GdUnitCSIMessageWriter.gd (_print_message), runtest.sh
//   GUT v9.7.1      addons/gut/summary.gd (_log_nothing_run), logger.gd (_output_type), printers.gd
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { commandEvents, detectStacks, loadStacks, parseTestCounts, verifyProfile } from '../lib/stacks.mjs';
import { outputVerdict } from '../lib/run-output.mjs';
import { showsNoTest } from '../lib/test-reach.mjs';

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
const gdunit = project(['project.godot', 'addons/gdUnit4/bin/GdUnitCmdTool.gd', 'addons/gdUnit4/runtest.sh']);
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

  test('the common ways to start Godot are read as Godot', () => {
    const programs = ['godot4', 'godot-4.3', 'godot.linuxbsd.editor.arm64', 'godot-mono', './Godot_v4.3-stable_linux.x86_64', 'Godot_v4.3-stable_win64_console.exe', '$GODOT_BIN', '"$GODOT_BIN"', '"${GODOT_BIN}"', '$GODOT', '/Applications/Godot.app/Contents/MacOS/Godot', 'xvfb-run --auto-servernum godot4'];
    for (const program of programs) {
      assert.deepEqual(runners(`${program} --headless -s addons/gut/gut_cmdln.gd -gexit`), [['test', 'gut']], program);
      assert.deepEqual(runners(`${program} --headless --import`), [], program);
    }
    for (const line of [
      'godot -d -s --path "$PWD" addons/gut/gut_cmdln.gd',
      'godot --headless --script res://addons/gut/gut_cmdln.gd -gexit',
      'godot --display-driver headless --audio-driver Dummy --script addons/gut/gut_cmdln.gd',
    ]) assert.deepEqual(runners(line), [['test', 'gut']], line);
    for (const line of [
      '"$GODOT_BIN" --path . -s -d --remote-debug tcp://127.0.0.1:0 res://addons/gdUnit4/bin/GdUnitCmdTool.gd -a test',
      './addons/gdUnit4/runtest.sh -a res://test', 'addons/gdUnit4/runtest.sh --godot_binary /opt/godot -a test',
      'bash addons/gdUnit4/runtest.sh -a test', 'sh ./addons/gdUnit4/runtest.sh -a test', './addons/gdUnit4/runtest.cmd -a test',
    ]) assert.deepEqual(commandEvents(line, { data, root: gdunit }).filter((e) => e.type === 'verify').map((e) => [e.kind, e.runner]), [['test', 'gdunit4']], line);
  });

  test('what is not the engine, or does not run the tests, is not a test run', () => {
    for (const line of ['godotenv -s addons/gut/gut_cmdln.gd', '$GODOT_HOME_PAGE -s addons/gut/gut_cmdln.gd', '/tmp/x/godot -s addons/gut/gut_cmdln.gd', 'godot addons/gut/gut_cmdln.gd', 'bash other/runtest.sh',
      'godot.sh -s addons/gut/gut_cmdln.gd', 'godot_cleanup.sh -s addons/gut/gut_cmdln.gd', 'godot-docs -s addons/gut/gut_cmdln.gd']) {
      assert.deepEqual(runners(line), [], line);
    }
    const checked = commandEvents('godot --headless --check-only -s addons/gut/gut_cmdln.gd', { data }).filter((e) => e.type === 'verify');
    assert.ok(checked.every((e) => e.masked), 'parsing the script runs no test');
  });

  test('the counts of GUT and gdUnit4 are read', () => {
    const gut = 'Totals\n------\nTests                 4\nPassing Tests         3\nFailing Tests         1\n';
    assert.deepEqual(parseTestCounts('gut', gut, data), { passed: 3, failed: 1, skipped: 0 });
    const unit = 'Overall Summary: 4 test cases | 0 errors | 1 failures | 0 flaky | 1 skipped | 0 orphans |\n';
    assert.deepEqual(parseTestCounts('gdunit4', unit, data), { passed: 2, failed: 1, skipped: 1 });
  });

  // gdUnit4 colours every piece of a line it prints, and does not ask whether a terminal reads it.
  const blue = (t) => `\u001b[38;2;30;144;255m${t}\u001b[0m`;
  const grey = (t) => `\u001b[38;2;205;207;210m${t}\u001b[0m`;
  const coloured = (rest) => `${blue('Overall Summary:')}${grey(` ${rest}`)}\n`;

  test('the coloured summary of gdUnit4 is read, a red one too', () => {
    const green = coloured('4 test cases | 0 errors | 0 failures | 0 flaky | 1 skipped | 0 orphans |');
    assert.deepEqual(parseTestCounts('gdunit4', green, data), { passed: 3, failed: 0, skipped: 1 });
    const red = coloured('4 test cases | 0 errors | 2 failures | 0 flaky | 0 skipped | 0 orphans |');
    assert.deepEqual(parseTestCounts('gdunit4', red, data), { passed: 2, failed: 2, skipped: 0 });
    assert.match(outputVerdict({ runner: 'gdunit4' }, red, data).problem, /2 failed tests/);
  });

  test('no test found counts as no test, in the lines the runners print', () => {
    const lines = {
      gut: ['[GUT ERROR]:  Nothing was run.', '\u001b[31m[GUT ERROR]:  \u001b[0mNothing was run.', '    [GUT ERROR]:  Nothing was run.'],
      gdunit4: ['No test cases found, abort test run!', '\u001b[38;2;255;255;0mNo test cases found, abort test run!\u001b[0m'],
    };
    for (const [runner, found] of Object.entries(lines)) {
      for (const line of found) {
        assert.equal(outputVerdict({ runner }, `${line}\n`, data).problem, 'its output reports that no test ran', line);
        assert.ok(showsNoTest({ command: 'godot', runner, ownOutput: true, shown: null, neighbour: null }, `${line}\n`, data), line);
      }
    }
    assert.ok(!data.noTests_.some((re) => re.test('the log says: Nothing was run.\n')));
  });
});
