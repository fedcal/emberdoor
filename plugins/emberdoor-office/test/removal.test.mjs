/** Opt-in, and nothing left behind. That Claude Code runs no hook of a plugin that is off is its own promise, not tested here. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { dataFolder, hook, payload, PLUGIN, recordOf } from './helpers.mjs';
import { putIn } from './project-folder.mjs';

const CLI = path.join(PLUGIN, '..', 'emberdoor-core', 'bin', 'emberdoor.mjs');
const skip = fs.existsSync(CLI) ? false : 'not measured: the kernel is not beside this plugin';
const listOf = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/')).sort();

/** A home folder with settings, the record of a session made by the hook, and files that are not the office's. */
function home(t) {
  const dir = dataFolder(t);
  const office = path.join(dir, '.claude', 'plugins', 'data', 'emberdoor-office-emberdoor');
  putIn(dir, '.claude/plugins/data/emberdoor-core-emberdoor/events.jsonl', 'another plugin\n');
  putIn(dir, '.claude/settings.json', '{ "theirs": true }\n');
  assert.equal(hook(office, payload('SessionStart')).status, 0);
  putIn(office, 'events.1.jsonl', '');
  putIn(office, 'notes.txt', 'a file the plugin never wrote\n');
  return { dir, office };
}
function uninstall(t, dir, ...args) {
  const project = dataFolder(t);
  // Removing asks that the person has switched the gates off first.
  putIn(project, '.emberdoor/config.json', { enforcement: 'off' });
  const { CLAUDE_CONFIG_DIR: _c, CLAUDE_CODE_PLUGIN_CACHE_DIR: _p, CLAUDE_PROJECT_DIR: _d, ...env } = process.env;
  return spawnSync(process.execPath, [CLI, 'uninstall', ...args], { cwd: project, encoding: 'utf8', env: { ...env, HOME: dir, USERPROFILE: dir, EMBERDOOR_PROJECT_DIR: project }, timeout: 30_000 });
}

test('an installation leaves it off, and no file of it that knows the settings can write anything', () => {
  assert.equal(JSON.parse(fs.readFileSync(path.join(PLUGIN, '.claude-plugin', 'plugin.json'), 'utf8')).defaultEnabled, false);
  const sources = ['hooks', 'lib', 'scripts'].flatMap((d) => fs.readdirSync(path.join(PLUGIN, d)).filter((f) => f.endsWith('.mjs')).map((f) => [f, fs.readFileSync(path.join(PLUGIN, d, f), 'utf8')]));
  const knowing = sources.filter(([, source]) => /settings(?:\.local)?\.json/.test(source));
  assert.deepEqual(knowing.map(([file]) => file), ['still-on.mjs']);
  assert.doesNotMatch(knowing[0][1], /writeFile|appendFile|openSync|rename|rmSync|unlink|createWriteStream/);
});

test('the recorder writes in its data folder and nowhere else, and never the settings', (t) => {
  const { dir, office } = home(t);
  const settings = fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8');
  const before = listOf(dir);
  assert.equal(hook(office, payload('Stop'), { HOME: dir, USERPROFILE: dir }).status, 0);
  assert.deepEqual(listOf(dir), before);
  assert.equal(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8'), settings);
});

test('emberdoor uninstall names the record and leaves it; with --apply it removes that and nothing else', { skip }, (t) => {
  const { dir, office } = home(t);
  const before = listOf(dir);
  const shown = uninstall(t, dir);
  assert.match(shown.stdout, /remove .*events\.jsonl/);
  assert.match(shown.stdout, /removed with --apply/);
  assert.deepEqual(listOf(dir), before, 'a look changes nothing');
  assert.match(uninstall(t, dir, '--apply').stdout, /removed now/);
  assert.equal(fs.existsSync(recordOf(office)), false);
  const after = listOf(dir);
  assert.deepEqual(before.filter((f) => !after.includes(f)).map((f) => path.basename(f)), ['events.1.jsonl', 'events.jsonl']);
});

test('a link in the place of the record or of its folder is not followed', { skip: skip || (process.platform === 'win32' && 'links need a permission on Windows') }, (t) => {
  const { dir, office } = home(t);
  putIn(dir, 'theirs/events.jsonl', 'mine\n');
  fs.rmSync(recordOf(office));
  fs.symlinkSync(path.join(dir, 'theirs', 'events.jsonl'), recordOf(office));
  fs.symlinkSync(path.join(dir, 'theirs'), path.join(path.dirname(office), 'emberdoor-office-other'));
  uninstall(t, dir, '--apply');
  assert.equal(fs.readFileSync(path.join(dir, 'theirs', 'events.jsonl'), 'utf8'), 'mine\n');
});
