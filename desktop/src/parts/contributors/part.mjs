import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

export default definePart({
  id: 'contributors', place: 'more', words, screen: () => import('./screen.jsx'),
  commands: ['contributors.read'],
  state: { contributors: null },
  async onStart(kit) {
    const reply = await kit.request('contributors.read');
    if (reply.ok) kit.change({ contributors: reply.data });
  },
});
