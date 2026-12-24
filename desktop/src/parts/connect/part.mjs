import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

export default definePart({
  id: 'connect', place: 'main', words, screen: () => import('./screen.jsx'),
  icon: 'M9 15l6-6M8 11l-3 3a3.5 3.5 0 005 5l3-3M16 13l3-3a3.5 3.5 0 00-5-5l-3 3',
  heading: () => ({ title: ['connect.title'], lead: ['connect.explain'] }),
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
