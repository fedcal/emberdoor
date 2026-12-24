import { linkOf } from '../../core/guides.mjs';

export const commands = ({ guides, openListed }) => ({
  'guides.read': async () => guides,
  'guides.open': async (request) => openListed(guides && linkOf(guides, request?.id)),
});
