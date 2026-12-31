/**
 * Subcommands of `emberdoor` that a plugin provides (docs/adr/0009). Node standard library only.
 *
 * The kernel's bin/ is the only one that ships, so a plugin with a command
 * exports it from a module and the kernel starts it. The plugin is looked for beside the kernel
 * only (lib/plugins.mjs: a checkout or the plugin cache), never in the project or the working
 * directory, because what is found is executed. It must also be enabled, as its hooks must: with
 * no settings file that names a plugin, as in CI, every plugin found counts as enabled.
 *
 * The kernel's functions are passed in. A plugin does not import the kernel by path, because the
 * path differs between a checkout and the cache.
 *
 *   runPluginCommand({ plugin, module, args, root }) -> exit code
 *     module exports `run(args, { root, kernel })`, which returns the exit code
 *     2 when the plugin is not installed or not enabled, or the settings cannot be read: nothing was measured
 *   pluginModule({ plugin, module, root }) -> { module, chosen } | { reason: 'missing' | 'off' | 'unread' }
 *     chosen: a settings file enables it, rather than no settings file naming any plugin
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { loadSchema, validate } from './emberdoor.mjs';
import { defaultPluginsDir, enabledPluginNames, pluginRoots, unreadSettings } from './plugins.mjs';
import { REFUSED, checkWritable, readInside, readPlain } from './safe-write.mjs';
import { findSecret } from './write-rules.mjs';
import { planSpawn } from '../scripts/win-spawn.mjs';

export async function pluginModule({ plugin, module, root, pluginsDir = defaultPluginsDir() }) {
  const found = pluginRoots(pluginsDir).find((p) => p.name === plugin);
  const file = found && path.join(found.root, ...module.split('/'));
  if (!file || !fs.existsSync(file)) return { reason: 'missing' };
  // What is found is started, so a plugin that a broken file may switch off is not.
  const unread = unreadSettings({ root });
  if (unread.length) return { reason: 'unread', why: unread.map((f) => f.reason).join('; ') };
  const enabled = enabledPluginNames({ root });
  if (enabled !== null && !enabled.has(plugin)) return { reason: 'off' };
  return { module: await import(pathToFileURL(file).href), chosen: enabled !== null };
}

export async function runPluginCommand({ plugin, module, args, root, pluginsDir, errOut = console.error }) {
  const found = await pluginModule({ plugin, module, root, pluginsDir });
  if (found.reason === 'missing') {
    errOut(`could-not-measure: this command comes from the plugin ${plugin}, which is not installed. In Claude Code: /plugin install ${plugin}@emberdoor`);
    return 2;
  }
  if (found.reason === 'unread') {
    errOut(`could-not-measure: ${found.why}, so it cannot be told whether the plugin ${plugin} is enabled`);
    return 2;
  }
  if (found.reason === 'off') {
    errOut(`could-not-measure: the plugin ${plugin} is installed but not enabled. In Claude Code: /plugin enable ${plugin}@emberdoor`);
    return 2;
  }
  return found.module.run(args, { root, kernel: { validate, loadSchema, findSecret, planSpawn, checkWritable, readInside, readPlain, REFUSED } });
}
