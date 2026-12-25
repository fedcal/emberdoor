import { definePart } from '../../core/part.mjs';
import { NO_FILTER, waitsForMe } from '../../core/tasks/order.mjs';
import { EMPTY_DRAFT, isCreating, isTyped, problemsIn } from './new-task.mjs';
import { placeIn } from './places.mjs';
import words from './words.mjs';

/**
 * Reads the list again. What is on the page stays until the answer is there, and also when none comes: then the page says
 * that it is the list of before.
 */
async function load(kit) {
  const { project, tasks } = kit.get();
  if (!project) return;
  kit.change({ tasks: { rows: null, ...tasks, state: 'reading' } });
  const reply = await kit.request('tasks.read', { project: project.path });
  const now = kit.get();
  if (now.project !== project) return;
  if (reply.ok && reply.data) kit.change({ tasks: { ...reply.data, state: 'read', at: new Date().toISOString() } });
  else kit.change({ tasks: { ...now.tasks, state: 'failed', error: reply.error ?? 'unexpected' } });
}

/** The task that was open, for who comes back from its page, and where on this one it was opened. */
function backFrom(from, { task, tasksBack }) {
  if (from !== 'task' || !task) return null;
  return { id: task.id, where: tasksBack?.id === task.id ? tasksBack.where : 'all' };
}

/**
 * The page of a task just created is seen once. What was typed for another one stays. Who comes back from a task lands on it at
 * once, on the list of before, and again when the new list has it elsewhere, unless they have gone on meanwhile.
 */
async function onShow(kit, from) {
  if (kit.get().newTask?.made) kit.change({ newTask: null });
  const tasksBack = backFrom(from, kit.get());
  kit.change({ tasksBack });
  const before = placeIn(kit.get());
  if (before) kit.moveTo(before);
  const { focus } = kit.get();
  await load(kit);
  const now = kit.get();
  if (!tasksBack || now.view !== 'tasks' || now.focus !== focus) return;
  const after = placeIn(now);
  if (after !== before) kit.moveTo(after ?? 'title');
}

const LOOK = Object.freeze({ filter: NO_FILTER, view: 'list' });

const actions = (kit) => ({
  readTasks: () => load(kit),
  /** `where` is the part of the page that a task is opened from: the person comes back there. */
  leaveTasksAt: (id, where) => kit.change({ tasksBack: { id, where } }),
  filterTasks(more) { const { tasksLook: look } = kit.get(); kit.change({ tasksLook: { ...look, filter: { ...look.filter, ...more } } }); },
  /** The link goes away with the filter, so the keyboard goes to the first field. */
  showAllTasks() { kit.change({ tasksLook: { ...kit.get().tasksLook, filter: NO_FILTER } }); kit.moveTo('tasks-text'); },
  lookAtTasks: (view) => kit.change({ tasksLook: { ...kit.get().tasksLook, view } }),

  /** What was said about the task before is gone; work that goes on is still said. */
  startTask() {
    const { newTask, status } = kit.get();
    kit.goOn();
    kit.change({ newTask: { draft: newTask?.draft ?? EMPTY_DRAFT, problems: {}, open: true }, status: status?.waiting ? status : null });
    kit.moveTo('title');
  },
  /** Back to the list. What was typed is there when the form is opened again. */
  leaveNewTask() { const { newTask } = kit.get(); kit.change({ newTask: newTask?.made ? null : { ...newTask, open: false } }); kit.moveTo('title'); },
  typeTask(name, value) {
    const { newTask } = kit.get();
    kit.change({ newTask: { ...newTask, draft: { ...newTask.draft, [name]: value }, problems: { ...newTask.problems, [name]: null } }, leaving: false });
  },
  async createTask() {
    const { project, newTask } = kit.get();
    const { draft } = newTask;
    const problems = problemsIn(draft);
    kit.change({ newTask: { ...newTask, problems } });
    const [first] = Object.keys(problems);
    if (first) { kit.say('tasks.new.wrong'); kit.moveTo(`new-${first}`); return; }
    await kit.act('tasks.create', { project: project.path, draft }, async ({ key }) => {
      kit.change({ newTask: { made: { key, title: draft.title.trim() } } });
      kit.confirm('tasks.new.made', { key });
      kit.moveTo('title');
      await load(kit);
    }, 'tasks.new.creating');
  },
});

/**
 * The page of all the tasks (E-01), and the form for one that is only on this computer (E-05). Pages of other parts are
 * reached only when they are there: this part names them, and imports none.
 */
export default definePart({
  id: 'tasks', place: 'main', words, screen: () => import('./screen.jsx'),
  icon: 'M4 5h16v14H4zM4 9h16M8 14l2 2 5-4',
  heading: (state) => (isCreating(state) && !state.example ? { title: ['tasks.new.title'], lead: ['tasks.new.lead'] } : { title: ['tasks.title'], lead: ['tasks.lead'] }),
  /** Only what is known to wait. Until the list was read the page says so. */
  count: ({ tasks }) => (tasks?.rows ?? []).filter(waitsForMe).length,
  unsaved: isTyped,
  commands: ['tasks.read', 'tasks.create'],
  perProject: { tasks: null, tasksLook: LOOK, tasksBack: null, newTask: null },
  onProject: load,
  onShow,
  onNews: { tasks: load, task: load },
  actions,
});
