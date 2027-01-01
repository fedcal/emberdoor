/**
 * How the work of a function grows with its text. A limit in seconds says how fast the machine is: a slow runner that also
 * counts coverage passes it with nothing wrong (run 53047008681: more than 3 s, on a Mac 0.5). Two lengths on the same
 * machine say whether each character is read a fixed number of times: `TIMES` times the text then takes about `TIMES`
 * times the work, and a loop in a loop its square.
 */
export const TIMES = 20;
/** Three times what a linear reader takes: room for the collector and a busy machine. A loop in a loop comes to 400. */
export const MOST = TIMES * 3;
/** Windows counts processor time in steps of 15.6 ms, so work is repeated until it has used this much: six steps. */
const SAMPLE_MS = 100;
/** No answer before the first number of rounds, and none is looked for after the second. */
const [FEWEST, LAST] = [2, 10];

/** The processor time of `work` in ms, which a busy machine changes little. */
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

/** The smallest of three samples of the processor time of `work`, in ms. */
export const cost = (work) => Math.min(sample(work), sample(work), sample(work));

/**
 * How many times the work of `size / TIMES` characters `read` needs for `size`. `unit` is repeated to make both texts.
 *
 * A round reads the long text, and then the short one `TIMES` times: as many characters, so the steps of the clock, the
 * collector and the load of the machine weigh on both alike. The smallest sample of each counts. A result of `most` or more is
 * measured again: a disturbance passes, a loop in a loop stays. The first rounds of a slow machine can be high for a linear
 * reader, while its code is compiled and the heap grows: `$(` holds all its commands open at once, and most of what the
 * collector copies is there (Windows, runs 53179774957 and 53181133188: 77 and 61; on a Mac up to 65 when read only then).
 */
export function growth(read, unit, size, most = MOST, text = (n) => unit.repeat(Math.floor(n / unit.length))) {
  const [short, long] = [text(size / TIMES), text(size)];
  const shorts = () => { for (let i = 0; i < TIMES; i += 1) read(short); };
  read(long);
  shorts();
  let [one, many] = [Infinity, Infinity];
  for (let round = 1; ; round += 1) {
    one = Math.min(one, sample(() => read(long)));
    many = Math.min(many, sample(shorts));
    const grows = (one / many) * TIMES;
    if (round === LAST || (round >= FEWEST && grows < most)) return grows;
  }
}
