/**
 * How the work of a function grows with its text. A limit in seconds says how fast the machine is: a slow runner that also
 * counts coverage passes it with nothing wrong (run 53047008681: more than 3 s, on a Mac 0.5). Two lengths on the same
 * machine say whether each character is read a fixed number of times: `TIMES` times the text then takes about `TIMES`
 * times the work, and a loop in a loop its square.
 */
export const TIMES = 20;
/** Three times what a linear reader takes: room for the collector and a busy machine. A loop in a loop comes to 400. */
export const MOST = TIMES * 3;
/** Windows counts processor time in steps of 15.6 ms, so a short piece of work is repeated until it has used this much. */
const SAMPLE_MS = 60;

function sample(work) {
  const at = process.cpuUsage();
  let [times, used] = [0, 0];
  do {
    work();
    times += 1;
    const { user, system } = process.cpuUsage(at);
    used = (user + system) / 1000;
  } while (used < SAMPLE_MS);
  return used / times;
}
/** The processor time of `work` in ms, the best of three. */
export const cost = (work) => Math.min(sample(work), sample(work), sample(work));

/** How many times the work of about `size / TIMES` characters `read` needs for `size`. `unit` is repeated to make both texts. */
export function growth(read, unit, size, { head = '', tail = '' } = {}) {
  const text = (n) => head + unit.repeat(Math.floor(n / unit.length)) + tail;
  const [small, large] = [text(size / TIMES), text(size)];
  return cost(() => read(large)) / cost(() => read(small));
}
