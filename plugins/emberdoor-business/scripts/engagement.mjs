#!/usr/bin/env node
/**
 * Runs the engagement command of emberdoor-core from this plugin (ROADMAP M110): the records and the rules are in
 * the core, and a second copy here would drift. It finds the core beside this plugin, in a source tree or in the
 * cache of installed plugins (<marketplace>/<plugin>/<version>/, the highest version). 2 when there is none.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REL = path.join('scripts', 'engagement.mjs');

export function coreScript(pluginRoot) {
  const beside = path.join(pluginRoot, '..', 'emberdoor-core', REL);
  if (fs.existsSync(beside)) return beside;
  const cache = path.join(pluginRoot, '..', '..', 'emberdoor-core');
  if (!fs.existsSync(cache)) return null;
  const versions = fs.readdirSync(cache).filter((v) => /^[0-9]+\.[0-9]+\.[0-9]+$/.test(v) && fs.existsSync(path.join(cache, v, REL)));
  const best = versions.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1);
  return best ? path.join(cache, best, REL) : null;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const script = coreScript(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
  if (script) process.exitCode = spawnSync(process.execPath, [script, ...process.argv.slice(2)], { stdio: 'inherit' }).status ?? 2;
  else { console.error('could not measure: emberdoor-core with the engagement command is not installed beside this plugin'); process.exitCode = 2; }
}
