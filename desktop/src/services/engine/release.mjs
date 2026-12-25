/**
 * How a person frees a folder in which a program may still be at work (interface 3.9). The order is the whole point: the
 * dialog of the system, then the line that says who did it, and only then the folder. A no, a closed dialog and a line that
 * could not be written free nothing.
 */
import { createRecords } from '../records.mjs';

const DOUBT = 'may-still-run';
/** For a hold that names no task, there is no history to write in. */
export const RELEASES = 'engine-releases';

function dialogOf({ folder, taskId, phase, since }, say) {
  const lines = [
    folder === null ? ['confirm.engine.release.anywhere'] : ['confirm.engine.release.folder', { folder }],
    ...(taskId === null ? [] : [['confirm.engine.release.task', { task: taskId.slice(taskId.lastIndexOf('#') + 1) }]]),
    ...(phase === null ? [] : [[`confirm.engine.phase.${phase}`]]),
    since === null ? ['confirm.engine.release.since-unknown'] : ['confirm.engine.release.since', { since: say.time(since) }],
    ['confirm.engine.release.look'], ['confirm.engine.release.damage'],
  ];
  return { title: ['confirm.engine.release.title'], lines, button: ['confirm.engine.release.button'] };
}

/**
 * `release(folder, { runId })` as the port answers it, or `declined` when the person did not say yes. Who and when are put
 * here, whatever the caller gave. It fails when the line could not be written.
 */
export function createRelease({ engine, history, dataStore, askToConfirm, person, now, time }) {
  const releases = createRecords(dataStore, { collection: RELEASES, format: 1, isWhole: Array.isArray });
  let last = Promise.resolve();
  const inTurn = (work) => { const turn = last.then(work); last = turn.catch(() => {}); return turn; };

  async function write({ folder, taskId, runId, since }, by, at) {
    if (taskId !== null) { await history.add(taskId, { what: 'engine-release', at, by, folder, runId, since }); return; }
    const { value } = await releases.load();
    await releases.save(undefined, [...Array.isArray(value) ? value : [], { at, by, folder, runId, since }]);
  }
  return (folder, given) => inTurn(async () => {
    const runId = given?.runId;
    const free = () => engine.release(folder, { runId, by: person, at: now() });
    const held = () => engine.holds().find((one) => one.folder === folder && one.runId === runId && one.state === DOUBT);
    // Nothing to free: the port says why, and nobody is asked.
    if (!held()) return free();
    // A line that names nobody would be worth nothing, and the port would refuse the release after it was written.
    if (typeof person !== 'string' || person.trim() === '') throw new Error('nobody knows who frees the folder');
    if (!await askToConfirm(dialogOf(held(), { time }))) return 'declined';
    // It can have gone by itself while the dialog was open.
    const hold = held();
    if (hold) await write(hold, person, now());
    return free();
  });
}
