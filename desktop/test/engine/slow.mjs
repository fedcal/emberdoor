/** A program made by hand whose starts and stops settle when the test says so. */
import { byNow, never, withProgram } from './by-hand.mjs';
import { ORDER } from './stand-in.mjs';

/** What a program names that an earlier start of the app has left, in the folder of ORDER. */
export const LEFT = Object.freeze({ folder: ORDER.folder, taskId: ORDER.taskId, phase: 'tests', runId: 'old-1', since: '2026-12-24T18:00:00Z' });
/** Another task, in another folder. */
export const OTHER = Object.freeze({ ...ORDER, taskId: 'local:#LOCAL-1', folder: '/Users/example/work/other' });
export const no = (reason) => ({ state: 'no', reason });
/** A person's confirmation, to free a folder from `runId`. */
export const yes = (runId) => ({ runId, by: 'example', at: '2026-12-25T11:00:00Z' });

export function slow(program = {}, given = {}) {
  const [starts, stops, forgotten] = [[], [], []];
  const waits = (list, of) => (...what) => new Promise((resolve, reject) => { list.push({ ...of(...what), resolve, reject }); });
  const it = withProgram({ start: waits(starts, ({ runId, say }) => ({ runId, say })), stop: waits(stops, (runId, when) => ({ runId, when })), forget: async (runId) => { forgotten.push(runId); }, ...program }, given);
  return {
    ...it, starts, stops, forgotten,
    settled: async (act) => { act(); await byNow(never()); },
    begins: (order = ORDER) => byNow(it.engine.start(order)),
    held: () => it.engine.holds().map(({ runId, state }) => `${runId} ${state}`),
    asked: () => stops.map(({ runId }) => runId),
  };
}
/** One that has started. */
export async function working(program, given) {
  const it = slow(program, given);
  const answer = it.engine.start(ORDER);
  await byNow(answer);
  await it.settled(() => it.starts[0].resolve({ state: 'started' }));
  return { ...it, answer: await answer };
}
