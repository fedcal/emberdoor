import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

async function load(kit) {
  const reply = await kit.request('updates.read');
  if (reply.ok) kit.change({ updates: reply.data });
}

/** Newer versions of the app: what was found, the person's two choices, and nothing that happens without them. */
export default definePart({
  id: 'updates', place: 'about', words, screen: () => import('./screen.jsx'),
  commands: ['updates.read', 'updates.check', 'updates.settings', 'updates.restart', 'updates.show', 'updates.page'],
  state: { updates: null, updateRefused: null },
  onStart: load,
  onNews: { updates: load },
  actions: (kit) => {
    const use = (updates) => kit.change({ updates, updateRefused: null });
    return {
      checkForUpdates: () => kit.act('updates.check', undefined, use, 'updates.phase.checking'),
      changeUpdates(next) {
        const { enabled, channel } = kit.get().updates;
        return kit.act('updates.settings', { enabled, channel, ...next }, use);
      },
      /** Refused while something is going on or is not saved: then the reason is on the page. */
      restartToUpdate: () => kit.act('updates.restart', { unsaved: kit.isUnsaved() }, ({ refused }) => kit.change({ updateRefused: refused })),
      showUpdate: () => kit.act('updates.show'),
      openUpdatePage: () => kit.act('updates.page'),
    };
  },
});
