import { definePart } from '../../core/part.mjs';
import { readDeliveryOnShow } from '../../core/project-files.mjs';
import { canBeDecided } from '../../core/release.mjs';
import words from './words.mjs';

/** Where a person decides. The cycle and what asks for a decision are in the part `cycle`. */
export default definePart({
  id: 'approvals', place: 'main', words, screen: () => import('./screen.jsx'),
  icon: 'M5 12l4 4L19 6',
  heading: () => ({ title: ['approvals.title'], lead: ['approvals.lead'] }),
  /** Of a real project the app does not know it: the page says so, and no number is shown. */
  count: ({ example, cycle }) => (example ? cycle.promotions.filter(canBeDecided).length : 0),
  onShow: readDeliveryOnShow,
});
