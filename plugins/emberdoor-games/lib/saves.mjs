// The saved games of the person, which a run must leave alone. The engine gets a temporary home folder, so `user://` leads
// elsewhere; a game that writes to a full path still reaches the real folder, and nothing here can stop it. So the folder is
// compared before and after: names, sizes and times. The content of a saved game is never read.
// The folder is found as Godot 4.8 finds it (get_user_data_dir in core/os/os.cpp and get_data_path of each system).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const KEYS = 'name|use_custom_user_dir|custom_user_dir_name';
const MOST = 20_000;

/** A text setting of project.godot: '' when it is not there. */
const textOf = (project, key) => {
  const found = new RegExp(`^config/${key}\\s*=\\s*("(?:[^"\\\\]|\\\\.)*")`, 'm').exec(project)?.[1];
  return found ? JSON.parse(found.replaceAll('\n', '\\n').replaceAll('\t', '\\t')) : '';
};

/** Godot's get_safe_dir_name. */
function safeName(name, paths) {
  const start = paths ? name.replaceAll('\\', '/').replaceAll('//', '/').trim() : name.trim();
  const known = !paths && start === '.' ? 'dot' : !paths && start === '..' ? 'twodots' : start;
  return known.replaceAll(/[:*?"<>|]/g, '-').replaceAll(paths ? '..' : /[/\\]/g, '-').replace(/\.+$/, '');
}

function dataFolder({ platform, env, home }) {
  if (platform === 'win32') return env.APPDATA ?? null;
  if (platform === 'darwin') return path.join(home, 'Library', 'Application Support');
  return env.XDG_DATA_HOME && path.isAbsolute(env.XDG_DATA_HOME) ? env.XDG_DATA_HOME : path.join(home, '.local', 'share');
}

/** `{ folder }`, or `{ why }` when it cannot be told from the project. */
export function savesFolder(root, { platform = process.platform, env = process.env, home = os.homedir() } = {}) {
  const project = fs.readFileSync(path.join(root, 'project.godot'), 'utf8');
  if (new RegExp(`^config/(?:${KEYS})\\.`, 'm').test(project)) return { why: 'project.godot changes the name or the folder by system' };
  const override = path.join(root, 'override.cfg');
  if (fs.existsSync(override) && new RegExp(`^config/(?:${KEYS})\\b`, 'm').test(fs.readFileSync(override, 'utf8'))) return { why: 'override.cfg changes the name or the folder' };
  const data = dataFolder({ platform, env, home });
  if (!data) return { why: 'APPDATA is not set' };
  try {
    const name = safeName(textOf(project, 'name'), false);
    const own = /^config\/use_custom_user_dir\s*=\s*true/m.test(project);
    if (name && own) return { folder: path.join(data, safeName(textOf(project, 'custom_user_dir_name'), true) || name) };
    return { folder: path.join(data, platform === 'linux' ? 'godot' : 'Godot', 'app_userdata', name || '[unnamed project]') };
  } catch { return { why: 'the name in project.godot could not be read' }; }
}

/** Every file of the folder with its size and time: { files } or { why }. Links are not followed. */
export function look(folder) {
  const files = new Map();
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { walk(full); continue; }
      if (files.size >= MOST) throw new Error(`it holds more than ${MOST} files`);
      const { size, mtimeMs } = fs.lstatSync(full);
      files.set(path.relative(folder, full).split(path.sep).join('/'), `${size} ${mtimeMs}`);
    }
  };
  try { if (fs.existsSync(folder)) walk(folder); } catch (e) { return { why: e.code ?? e.message }; }
  return { files };
}

/** What differs: [[word, names]], only the words with something in them. */
export const differences = (before, after) => [
  ['changed', [...before.keys()].filter((f) => after.has(f) && after.get(f) !== before.get(f))],
  ['deleted', [...before.keys()].filter((f) => !after.has(f))],
  ['created', [...after.keys()].filter((f) => !before.has(f))],
].filter(([, names]) => names.length);
