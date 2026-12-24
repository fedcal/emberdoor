import { UNREAD } from '../../core/delivery-file.mjs';
import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

/** What the open project says about its delivery. It draws nothing: the approvals and the configuration show it. */
export default definePart({
  id: 'delivery', words,
  commands: ['delivery.read', 'delivery.open'],
  perProject: { delivery: null },
  async onProject(kit, _project, here) {
    const reply = await kit.request('delivery.read');
    if (here()) kit.change({ delivery: reply.ok ? reply.data : UNREAD });
  },
  actions: (kit) => ({
    openDeliveryPage: (id) => kit.act('delivery.open', { id }, () => kit.say('delivery.opened')),
  }),
});
