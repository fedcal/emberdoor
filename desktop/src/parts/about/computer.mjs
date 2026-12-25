import { addressOf } from '../../core/about.mjs';

export const commands = ({ notices, contributors, settings, log, openListed }) => ({
  'about.read': async () => (notices ? { notices } : null),
  'about.open': async (request) => openListed(addressOf(request?.id, { contributors, language: settings.get().language })),
  'log.read': async () => log.read(),
  'log.clear': async () => log.clear(),
});
