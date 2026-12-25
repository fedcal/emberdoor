import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

/**
 * What happens by itself (screen E-30). The side of the computer is whole. There is no page yet: the approved drawing has eleven
 * rows and three words, and the contract four names and two, and the maintainer chooses (desktop/docs/tasks/automatic.md).
 */
export default definePart({
  id: 'taskRules', words,
  commands: ['taskRules.read', 'taskRules.choose', 'taskRules.preview', 'taskRules.save'],
});
