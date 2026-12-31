/**
 * The register engine and the parsers belong to emberdoor-core, and plugins are installed apart, so a relative import holds
 * only in a source tree. This finds the kernel (siblings.mjs) and reads registers through it: those of other plugins, and
 * those of the management system, whose descriptions stand in ims/ of this plugin and whose rows a project keeps in
 * .emberdoor/ims/. A kernel that is not there is an error, never an empty answer. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { siblingPlugin } from './siblings.mjs';
import { PLUGIN_ROOT, readJson } from './standards-catalogue.mjs';
import { stateBase } from './state-folders.mjs';

const MODULES = { registers: 'registers.mjs', parse: 'parse/index.mjs', write: 'safe-write.mjs', packs: 'packs.mjs', rules: 'pack-rules.mjs', core: 'emberdoor.mjs' };

export async function loadKernel() {
  const root = siblingPlugin('emberdoor-core');
  if (!root) throw new Error('the plugin emberdoor-core was not found: install and enable it, then try again');
  const loaded = await Promise.all(Object.entries(MODULES).map(async ([name, file]) => [name, await import(pathToFileURL(path.join(root, 'lib', file)).href)]));
  return Object.fromEntries(loaded);
}

/** The descriptions in a folder of this plugin, as the engine keeps them. */
function ownDescriptions(folder) {
  const dir = path.join(PLUGIN_ROOT, folder);
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((name) => {
    const { value, why } = readJson(path.join(dir, name));
    if (why) throw new Error(why);
    return [value.id, { d: value, plugin: 'emberdoor-standards', file: path.join(dir, name) }];
  });
}

/**
 * What a check needs to read the records of one project. `pluginsDir` looks at every plugin of a folder, enabled or not.
 * `on` is the last day looked at and `from` the first; without `from` the period is one year.
 */
export async function openProject({ root, on, from, pluginsDir }) {
  const kernel = await loadKernel();
  const found = kernel.registers.loadDescriptions({ root, ...(pluginsDir ? { pluginsDir: path.resolve(pluginsDir), enabled: null } : {}) });
  const loaded = { ...found, registers: new Map([...ownDescriptions('registers'), ...found.registers, ...ownDescriptions('ims')]) };
  const last = on ?? kernel.registers.today();
  return { kernel, loaded, root, on: last, from: from ?? yearBefore(last), base: stateBase(root), ims: path.join(stateBase(root), 'ims') };
}

/** The day after the same day one year before: 2026-12-31 gives 2026-01-01. */
function yearBefore(day) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() - 1);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** The file a project keeps in .emberdoor/ims/ under this name, as .json or .csv, or null. */
export function imsFile(project, name) {
  return ['.json', '.csv'].map((ext) => path.join(project.ims, `${name}${ext}`)).find((f) => fs.existsSync(f)) ?? null;
}

/**
 * One register read and checked: { absent } when the project does not keep it, else { code, findings, unmeasured, rows,
 * emptyBecause, file, d }. `ims` names the file in .emberdoor/ims/.
 */
export function readRegister(project, id, { ims } = {}) {
  const { kernel, loaded, root, on } = project;
  const known = loaded.registers.get(id);
  if (!known) {
    const broken = loaded.problems.find((p) => p.id === id);
    return { undescribed: true, unmeasured: [broken ? `the description of the register "${id}" cannot be used: ${broken.message}` : `no enabled plugin describes the register "${id}"`], findings: [], rows: [] };
  }
  const place = ims ? { file: imsFile(project, ims) } : kernel.registers.rowsFile(root, id);
  if (ims ? !place.file : place.missing) return { absent: true, d: known.d, findings: [], unmeasured: [], rows: [] };
  const checked = kernel.registers.checkRegister(id, { root, on, loaded, ...(ims ? { file: place.file } : {}) });
  const read = place.file ? kernel.registers.readRows(place.file, known.d) : {};
  return { ...checked, rows: read.rows ?? [], file: place.file ?? null, d: known.d };
}
