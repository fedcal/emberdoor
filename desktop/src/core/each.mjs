/** Each reads files, and a system lets a program have only some of them open. */
const AT_ONCE = 16;

/** `act(one, i)` on each, a few at a time, with the answers in the order of `all`. */
export async function each(all, act) {
  const answers = [];
  let next = 0;
  const work = async () => { while (next < all.length) { const i = next; next += 1; answers[i] = await act(all[i], i); } };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  return answers;
}
