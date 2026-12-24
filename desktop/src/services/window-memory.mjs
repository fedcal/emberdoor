/**
 * The size, place and zoom of the window. A window that is dragged changes many times a second, so a change is
 * written a moment later, and at once when the app leaves.
 */
import { cleanWindow } from '../core/window-rules.mjs';
import { createRecords } from './records.mjs';

export function createWindowMemory(store, { delay = 400, onProblem = () => {} } = {}) {
  const records = createRecords(store, { collection: 'window', format: 1 });
  let current = cleanWindow(null);
  let waiting = null;
  let writing = Promise.resolve();

  /** Losing the size of a window is not worth stopping anything for: the problem is only told. */
  function write() {
    clearTimeout(waiting);
    waiting = null;
    writing = writing.then(() => records.save(undefined, current)).catch(onProblem);
  }

  return {
    get: () => current,
    async load() { current = cleanWindow((await records.load()).value); return current; },
    change(part) {
      current = { ...current, ...part };
      clearTimeout(waiting);
      waiting = setTimeout(write, delay);
    },
    async flush() {
      if (waiting !== null) write();
      await writing;
    },
  };
}
