import { configFrom } from '../../core/config.mjs';
import { UNREAD } from '../../core/delivery-file.mjs';
import { pageOf, PLATFORM_LIMITS } from '../../core/platform-limits.mjs';

/**
 * What was saved, or for a project without a configuration what its own delivery file proposes. A
 * delivery file that cannot be read proposes nothing.
 */
async function load({ project, store, delivery }) {
  const folder = project.need();
  const [saved, facts] = await Promise.all([store.load(folder), delivery.read(folder).catch(() => UNREAD)]);
  const proposes = saved.state === 'new' && facts.state === 'found' && facts.environments.length > 0;
  return proposes ? { state: 'proposed', config: configFrom(facts) } : saved;
}

export const commands = ({ project, store, delivery, openListed }) => ({
  'config.load': () => load({ project, store, delivery }),
  'config.save': async (config) => store.save(project.need(), config),
  'limits.read': async () => PLATFORM_LIMITS.map(({ id, platform, read }) => ({ id, platform, read })),
  'limits.open': async (request) => openListed(pageOf(request?.id)),
});
