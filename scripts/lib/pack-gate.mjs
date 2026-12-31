/**
 * The validate-assets pack gate (ROADMAP M12). Every enabled-or-not plugin's packs/ goes through
 * the kernel loader, so the gate and the runtime agree on what a valid pack is.
 *
 *   checkPacks(pluginsDir) -> { errors: [{file, message}], warnings: [{file, message}], packs }
 *
 * A crosswalk without source and sourceDate loads at runtime labelled [UNVERIFIED]; in a shipped
 * pack it is an error, so nothing unverified reaches a release. A lens of an industry pack must name an agent
 * that some plugin ships (REQ-CONS-IND-005).
 */

import { installedAgents } from '../../plugins/emberdoor-core/lib/packs-lint.mjs';
import { loadPacks } from '../../plugins/emberdoor-core/lib/packs.mjs';
import { packSources } from '../../plugins/emberdoor-core/lib/plugins.mjs';

export function checkPacks(pluginsDir) {
  const { packs, problems } = loadPacks({ sources: packSources({ pluginsDir, enabled: null }) });
  const pick = (levels) => problems.filter((p) => levels.includes(p.level)).map(({ file, message }) => ({ file, message }));
  const agents = installedAgents(pluginsDir);
  const lenses = packs.flatMap((p) => (p.industry?.lenses ?? []).filter((l) => !agents.has(l.agent)).map((l) => ({ file: p.file, message: `pack ${p.id}: lens for "${l.agent}", and no plugin has that agent` })));
  return { errors: [...pick(['error', 'unverified']), ...lenses], warnings: pick(['warning']), packs };
}
