/**
 * What an industry adds to the work of an agent that exists already (ROADMAP M132, REQ-CONS-IND-005). Node standard library only.
 *
 *   lensFor(root, cfg, agentType)   the text for that agent from the packs this project chose, or null
 *
 * Sent when a subagent starts, by hooks/lateral-inject.mjs. No industry adds an agent file for a role that one has.
 * A pack that cannot be read sends nothing: a lens helps, it guards nothing.
 */
import { chosenPacks } from './industry.mjs';
import { packsById, settledFacts } from './industry-packs.mjs';
import { evaluatePredicate } from './packs.mjs';

export function lensFor(root, cfg, agentType) {
  const chosen = chosenPacks(cfg);
  const agent = String(agentType ?? '').split(':').pop();
  if (!chosen.length || !agent) return null;
  try {
    const { packs } = packsById(chosen);
    const { facts } = settledFacts(root, packs);
    const lines = packs.filter(({ doc }) => evaluatePredicate(doc.pack.appliesWhen, facts, 'pack.v5').value !== false)
      .flatMap(({ doc }) => (doc.lenses ?? []).filter((l) => l.agent === agent).map((l) => `${doc.pack.name}: ${l.text}`));
    return lines.length ? `This project chose industry packs. For your work:\n${[...new Set(lines)].join('\n')}\nA pack asks and lists; it never says that something is compliant or safe, and neither do you.` : null;
  } catch { return null; }
}
