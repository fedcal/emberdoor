import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

async function loadLog(kit) {
  const reply = await kit.request('log.read');
  if (reply.ok) kit.change({ log: reply.data.toReversed() });
  else kit.say(`error.${reply.error}`);
}

export default definePart({
  id: 'about', place: 'more', words, screen: () => import('./screen.jsx'),
  icon: 'M12 3a9 9 0 100 18 9 9 0 000-18M12 11v5M12 8h.01',
  commands: ['about.read', 'about.open', 'log.read', 'log.clear'],
  state: { about: null, openNotices: false, log: [] },
  async onStart(kit) {
    const reply = await kit.request('about.read');
    if (reply.ok) kit.change({ about: reply.data });
  },
  onShow: loadLog,
  actions: (kit) => ({
    toggleNotices: () => kit.change({ openNotices: !kit.get().openNotices }),
    clearLog: () => kit.act('log.clear', undefined, async () => { await loadLog(kit); kit.moveTo('log'); kit.confirm('log.cleared'); }),
    openAddress: (id) => kit.act('about.open', { id }),
  }),
});
