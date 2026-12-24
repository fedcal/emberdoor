import { definePart } from '../../core/part.mjs';
import { readDeliveryAgain } from '../../core/project-files.mjs';
import words from './words.mjs';

/** What the open project says about its delivery. Its piece of the foot says what was read and when; the pages show the rest. */
export default definePart({
  id: 'delivery', place: 'foot', words, screen: () => import('./screen.jsx'),
  commands: ['delivery.read', 'delivery.open'],
  perProject: { delivery: null, deliveryReadAt: null },
  onProject: (kit, _project, here) => readDeliveryAgain(kit, here),
  actions: (kit) => ({
    openDeliveryPage: (id) => kit.act('delivery.open', { id }, () => kit.say('delivery.opened')),
  }),
});
