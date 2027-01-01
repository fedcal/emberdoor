/**
 * Preloaded with --import: the first value a pattern is tried on is held for STALL_MS inside the timed
 * evaluation, as on a busy machine that does not run the thread. The time limit counts that wait too.
 */
import vm from 'node:vm';

const real = vm.createContext;
let left = 1;
vm.createContext = (sandbox, ...more) => {
  let held;
  Object.defineProperty(sandbox, 'v', {
    enumerable: true,
    set: (value) => { held = value; },
    get: () => {
      if (left > 0) {
        left -= 1;
        process.stderr.write('stalled\n');
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Number(process.env.STALL_MS));
      }
      return held;
    },
  });
  return real(sandbox, ...more);
};
