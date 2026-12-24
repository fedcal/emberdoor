import { UNREAD } from '../../core/delivery-file.mjs';
import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

const SAID = Object.freeze({ decided: 'approvals.done', cancelled: 'approvals.cancelled' });

async function load(kit) {
  const reply = await kit.request('cycle.read');
  if (reply.ok) kit.change({ cycle: reply.data });
}

export default definePart({
  id: 'approvals', place: 'main', words, screen: () => import('./screen.jsx'),
  icon: 'M5 12l4 4L19 6',
  commands: ['cycle.read', 'cycle.openPlatform', 'cycle.ask'],
  state: { cycle: null },
  perProject: { example: false },
  /** The file may have been changed in another program while this page was away. */
  async onShow(kit) {
    const { project } = kit.get();
    if (!project) return;
    const reply = await kit.request('delivery.read');
    if (kit.get().project === project) kit.change({ delivery: reply.ok ? reply.data : UNREAD });
  },
  actions: (kit) => ({
    /** Invented data is shown when a person asks for it, and never under a project of theirs. */
    openExample: () => kit.act('cycle.read', undefined, (cycle) => { kit.change({ cycle, example: true }); kit.moveTo('example'); }),
    closeExample() { kit.change({ example: false }); kit.moveTo('open-example'); },
    /** Asks for a decision. The answer is given in a dialog of the system, never in the window. */
    askFor: (id, decision) => kit.act('cycle.ask', { id, decision }, async ({ outcome, reason }) => {
      await load(kit);
      kit.moveTo(`title-${id}`);
      kit.say(SAID[outcome] ?? `approvals.refused.${reason}`);
    }),
    openPlatform: (id) => kit.act('cycle.openPlatform', { id }, () => kit.say('approvals.opened')),
  }),
});
