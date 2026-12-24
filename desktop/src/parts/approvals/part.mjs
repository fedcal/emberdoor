import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

const SAID = Object.freeze({ decided: 'approvals.done', cancelled: 'approvals.cancelled' });

async function load(kit) {
  const reply = await kit.request('cycle.read');
  if (reply.ok) kit.change({ cycle: reply.data });
}

export default definePart({
  id: 'approvals', place: 'main', words, screen: () => import('./screen.jsx'),
  commands: ['cycle.read', 'cycle.openPlatform', 'cycle.ask'],
  state: { cycle: null },
  onReady: load,
  actions: (kit) => ({
    /** Asks for a decision. The answer is given in a dialog of the system, never in the window. */
    askFor: (id, decision) => kit.act('cycle.ask', { id, decision }, async ({ outcome, reason }) => {
      await load(kit);
      kit.moveTo(`title-${id}`);
      kit.say(SAID[outcome] ?? `approvals.refused.${reason}`);
    }),
    openPlatform: (id) => kit.act('cycle.openPlatform', { id }, () => kit.say('approvals.opened')),
  }),
});
