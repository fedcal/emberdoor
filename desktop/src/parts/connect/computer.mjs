import { CommandError } from '../../core/command-error.mjs';
import { linkOf } from '../../core/guides.mjs';

export const commands = ({ project, guides, connections, openListed }) => ({
  'guides.read': async () => guides,
  'guides.open': async (request) => openListed(guides && linkOf(guides, request?.id)),
  /** The window names a guide. Which program that starts is on a list of the app. */
  'connections.check': async (request) => {
    const guide = guides?.guides.find(({ id }) => id === request?.id);
    const result = guide ? await connections.check(guide, project.folder()) : null;
    if (result === null) throw new CommandError('unexpected');
    return { id: guide.id, ...result };
  },
});
