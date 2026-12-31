import { nameOf } from '../../core/engine/places.mjs';
import { plain } from '../../core/plain.mjs';
import { useInterface } from '../../ui/platform.mjs';

/** Those who make an analysis, in the words of the person. Another one has the name of its file, and a helper outside the team has none. */
const KNOWN = ['context-broker', 'requirements-analyst', 'solution-architect', 'ux-architect', 'security-architect', 'test-strategist', 'cost-engineer', 'technical-writer'];

export function useNames() {
  const { t } = useInterface();
  return (agent) => {
    if (agent === null) return t('analysisRun.helper');
    const [plugin, name] = agent.split(':');
    return plugin.startsWith('emberdoor-') && KNOWN.includes(name) ? t(`analysisRun.who.${name}`) : plain(nameOf(agent));
  };
}
