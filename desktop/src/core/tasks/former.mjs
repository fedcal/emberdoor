/** Whether a folder that is gone may be the project that is open now, and what becomes of each of its tasks when a person says yes. */
import { isUnsent } from './copy.mjs';

const nameOf = (folder) => folder.split(/[\\/]/).findLast(Boolean);

/** The signs, the surest first. None of them is a proof: they only decide whether to ask. */
export const SIGNS = Object.freeze(['disk', 'repository', 'name']);
const LOOKS = {
  disk: (now, before) => now.disk !== null && now.disk === before.disk,
  repository: ({ repository }, { ids }) => Boolean(repository) && ids.some((id) => id.toLowerCase().startsWith(`github:${repository}#`.toLowerCase())),
  name: (now, before) => nameOf(now.folder) === nameOf(before.folder),
};
/** `now` is `{ folder, disk, repository }`, `before` is `{ folder, disk, ids }` with the ids of its tasks. */
export const signBetween = (now, before) => SIGNS.find((sign) => LOOKS[sign](now, before)) ?? null;

/**
 * `before` is the task of the folder that is gone and `here` the one that is here, undefined when there is none; either is
 * null when it cannot be read. The answer: `comes`, `here` when nothing of it would be new, or `stays` when a person would lose something.
 */
export function fateOf(before, here) {
  if (before === null || here === null) return 'stays';
  if (here === undefined) return 'comes';
  if (JSON.stringify(before) === JSON.stringify(here)) return 'here';
  if (before.source.provider === 'local') return 'stays';
  if (!isUnsent(before)) return 'here';
  return isUnsent(here) ? 'stays' : 'comes';
}
