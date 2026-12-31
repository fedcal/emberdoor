/**
 * The `enforcement` level emberdoor-core's own gates work with: the managed, global, team and local
 * layers, the team's locks and the session record (docs/adr/0006 and 0008; issue #248).
 *
 * A plugin hook that read `.emberdoor/config.json` alone kept running for a person whose own layer
 * switches enforcement off, and stayed silent where a personal or managed layer switches it on.
 * The rules live in one place, emberdoor-core, which every Emberdoor plugin declares as a dependency;
 * a second copy of them here would be the next one to disagree.
 *
 * The kernel is looked for next to this plugin only, from this file's own location, never from the
 * project, the working directory or the environment: what is found is executed.
 *  - in a checkout: `../../emberdoor-core`;
 *  - in Claude Code's plugin cache: `<marketplace>/emberdoor-core/<version>`, the version with this
 *    plugin's own name first, then the highest.
 *
 * With no kernel, or one that fails, the answer is null and the caller falls back to the team file.
 * This file is the same, byte for byte, in every plugin that has it; the kernel's tests compare them.
 *
 * Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LEVELS = new Set(['off', 'warn', 'gate']);

const numbers = (name) => (/^(\d+)\.(\d+)\.(\d+)/.exec(name) ?? []).slice(1).map(Number);
function newestFirst(a, b) {
  const [x, y] = [numbers(a), numbers(b)];
  return y[0] - x[0] || y[1] - x[1] || y[2] - x[2] || (a < b ? 1 : -1);
}

/** Where emberdoor-core may be, seen from the plugin directory `plugin`, best first. */
export function kernelCandidates(plugin = PLUGIN) {
  const beside = path.join(plugin, '..', 'emberdoor-core');
  const cache = path.join(plugin, '..', '..', 'emberdoor-core');
  let versions = [];
  try { versions = fs.readdirSync(cache).filter((n) => numbers(n).length === 3).sort(newestFirst); } catch { /* not the cache layout */ }
  const own = path.basename(plugin);
  const ordered = [...versions.filter((n) => n === own), ...versions.filter((n) => n !== own)];
  return [beside, ...ordered.map((n) => path.join(cache, n))].map((dir) => path.join(dir, 'lib', 'emberdoor.mjs'));
}

/**
 * The stdin limits of the hook `script` of this plugin, with the project's `hookStdin` applied by emberdoor-core
 * (its lib/stdin-limits.mjs); null when it cannot be asked, and the declared limits hold.
 */
export async function layeredStdin(script) {
  try {
    const file = kernelCandidates().find((f) => fs.existsSync(f));
    const limits = file && path.join(path.dirname(file), 'stdin-limits.mjs');
    if (!limits || !fs.existsSync(limits)) return null;
    const [kernel, { stdinLimitsOf }] = await Promise.all([file, limits].map((f) => import(pathToFileURL(f).href)));
    return stdinLimitsOf(PLUGIN, script, kernel.hookStdinHere);
  } catch {
    return null;
  }
}

/** `off`, `warn` or `gate` as emberdoor-core decides it at `cwd`; null when it cannot be asked. */
export async function layeredEnforcement(cwd, sessionId) {
  try {
    const file = kernelCandidates().find((f) => fs.existsSync(f));
    if (!file) return null;
    const kernel = await import(pathToFileURL(file).href);
    const session = path.join(path.dirname(file), 'layer-session.mjs');
    if (fs.existsSync(session)) (await import(pathToFileURL(session).href)).setLayerSession(sessionId);
    const level = kernel.gatePolicy(cwd)?.cfg?.enforcement;
    return LEVELS.has(level) ? level : null;
  } catch {
    return null;
  }
}
