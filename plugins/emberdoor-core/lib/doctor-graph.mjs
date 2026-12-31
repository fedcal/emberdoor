/**
 * The `emberdoor doctor` line about the project graph (ROADMAP M107), apart from doctor-checks.mjs because that
 * file is loaded by the hooks and this one starts a plugin.
 *
 * Said only when the plugin is on. A graph that is absent or stale is a note: it is
 * made on request, and no answer comes from a stale one. Without a settings file that names plugins nobody
 * chose the graph, so its absence is not mentioned.
 */
import { shown } from './write-rules.mjs';
import { pluginModule } from './plugin-commands.mjs';

export async function graphCheck(root) {
  let found;
  try { found = await pluginModule({ plugin: 'emberdoor-graph', module: 'lib/cli.mjs', root }); } catch (e) {
    return [{ status: 'cnm', label: `project graph: could-not-measure — ${shown(e.message)}` }];
  }
  if (found.reason) return [];
  const { state, why, hint } = found.module.graphState(root);
  if (state === 'absent') return found.chosen ? [{ status: 'note', label: 'project graph: not built yet', detail: hint }] : [];
  if (state === 'fresh') return [{ status: 'ok', label: 'project graph is fresh' }];
  if (state === 'stale') return [{ status: 'note', label: 'project graph is stale, so questions to it are refused', detail: `${why}\n${hint}` }];
  return [{ status: 'cnm', label: `project graph: could-not-measure — ${why}` }];
}
