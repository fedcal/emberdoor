/** The list of the tasks asks for many at once, and one fetch is enough for all. Before something that cannot be taken back it is asked again. */
const SHARED_MS = 10_000;

/** One question for all who ask together. What was not read is not kept: who asks again after the network is back gets another answer. */
export function shared(ask, now, wasRead) {
  let last = null;
  return function read(folder, fresh = false) {
    if (fresh || last?.folder !== folder || now().getTime() - last.at > SHARED_MS) {
      const one = { folder, at: now().getTime(), answer: ask(folder) };
      last = one;
      const forget = () => { if (last === one) last = null; };
      one.answer.then((value) => { if (!wasRead(value)) forget(); }, forget);
    }
    return last.answer;
  };
}
