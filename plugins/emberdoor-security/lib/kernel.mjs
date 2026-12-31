/**
 * The register engine and the parsers belong to the kernel plugin, and plugins are installed apart from
 * each other, so a relative import holds only in a source tree. This module finds the kernel and reads
 * a register of THIS plugin through it. Node standard library only.
 *
 *   loadKernel({ env })              { checkRegister, readRows, ... } or { error }
 *   readRegister(kernel, id, opts)   { code, findings, unmeasured, rows[], notices[] }
 *
 * Search order: beside this plugin (a source tree), then the kernel's command on PATH, which the runtime
 * adds for every enabled plugin. Nothing found is an error, never an empty answer.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// The only two places where these names are written.
const KERNEL = 'emberdoor-core';
const COMMAND = 'emberdoor.mjs';

const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODULES = {
  'registers.mjs': ['checkRegister', 'loadDescriptions', 'readRows', 'rowsFile', 'today'],
  'register-values.mjs': ['instant', 'normal', 'show'],
  'reserved-acts.mjs': ['noticesFor'],
  'parse/index.mjs': ['cidrContains', 'cidrOverlaps', 'createCalendar', 'parseCidr', 'parseCsv', 'parseHolidays', 'parseYaml'],
  'emberdoor.mjs': ['config'],
};
/** What the gate of active tests needs besides: how the kernel reads a command line, and where a project keeps its state. */
export const GATE_MODULES = Object.freeze({
  ...MODULES,
  'switchboard-write.mjs': ['tokenize', 'quoteReadings'],
  'nested-commands.mjs': ['nestedCommands'],
  'heredoc-data.mjs': ['commandRulesText'],
  'shell-comments.mjs': ['withoutComments', 'withoutPwshComments'],
  'shell-pwsh.mjs': ['normalisePwsh'],
  'shown-command.mjs': ['withoutSecrets', 'shownCommand'],
  'safe-write.mjs': ['safeAppend', 'safeMkdir'],
  'state-folders.mjs': ['stateBases', 'stateBase'],
  'emberdoor.mjs': ['config', 'policyChain'],
});

/** The lib folders to try, in order. A PATH entry that is not absolute is skipped: it depends on where we stand. */
export function kernelPlaces({ env = process.env, pluginRoot = PLUGIN_ROOT } = {}) {
  const onPath = (env.PATH ?? env.Path ?? '').split(path.delimiter).filter((dir) => path.isAbsolute(dir))
    .map((dir) => path.join(dir, COMMAND)).filter((file) => fs.existsSync(file))
    .map((file) => path.join(path.dirname(fs.realpathSync(file)), '..', 'lib'));
  return [path.join(pluginRoot, '..', KERNEL, 'lib'), ...onPath];
}

export async function loadKernel({ modules = MODULES, ...opts } = {}) {
  const lib = kernelPlaces(opts).find((dir) => fs.existsSync(path.join(dir, 'registers.mjs')));
  if (!lib) return { error: `the plugin ${KERNEL} was not found: install and enable it, then try again` };
  const out = {};
  for (const [file, names] of Object.entries(modules)) {
    let mod;
    try { mod = await import(pathToFileURL(path.join(lib, file)).href); } catch (e) {
      return { error: `${KERNEL} cannot be used (${file}: ${e.message}): update it` };
    }
    const absent = names.filter((n) => typeof mod[n] !== 'function');
    if (absent.length) return { error: `${KERNEL} is too old for this check (no ${absent.join(', ')}): update it` };
    for (const n of names) out[n] = mod[n];
  }
  return out;
}

/** The descriptions this plugin ships, whether or not the runtime lists the plugin as enabled. */
function ownDescriptions(kernel, root) {
  const registers = new Map();
  const dir = path.join(PLUGIN_ROOT, 'registers');
  for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const file = path.join(dir, name);
    const d = JSON.parse(fs.readFileSync(file, 'utf8'));
    registers.set(d.id, { d, plugin: path.basename(PLUGIN_ROOT), file });
  }
  return { registers, problems: [], agents: kernel.loadDescriptions({ root }).agents };
}

export function readRegister(kernel, id, { root, now = new Date() }) {
  const loaded = ownDescriptions(kernel, root);
  const { d } = loaded.registers.get(id);
  const checked = kernel.checkRegister(id, { root, on: kernel.today(now), loaded });
  const place = kernel.rowsFile(root, id);
  const read = place.file ? kernel.readRows(place.file, d) : {};
  return { ...checked, rows: read.rows ?? [], notices: kernel.noticesFor(d.regulated) };
}
