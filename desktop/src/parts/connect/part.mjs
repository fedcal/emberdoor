import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

export default definePart({
  id: 'connect', place: 'main', words, screen: () => import('./screen.jsx'),
  icon: 'M9 15l6-6M8 11l-3 3a3.5 3.5 0 005 5l3-3M16 13l3-3a3.5 3.5 0 00-5-5l-3 3',
  heading: () => ({ title: ['connect.title'], lead: ['connect.explain'] }),
  commands: ['guides.read', 'guides.open', 'connections.check'],
  state: { guides: null, openGuide: null },
  /** What was checked since the project was opened, by guide. Never saved: a check says how things were when it was made. */
  perProject: { connections: {} },
  async onStart(kit) {
    const reply = await kit.request('guides.read');
    if (reply.ok) kit.change({ guides: reply.data });
  },
  actions: (kit) => ({
    toggleGuide: (id) => kit.change({ openGuide: kit.get().openGuide === id ? null : id }),
    openGuidePage: (id) => kit.open('guides.open', id),
    /** Only when a person asks: it uses the network, through a program of theirs. */
    checkConnection: (id) => kit.act('connections.check', { id }, ({ id: checked, ...result }) => {
      kit.change({ connections: { ...kit.get().connections, [checked]: result } });
      kit.say(`connect.checked.${result.state}`);
    }, 'connect.checking'),
  }),
});
