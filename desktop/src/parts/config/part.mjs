import { definePart, joinOnce } from '../../core/part.mjs';
import { readDeliveryOnShow } from '../../core/project-files.mjs';
import checkWords from './check-words.mjs';
import formWords from './form-words.mjs';
import { formActions, loadForm } from './form.mjs';
import ownWords from './words.mjs';

const wordsIn = (language) => joinOnce('text', [ownWords, formWords, checkWords].map((words) => words[language]));
const words = { en: wordsIn('en'), it: wordsIn('it') };

/** `unsaved` is for the whole window: closing it, or opening another project, asks first when it is true. */
export default definePart({
  id: 'config', place: 'main', words, screen: () => import('./screen.jsx'),
  icon: 'M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7', actions: formActions,
  commands: ['config.open', 'config.review', 'config.write', 'config.check'],
  quiet: ['config.open', 'config.review'],
  perProject: { unsaved: false, form: null },
  onProject: loadForm,
  onShow: readDeliveryOnShow,
});
