// The run check against a stand-in engine. It proves the logic of this plugin, not Godot's behaviour.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { askAndRecord, isAllowed } from '../lib/consent.mjs';
import { projectFiles } from '../lib/folder.mjs';
import { snapshot } from '../lib/snapshot.mjs';
import { BANNER, GUT_OK, MARKER, RUN, game, script, tempDir, write } from './helpers.mjs';

const check = (g, args = []) => script(RUN, [g.root, ...args], { home: g.home });
const is = (r, code, reason) => {
  assert.equal(r.code, code, r.out + r.err);
  if (reason) assert.match(r.out, reason);
};
const out = (text, extra = {}) => ({ out: `${BANNER}${text}`, ...extra });

describe('a healthy run', () => {
  test('exit 0, four engine calls, tests counted, limits printed', () => {
    const g = game();
    const r = check(g);
    is(r, 0, /gut: 3 passed, 0 failed/);
    assert.match(r.out, /Not looked at: whether the game is right/);
    assert.deepEqual(g.calls().map((c) => c.step), ['version', 'import', 'run', 'tests']);
    const run = g.calls()[2].args;
    assert.equal(run[run.indexOf('--quit-after') + 1], '60');
    assert.ok(run.includes('--headless'));
  });

  test('the engine gets a temporary home and none of the other variables', () => {
    const g = game();
    script(RUN, [g.root], { home: g.home, env: { SOME_TOKEN: 'x' } });
    for (const c of g.calls()) {
      assert.notEqual(c.home, g.home);
      assert.ok(!c.keys.includes('SOME_TOKEN'));
    }
    assert.ok(!fs.existsSync(g.calls()[0].home), 'the temporary home is removed');
  });

  test('gdUnit4 is counted from its overall summary', () => {
    const g = game({
      files: { 'addons/gdUnit4/bin/GdUnitCmdTool.gd': '' },
      config: { tests: { runner: 'gdunit4' } },
      scenario: { tests: out('Overall Summary: 4 test cases | 0 errors | 0 failures | 0 flaky | 1 skipped | 2 orphans |\n', { code: 101 }) },
    });
    is(check(g), 0, /gdunit4: 3 passed, 0 failed/);
    assert.ok(g.calls()[3].args.includes('--ignoreHeadlessMode'));
  });

  // GdUnitCSIMessageWriter.gd of v6.2.3 colours each piece of a line, whoever reads it.
  test('the coloured summary of gdUnit4 is counted, green and red', () => {
    const summary = (failures) => `\u001b[38;2;30;144;255mOverall Summary:\u001b[0m\u001b[38;2;205;207;210m 4 test cases | 0 errors | ${failures} failures | 0 flaky | 0 skipped | 0 orphans |\u001b[0m\n`;
    const unit = (failures, code) => game({ files: { 'addons/gdUnit4/bin/GdUnitCmdTool.gd': '' }, config: { tests: { runner: 'gdunit4' } }, scenario: { tests: out(summary(failures), { code }) } });
    is(check(unit(0, 0)), 0, /gdunit4: 4 passed, 0 failed/);
    // gdUnit4 4.x: a running total after each suite; only the one before the closing lines is the result.
    const old = (tail) => check(game({ files: { 'addons/gdUnit4/bin/GdUnitCmdTool.gd': '' }, config: { tests: { runner: 'gdunit4' } }, scenario: { tests: out(`Statistics: | 4 tests cases | 0 error | 0 failed | 0 flaky | 1 skipped | 0 orphans |\n\n${tail}`) } }));
    is(old('Executed test suites: (1/1)\n'), 0, /gdunit4: 3 passed, 0 failed/);
    is(old('Run Test Suite res://test/b.gd\n'), 2, /no summary of gdunit4/);
    is(check(unit(2, 100)), 1, /2 test\(s\) failed/);
  });
});

describe('the six faults of GM-1, each with exit code 0 from the engine unless it says otherwise', () => {
  test('1. an error while the game runs', () => {
    const g = game({ scenario: { run: out(`${MARKER}\n`, { err: "SCRIPT ERROR: Invalid call. Nonexistent function 'jump' in base 'Nil'.\n   at: _process (res://main.gd:7)\n" }) } });
    is(check(g), 1, /DEFECT {6}run: SCRIPT ERROR: Invalid call/);
  });
  test('2. a scene that loses a part', () => {
    const g = game({ scenario: { run: out(`${MARKER}\n`, { err: 'ERROR: Failed loading resource: res://enemy.tscn.\n   at: _load (core/io/resource_loader.cpp:1)\n' }) } });
    is(check(g), 1, /Failed loading resource: res:\/\/enemy\.tscn/);
  });
  test('3. an import that failed', () => {
    const g = game({ scenario: { import: { err: 'ERROR: Error importing res://icon.png.\n', code: 1 } } });
    const r = check(g);
    is(r, 1, /import did not finish \(exit 1\)/); // a defect, and the run was not measured: 1, both printed
    assert.deepEqual(g.calls().map((c) => c.step), ['version', 'import'], 'nothing is run after a failed import');
  });
  // Measured on Godot 4.8: the second import of a file that failed prints nothing. The engine keeps `valid=false` beside it.
  test('3. an import that failed in an earlier run, which the engine does not repeat', () => {
    const failed = '[remap]\n\nimporter="texture"\nvalid=false\n\n[deps]\n\nsource_file="res://art/icon.png"\n';
    const files = { 'art/icon.png': 'not a picture', 'art/icon.png.import': failed };
    is(check(game({ files })), 1, /DEFECT {6}import: ERROR: Error importing 'res:\/\/art\/icon\.png'\. It failed in an earlier run/);
    is(check(game({ files, config: { run: { allowedErrors: [{ line: "Error importing 'res://art/icon.png'.", reason: 'a placeholder' }] } } })), 0);
    is(check(game({ files: { ...files, 'art/.gdignore': '' } })), 0);
    // The folders that Godot's own scan skips (editor_file_system.cpp, 4.8): hidden ones, and another project inside this one.
    const under = (dir, more = {}) => ({ ...Object.fromEntries(Object.entries(files).map(([f, text]) => [`${dir}/${f}`, text])), ...more });
    is(check(game({ files: under('.claude/worktrees/one', { '.claude/worktrees/one/project.godot': '' }) })), 0);
    is(check(game({ files: under('.backup') })), 0);
    is(check(game({ files: under('demo', { 'demo/project.godot': '' }) })), 0);
    is(check(game({ files: { 'art/.icon.png': 'x', 'art/.icon.png.import': failed } })), 0);
    for (const dir of ['demo', 'node_modules/kit']) is(check(game({ files: under(dir) })), 1, /It failed in an earlier run/);
    is(check(game({ files: { 'art/icon.png.import': failed } })), 0);
    is(check(game({ files: { 'art/icon.png': 'x', 'art/icon.png.import': failed.replace('valid=false\n', '') } })), 0);
    const said = check(game({ files, scenario: { import: { err: "ERROR: Error importing 'res://art/icon.png'.\n" } } }));
    is(said, 1, /Error importing/);
    assert.doesNotMatch(said.out, /earlier run/, 'one fault, said once');
  });
  // Godot asks the system what a link leads to (get_next in dir_access_unix.cpp, 4.8), so a linked addon is part of the project.
  test('3. a failed import inside a linked folder, with no turning in circles', () => {
    const failed = '[remap]\n\nimporter="texture"\nvalid=false\n';
    const linked = (files, at = 'addons/kit') => {
      const kit = tempDir();
      write(kit, files);
      const g = game();
      fs.mkdirSync(path.dirname(path.join(g.root, at)), { recursive: true });
      fs.symlinkSync(kit, path.join(g.root, at), 'junction');
      return { ...g, kit };
    };
    const broken = { 'icon.png': 'x', 'icon.png.import': failed };
    is(check(linked(broken)), 1, /Error importing 'res:\/\/addons\/kit\/icon\.png'\. It failed in an earlier run/);
    is(check(linked({ ...broken, 'project.godot': '' })), 0);
    is(check(linked({ ...broken, '.gdignore': '' })), 0);
    is(check(linked(broken, '.kit')), 0);
    const round = linked(broken);
    fs.symlinkSync(round.kit, path.join(round.kit, 'again'), 'junction');
    fs.symlinkSync(path.join(round.root, 'addons'), path.join(round.kit, 'up'), 'junction');
    fs.symlinkSync(path.join(round.kit, 'nowhere'), path.join(round.kit, 'dead'), 'junction');
    const r = check(round);
    is(r, 1, /res:\/\/addons\/kit\/icon\.png/);
    assert.equal(r.out.match(/Error importing/g).length, 1, r.out);
  });
  test('folders that all link to each other are each read once', () => {
    const g = game();
    const names = Array.from({ length: 8 }, (_, i) => `f${i}`);
    for (const n of names) write(g.root, { [`${n}/icon${n}.png`]: 'x', [`${n}/icon${n}.png.import`]: '[remap]\nvalid=false\n' });
    for (const n of names) for (const m of names) if (n !== m) fs.symlinkSync(path.join(g.root, m), path.join(g.root, n, `to-${m}`), 'junction');
    const r = check(g);
    is(r, 1, /res:\/\/f0\/iconf0\.png/);
    assert.equal(r.out.match(/Error importing/g).length, 8, 'each under its own name, and not once for each way that leads to it');
  });
  test('more folders than the ceiling are not measured', () => {
    const g = game({ files: { 'a/1.txt': '', 'b/2.txt': '', 'c/3.txt': '' } });
    assert.throws(() => projectFiles(g.root, { most: 3 }), /more than 3 folders/);
    assert.ok(projectFiles(g.root, { most: 50 }).length >= 3);
  });
  test('a file outside the project, reached by a link, is compared by size and time and not read', () => {
    const kit = tempDir();
    write(kit, { 'a.txt': 'x' });
    const g = game({ files: { 'own.txt': 'x' } });
    fs.symlinkSync(kit, path.join(g.root, 'kit'), 'junction');
    const seen = snapshot(g.root);
    assert.match(seen.get('kit/a.txt').hash, /^1 \d/);
    assert.match(seen.get('own.txt').hash, /^[0-9a-f]{64}$/);
  });
  test('a file that the run changes, makes or deletes inside a linked folder is named too', () => {
    const kit = tempDir();
    write(kit, { 'a.txt': 'x', 'b.txt': 'x' });
    const g = game({ files: { 'addons/kit.txt': '' }, scenario: { run: out(`${MARKER}\n`, { writes: { 'addons/kit/a.txt': 'y', 'addons/kit/c.png.import': 'z' }, removes: ['addons/kit/b.txt'] }) } });
    fs.symlinkSync(kit, path.join(g.root, 'addons/kit'), 'junction');
    // Below a hidden folder, which Godot does not read, a link is not followed.
    write(g.root, { '.tools/here.txt': 'x' });
    fs.symlinkSync(kit, path.join(g.root, '.tools/kit'), 'junction');
    const r = check(g);
    assert.doesNotMatch(r.out, /\.tools/);
    is(r, 1, /DEFECT .*deleted by this run: addons\/kit\/b\.txt/);
    assert.match(r.out, /changed by this run: addons\/kit\/a\.txt/);
    assert.match(r.out, /created by this run: addons\/kit\/c\.png\.import/);
  });
  test('4. no test found, by GUT and by gdUnit4', () => {
    const gut = game({ scenario: { tests: out('\u001b[31m[GUT ERROR]:  \u001b[0mNothing was run.\n') } });
    is(check(gut), 2, /found no test to run \(exit 0\)/);
    const zero = game({ scenario: { tests: out('Totals\n------\nScripts            none\nTests              none\nPassing Tests      none\n') } });
    is(check(zero), 2, /found no test/);
    const unit = game({ files: { 'addons/gdUnit4/bin/GdUnitCmdTool.gd': '' }, config: { tests: { runner: 'gdunit4' } }, scenario: { tests: out('No test cases found, abort test run!\nExit code: 0\n') } });
    is(check(unit), 2, /gdunit4 found no test to run/);
  });
  test('5. a run that ends early', () => {
    const g = game({ scenario: { run: out('loading\n') } });
    is(check(g), 2, /end marker "GAME REACHED END" was not printed/);
  });
  test('6. a run that hangs', () => {
    const g = game({ scenario: { run: { hang: true } }, config: { run: { timeoutSeconds: 3 } } });
    is(check(g), 2, /run: not finished after 3 seconds/);
  });
});

describe('a fault beside something not measured', () => {
  test('exit 1, with both lists printed', () => {
    const g = game({ scenario: { run: out('loading\n', { err: 'SCRIPT ERROR: boom\n' }) } });
    const r = check(g);
    is(r, 1, /DEFECT .*boom/);
    assert.match(r.out, /UNMEASURED .*end marker/);
  });
});

describe('what could not be measured is never clean and never a defect', () => {
  test('no engine', () => {
    const g = game({ config: { engine: '' } });
    is(check(g), 2, /where is the Godot binary/);
  });
  test('a wrong path', () => {
    const g = game();
    is(check(g, ['--engine', path.join(g.bin, 'nothing')]), 2, /no engine at /);
  });
  test('an engine of another major version', () => {
    const g = game({ scenario: { version: { out: '3.6.stable.official.abc\n' } } });
    is(check(g), 2, /the engine is 3\.6; the project needs 4/);
    assert.equal(g.calls().length, 1);
  });
  test('a time limit reached during the import', () => {
    const g = game({ scenario: { import: { hang: true } }, config: { run: { timeoutSeconds: 3 } } });
    is(check(g), 2, /import: not finished after 3 seconds/);
  });
  test('no end marker chosen, no duration chosen: it asks, and starts nothing', () => {
    const g = game({ config: { run: { frames: undefined, endMarker: undefined } } });
    const r = check(g);
    is(r, 2, /games\.run\.frames: how many frames/);
    assert.match(r.out, /games\.run\.endMarker/);
    assert.equal(g.calls().length, 0);
  });
  test('an accepted line without a reason', () => {
    const g = game({ config: { run: { allowedErrors: [{ line: 'x' }] } } });
    is(check(g), 2, /both written/);
  });
  test('no test addon, unless only the run is asked about', () => {
    const g = game();
    fs.rmSync(path.join(g.root, 'addons'), { recursive: true });
    is(check(g), 2, /no test found: neither GUT nor gdUnit4/);
    is(check(g, ['--run-only']), 0, /TESTS: not asked for\. Nothing was tested\./);
  });
  test('a runner that prints no summary', () => {
    is(check(game({ scenario: { tests: out('') } })), 2, /nothing shows that tests ran/);
  });
  test('not a Godot project, and an unknown option', () => {
    is(script(RUN, [tempDir()]), 2, /no project\.godot/);
    const g = game();
    is(check(g, ['--yes']), 2, /unknown option --yes/);
  });
});

describe('defects the exit code hides', () => {
  test('a failing test', () => {
    const g = game({ scenario: { tests: out('Totals\n------\nTests                 3\nPassing Tests         2\nFailing Tests         1\n') } });
    is(check(g), 1, /1 test\(s\) failed/);
  });
  test('errors counted by GUT while every test passes', () => {
    const g = game({ scenario: { tests: out(GUT_OK.replace('Scripts', 'Errors                1\n\nScripts')) } });
    is(check(g), 1, /gut counted 1 error/);
  });
  test('a test script that does not parse, while the others pass', () => {
    const g = game({ scenario: { tests: out(GUT_OK, { err: 'SCRIPT ERROR: Parse Error: Unexpected token.\n' }) } });
    is(check(g), 1, /Parse Error/);
  });
  test('an accepted line is not a defect', () => {
    const g = game({
      scenario: { run: out(`${MARKER}\n`, { err: 'ERROR: Condition "p_size < 0" is true.\n' }) },
      config: { run: { allowedErrors: [{ line: 'p_size < 0', reason: 'engine message, harmless here' }] } },
    });
    is(check(g), 0);
  });
  test('files of the project that the engine changes are listed', () => {
    const g = game({ scenario: { import: { writes: { 'icon.png.import': '[remap]\n', 'project.godot': '[application]\n' } } } });
    const r = check(g);
    is(r, 0, /created by this run: icon\.png\.import/);
    assert.match(r.out, /changed by this run: project\.godot/);
  });
  // ROADMAP M184, the fault planted by a reviewer who did not write the check.
  test('7. a run that deletes a file of the project is a fault, not a clean run', () => {
    const g = game({ files: { 'save/levels.json': '{}', 'old.png.import': '[remap]\n' }, scenario: { run: { out: `${BANNER}${MARKER}\n`, removes: ['save/levels.json'] } } });
    is(check(g), 1, /DEFECT .*deleted by this run: save\/levels\.json/);
    const imports = game({ files: { 'old.png.import': '[remap]\n' }, scenario: { import: { out: BANNER, removes: ['old.png.import'] } } });
    is(check(imports), 0, /removed by this run: old\.png\.import/);
  });
  test('an import file that the run empties or deletes is a note, not a fault', () => {
    const g = game({ files: { 'icon.png.import': 'x', 'main.gd.uid': 'uid://x' }, scenario: { run: out(`${MARKER}\n`, { writes: { 'icon.png.import': '' }, removes: ['main.gd.uid'] }) } });
    const r = check(g);
    is(r, 0, /emptied by this run: icon\.png\.import/);
    assert.match(r.out, /removed by this run: main\.gd\.uid/);
  });

  test('7. a run that empties a file of the project is the same fault', () => {
    for (const left of ['', '\n', ' \r\n\t', '\0\0\0']) {
      const g = game({ files: { 'save/levels.json': '{"level": 3}' }, scenario: { run: { out: `${BANNER}${MARKER}\n`, writes: { 'save/levels.json': left } } } });
      const r = check(g);
      is(r, 1, /DEFECT .*emptied by this run: save\/levels\.json/);
      assert.doesNotMatch(r.out, /changed by this run: save/);
    }
    const scene = game({ scenario: { import: { out: BANNER, writes: { 'project.godot': '' } } } });
    is(check(scene), 1, /emptied by this run: project\.godot/);
    const before = game({ files: { 'notes.txt': '' }, scenario: { run: { out: `${BANNER}${MARKER}\n`, writes: { 'notes.txt': '\n' } } } });
    is(check(before), 0, /changed by this run: notes\.txt/);
  });
});

describe('the first run', () => {
  test('with no person it is denied and the engine is never started', () => {
    const g = game({ allow: false });
    is(check(g), 2, /not allowed yet: opening a project runs its code/);
    is(check(g, ['--allow-this-project']), 2, /no person at a terminal/);
    assert.equal(g.calls().length, 0);
  });
  test('a person who types yes is recorded for this project and this engine only', async () => {
    const g = game({ allow: false });
    const no = await askAndRecord({ project: g.root, engine: g.engine, interactive: true, ask: async () => 'y', home: g.home });
    assert.equal(no.allowed, false);
    const yes = await askAndRecord({ project: g.root, engine: g.engine, interactive: true, ask: async () => 'yes', home: g.home });
    assert.equal(yes.allowed, true);
    assert.ok(isAllowed(g.root, g.engine, g.home));
    assert.ok(!isAllowed(g.root, path.join(g.bin, 'scenario.json'), g.home), 'another engine asks again');
    is(check(g), 0);
  });
});

// Printed by Godot 4.8, GUT 9.7.1 and gdUnit4 6.2.3 on 2026-12-31 (engine/recorded.json), replayed by the stand-in.
describe('what the real engine and the real runners printed', () => {
  const { runs } = JSON.parse(fs.readFileSync(new URL('./engine/recorded.json', import.meta.url), 'utf8'));
  const END = 'EMBERDOOR_TRIAL_END';
  /** A signal does not exist on Windows: there the end of a crash is a code. */
  const step = ({ output, exit, signal }) => ({ out: output, code: exit ?? 133, ...(signal && process.platform !== 'win32' ? { signal: 'SIGKILL' } : {}) });
  const ofGame = {
    healthy: [0, /end marker was printed/], 'error while running': [1, /run: SCRIPT ERROR: /], 'scene loses a part': [1, /Failed loading resource: res:\/\/gone\.tscn/],
    'ends early': [2, /was not printed/], crashes: [1, /the engine (was ended by SIGKILL|ended with exit 133)/],
  };
  for (const [name, [code, reason]] of Object.entries(ofGame)) {
    test(`game: ${name}`, () => { is(check(game({ scenario: { run: step(runs[name]) }, config: { run: { endMarker: END } } }), ['--run-only']), code, reason); });
  }
  // Healthy, and the six faults of the milestone: the answer and its reason are beside the log, in recorded.json.
  const answered = Object.entries(runs).filter(([, r]) => r.answer);
  test('the healthy game and the six faults have their answer in the recording', () => {
    assert.deepEqual(answered.map(([name]) => name), ['healthy', 'error while running', 'scene loses a part', 'import fails', 'ends early', 'hangs', 'gut: no test', 'gdunit4: no test']);
  });
  for (const [name, run] of answered) {
    test(`recorded with its answer: ${name}`, () => {
      const runner = /^(gut|gdunit4): /.exec(name)?.[1];
      const at = runner ? 'tests' : name === 'import fails' ? 'import' : 'run';
      const scenario = { [at]: name === 'hangs' ? { out: run.output, hang: true } : step(run) };
      const config = { run: { endMarker: END, ...(name === 'hangs' ? { timeoutSeconds: 3 } : {}) }, ...(runner ? { tests: { runner } } : {}) };
      const r = check(game({ files: { 'addons/gdUnit4/bin/GdUnitCmdTool.gd': '' }, scenario: { ...(runner ? { run: { out: `${END}\n` } } : {}), ...scenario }, config }), runner ? [] : ['--run-only']);
      is(r, run.answer.exit, /./);
      assert.ok(r.out.includes(run.answer.reason), `${run.answer.reason}\n${r.out}`);
    });
  }
  const ofTests = {
    pass: [0, /1 passed, 0 failed/], fail: [1, /1 test\(s\) failed/], pending: [0, /1 passed, 0 failed/], 'no test': [2, /found no test to run/],
    'runtime error': [1, /SCRIPT ERROR: Cannot call method 'queue_free'/], 'does not parse': [1, /Parse Error/], 'one of two does not parse': [1, /Parse Error/],
    crash: [1, /the engine (was ended by SIGKILL while|ended with exit 133 before) \w+ /],
  };
  for (const runner of ['gut', 'gdunit4']) {
    for (const [name, [code, reason]] of Object.entries(ofTests)) {
      test(`${runner}: ${name}`, () => {
        is(check(game({ files: { 'addons/gdUnit4/bin/GdUnitCmdTool.gd': '' }, config: { tests: { runner } }, scenario: { tests: step(runs[`${runner}: ${name}`]) } })), code, reason);
      });
    }
  }
  test('a test that asserts nothing: GUT says so, gdUnit4 counts it as passed', () => {
    const of = (runner) => check(game({ files: { 'addons/gdUnit4/bin/GdUnitCmdTool.gd': '' }, config: { tests: { runner } }, scenario: { tests: step(runs[`${runner}: asserts nothing`]) } }));
    is(of('gut'), 2, /no test passed/);
    is(of('gdunit4'), 0, /1 passed/);
  });
});
