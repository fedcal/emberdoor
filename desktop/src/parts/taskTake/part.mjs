import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

const merged = (kit, next) => kit.change({ taskTake: { ...kit.get().taskTake, ...next } });
/** Whether the answer is still for the task and the project that are on the page. */
const isFor = (kit, project, id) => kit.get().project === project && kit.get().taskTake?.id === id;

/** `answer`: what the last press came to, kept while the page is read again. */
async function load(kit, id, { takeOver = false, answer = null } = {}) {
  const { project } = kit.get();
  if (!project || !id) return;
  kit.change({ taskTake: { id, view: null, answer, why: kit.get().taskTake?.id === id ? kit.get().taskTake.why : '' } });
  const reply = await kit.request('taskTake.read', { project: project.path, id, takeOver });
  if (!isFor(kit, project, id)) return;
  merged(kit, { view: reply.ok ? reply.data : { state: 'failed', error: reply.error } });
}

/** The state was written, and who has the task is not who had it, or is not known: then the notice does not say that it is theirs. */
function sayHolders(kit, holders) {
  if (holders === null) kit.say('taskTake.said.holder-unread');
  else if (holders.length === 0) kit.say('taskTake.said.nobody');
  else kit.say('taskTake.said.holder', { who: holders.join(', ') });
}

async function take(kit) {
  const { project, taskTake: { id, why } } = kit.get();
  await kit.act('taskTake.take', { project: project.path, id, why }, async (answer) => {
    if (!isFor(kit, project, id)) return;
    if (answer.outcome === 'why') { merged(kit, { answer }); return; }
    // What went without asking is told each time, also when what came after it did not go.
    const half = answer.outcome !== 'done' && answer.done?.length > 0;
    const said = ['done', 'cancelled', 'unknown', 'stale'].includes(answer.outcome) ? answer.outcome : 'refused';
    const { alone = [] } = answer;
    if (answer.holders !== undefined) {
      // Who has it is what the notice says; that something went by rule stays said beside it.
      if (alone.length > 0) kit.confirm('taskTake.said.by-rule');
      sayHolders(kit, answer.holders);
    } else if (answer.outcome !== 'done' && alone.length > 0) {
      // It did not end well, so it is not said to be written: only that it was sent, beside how it ended.
      kit.confirm(`taskTake.said.sent.${alone.length > 1 ? 'both' : alone[0]}`);
      kit.say(answer.outcome === 'not-kept' ? 'error.take-not-kept' : `taskTake.said.${half ? 'half' : said}`);
    } else kit.say(`taskTake.said.${alone.length > 0 ? 'alone' : half ? 'half' : said}`);
    // What was shown is gone on the computer's side, so it is read again; a task that moved on has no panel to read for.
    await load(kit, id, { answer });
  });
}

async function look(kit, writeId) {
  const { project, taskTake: { id } } = kit.get();
  await kit.act('taskTake.look', { project: project.path, writeId }, (result) => load(kit, id, { answer: result.outcome === 'done' ? null : { outcome: result.outcome, writeId, done: [] } }));
}

/**
 * The panel of "I work on this" (screen E-09). Nothing is written when it is shown; what would change is read from the
 * platform and drawn, and each thing is written after a press and the question of the system.
 */
export default definePart({
  id: 'taskTake', place: 'task', words, screen: () => import('./screen.jsx'),
  panel: { steps: ['to-do'], order: 10 },
  commands: ['taskTake.read', 'taskTake.take', 'taskTake.look'],
  perProject: { taskTake: null },
  actions: (kit) => ({
    readTake: (id, options) => load(kit, id, options),
    writeWhy: (why) => merged(kit, { why }),
    take: () => take(kit),
    lookTake: (writeId) => look(kit, writeId),
  }),
});
