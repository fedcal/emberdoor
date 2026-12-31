/**
 * Where another plugin of Emberdoor stands. Plugins are installed apart: in a source tree they are neighbours, and in the
 * cache of the runtime each one is <marketplace>/<plugin>/<version>/. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { PLUGIN_ROOT } from './standards-catalogue.mjs';

const byVersion = (a, b) => b.localeCompare(a, 'en', { numeric: true });
const isPlugin = (dir) => fs.existsSync(path.join(dir, '.claude-plugin', 'plugin.json'));

/** The folder of the plugin, or null. The same version as ours comes first, then the newest. */
export function siblingPlugin(name, { pluginRoot = PLUGIN_ROOT } = {}) {
  const beside = path.join(pluginRoot, '..', name);
  if (isPlugin(beside)) return beside;
  const home = path.join(pluginRoot, '..', '..', name);
  let versions = [];
  try { versions = fs.readdirSync(home).sort(byVersion); } catch { return null; }
  const own = path.basename(pluginRoot);
  const found = [own, ...versions].find((v) => versions.includes(v) && isPlugin(path.join(home, v)));
  return found ? path.join(home, found) : null;
}
