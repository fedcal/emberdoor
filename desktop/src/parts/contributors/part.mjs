import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

export default definePart({
  id: 'contributors', place: 'more', words, screen: () => import('./screen.jsx'),
  icon: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7M3 20c0-3.5 2.5-6 6-6s6 2.5 6 6M16 4.5a3.5 3.5 0 010 6M17.5 14.5c2 .8 3.5 2.8 3.5 5.5',
  heading: () => ({ title: ['contributors.title'], lead: ['contributors.explain'] }),
  commands: ['contributors.read'],
  state: { contributors: null },
  async onStart(kit) {
    const reply = await kit.request('contributors.read');
    if (reply.ok) kit.change({ contributors: reply.data });
  },
});
