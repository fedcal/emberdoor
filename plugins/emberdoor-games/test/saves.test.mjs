// What a run does to files: every one is named, and the saved games of the person are compared before and after.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { savesFolder } from '../lib/saves.mjs';
import { BANNER, MARKER, RUN, game, script, tempDir, write } from './helpers.mjs';

const PROJECT = '[application]\nrun/main_scene="res://main.tscn"\nconfig/name="Lamp"\nconfig/features=PackedStringArray("4.8")\n';
const run = (more) => ({ out: `${BANNER}${MARKER}\n`, ...more });
const envOf = (home) => ({ XDG_DATA_HOME: path.join(home, 'data'), APPDATA: path.join(home, 'roaming') });
const check = (g, args = []) => script(RUN, [g.root, '--run-only', ...args], { home: g.home, env: envOf(g.home) });
const listOf = (text) => /All of them: (.*changed-files\.txt)/.exec(text)?.[1];

describe('every changed file is named', () => {
  const many = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`f${String(i).padStart(2, '0')}.gd.uid`, 'uid://x']));

  test('ten are named in the answer, and no list is written', () => {
    const r = check(game({ scenario: { run: run({ writes: many(10) }) } }));
    assert.equal(r.code, 0, r.out);
    for (const f of Object.keys(many(10))) assert.ok(r.out.includes(f), f);
    assert.doesNotMatch(r.out, /All of them/);
  });

  for (const args of [[], ['--json']]) {
    test(`more than ten: the count, and a list outside the project that holds them all ${args}`, () => {
      const g = game({ files: { 'a.txt': 'x' }, scenario: { run: run({ writes: { ...many(13), 'a.txt': 'y' } }) } });
      const r = check(g, args);
      assert.equal(r.code, 0, r.out);
      assert.match(r.out, /created by this run: 13 files, more than the 10 that are shown/);
      const file = listOf(args.length ? JSON.parse(r.out).notes.join('\n') : r.out);
      assert.ok(!path.resolve(file).startsWith(g.root), file);
      const listed = fs.readFileSync(file, 'utf8');
      for (const f of Object.keys(many(13))) assert.ok(listed.includes(`created\t${f}\n`), f);
      assert.ok(listed.includes('changed\ta.txt\n'), 'the short lists are in it too');
      fs.rmSync(path.dirname(file), { recursive: true });
    });
  }

  test('deleted files are a fault each up to ten, and above it one fault with the count and the list', () => {
    const files = Object.fromEntries(Object.keys(many(12)).map((f) => [f.replace('.gd.uid', '.dat'), 'x']));
    const r = check(game({ files, scenario: { run: run({ removes: Object.keys(files) }) } }));
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /DEFECT .*deleted by this run: 12 files, more than the 10 that are shown/);
    const file = listOf(r.out);
    assert.equal(fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.startsWith('deleted\t')).length, 12);
    fs.rmSync(path.dirname(file), { recursive: true });
  });
});

describe('the saved games of the person', () => {
  /** A game with saved games where Godot keeps them on this system; `scenario` is made from the folder. */
  const saved = (scenario, { files = {}, project = PROJECT, extra = {} } = {}) => {
    const g = game({ files: { 'project.godot': project } });
    const { folder } = savesFolder(game({ files: { 'project.godot': PROJECT } }).root, { env: envOf(g.home), home: g.home });
    write(g.root, extra);
    write(folder, { 'save.json': '{"level": 7}', 'deep/slot2.save': 'gold=100', ...files });
    const s = JSON.parse(fs.readFileSync(path.join(g.bin, 'scenario.json'), 'utf8'));
    // The stand-in joins names to the project folder: a way up from there is a full path in all but the spelling.
    const at = (name) => path.relative(g.root, path.join(folder, name));
    write(g.bin, { 'scenario.json': { ...s, ...scenario(at) } });
    return { ...g, folder };
  };

  test('left as they were: a note says what was compared', () => {
    const r = check(saved(() => ({})));
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /note .*saved games of this game on this computer: 2 files, with the names, sizes and times they had/);
  });

  test('written, deleted or added by a full path: a finding, whatever step did it', () => {
    const cases = [
      [(at) => ({ run: run({ writes: { [at('save.json')]: 'new game' } }) }), /DEFECT {6}saved games: changed while the check ran: save\.json/],
      [(at) => ({ run: run({ removes: [at('deep/slot2.save')] }) }), /DEFECT {6}saved games: deleted while the check ran: deep\/slot2\.save/],
      [(at) => ({ import: { out: BANNER, writes: { [at('more.save')]: 'x' } } }), /DEFECT {6}saved games: created while the check ran: more\.save/],
    ];
    for (const [scenario, said] of cases) {
      const r = check(saved(scenario));
      assert.equal(r.code, 1, r.out);
      assert.match(r.out, said);
      assert.match(r.out, /or another program did: .*cloud.*backup/);
    }
  });

  test('no saved game before or after is said too', () => {
    const g = game({ files: { 'project.godot': PROJECT } });
    assert.match(check(g).out, /saved games of this game on this computer: none/);
  });

  test('a folder that cannot be compared is not measured: 2, with the reason', () => {
    const bySystem = check(saved(() => ({}), { project: `${PROJECT}config/name.linux="Other"\nconfig/name.macos="Other"\nconfig/name.windows="Other"\n` }));
    assert.equal(bySystem.code, 2, bySystem.out);
    assert.match(bySystem.out, /UNMEASURED {2}saved games: they were not compared: .*by system/);
    const other = (text) => check(saved(() => ({}), { extra: { 'override.cfg': text } }));
    assert.equal(other('[application]\nconfig/custom_user_dir_name="x"\n').code, 2);
    assert.equal(other('[display]\nwindow/size/viewport_width=640\n').code, 0, 'an override of something else moves no save');
  });

  test('a folder with no access is not measured: 2', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, () => {
    const g = saved(() => ({}));
    fs.chmodSync(path.join(g.folder, 'deep'), 0);
    try { const r = check(g); assert.equal(r.code, 2, r.out); assert.match(r.out, /saved games: they were not compared: EACCES/); } finally { fs.chmodSync(path.join(g.folder, 'deep'), 0o755); }
  });

  test('their content is not read: names, sizes and times only', () => {
    const text = fs.readFileSync(new URL('../lib/saves.mjs', import.meta.url), 'utf8');
    assert.deepEqual(text.match(/\bfs\.\w+/g).filter((f) => !['fs.readdirSync', 'fs.lstatSync', 'fs.existsSync'].includes(f)), ['fs.readFileSync', 'fs.readFileSync'], 'the two files read are project.godot and override.cfg');
  });

  test('where Godot keeps them, by its source at 4.8', () => {
    const at = (project, where) => { const root = tempDir(); write(root, { 'project.godot': project }); return savesFolder(root, where); };
    const linux = { platform: 'linux', env: {}, home: '/h' };
    const named = (more) => `[application]\nconfig/name="Lamp: the game?"\n${more}`;
    const posix = (r) => r.folder.split(path.sep).join('/');
    assert.equal(posix(at(named(''), linux)), '/h/.local/share/godot/app_userdata/Lamp- the game-');
    assert.equal(posix(at(named(''), { ...linux, env: { XDG_DATA_HOME: '/d' } })), '/d/godot/app_userdata/Lamp- the game-');
    assert.equal(posix(at(named(''), { ...linux, env: { XDG_DATA_HOME: 'd' } })), '/h/.local/share/godot/app_userdata/Lamp- the game-');
    assert.equal(posix(at(named(''), { ...linux, platform: 'darwin' })), '/h/Library/Application Support/Godot/app_userdata/Lamp- the game-');
    assert.equal(posix(at(named(''), { platform: 'win32', env: { APPDATA: '/r' }, home: '/h' })), '/r/Godot/app_userdata/Lamp- the game-');
    assert.equal(posix(at(named('config/use_custom_user_dir=true\nconfig/custom_user_dir_name="studio/lamp"\n'), linux)), '/h/.local/share/studio/lamp');
    assert.equal(posix(at(named('config/use_custom_user_dir=true\nconfig/custom_user_dir_name="../../x"\n'), linux)), '/h/.local/share/-/-/x');
    assert.equal(posix(at('[application]\n', linux)), '/h/.local/share/godot/app_userdata/[unnamed project]');
    assert.match(at(named('config/name.linux="Other"\n'), linux).why, /by system/);
    assert.match(at(named(''), { platform: 'win32', env: {}, home: '/h' }).why, /APPDATA/);
  });
});
