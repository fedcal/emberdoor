/**
 * Who reads the team of a task for the engine (services/engine/runs.mjs). The part of the team gives the reader when
 * its commands are made, because the engine has no project of its own. Until then nobody can say.
 */
let reader = null;

export function giveTeamReader(read) { reader = read; }

/** `{ team, brought, off }` (core/engine/team.mjs, `membersOf`), null when nobody chose. It throws when nobody can say, or the choice is refused. */
export async function teamOf(task) {
  if (!reader) throw new Error('nobody reads the team yet');
  return reader(task);
}
