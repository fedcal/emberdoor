/**
 * The `emberdoor doctor` line about the project graph (ROADMAP M107), apart from doctor-checks.mjs because that
 * file is loaded by the hooks and this one starts a plugin.
 *
 * Said only when the plugin is on. An absent or stale graph is a note: it is made on request, and no answer comes
 * from a stale one. The state comes from the stamp of the last build. Doctor reads no file of the tree, so files
 * added since are not seen and the line does not say "fresh". Without a settings file that names plugins nobody
 * chose the graph, so its absence is not mentioned.
 */
import { shown } from './write-rules.mjs';
import { pluginModule } from './plugin-commands.mjs';

export async function graphCheck(root, options = {}) {
  let found;
  const { load = pluginModule } = options;
  const lines = await stateLine(root, { load: async (what) => { found = await load(what); return found; } });
  // Whether the questions are logged is said whenever the state is, and always when a person chose the plugin.
  const log = !found?.reason && (lines.length || found?.chosen) ? found?.module.logLine?.(root) : undefined;
  return log ? [...lines, { status: 'note', label: `project graph ${log}` }] : lines;
}

async function stateLine(root, { load }) {
  let found;
  let now;
  try {
    found = await load({ plugin: 'emberdoor-graph', module: 'lib/cli.mjs', root });
    if (found.reason) return [];
    now = found.module.graphState(root);
  } catch (e) {
    return [{ status: 'cnm', label: `project graph: could-not-measure — ${shown(e.message)}` }];
  }
  const { state, why, hint } = now;
  if (state === 'absent') return found.chosen ? [{ status: 'note', label: 'project graph: not built yet', detail: hint }] : [];
  if (state === 'unchanged') return [{ status: 'ok', label: 'project graph: the files it lists have the size and time they had when it was built, and the same settings (`emberdoor graph status` compares the whole tree)' }];
  if (state === 'unknown') return [{ status: 'note', label: 'project graph: could not tell whether it is stale', detail: `${why}\n${hint}` }];
  if (state === 'stale') return [{ status: 'note', label: 'project graph may be stale; a stale one answers nothing', detail: `${why}\n${hint}` }];
  return [{ status: 'cnm', label: `project graph: could-not-measure — ${why}` }];
}
