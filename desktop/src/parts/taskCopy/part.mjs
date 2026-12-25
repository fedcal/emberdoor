import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

/** The copy of the tasks on this computer, and the button that deletes it: a piece of the page of the settings. */
export default definePart({
  id: 'taskCopy', place: 'settings', words, screen: () => import('./screen.jsx'),
  commands: ['taskCopy.forget'],
  /** `deleted` once it was, until another project is opened. */
  perProject: { taskCopy: null },
  actions: (kit) => ({
    forgetTaskCopy: () => kit.act('taskCopy.forget', { project: kit.get().project?.path }, ({ outcome, kept }) => {
      if (outcome !== 'deleted') { kit.say(`taskCopy.${outcome}`); return; }
      kit.change({ taskCopy: 'deleted' });
      kit.confirm(...(kept > 0 ? ['taskCopy.deleted.kept', { count: kept }] : ['taskCopy.deleted']));
      // The button is gone.
      kit.moveTo('task-copy');
    }),
  }),
});
