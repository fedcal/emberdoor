/**
 * What a person configured for the capabilities that are off, from the layers of ADR-0006: global, team
 * (the project's tracked settings file), local, and the managed one above all. A value is taken whole from the
 * highest layer that has it. A team lock on `graph`, `graph.outward` or one capability holds the team's value,
 * which is "off" when the team set none. A layer that cannot be read stops the command: it may hold an "off".
 *
 * A setting here is not a permission to send: lib/outward/consent.mjs asks the person as well, because a project
 * brings its own settings file. The local file is ignored when git tracks it: then it came with the project.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CouldNotMeasure } from './scope.mjs';
import { runGit } from './safe-git.mjs';
import { stateBase, stateBases, stateFiles, stateName } from './state-folders.mjs';

export const LOCAL_FILE = 'config.local.json';
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function readObject(file, label) {
  let text;
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > 1_000_000) throw new CouldNotMeasure(`${label} is not a readable settings file`);
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err instanceof CouldNotMeasure) throw err;
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return null;
    throw new CouldNotMeasure(`cannot read ${label} (${err.code})`);
  }
  let raw;
  try { raw = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw new CouldNotMeasure(`${label} is not valid JSON, so what it turns off is unknown`); }
  if (!isObject(raw)) throw new CouldNotMeasure(`${label} must hold an object`);
  return raw;
}

/** The person's own folder for Emberdoor, never one inside the project: a project must not be its own person. */
export function globalFile(root, { env = process.env, home = os.homedir(), platform = process.platform } = {}) {
  const usual = platform === 'win32' ? path.join(home, 'AppData', 'Roaming') : path.join(home, '.config');
  const asked = platform === 'win32' ? env.APPDATA : env.XDG_CONFIG_HOME;
  const real = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
  const inside = (p) => { const rel = path.relative(real(root), real(p)); return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel)); };
  return path.join(typeof asked === 'string' && path.isAbsolute(asked) && !inside(asked) ? asked : usual, 'emberdoor', 'config.json');
}

export function managedFile(platform = process.platform) {
  if (platform === 'darwin') return '/Library/Application Support/Emberdoor/managed-config.json';
  return platform === 'win32' ? 'C:\\Program Files\\Emberdoor\\managed-config.json' : '/etc/emberdoor/managed-config.json';
}

/** Did the local file come with the project? Outside a repository nobody can say, and it is read. */
function isTracked(root) {
  let dir = fs.realpathSync(root);
  while (!fs.existsSync(path.join(dir, '.git'))) { if (path.dirname(dir) === dir) return false; dir = path.dirname(dir); }
  const spec = [`:(icase)${LOCAL_FILE}`];
  try {
    if (runGit(stateBase(root), ['ls-files', '-z', '--', ...spec]) !== '') return true;
  } catch { return true; } // git cannot say
  // Taken out of the index and still in the last commit. A repository with no commit has no HEAD.
  try { return runGit(stateBase(root), ['ls-tree', '--name-only', 'HEAD', './']).split('\n').some((n) => path.posix.basename(n).toLowerCase() === LOCAL_FILE); } catch { return false; }
}

function localLayer(root) {
  const file = path.join(stateBase(root), LOCAL_FILE);
  let stat;
  try { stat = fs.lstatSync(file); } catch { return null; }
  if (!stat.isFile() || stateBases(root).length !== 1 || isTracked(root)) return null;
  return readObject(file, `${stateName(root)}/${LOCAL_FILE}`);
}

/** Does a lock of this team file hold `key`? A `locks` nobody can read holds everything. */
function locks(raw, key) {
  if (raw === undefined) return false;
  if (!isObject(raw)) return true;
  return Object.keys(raw).some((k) => { const name = k.toLowerCase(); const at = key.toLowerCase(); return at === name || at.startsWith(`${name}.`); });
}

const at = (raw, key) => key.split('.').reduce((v, k) => (isObject(v) && Object.hasOwn(v, k) ? v[k] : undefined), raw ?? undefined);

/** `{ value(key) }`, which gives `{ value, layer, locked }` for a dotted key. */
export function readLayers(root, seam = {}) {
  const team = stateFiles(root, 'config.json').map((f) => readObject(f, `${stateName(root)}/config.json`)).filter(Boolean);
  const layers = {
    managed: readObject(seam.managedFile ?? managedFile(), 'the managed settings file'),
    local: localLayer(root),
    global: readObject(globalFile(root, seam), 'your global settings file'),
  };
  return {
    value(key) {
      const locked = team.some((raw) => locks(raw.locks, key));
      const teams = team.map((raw) => at(raw, key));
      // Two state folders that disagree: neither can be trusted more, so the answer is "off".
      const shared = teams.every((v) => JSON.stringify(v) === JSON.stringify(teams[0])) ? teams[0] : false;
      const order = [['managed', at(layers.managed, key)], ...(locked ? [] : [['local', at(layers.local, key)]]), ['team', shared], ...(locked ? [] : [['global', at(layers.global, key)]])];
      const [layer, value] = order.find(([, v]) => v !== undefined) ?? [null, undefined];
      return { value, layer, locked };
    },
    /** What the person said, whatever the project says: for a choice about their own documents and questions. A lock leaves it unset. */
    own(key) {
      const mine = team.some((raw) => locks(raw.locks, key)) ? [layers.managed] : [layers.managed, layers.local, layers.global];
      return mine.map((l) => at(l, key)).find((v) => v !== undefined);
    },
  };
}
