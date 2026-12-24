import { configFrom } from '../../core/config.mjs';
import { notChecked } from '../../core/delivery-check.mjs';
import { UNREAD } from '../../core/delivery-file.mjs';
import { pageOf, PLATFORM_LIMITS } from '../../core/platform-limits.mjs';
import { formCommands } from './form-computer.mjs';

/**
 * What was saved, or for a project without a configuration what its own delivery file proposes. A
 * delivery file that cannot be read proposes nothing.
 */
async function load({ project, store, delivery }, request) {
  const folder = project.seen(request);
  const [saved, facts] = await Promise.all([store.load(folder), delivery.read(folder).catch(() => UNREAD)]);
  const proposes = saved.state === 'new' && facts.state === 'found' && facts.environments.length > 0;
  return proposes ? { state: 'proposed', config: configFrom(facts) } : saved;
}

/** Each of them is about the project that the page shows, which the request names. */
export const commands = ({ project, store, delivery, writer, askToWrite, workbench, openListed }) => ({
  ...formCommands({ project, delivery, writer, askToWrite }),
  /** Apart from writing: a plugin without this check, or one that says something is missing, holds nothing up. */
  'config.check': async (request) => {
    const folder = project.seen(request);
    // Without a file in this folder the command line looks in those above, and would answer about another project.
    const { text, problem } = await writer.read(folder);
    if (text === null) return notChecked(problem ? 'could-not-measure' : 'no-file');
    return workbench.checkDelivery(folder);
  },
  'config.load': (request) => load({ project, store, delivery }, request),
  'config.save': async (request) => store.save(project.seen(request), request.config),
  'limits.read': async () => PLATFORM_LIMITS.map(({ id, platform, read }) => ({ id, platform, read })),
  'limits.open': async (request) => openListed(pageOf(request?.id)),
});
