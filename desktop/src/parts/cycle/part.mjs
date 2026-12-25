import { definePart } from '../../core/part.mjs';
import { readDeliveryOnShow } from '../../core/project-files.mjs';
import words from './words.mjs';

const SAID = Object.freeze({ decided: 'approvals.done', cancelled: 'approvals.cancelled' });

const close = (kit, place) => kit.act('cycle.close', undefined, () => { kit.change({ example: false }); kit.moveTo(place); });

/** Only for the example that is still there: reading it would open it again. */
async function load(kit) {
  if (!kit.get().example) return;
  const reply = await kit.request('cycle.read');
  if (reply.ok) kit.change({ cycle: reply.data });
}

/**
 * The way of a release to the customers. `example` is true while the pages show invented data in place of the project:
 * Home, Approvals and Configuration follow it too, and opening a project ends it. That nothing of the project is changed
 * meanwhile is not left to the pages: the main process refuses it.
 */
export default definePart({
  id: 'cycle', place: 'main', words, screen: () => import('./screen.jsx'),
  icon: 'M2 12h3m5 0h4m5 0h3M5 12a2.5 2.5 0 105 0 2.5 2.5 0 10-5 0M14 12a2.5 2.5 0 105 0 2.5 2.5 0 10-5 0',
  heading: () => ({ title: ['cycle.title'], lead: ['cycle.lead'] }),
  commands: ['cycle.read', 'cycle.close', 'cycle.openPlatform', 'cycle.ask'],
  quiet: ['cycle.close'],
  state: { cycle: null },
  perProject: { example: false },
  onShow: readDeliveryOnShow,
  actions: (kit) => ({
    /** Invented data is shown when a person asks for it, and never under a project of theirs. */
    openExample: () => kit.act('cycle.read', undefined, (cycle) => { kit.change({ cycle, example: true }); kit.moveTo('example'); }),
    closeExample: () => close(kit, 'open-example'),
    /** From a page that has nothing to show of the example: what it shows of the project under it. */
    leaveExample: () => close(kit, 'title'),
    /** Asks for a decision. The answer is given in a dialog of the system, never in the window. */
    askFor: (id, decision) => kit.act('cycle.ask', { id, decision }, async ({ outcome, reason }) => {
      await load(kit);
      kit.moveTo(`title-${id}`);
      if (outcome === 'decided') kit.confirm(SAID.decided);
      else kit.say(SAID[outcome] ?? `approvals.refused.${reason}`);
    }),
    openPlatform: (id) => kit.act('cycle.openPlatform', { id }, () => kit.say('approvals.opened')),
  }),
});
