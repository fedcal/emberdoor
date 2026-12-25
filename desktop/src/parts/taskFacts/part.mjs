import { definePart } from '../../core/part.mjs';
import { STEPS } from '../../core/tasks/steps.mjs';
import words from './words.mjs';

/**
 * What the record of a task says (interface 1.1): what is needed, how to tell that it is done, where it is, who has it and
 * the comments. It is on the page at every step, above the other panels, and only reads. What comes from outside is drawn as
 * text, and what is suspect in it is quoted (core/tasks/suspect-text.mjs).
 */
export default definePart({
  id: 'taskFacts', place: 'task', panel: { steps: STEPS, order: 0, cards: true }, words, screen: () => import('./screen.jsx'),
  commands: ['taskFacts.open'],
  actions: (kit) => ({
    /** Opens the page of the open task on its platform, in the browser. */
    openTaskPage() {
      const { project, task } = kit.get();
      return kit.act('taskFacts.open', { project: project.path, id: task.id }, () => kit.say('taskFacts.opened'));
    },
  }),
});
