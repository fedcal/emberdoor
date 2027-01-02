/**
 * Stories that begin alike. Making a repository and playing looks starts many processes, which is slow on Windows, so a
 * beginning that several stories have is played once. What it left, the remote, the clone and the platform, is copied
 * back for each of them. So every story is alone in its record, and none sees what another one did.
 *
 *   const from = beginningsOf(p, root, stories)   `stories`: the looks of each, to know which beginnings are common
 *   await from.looks(looks, run)   run(look) for each look; the last one is always run, never remembered. Gives its answer
 *   await from.key(key, play)      what `play` leaves and gives, played once for a key
 */
import { createHash } from 'node:crypto';

const nameOf = (looks) => createHash('sha256').update(JSON.stringify(looks)).digest('hex');

export function beginningsOf(p, root, stories = []) {
  const nothing = p.keep(root);
  const kept = new Map();
  const times = new Map();
  for (const looks of stories) for (let n = 1; n < looks.length; n += 1) times.set(nameOf(looks.slice(0, n)), (times.get(nameOf(looks.slice(0, n))) ?? 0) + 1);

  async function begin(looks, run) {
    if (!looks.length) return nothing();
    const name = nameOf(looks);
    if (kept.has(name)) return kept.get(name)();
    await begin(looks.slice(0, -1), run);
    await run(looks.at(-1));
    if (times.get(name) > 1) kept.set(name, p.keep(root));
  }
  return {
    async looks(looks, run) {
      await begin(looks.slice(0, -1), run);
      return run(looks.at(-1));
    },
    async key(key, play) {
      const had = kept.get(key);
      if (had) { had.back(); return had.gave; }
      nothing();
      const gave = await play();
      kept.set(key, { back: p.keep(root), gave });
      return gave;
    },
  };
}
