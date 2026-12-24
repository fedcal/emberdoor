import { pageOf, PLATFORM_LIMITS } from '../../core/platform-limits.mjs';

export const commands = ({ project, store, openListed }) => ({
  'config.load': async () => store.load(project.need()),
  'config.save': async (config) => store.save(project.need(), config),
  'limits.read': async () => PLATFORM_LIMITS.map(({ id, platform, read }) => ({ id, platform, read })),
  'limits.open': async (request) => openListed(pageOf(request?.id)),
});
