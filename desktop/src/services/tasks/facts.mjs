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
 * cannot be taken back. The approvals do not yet: they are what this computer last fetched, so who needs them as they are now
 * fetches them first. Without `fresh` a reader may answer "not read" at once and tell the window later; with `waits: true`, for
 * work that has nobody in front of it, it answers when it knows. Two facts have no reader to give: the run
 * is the engine's, and the approvals come judged from the service that writes them, so that no part can say that one is valid.
 */
import { textToHash } from '../../core/tasks/task.mjs';

export const FACTS = Object.freeze(['mapped', 'analysis', 'delivery', 'me']);

export function createFacts({ tasks: { store }, digest, runOf, approvalsOf }) {
  const readers = new Map();
  // R-1: the place of `approvals.latest(task.id)` of work/app-mend. With `fresh` it is asked before this, and any answer but 'ok' throws.
  // It is made after this service, so index.mjs hands it on as it does `approvalsOf`. test/unit/approvals-fresh.test.mjs waits for it, and
  // docs/tasks/delivery-read.md says the rest.
  const OWN = { run: { read: (task) => runOf(task.id) }, approvals: { read: (task) => approvalsOf(task) } };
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
      const read = await Promise.all([...FACTS, 'approvals', 'run'].map((name) => readOne(name, task, { fresh, waits })));
      return { ...Object.assign({}, ...read.map(({ more }) => more)), task, taskNow: digest.sha256(textToHash(task)), ...Object.fromEntries(read.map(({ name, value }) => [name, value])), unread: read.filter(({ failed }) => failed).map(({ name }) => name) };
    },
  });
}
