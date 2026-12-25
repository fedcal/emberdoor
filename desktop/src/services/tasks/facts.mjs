/**
 * What the step of a task is worked out from (`TaskFacts`, interface 1.3). Each fact is read by the slice that knows
 * where it is, which gives its reader once, when its commands are made:
 *
 *   tasks.facts.give('approvals', async (task) => …)
 *
 * A reader answers null when there is nothing to know, and throws when it could not read: then the fact is null too, and
 * its name is in `unread`, which the page says. A fact without a reader is null.
 */
import { textToHash } from '../../core/tasks/task.mjs';

export const FACTS = Object.freeze(['mapped', 'analysis', 'approvals', 'delivery', 'me']);

export function createFacts({ tasks: { store }, digest, runOf }) {
  const readers = new Map();
  const readOne = async (name, task) => {
    try { return { name, value: (name === 'run' ? runOf(task.id) : await readers.get(name)?.(task)) ?? null }; } catch { return { name, value: null, failed: true }; }
  };
  return Object.freeze({
    give(name, read) {
      if (!FACTS.includes(name)) throw new Error(`no such fact: ${name}`);
      if (readers.has(name)) throw new Error(`twice a reader of the fact ${name}`);
      readers.set(name, read);
    },
    /** `{ facts, unread }`, or null for a task that the app does not have. */
    async read(id) {
      const task = await store?.read(id);
      if (!task) return null;
      const read = await Promise.all([...FACTS, 'run'].map((name) => readOne(name, task)));
      const facts = { task, taskNow: digest.sha256(textToHash(task)), ...Object.fromEntries(read.map(({ name, value }) => [name, value])) };
      return { facts, unread: read.filter(({ failed }) => failed).map(({ name }) => name) };
    },
  });
}
