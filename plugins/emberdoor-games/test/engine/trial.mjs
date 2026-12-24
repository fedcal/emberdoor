#!/usr/bin/env node
// Trial of the run check against a REAL Godot binary: node trial.mjs <engine>
// It builds small projects, each with one planted fault, and compares the exit codes with the ones
// the stand-in gives. It also prints the log of the healthy run, which tells whether Godot leaves an
// end line of its own. NEVER RUN when this was written: only .github/workflows/godot-engine.yml,
// which is off, is meant to call it. Not covered here: "no test found", which needs a test addon.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { record } from '../../lib/consent.mjs';

const RUN = fileURLToPath(new URL('../../scripts/run-game.mjs', import.meta.url));
const MARKER = 'EMBERDOOR_TRIAL_END';
const engine = path.resolve(process.argv[2] ?? '');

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

const CASES = [
  { name: 'healthy', expect: [0] },
  { name: 'error while running', atFive: 'var n: Node = null\n\t\tn.queue_free()', expect: [1] },
  { name: 'scene loses a part', files: { 'main.tscn': LOST }, expect: [1] },
  { name: 'import fails', files: { 'broken.png': 'not a picture' }, expect: [1, 2] },
  { name: 'ends early', atFive: 'get_tree().quit()', expect: [2] },
  { name: 'hangs', atFive: 'while true:\n\t\t\tpass', expect: [2] },
];

let failed = 0;
for (const c of CASES) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'godot-trial-')));
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'godot-trial-home-'));
  const files = {
    'project.godot': 'config_version=5\n\n[application]\nconfig/name="trial"\nrun/main_scene="res://main.tscn"\n',
    'main.tscn': SCENE,
    'main.gd': script(c.atFive ?? 'pass'),
    '.emberdoor/config.json': JSON.stringify({ games: { engine, run: { frames: 60, endMarker: MARKER, timeoutSeconds: 120 } } }),
    ...c.files,
  };
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), text);
  }
  record(root, engine, home);
  const r = spawnSync(process.execPath, [RUN, root, '--run-only', '--json'], { encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home } });
  const ok = c.expect.includes(r.status);
  failed += ok ? 0 : 1;
  process.stdout.write(`\n== ${c.name}: exit ${r.status}, expected ${c.expect.join(' or ')}: ${ok ? 'as expected' : 'DIFFERENT'}\n${r.stdout}${r.stderr}`);
  if (c.name === 'healthy') {
    const env = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: home, XDG_DATA_HOME: home };
    const raw = spawnSync(engine, ['--headless', '--path', root, '--quit-after', '60'], { encoding: 'utf8', env, timeout: 120000 });
    process.stdout.write(`-- log of the healthy run, exit ${raw.status} --\n${raw.stdout}${raw.stderr}-- end of log --\n`);
  }
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(home, { recursive: true, force: true });
}
process.stdout.write(`\n${failed} case(s) differ from the stand-in.\n`);
process.exitCode = failed ? 1 : 0;
