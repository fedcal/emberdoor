#!/usr/bin/env node
/**
 * Fills the generated regions of every plugins/<name>.md page (EN and IT):
 *   <!-- gen:enable:start --> ... <!-- gen:enable:end -->   install and enable commands
 *   gen:agents   agent runtime table and "use it when / writes" table
 *   gen:skills   invocation, example, input/output and runtime tables
 *   gen:hooks    hook registrations from hooks/hooks.json
 *   gen:config   (emberdoor-core only) config keys and defaults
 * The text outside the markers is hand-written. `--check` exits 1 on drift.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO, DOCS, LOCALES, pluginNames, loadAgents, loadSkills, emitRegion, finish, table, code } from './lib/catalog.mjs';
import { renderAgents, renderSkills, renderHooks, renderEnable } from './lib/render.mjs';

const KEYS = JSON.parse(fs.readFileSync(path.join(REPO, 'site', 'scripts', 'data', 'config-keys.json'), 'utf8'));
const { config } = await import(pathToFileURL(path.join(REPO, 'plugins', 'emberdoor-core', 'lib', 'emberdoor.mjs')).href);

const H = {
  en: { key: 'Key', type: 'Type', def: 'Default', eff: 'Effect', n: (c) => `${c} globs` },
  it: { key: 'Chiave', type: 'Tipo', def: 'Default', eff: 'Effetto', n: (c) => `${c} glob` },
};

function renderConfig(lang) {
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-gen-'));
  const defaults = config(empty);
  fs.rmSync(empty, { recursive: true, force: true });
  const names = [...Object.keys(defaults), 'scale', 'connectors'].filter((k, i, a) => a.indexOf(k) === i);
  const missing = names.filter((k) => !KEYS[k]);
  if (missing.length) throw new Error(`config-keys.json lacks: ${missing.join(', ')}`);
  const extra = Object.keys(KEYS).filter((k) => !names.includes(k));
  if (extra.length) throw new Error(`config-keys.json has keys the kernel does not default: ${extra.join(', ')}`);
  const show = (k) => {
    if (k === 'scale' || k === 'connectors') return k === 'scale' ? '—' : code('{}');
    const v = defaults[k];
    if (k === 'protectedPaths') return H[lang].n(v.length);
    return code(JSON.stringify(v));
  };
  return table([H[lang].key, H[lang].type, H[lang].def, H[lang].eff], names.map((k) => [code(k), KEYS[k].type, show(k), KEYS[k][lang]]));
}

for (const plugin of pluginNames()) {
  const short = plugin.replace('emberdoor-', '');
  const agents = loadAgents(plugin);
  const skills = loadSkills(plugin);
  for (const lang of LOCALES) {
    const file = path.join(DOCS, lang, 'plugins', `${short}.md`);
    emitRegion(file, 'enable', renderEnable(plugin, lang));
    emitRegion(file, 'agents', renderAgents(agents, lang));
    emitRegion(file, 'skills', renderSkills(skills, lang));
    emitRegion(file, 'hooks', renderHooks(plugin, lang));
    if (plugin === 'emberdoor-core') emitRegion(file, 'config', renderConfig(lang));
  }
}
finish('gen-plugin-pages');
