/**
 * What the step of a task is worked out from (`TaskFacts`, interface 1.3). Each fact is read by the slice that knows
 * where it is, which gives its reader once, when its commands are made:
 *
 *   tasks.facts.give('delivery', async (task) => …)
 *
 * A reader answers null when there is nothing to know, and throws when it could not read: then the fact is null too, and
 * its name is in `unread`, which the page says. A fact without a reader is null.
 *
 * A reader that has more to say than that is given with `{ tells: '<name>' }`: it answers `{ value, unread, how }`, and `how` is
 * beside the fact under that name. `read(id, { fresh: true })` tells every reader to look at what is there now, before something that
 * cannot be taken back. The approvals are what this computer last fetched, so then the platform is asked for them first, alone and
 * before every other fact, and any answer but 'ok' leaves them unread. Without `fresh` a reader may answer "not read" at once and tell the window later; with `waits: true`, for
 * work that has nobody in front of it, it answers when it knows. Two facts have no reader to give: the run
 * is the engine's, and the approvals come judged from the service that writes them, so that no part can say that one is valid.
 */
import { textToHash } from '../../core/tasks/task.mjs';

export const FACTS = Object.freeze(['mapped', 'analysis', 'delivery', 'me']);

export function createFacts({ tasks: { store }, digest, runOf, approvalsOf, latestOf, lostOf = () => null }) {
  const readers = new Map();
  const approvals = { read: (task, { fresh, isLatest }) => {
    if (fresh && !isLatest) throw new Error('the approvals were not read');
    return approvalsOf(task, { fresh });
  } };
  const OWN = { run: { read: (task) => runOf(task.id) }, approvals };
  const readOne = async (name, task, how) => {
    const { read, tells } = OWN[name] ?? readers.get(name) ?? {};
    const beside = (how) => (tells ? { [tells]: how } : {});
    try {
      const said = (await read?.(task, how)) ?? null;
      return tells ? { name, value: said.value, failed: said.unread, more: beside(said.how) } : { name, value: said };
    } catch { return { name, value: null, failed: true, more: beside(null) }; }
  };
  return Object.freeze({
    give(name, read, { tells = null } = {}) {
      if (!FACTS.includes(name)) throw new Error(`no such fact: ${name}`);
      if (readers.has(name)) throw new Error(`twice a reader of the fact ${name}`);
      readers.set(name, { read, tells });
    },
    /** The facts, or null for a task that the app does not have. */
    async read(id, { fresh = false, waits = false } = {}) {
      const task = await store?.read(id);
      if (!task) return null;
      // Alone and first: it brings the branch of the analysis here, and read at the same time the analysis would be the one of before.
      const isLatest = fresh && await latestOf(task).then((said) => said === 'ok', () => false);
      const read = await Promise.all([...FACTS, 'approvals', 'run'].map((name) => readOne(name, task, { fresh, waits, isLatest })));
      // Without a project nobody can say it, and then the approvals are not read either.
      let lost = null;
      try { lost = lostOf(task); } catch { /* as above */ }
      return { ...Object.assign({}, ...read.map(({ more }) => more)), ...(lost ? { approvalsLost: lost } : {}), ...(fresh && !isLatest ? { approvalsUnasked: true } : {}), task, taskNow: digest.sha256(textToHash(task)), ...Object.fromEntries(read.map(({ name, value }) => [name, value])), unread: read.filter(({ failed }) => failed).map(({ name }) => name) };
    },
  });
}
