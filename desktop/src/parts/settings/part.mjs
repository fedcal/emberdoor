import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

/** What a person chooses about the app itself. It has no command of its own: `changeSetting` of the session saves each choice. */
export default definePart({
  id: 'settings', place: 'more', words, screen: () => import('./screen.jsx'),
  icon: 'M4 7h9m4 0h3M4 17h3m4 0h9M15 5v4M9 15v4',
  heading: () => ({ title: ['settings.title'], lead: ['settings.lead'] }),
});
