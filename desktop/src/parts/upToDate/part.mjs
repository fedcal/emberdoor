import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

/** One place that answers "is everything up to date?", in the Settings. It only reads what the app and the plugins already know. */
export default definePart({ id: 'upToDate', place: 'settings', words, screen: () => import('./screen.jsx') });
