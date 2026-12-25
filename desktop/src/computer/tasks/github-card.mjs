/**
 * The column of the card of an issue on its board, as it is now. It only reads, with the same question that the write of
 * a state asks before it sends (github-things.mjs), so what is shown is what the write will compare.
 *
 *   card(task) -> { ok: true, value: the name of the column, or null for a card without one } | { ok: false, reason }
 */
import { numberIn } from '../../core/tasks/github-write-paths.mjs';
import { createGithubCalls } from './github-calls.mjs';
import { itemAt } from './github-things.mjs';
import { ownWriter } from './program.mjs';

export function createGithubCard(given, { startProgram, now = () => new Date() } = {}) {
  const gh = ownWriter('gh', given, startProgram);
  return async ({ id, source: { place, projectItem } }) => {
    const found = await itemAt({ calls: createGithubCalls({ gh, now }), change: { place } }, projectItem, numberIn(id, place));
    return found.ok ? { ok: true, value: found.value } : { ok: false, reason: found.reason };
  };
}
