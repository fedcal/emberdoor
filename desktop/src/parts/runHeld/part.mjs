import { definePart } from '../../core/part.mjs';
import { STEPS } from '../../core/tasks/steps.mjs';
import words from './words.mjs';

/** `result` is how the last thing that was asked for went: it stays until another task is opened or something else is asked. */
async function load(kit, id) {
  const { project, runHeld } = kit.get();
  if (!project) return;
  if (runHeld?.id !== id) kit.change({ runHeld: { id, holds: [], result: null } });
  const reply = await kit.request('runHeld.read', { project: project.path, id });
  const now = kit.get();
  if (now.project !== project || now.runHeld?.id !== id) return;
  // When nobody answers, what was there stays: a folder never looks free because it was not asked about.
  if (reply.ok) kit.change({ runHeld: { ...now.runHeld, holds: reply.data.holds } });
}

const actions = (kit) => {
  const ask = (command, runId, working) => {
    const { project, runHeld: { id } } = kit.get();
    return kit.act(command, { project: project.path, id, runId }, ({ outcome, folder, holds }) => {
      if (kit.get().runHeld?.id !== id) return;
      const result = outcome === 'declined' ? null : { outcome, folder };
      kit.change({ runHeld: { id, holds, result } });
      if (result === null) kit.say('runHeld.said.declined'); else kit.moveTo('held-result');
    }, working);
  };
  return {
    readHeld: (id) => load(kit, id),
    stopHeld: (runId) => ask('runHeld.stop', runId, 'runHeld.stopping'),
    releaseHeld: (runId) => ask('runHeld.release', runId, 'runHeld.releasing'),
  };
};

/** A folder that is still taken (E-39). It is in every step, first of all, and draws nothing where nothing is in doubt. */
export default definePart({
  id: 'runHeld', place: 'task', panel: { steps: [...STEPS], order: 1, cards: true }, words, screen: () => import('./screen.jsx'),
  commands: ['runHeld.read', 'runHeld.stop', 'runHeld.release'],
  quiet: ['runHeld.read'],
  perProject: { runHeld: null },
  onNews: { runHeld: (kit) => { const { runHeld } = kit.get(); return runHeld ? load(kit, runHeld.id) : undefined; } },
  actions,
});
