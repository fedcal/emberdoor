/**
 * The one place where the inventory asks which stack a folder holds (ROADMAP M94, M137).
 *
 * The markers are those of data/stacks.json, read by lib/stack-data.mjs; no marker is written here.
 * `detectStacks` of lib/stacks.mjs answers the same question for one folder on disk. When that file
 * is on this branch, this module becomes a call to it, and the command rules of the same data
 * (`profile`) can fill what is `not measured` today.
 */
import { loadStacks, stacksFor } from '../stack-data.mjs';

/** `(names of the files in a folder) => [stack id]`, in data order, with the project's own stacks first. */
export function stackFinder(cfg = {}) {
  const { stacks } = stacksFor(cfg, loadStacks());
  return (names) => {
    const present = new Set(names);
    const marked = (m) => (m.startsWith('*.') ? names.some((n) => n.endsWith(m.slice(1))) : present.has(m));
    return stacks.filter((s) => s.markers.some(marked)).map((s) => ({ id: s.id, marker: s.markers.find(marked) }));
  };
}
