/**
 * Which stacks a folder of the inventory holds (ROADMAP M94, M104, M137).
 *
 * The answer is that of `detectStacks` (lib/stacks.mjs), the detector of the completion gate, asked about
 * the names the inventory listed. No marker and no rule for one is written here.
 */
import { detectStacks, loadStacks, markerOf, stacksFor } from '../stacks.mjs';

/** `(names of the files in a folder) => [{ id, file }]`, in data order, with the project's own stacks first. */
export function stackFinder(cfg = {}) {
  const data = stacksFor(cfg, loadStacks());
  return (names) => detectStacks(null, data, names).map((s) => ({ id: s.id, file: markerOf(s, names) }));
}
