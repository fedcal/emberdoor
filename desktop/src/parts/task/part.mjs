import { definePart, joinOnce } from '../../core/part.mjs';
import { plain } from '../../core/plain.mjs';
import ownWords from './words.mjs';
import writeWords from './write-words.mjs';

const wordsIn = (language) => joinOnce('text', [ownWords[language], writeWords[language]]);
const words = { en: wordsIn('en'), it: wordsIn('it') };

/**
 * Asks for the open task, and keeps the answer only while it is still the one that is open. While it is read again, what
 * is on the page stays; when it cannot be read, no old fact stays beside the reason.
 */
async function load(kit) {
  const { project, task } = kit.get();
  if (!project || !task) return;
  const { id } = task;
  const reply = await kit.request('task.read', { project: project.path, id });
  const now = kit.get();
  if (now.project !== project || now.task?.id !== id) return;
  if (!reply.ok) kit.change({ task: { id, state: 'failed', error: reply.error } });
  else kit.change({ task: reply.data.task ? { id, state: 'read', ...reply.data } : { id, state: 'gone' } });
}

function headingOf({ project, task }) {
  if (!project || task?.state !== 'read') return { title: ['task.title'], lead: null };
  const { key, source, fields } = task.task;
  const lead = source.provider === 'local' ? ['task.lead.local', { key: plain(key) }] : ['task.lead', { key: plain(key), place: plain(source.place) }];
  return { title: ['task.title.open', { title: plain(fields.title.read ?? key) }], lead };
}

/**
 * The page of one task: the strip of its steps, whose turn it is, and one main button. What is under them are panels of
 * other parts (`place: 'task'`), which this one does not know. The step is worked out by the computer's side from facts
 * (core/tasks/step-of.mjs), and `task` has the last answer: `{ id, state, task, step, unread }`.
 */
export default definePart({
  id: 'task', place: 'main', words, screen: () => import('./screen.jsx'),
  icon: 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h4',
  heading: headingOf,
  commands: ['task.read'],
  perProject: { task: null },
  onShow: load,
  onNews: { task: load },
  actions: (kit) => ({
    /** Opens a task, by the id of its record. Then `session.show('task')` brings the person to its page. */
    openTask: (id) => { kit.change({ task: { id, state: 'reading' } }); return load(kit); },
    readTask: () => load(kit),
  }),
});
