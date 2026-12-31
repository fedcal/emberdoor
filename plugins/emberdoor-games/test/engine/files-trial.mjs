#!/usr/bin/env node
// Trial against a REAL Godot binary, for what the check must leave alone and for the end marker as the skill shows it:
//   node files-trial.mjs <engine> [<folder with the addons gut and gdUnit4>]
// Run it again for each new version of Godot or of a runner, beside trial.mjs. The person of the trial has a home folder
// with saved games and editor settings, all invented, and a project with files of their own; every file of both is compared
// before and after, by its bytes. A `control` runs the engine without the check: it shows that the folder found by
// lib/saves.mjs is the one where the engine keeps saved games. Run on 2026-12-31 on Linux arm64 only.
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { record } from '../../lib/consent.mjs';
import { savesFolder } from '../../lib/saves.mjs';

const RUN = fileURLToPath(new URL('../../scripts/run-game.mjs', import.meta.url));
const SKILL = fileURLToPath(new URL('../../skills/verify-game/SKILL.md', import.meta.url));
const args = process.argv.slice(2);
const engine = path.resolve(args[0] ?? '');
const addons = args[1] ? path.resolve(args[1]) : null;

/** A small valid picture, so that the import has something to do. */
function png() {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
    size.writeUInt32BE(data.length);
    sum.writeUInt32BE(zlib.crc32(body));
    return Buffer.concat([size, body, sum]);
  };
  const row = Buffer.from([0, 255, 0, 0, 0, 0, 255]);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', Buffer.from('00000002000000020802000000', 'hex')), chunk('IDAT', zlib.deflateSync(Buffer.concat([row, row]))), chunk('IEND', Buffer.alloc(0))]);
}

const MARKER = 'GAME REACHED END';
const example = /```gdscript\n([\s\S]*?)```/.exec(fs.readFileSync(SKILL, 'utf8'))[1];
const SCENE = '[gd_scene load_steps=2 format=3]\n\n[ext_resource type="Script" path="res://main.gd" id="1"]\n\n[node name="Main" type="Node"]\nscript = ExtResource("1")\n';
const PROJECT = 'config_version=5\n\n[application]\nconfig/name="trial"\nrun/main_scene="res://main.tscn"\n';
const MINE = {
  'project.godot': PROJECT, 'main.tscn': SCENE, 'main.gd': example, 'art/hero.png': png(), 'data/levels.json': '{"levels": [1, 2, 3]}\n',
  'notes.txt': 'ideas\n', 'save/slot1.dat': Buffer.from([0, 1, 2, 255]), 'README.md': '# My game\r\n', '.gitignore': '.godot/\n',
};
const OLD_SAVES = { 'save.json': '{"level": 7}\n', 'deep/slot2.save': 'gold=100\n' };
const SETTINGS = { '.config/godot/editor_settings-4.8.tres': '[gd_resource type="EditorSettings" format=3]\n\n[resource]\ninterface/editor/custom_display_scale = 1.5\n' };
/** A game that keeps its own save, as games do: it writes over the old one and deletes another. */
const SAVES = `extends Node\nfunc _ready() -> void:\n\tvar f := FileAccess.open("user://save.json", FileAccess.WRITE)\n\tf.store_string("new game")\n\tf.close()\n\tDirAccess.remove_absolute(ProjectSettings.globalize_path("user://deep/slot2.save"))\n\tawait get_tree().create_timer(5.0).timeout\n\tprint("${MARKER}")\n`;
const byFullPath = (folder) => SAVES.replace('"user://save.json"', JSON.stringify(path.join(folder, 'save.json').replaceAll('\\', '/')));
const OWN_NAME = `${PROJECT}config/use_custom_user_dir=true\nconfig/custom_user_dir_name="mygame"\n`;
/** The three places: the usual one, another data folder in the environment (Linux only), a folder of the game's own name. */
const PLACES = [
  { name: 'the usual folder', files: {} },
  ...(process.platform === 'linux' ? [{ name: 'the data folder named in the environment', files: {}, env: (home) => ({ XDG_DATA_HOME: path.join(home, 'own') }) }] : []),
  { name: 'a folder of its own name', files: { 'project.godot': OWN_NAME } },
];
const quitsAt2 = example.replace('func _ready() -> void:\n', 'func _ready() -> void:\n\tget_tree().create_timer(2.0).timeout.connect(get_tree().quit)\n');
const TEST = { gut: 'extends GutTest\nfunc test_one():\n\tassert_true(true)\n', gdunit4: 'extends GdUnitTestSuite\nfunc test_one():\n\tassert_bool(true).is_true()\n' };

const CASES = [
  { name: 'the end marker as the skill shows it', expect: 0, says: 'the end marker was printed' },
  { name: 'the same game, ended after two seconds', files: () => ({ 'main.gd': quitsAt2 }), expect: 2, says: 'was not printed' },
  { name: 'the same game, with no line of its own', files: () => ({ 'main.gd': example.replace(/\n[^\n]*print\([^\n]*/, '') }), expect: 2, says: 'was not printed' },
  { name: 'the same game, too few frames', run: { frames: 60 }, expect: 2, says: 'was not printed' },
  { name: 'a second run', twice: true, expect: 0 },
  ...PLACES.flatMap((p) => [
    { name: `a game that saves, ${p.name}`, files: () => ({ ...p.files, 'main.gd': SAVES }), env: p.env, saves: true, expect: 0, says: 'with the names, sizes and times they had' },
    { name: `control, the engine alone, ${p.name}`, control: true, files: () => ({ ...p.files, 'main.gd': SAVES }), env: p.env, saves: true, homeChanges: true },
  ]),
  { name: 'a game that writes to a full path', files: (folder) => ({ 'main.gd': byFullPath(folder) }), saves: true, expect: 1, says: 'saved games: changed while the check ran: save.json', homeChanges: true },
  ...(addons ? ['gut', 'gdunit4'].map((runner) => ({ name: `the tests of ${runner}`, runner, saves: true, expect: 0, report: runner === 'gdunit4' })) : []),
];

const put = (root, files) => {
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), text);
  }
};
/** Every file of a folder by its bytes; the engine's cache is counted apart. */
const bytes = (root) => new Map(fs.readdirSync(root, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
  .map((e) => path.relative(root, path.join(e.parentPath, e.name))).filter((f) => !f.startsWith('.godot/'))
  .map((f) => [f, crypto.createHash('sha256').update(fs.readFileSync(path.join(root, f))).digest('hex')]));
const between = (a, b) => ({ changed: [...a.keys()].filter((f) => b.has(f) && b.get(f) !== a.get(f)), gone: [...a.keys()].filter((f) => !b.has(f)), made: [...b.keys()].filter((f) => !a.has(f)).sort() });
const importFile = (f) => /\.(?:import|uid)$/.test(f);
const none = (d) => !d.changed.length && !d.gone.length;

let wrong = 0;
for (const c of CASES) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'godot-files-')));
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'godot-files-home-')));
  const config = { games: { engine, run: { frames: 600, fps: 60, endMarker: MARKER, timeoutSeconds: 120, ...c.run }, ...(c.runner ? { tests: { runner: c.runner, dir: 'res://test' } } : {}) } };
  const env = { ...(process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP } : {}), PATH: process.env.PATH, HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'roaming'), ...c.env?.(home) };
  // The name of the folder comes from project.godot, so the project is there first.
  put(root, { ...MINE, ...c.files?.('') });
  const { folder } = savesFolder(root, { env, home });
  put(root, { ...MINE, ...c.files?.(folder), '.emberdoor/config.json': JSON.stringify(config), ...(c.runner ? { 'test/test_one.gd': TEST[c.runner] } : {}) });
  if (c.runner) fs.cpSync(path.join(addons, { gut: 'gut', gdunit4: 'gdUnit4' }[c.runner]), path.join(root, 'addons', c.runner === 'gut' ? 'gut' : 'gdUnit4'), { recursive: true });
  put(home, SETTINGS);
  if (c.saves) put(folder, OLD_SAVES);
  record(root, engine, home);
  const start = () => (c.control
    ? spawnSync(engine, ['--headless', '--path', root, '--fixed-fps', '60', '--quit-after', '600'], { cwd: root, env, encoding: 'utf8', timeout: 120_000 })
    : spawnSync(process.execPath, [RUN, root, ...(c.runner ? [] : ['--run-only'])], { env, encoding: 'utf8', timeout: 400_000 }));
  if (c.twice) start();
  const [project, person] = [bytes(root), bytes(home)];
  const r = start();
  const inProject = between(project, bytes(root));
  const inHome = between(person, bytes(home));
  const list = /All of them: (.*changed-files\.txt)/.exec(r.stdout)?.[1];
  const shown = `${r.stdout}${list ? fs.readFileSync(list, 'utf8') : ''}`;
  if (list) fs.rmSync(path.dirname(list), { recursive: true });
  // Every file that is new or different has to be named, in the answer or in its list.
  const unsaid = c.control ? [] : [...inProject.made, ...inProject.changed].filter((f) => !shown.includes(f.split(path.sep).join('/')));
  const mine = { ...inProject, changed: inProject.changed.filter((f) => !importFile(f)) };
  const ok = (c.control || r.status === c.expect) && none(mine) && inProject.made.every((f) => importFile(f) || (c.report && f.startsWith('reports/'))) && (c.homeChanges ? !none(inHome) : none(inHome) && !inHome.made.length)
    && !unsaid.length && (!c.says || shown.includes(c.says)) && (!c.twice || !inProject.made.length);
  wrong += ok ? 0 : 1;
  process.stdout.write(`\n== ${c.name}: ${ok ? 'as expected' : 'DIFFERENT'}\nexit ${r.status}; project: ${inProject.made.filter(importFile).length} import files and ${inProject.made.filter((f) => !importFile(f)).length} others made, ${inProject.changed.length} changed; home: ${inHome.changed.length} changed, ${inHome.gone.length} gone, ${inHome.made.length} made\n${ok ? '' : `${JSON.stringify({ inProject, inHome, unsaid })}\n${shown}${r.stderr}`}`);
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(home, { recursive: true, force: true });
}
process.stdout.write(`\n${wrong} case(s) not as expected.\n`);
process.exitCode = wrong ? 1 : 0;
