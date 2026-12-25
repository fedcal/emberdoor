import { definePart } from '../../core/part.mjs';
import { readDeliveryOnShow } from '../../core/project-files.mjs';
import { canBeDecided } from '../../core/release.mjs';
import { heldIn, readingOf } from '../../core/remote-view.mjs';
import words from './words.mjs';

/** Where a person decides. The cycle and what asks for a decision are in the part `cycle`. */
export default definePart({
  id: 'approvals', place: 'main', words, screen: () => import('./screen.jsx'),
  icon: 'M5 12l4 4L19 6',
  heading: () => ({ title: ['approvals.title'], lead: ['approvals.lead'] }),
  /** Of a real project only what its platform said this person may decide. When it was not read there is no number, and the page says so. */
  count: (state) => (state.example ? state.cycle.promotions.filter(canBeDecided).length : heldIn(readingOf(state)).mine.length),
  onShow: readDeliveryOnShow,
});
