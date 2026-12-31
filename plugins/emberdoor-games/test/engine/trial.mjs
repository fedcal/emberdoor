#!/usr/bin/env node
// Trial of the run check against a REAL Godot binary:
//   node trial.mjs <engine> [<folder with the addons gut and gdUnit4>] [--record <file.json>]
// It builds small projects, each with one planted fault, and compares the exit codes with the ones the stand-in gives.
// With the addons it also runs their tests, and --record keeps what each run printed, as the readers get it, for
// recorded.json. Run on 2026-12-31 on Linux arm64 only; .github/workflows/godot-engine.yml runs it on Linux x86_64.
// The healthy game is also run without the check: its last line has to be its own. If the engine ever adds one, the end
// marker of the user is no longer the only sign that a run reached its end.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { record } from '../../lib/consent.mjs';
import { PATTERNS } from '../../lib/game-run.mjs';

const RUN = fileURLToPath(new URL('../../scripts/run-game.mjs', import.meta.url));
const MARKER = 'EMBERDOOR_TRIAL_END';
const args = process.argv.slice(2);
const at = args.indexOf('--record');
const recordTo = at >= 0 ? args.splice(at, 2)[1] : null;
const engine = path.resolve(args[0] ?? '');
const addons = args[1] ? path.resolve(args[1]) : null;

const script = (atFive) => `extends Node
var frames := 0
func _ready():
\tprint("user data: ", OS.get_user_data_dir())
func _process(_delta):
\tframes += 1
\tif frames == 5:
\t\t${atFive}
\tif frames == 30:
\t\tprint("${MARKER}")
`;
const SCENE = '[gd_scene load_steps=2 format=3]\n\n[ext_resource type="Script" path="res://main.gd" id="1"]\n\n[node name="Main" type="Node"]\nscript = ExtResource("1")\n';
const LOST = SCENE.replace('load_steps=2', 'load_steps=3').replace('[node', '[ext_resource type="PackedScene" path="res://gone.tscn" id="2"]\n\n[node')
  + '\n[node name="Enemy" parent="." instance=ExtResource("2")]\n';
const empties = (file) => `FileAccess.open("res://${file}", FileAccess.WRITE).close()`;

/** `reason`: words the check has to print. The healthy game and the six faults of the milestone have one; it is recorded beside the log. */
const GAME_CASES = [
  { name: 'healthy', expect: [0], reason: 'the end marker was printed' },
  { name: 'error while running', atFive: 'var n: Node = null\n\t\tn.queue_free()', expect: [1], reason: "SCRIPT ERROR: Cannot call method 'queue_free' on a null value" },
  { name: 'scene loses a part', files: { 'main.tscn': LOST }, expect: [1], reason: 'Failed loading resource: res://gone.tscn' },
  { name: 'import fails', files: { 'broken.png': 'not a picture' }, expect: [1], reason: "ERROR: Error importing 'res://broken.png'", recorded: ['--import'] },
  { name: 'import failed in an earlier run', files: { 'broken.png': 'not a picture' }, expect: [1], twice: true },
  { name: 'import failed in an earlier run, in a linked addon', linked: { 'broken.png': 'not a picture' }, expect: [1], twice: true },
  { name: 'ends early', atFive: 'get_tree().quit()', expect: [2], reason: 'was not printed' },
  { name: 'hangs', atFive: 'while true:\n\t\t\tpass', expect: [2], reason: 'not finished after', seconds: 20 },
  { name: 'crashes', atFive: 'OS.crash("planted crash")', expect: [1] },
  { name: 'empties the project file', atFive: empties('project.godot'), expect: [1] },
];

/** The same test in the words of the two runners. */
const WORDS = {
  gut: { base: 'GutTest', yes: (e) => `assert_true(${e})`, no: (e) => `assert_false(${e})`, pending: 'func test_later():\n\tpending("not written yet")\n' },
  gdunit4: { base: 'GdUnitTestSuite', yes: (e) => `assert_bool(${e}).is_true()`, no: (e) => `assert_bool(${e}).is_false()`, pending: 'func test_later(_do_skip := true, _skip_reason := "not written yet") -> void:\n\tpass\n' },
};
const LAMP = 'extends RefCounted\nvar lit := false\nfunc toggle() -> bool:\n\tlit = not lit\n\treturn lit\n';
const testFile = (w, body) => `extends ${w.base}\nconst Lamp = preload("res://lamp.gd")\n${body}`;
const on = (w) => `func test_turns_on():\n\t${w.yes('Lamp.new().toggle()')}\n`;
const TEST_CASES = [
  { name: 'pass', body: (w) => on(w), expect: [0] },
  { name: 'fail', body: (w) => `${on(w)}func test_stays_off():\n\t${w.no('Lamp.new().toggle()')}\n`, expect: [1] },
  { name: 'pending', body: (w) => on(w) + w.pending, expect: [0] },
  { name: 'no test', body: null, expect: [2], reason: 'found no test to run' },
  // GUT calls it risky; gdUnit4 counts it as passed, and nothing in its output says otherwise.
  { name: 'asserts nothing', body: () => 'func test_nothing():\n\tpass\n', expect: { gut: [2], gdunit4: [0] } },
  { name: 'runtime error', body: (w) => `func test_error():\n\tvar n: Node = null\n\tn.queue_free()\n\t${w.yes('true')}\n`, expect: [1] },
  { name: 'does not parse', body: () => 'func test_broken(:\n\tpass\n', expect: [1] },
  { name: 'one of two does not parse', body: (w) => on(w), more: (w) => testFile(w, 'func test_broken(:\n\tpass\n'), expect: [1] },
  { name: 'crash', body: () => 'func test_crash():\n\tOS.crash("planted crash")\n', expect: [1] },
  { name: 'empties the project file', body: (w) => `func test_empties():\n\t${empties('project.godot')}\n\t${w.yes('true')}\n`, expect: [1] },
];
const ADDON = { gut: 'gut', gdunit4: 'gdUnit4' };
const testCases = !addons ? [] : Object.entries(WORDS).flatMap(([runner, w]) => TEST_CASES.map((c) => ({
  name: `${runner}: ${c.name}`, runner, expect: c.expect[runner] ?? c.expect, reason: c.reason,
  files: { 'lamp.gd': LAMP, 'test/.gdkeep': '', ...(c.body ? { 'test/test_lamp.gd': testFile(w, c.body(w)) } : {}), ...(c.more ? { 'test/test_more.gd': c.more(w) } : {}) },
})));

const put = (root, files) => {
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), text);
  }
};
const recorded = {};
/** What the engine printed on both streams, in one file as a terminal shows it; the folders of the trial are left out. */
function raw(root, home, words, seconds = 120) {
  const log = path.join(home, 'log.txt');
  const fd = fs.openSync(log, 'w');
  const env = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: home, XDG_DATA_HOME: home, XDG_CONFIG_HOME: home, XDG_CACHE_HOME: home };
  const r = spawnSync(engine, ['--headless', '--path', root, ...words], { cwd: root, env, timeout: seconds * 1000, killSignal: 'SIGKILL', stdio: ['ignore', fd, fd] });
  fs.closeSync(fd);
  return { exit: r.status, signal: r.signal, output: fs.readFileSync(log, 'utf8').replaceAll(root, '/project').replaceAll(home, '/home') };
}

let failed = 0;
for (const c of [...GAME_CASES, ...testCases]) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'godot-trial-')));
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'godot-trial-home-')));
  const files = {
    'project.godot': 'config_version=5\n\n[application]\nconfig/name="trial"\nrun/main_scene="res://main.tscn"\n',
    'main.tscn': SCENE,
    'main.gd': script(c.atFive ?? 'pass'),
    '.emberdoor/config.json': JSON.stringify({ games: { engine, run: { frames: 60, endMarker: MARKER, timeoutSeconds: c.seconds ?? 120 }, ...(c.runner ? { tests: { runner: c.runner } } : {}) } }),
    ...c.files,
  };
  put(root, files);
  if (c.runner) fs.cpSync(path.join(addons, ADDON[c.runner]), path.join(root, 'addons', ADDON[c.runner]), { recursive: true });
  if (c.linked) {
    put(path.join(home, 'kit'), c.linked);
    fs.mkdirSync(path.join(root, 'addons'));
    fs.symlinkSync(path.join(home, 'kit'), path.join(root, 'addons', 'kit'), 'junction');
  }
  record(root, engine, home);
  const check = () => spawnSync(process.execPath, [RUN, root, ...(c.runner ? [] : ['--run-only']), '--json'], { encoding: 'utf8', timeout: 400000, env: { ...process.env, HOME: home, USERPROFILE: home } });
  if (c.twice) check();
  const r = check();
  const ok = c.expect.includes(r.status) && (!c.reason || r.stdout.includes(JSON.stringify(c.reason).slice(1, -1)));
  failed += ok ? 0 : 1;
  if (c.name === 'healthy') {
    const last = raw(root, home, ['--quit-after', '60']).output.trimEnd().split(/\r?\n/).at(-1);
    failed += last === MARKER ? 0 : 1;
    process.stdout.write(`\n== last line of a healthy run: ${JSON.stringify(last)}: ${last === MARKER ? 'the marker of the game, nothing of the engine' : 'DIFFERENT'}\n`);
  }
  process.stdout.write(`\n== ${c.name}: exit ${r.status}, expected ${c.expect.join(' or ')}: ${ok ? 'as expected' : 'DIFFERENT'}\n${r.stdout}${r.stderr}`);
  if (recordTo && !c.twice) {
    put(root, files); // as before the check ran: it may have emptied one
    // An import that failed is told once: the recording needs a project that was never imported.
    if (c.recorded) for (const f of ['.godot', ...Object.keys(files).map((n) => `${n}.import`)]) fs.rmSync(path.join(root, f), { recursive: true, force: true });
    const said = raw(root, home, c.runner
      ? PATTERNS.runners[c.runner].args.map((a) => a.replace('{dir}', 'res://test'))
      : c.recorded ?? ['--quit-after', '60'], c.seconds);
    recorded[c.name] = { ...(c.reason ? { answer: { exit: c.expect[0], reason: c.reason } } : {}), ...said };
  }
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(home, { recursive: true, force: true });
}
if (recordTo) fs.writeFileSync(recordTo, `${JSON.stringify(recorded, null, 2)}\n`);
process.stdout.write(`\n${failed} case(s) differ from the stand-in.\n`);
process.exitCode = failed ? 1 : 0;
