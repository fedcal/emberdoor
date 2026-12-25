/**
 * What happens to a task of this computer once GitHub has given it a number: it takes the new key, its history goes with it, and
 * the list has one of them. Given the services, so that the tests need no disk.
 *
 * Making the issue is the one step that cannot be taken back. Everything here comes after it, only reads GitHub, and can be done
 * again from the start: `placeAll` does so for a task whose history has a number and that is still here, because the app
 * was closed in between or a file could not be written.
 */
import { CommandError } from '../../core/command-error.mjs';
import { carriedLines, isOnlyHere, movedLine, numberOf, placedBy, placedRecord } from '../../core/tasks/create.mjs';
import { idOf } from '../../core/tasks/task.mjs';

/** A reading that found nothing and one that failed are the same here: what is not proven is said to be not known. */
const readFrom = (platform, id) => platform.read(id).then((answer) => (answer.state === 'ok' || answer.state === 'partial' ? answer.value : null), () => null);

/** The store refuses a record that is not whole and says so. Here each one matters: without it nobody would know what was sent. */
export async function saveWhole(store, tasks) {
  const { refused } = await store.save(tasks);
  if (refused.length > 0) throw new CommandError('task-not-written');
}

/** Where a task is now: under its own id, or under the one that it got on the platform. */
export async function idNow(history, id) {
  const { entries } = await history.read(id);
  return entries.find(({ what }) => what === 'moved-to')?.to.id ?? id;
}

/** The task that was divided learns the new key of its part. */
async function tellWhole(history, entries, local, { id, key, fields }) {
  const part = entries.find(({ what }) => what === 'part-of');
  if (part) await history.add(await idNow(history, part.of.id), { what: 'split', id: `split:${local.id}`, part: { id, key, title: fields.title.read } });
}

/**
 * `made` is `{ place, calls, at }`, of the write that made it. Answers the new record. `guard` throws once another project is open:
 * the store writes in the one that is open at that moment.
 */
export async function placeOne(local, made, { store, history, platform, guard }) {
  const number = numberOf(made);
  const id = idOf({ provider: 'github', place: made.place, sourceId: number });
  const read = await readFrom(platform, id);
  guard();
  const before = await store.read(id);
  const task = placedRecord(local, { ...made, number, read, before });
  const { entries } = await history.read(local.id);
  // The history first: when it stops here, the task is still under its old key and all of this is done again.
  for (const line of [movedLine(local), ...carriedLines(entries, local)]) await history.add(task.id, line);
  await tellWhole(history, entries, local, task);
  guard();
  await store.save([task], { without: [local.id] });
  // The old history stays: it is where a write that is not over is still told. It is not worth losing the task for this line.
  await history.add(local.id, { what: 'moved-to', id: 'moved-to', to: { id: task.id, key: task.key } }).catch(() => {});
  return task;
}

/** The same task after more of its write was done: on the board now, or with its status. It is told under the old key, so its lines are carried again. */
export async function placeAgain(from, made, { store, history, platform, guard }) {
  const id = await idNow(history, from);
  const task = await store.read(id);
  if (!task || id === from) return task;
  const read = await readFrom(platform, id);
  const next = placedRecord(task, { ...made, number: task.key, read: read ?? task, before: task });
  guard();
  await saveWhole(store, [next]);
  const { entries } = await history.read(from);
  for (const line of carriedLines(entries.filter(({ what }) => what !== 'moved-to'), { id: from })) await history.add(id, line);
  return next;
}

/**
 * `skip` has the ids of those that are being sent now, and `open` the writes that are not over: one of them can have a number that
 * the history could not be told. A task that cannot be read is left to the list, which names it.
 */
export async function placeAll({ skip, open, ...given }) {
  const { store, history, guard } = given;
  const placed = [];
  for (const { id, key } of (await store.entries()).tasks) {
    if (!isOnlyHere({ key, source: { provider: id.split(':')[0] } }) || skip.has(id)) continue;
    guard();
    const { entries } = await history.read(id).catch(() => ({ entries: [] }));
    const made = placedBy(entries) ?? open.find((one) => one.task === id && numberOf(one) !== null) ?? null;
    const local = made && await store.read(id).catch(() => null);
    if (local) placed.push(await placeOne(local, made, given));
  }
  return placed;
}
