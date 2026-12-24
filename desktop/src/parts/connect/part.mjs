import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

export default definePart({
  id: 'connect', place: 'main', words, screen: () => import('./screen.jsx'),
  commands: ['guides.read', 'guides.open'],
  state: { guides: null, openGuide: null },
  async onStart(kit) {
    const reply = await kit.request('guides.read');
    if (reply.ok) kit.change({ guides: reply.data });
  },
  actions: (kit) => ({
    toggleGuide: (id) => kit.change({ openGuide: kit.get().openGuide === id ? null : id }),
    openGuidePage: (id) => kit.act('guides.open', { id }),
  }),
});
